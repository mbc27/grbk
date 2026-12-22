'use strict';

const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
// Render 会注入 RENDER=true，即使忘记设置 NODE_ENV 也不会退化成开发模式
const ENV = process.env.NODE_ENV || (process.env.RENDER ? 'production' : 'development');
const IS_PROD = ENV === 'production';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT, 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o750 });
}

/**
 * 会话签名/加密密钥：优先取环境变量；否则在数据目录生成并持久化一份，
 * 保证重启后已登录会话仍有效，且不会把密钥写进代码仓库。
 */
function loadSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) {
    return process.env.SESSION_SECRET;
  }
  const file = path.join(DATA_DIR, '.session-secret');
  try {
    if (fs.existsSync(file)) {
      const saved = fs.readFileSync(file, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
  } catch (_) {
    /* 忽略读取失败，重新生成 */
  }
  const generated = crypto.randomBytes(48).toString('hex');
  try {
    fs.writeFileSync(file, generated, { mode: 0o600 });
  } catch (_) {
    /* 只读文件系统下退化为内存密钥 */
  }
  return generated;
}

// 不提供默认密码：未配置时后台直接禁用，避免弱口令上线
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

const config = {
  ROOT,
  ENV,
  IS_PROD,
  PORT: Number.parseInt(process.env.PORT || '3000', 10),
  HOST: process.env.HOST || '0.0.0.0',
  DATA_DIR,
  STORE_FILE: path.join(DATA_DIR, 'store.json'),
  SESSION_SECRET: loadSecret(),
  ADMIN_PASSWORD,
  ADMIN_PASSWORD_CONFIGURED: Boolean(ADMIN_PASSWORD),
  // 管理员用户名固定为 admin，可通过环境变量覆盖
  ADMIN_USERNAME: (process.env.ADMIN_USERNAME || 'admin').trim(),
  SESSION_IDLE_MS: 2 * 60 * 60 * 1000, // 2 小时无操作失效
  SESSION_ABSOLUTE_MS: 12 * 60 * 60 * 1000, // 最长 12 小时
  COOKIE_NAME: 'pc_sid',
  CSRF_COOKIE: 'pc_csrf',
  TRUST_PROXY: process.env.TRUST_PROXY === '0' ? false : 1,
  // 站点默认天气定位（内容后台可改）
  WEATHER_TTL_MS: 10 * 60 * 1000,
  WEATHER_TIMEOUT_MS: 6000,
};

module.exports = config;