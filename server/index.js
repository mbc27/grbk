'use strict';

const path = require('path');
const express = require('express');
const compression = require('compression');

const config = require('./config');
const { Store } = require('./store');
const { hashPassword } = require('./auth');
const {
  securityHeaders,
  httpsRedirect,
  checkOrigin,
  sessionMiddleware,
  globalLimiter,
  setAuthCache,
} = require('./security');
const { createPublicRouter } = require('./routes/public');
const { createAdminRouter } = require('./routes/admin');
const { seasonOf, seasonMeta } = require('./weather');

async function bootstrap() {
  const store = new Store().init();

  if (!store.auth) {
    if (config.ADMIN_PASSWORD_CONFIGURED) {
      store.setPasswordHash(await hashPassword(config.ADMIN_PASSWORD));
      console.log('[auth] 已根据 ADMIN_PASSWORD 初始化管理员密码');
    } else {
      console.warn('[auth] 未设置 ADMIN_PASSWORD，后台已禁用。请在环境变量中配置后重启。');
    }
  } else if (config.ADMIN_PASSWORD_CONFIGURED) {
    console.log('[auth] 已存在管理员密码，忽略环境变量 ADMIN_PASSWORD（如需重置请删除 data/store.json 中的 auth 字段）');
  }
  setAuthCache(Boolean(store.auth));

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);
  app.set('view engine', 'ejs');
  app.set('views', path.join(config.ROOT, 'views'));
  app.set('etag', 'strong');

  app.use(securityHeaders());
  app.use(httpsRedirect);
  app.use(compression());
  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(sessionMiddleware(store));
  app.use(checkOrigin);
  app.use(globalLimiter);

  app.use(
    express.static(path.join(config.ROOT, 'public'), {
      index: false,
      dotfiles: 'ignore',
      maxAge: config.IS_PROD ? '1h' : 0,
      setHeaders(res, filePath) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (/\.pdf$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'no-store, max-age=0');
          res.setHeader('Content-Disposition', `inline; filename="${path.basename(filePath)}"`);
        }
      },
    })
  );

  app.get('/favicon.ico', (req, res) => res.redirect(301, '/favicon.svg'));

  app.use('/', createPublicRouter({ store }));
  app.use('/admin', createAdminRouter({ store }));

  app.use((req, res) => {
    const content = store.content;
    res.status(404).render('404', {
      content,
      site: content.site,
      profile: content.profile,
      season: seasonMeta(seasonOf(new Date(), content.weather.latitude)),
      currentPath: req.path,
      year: new Date().getFullYear(),
      pageTitle: '页面不存在',
      pageDescription: '你访问的页面不存在或已被移动。',
    });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    console.error('[error]', error && error.stack ? error.stack : error);
    if (res.headersSent) return;
    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    if (req.originalUrl.startsWith('/api/') || req.originalUrl.startsWith('/admin/api/')) {
      return res.status(status).json({ error: status === 500 ? '服务器内部错误' : error.message });
    }
    return res.status(status).send('服务器开小差了，请稍后再试。');
  });

  const server = app.listen(config.PORT, config.HOST, () => {
    console.log(`[server] 已启动 http://${config.HOST}:${config.PORT} (${config.ENV})`);
    console.log(`[server] 数据文件：${config.STORE_FILE}`);
    console.log(`[server] 管理后台：${config.ADMIN_PASSWORD_CONFIGURED ? '/admin 已启用' : '/admin 未配置密码'}`);
  });

  const shutdown = (signal) => {
    console.log(`[server] 收到 ${signal}，正在关闭…`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 8000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((error) => {
  console.error('[fatal] 启动失败：', error);
  process.exit(1);
});