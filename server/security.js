'use strict';

const crypto = require('crypto');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const config = require('./config');

/* ---------------- Cookie 处理（不引入额外依赖） ---------------- */

/** 规范化 IP：去掉 IPv4-mapped 前缀，并把回环 ::1 归一为 127.0.0.1，避免回环两种写法误判 */
function normalizeIp(ip) {
  let v = String(ip || '').replace(/^::ffff:/, '').trim();
  if (v === '::1') v = '127.0.0.1';
  return v;
}

function parseCookies(header) {
  const result = {};
  if (!header) return result;
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(part.slice(index + 1).trim());
    } catch (_) {
      result[key] = part.slice(index + 1).trim();
    }
  }
  return result;
}

function serializeCookie(name, value, options = {}) {
  const segments = [`${name}=${encodeURIComponent(value)}`];
  segments.push(`Path=${options.path || '/'}`);
  if (options.maxAge != null) segments.push(`Max-Age=${Math.floor(options.maxAge / 1000)}`);
  if (options.expires) segments.push(`Expires=${options.expires.toUTCString()}`);
  if (options.httpOnly !== false) segments.push('HttpOnly');
  if (options.secure || config.IS_PROD) segments.push('Secure');
  segments.push(`SameSite=${options.sameSite || 'Strict'}`);
  return segments.join('; ');
}

function appendCookie(res, cookie) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) res.setHeader('Set-Cookie', [cookie]);
  else if (Array.isArray(existing)) res.setHeader('Set-Cookie', [...existing, cookie]);
  else res.setHeader('Set-Cookie', [existing, cookie]);
}

function setCookie(res, name, value, options) {
  appendCookie(res, serializeCookie(name, value, options));
}

function clearCookie(res, name) {
  appendCookie(res, serializeCookie(name, '', { maxAge: 0 }));
}

/* ---------------- 安全响应头 ---------------- */

function securityHeaders() {
  const directives = {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    objectSrc: ["'none'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'"],
    imgSrc: ["'self'", 'data:'],
    fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    manifestSrc: ["'self'"],
  };
  if (config.IS_PROD) directives.upgradeInsecureRequests = [];

  return helmet({
    contentSecurityPolicy: { useDefaults: false, directives },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: config.IS_PROD ? { maxAge: 15552000, includeSubDomains: true, preload: false } : false,
    xPoweredBy: false,
  });
}

/**
 * 生产环境强制 HTTPS。
 * 部署在平台反代（边缘网关/Render/Altare 等）之后时，TLS 已在边缘终止，
 * 容器内收到的往往是内网 http 且携带 X-Forwarded-* 头；此时应用层不再发起
 * 协议升级，否则会在反代后反复 308 重定向形成循环。
 */
function httpsRedirect(req, res, next) {
  if (!config.IS_PROD) return next();
  // 携带任意反代转发头，说明请求来自网关之后，真实协议由边缘负责，放行。
  const behindProxy = req.headers['x-forwarded-proto'] || req.headers['x-forwarded-for'];
  if (behindProxy) return next();
  if (req.secure) return next();
  // 健康检查走内网 http，需要放行，否则平台会判定服务异常
  if (req.path === '/healthz') return next();
  // 回环地址放行：本机无头浏览器生成简历 PDF 时只能走 http
  const ip = req.ip || '';
  if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') return next();
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(403).send('需要 HTTPS');
  const host = req.headers.host;
  if (!host) return res.status(400).send('请求缺少 Host');
  return res.redirect(308, `https://${host}${req.originalUrl}`);
}

/** 状态变更请求校验来源，抵御跨站请求伪造的基础一环 */
function checkOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (!origin) return next(); // 部分客户端不发送 Origin，交给 CSRF Token 兜底
  try {
    const parsed = new URL(origin);
    // 反代可能改写容器收到的 Host，原始主机记录在 X-Forwarded-Host；两者任一匹配即放行
    const allowedHosts = [req.headers.host, req.headers['x-forwarded-host']].filter(Boolean);
    if (!allowedHosts.includes(parsed.host)) {
      console.warn('[origin-check] 来源不匹配：', { origin, host: req.headers.host, xfh: req.headers['x-forwarded-host'] });
      return res.status(403).json({ error: '请求来源不被信任' });
    }
  } catch (_) {
    return res.status(403).json({ error: '请求来源不合法' });
  }
  return next();
}

/* ---------------- 会话 ---------------- */

function sessionMiddleware(store) {
  return (req, res, next) => {
    const cookies = parseCookies(req.headers.cookie);
    req.cookies = cookies;
    const token = cookies[config.COOKIE_NAME];
    let session = token ? store.getSession(token) : null;
    // 会话绑定 IP：记录了 IP 的会话若来自不同来源，作废该会话（旧数据未记 IP 时不强制，兼容存量会话）
    if (session && session.ip && normalizeIp(session.ip) !== normalizeIp(req.ip)) {
      store.destroySession(token);
      session = null;
    }
    req.session = session || null;
    req.sessionToken = session ? token : null;
    res.locals.isAdmin = Boolean(session);
    next();
  };
}

function requireAdmin(req, res, next) {
  if (req.session) return next();
  const isApi = req.originalUrl.startsWith('/admin/api/') || req.originalUrl.startsWith('/api/');
  if (isApi) {
    return res.status(401).json({ error: '登录状态已失效，请重新登录' });
  }
  return res.redirect('/admin/login');
}

/** 管理员 API 的 CSRF 校验：必须携带与当前会话匹配的令牌头 */
function requireCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const provided = req.get('x-csrf-token') || '';
  if (!req.session || !provided || provided.length !== req.session.csrf.length) {
    return res.status(403).json({ error: 'CSRF 校验失败，请刷新页面后重试' });
  }
  const a = Buffer.from(provided);
  const b = Buffer.from(req.session.csrf);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ error: 'CSRF 校验失败，请刷新页面后重试' });
  }
  return next();
}

/**
 * 公开写接口的匿名 CSRF 校验（双提交 cookie）：
 * 页面下发的匿名令牌经 <meta> 放到请求头，服务端比对请求头令牌与同名下发 cookie 是否严格一致。
 * cookie 为 SameSite=Strict，跨站脚本既读不到也伪造不出该值。
 */
function requireAnonCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const cookieToken = (req.cookies && req.cookies[config.CSRF_COOKIE]) || '';
  const headerToken = req.get('x-csrf-token') || (req.body && req.body.csrfToken) || '';
  if (!cookieToken || !headerToken) {
    return res.status(403).json({ error: 'CSRF 校验失败，请刷新页面后重试' });
  }
  const a = Buffer.from(headerToken);
  const b = Buffer.from(cookieToken);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ error: 'CSRF 校验失败，请刷新页面后重试' });
  }
  return next();
}

/* ---------------- 登录限流与锁定 ---------------- */

const attempts = new Map(); // ip -> { count, firstAt, lockedUntil }
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

function loginThrottle(req, res, next) {
  const ip = req.ip || 'unknown';
  const record = attempts.get(ip);
  const timestamp = Date.now();
  if (record && record.lockedUntil && record.lockedUntil > timestamp) {
    const seconds = Math.ceil((record.lockedUntil - timestamp) / 1000);
    res.set('Retry-After', String(seconds));
    return res.status(429).render('admin/login', {
      title: '管理员登录',
      error: `尝试次数过多，请在 ${Math.ceil(seconds / 60)} 分钟后重试`,
      csrfToken: res.locals.csrfToken || '',
      adminEnabled: config.ADMIN_PASSWORD_CONFIGURED || Boolean(storeAuthCache),
      username: '',
    });
  }
  if (record && timestamp - record.firstAt > LOCK_WINDOW_MS) {
    attempts.delete(ip);
  }
  next();
}

let storeAuthCache = null;
function setAuthCache(value) {
  storeAuthCache = value;
}

function registerFailure(ip) {
  const timestamp = Date.now();
  const record = attempts.get(ip) || { count: 0, firstAt: timestamp, lockedUntil: 0 };
  record.count += 1;
  if (record.count >= MAX_FAILURES) {
    record.lockedUntil = timestamp + LOCK_WINDOW_MS;
    record.count = 0;
    record.firstAt = timestamp;
  }
  attempts.set(ip, record);
}

function clearFailures(ip) {
  attempts.delete(ip);
}

/* ---------------- 通用限流 ---------------- */

const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: '请求过于频繁，请稍后再试' },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 90,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: '请求过于频繁，请稍后再试' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: '登录请求过于频繁，请稍后再试',
});

const messageLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: '留言过于频繁，请一小时后再试' },
});

const likeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: '操作过于频繁，请稍后再试' },
});

/** 匿名 CSRF（登录页双提交 Cookie） */
function ensureAnonCsrf(req, res, next) {
  const existing = req.cookies && req.cookies[config.CSRF_COOKIE];
  const token = existing && existing.length >= 32 ? existing : crypto.randomBytes(32).toString('base64url');
  if (!existing || existing.length < 32) {
    setCookie(res, config.CSRF_COOKIE, token, { maxAge: 30 * 60 * 1000, sameSite: 'Strict' });
  }
  res.locals.csrfToken = token;
  next();
}

module.exports = {
  parseCookies,
  setCookie,
  clearCookie,
  securityHeaders,
  httpsRedirect,
  checkOrigin,
  sessionMiddleware,
  requireAdmin,
  requireCsrf,
  requireAnonCsrf,
  loginThrottle,
  registerFailure,
  clearFailures,
  setAuthCache,
  globalLimiter,
  apiLimiter,
  loginLimiter,
  messageLimiter,
  likeLimiter,
  ensureAnonCsrf,
};