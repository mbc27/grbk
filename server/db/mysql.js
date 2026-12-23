'use strict';

/**
 * 托管 MySQL 后端（Altare 注入 MYSQL_URL 或拆分的 MYSQL_HOST/PORT/USER/PASSWORD/DATABASE）。
 *
 * 设计要点：
 * - 站点内容 content / 管理员凭证 auth / 聚合计数 / 访客昵称 / 全站统计分别建表；
 * - 启动时把各表数据聚合进内存 state，站点读路径沿用现有内存结构；
 * - 写操作由 store 门面在更新内存后调用本模块的 async 写穿函数持久化；
 * - 未配置 MySQL 环境变量时，store 门面会回退到本地 JSON 文件后端，便于本地开发。
 */

const mysql = require('mysql2/promise');

let pool = null;

function resolveConfig() {
  const url = process.env.MYSQL_URL;
  if (url) {
    return { uri: url };
  }
  return {
    host: process.env.MYSQL_HOST,
    port: Number.parseInt(process.env.MYSQL_PORT || '3306', 10),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE,
  };
}

function hasConnection() {
  return Boolean(process.env.MYSQL_URL || process.env.MYSQL_HOST);
}

async function initPool() {
  if (pool) return pool;
  const cfg = resolveConfig();
  pool = mysql.createPool({
    ...cfg,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    ssl: { rejectUnauthorized: false },
  });
  await pool.query('SELECT 1');
  return pool;
}

async function initSchema() {
  const db = await initPool();
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_content (
      id TINYINT PRIMARY KEY DEFAULT 1,
      payload JSON NOT NULL,
      updated_at DATETIME(3) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_auth (
      id TINYINT PRIMARY KEY DEFAULT 1,
      hash VARCHAR(255) NOT NULL,
      updated_at DATETIME(3) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_sessions (
      id CHAR(64) PRIMARY KEY,
      csrf VARCHAR(255) NOT NULL,
      ip VARCHAR(64) NOT NULL DEFAULT '',
      user_agent VARCHAR(200) NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL,
      last_seen BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_messages (
      id CHAR(18) PRIMARY KEY,
      name VARCHAR(80) NOT NULL,
      message VARCHAR(2000) NOT NULL,
      approved TINYINT NOT NULL DEFAULT 0,
      created_at VARCHAR(32) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_comments (
      id CHAR(18) PRIMARY KEY,
      post_slug VARCHAR(120) NOT NULL,
      name VARCHAR(80) NOT NULL,
      message VARCHAR(2000) NOT NULL,
      ip VARCHAR(64) NULL,
      visitor_id VARCHAR(120) NULL,
      approved TINYINT NOT NULL DEFAULT 1,
      created_at VARCHAR(32) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_counters (
      kind VARCHAR(10) NOT NULL,
      slug VARCHAR(120) NOT NULL,
      value INT NOT NULL DEFAULT 0,
      PRIMARY KEY (kind, slug)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_daily_stats (
      day DATE PRIMARY KEY,
      pv INT NOT NULL DEFAULT 0,
      likes INT NOT NULL DEFAULT 0,
      comments INT NOT NULL DEFAULT 0,
      messages INT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_nicknames (
      k VARCHAR(150) PRIMARY KEY,
      nickname VARCHAR(80) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS app_stats (
      id TINYINT PRIMARY KEY DEFAULT 1,
      page_views BIGINT NOT NULL DEFAULT 0,
      last_visited_at VARCHAR(32) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

/** 从各表聚合出与内存 state 同构的对象；空表返回 null 字段，由门面补默认值。 */
async function loadState() {
  const db = await initPool();

  const [contentRows] = await db.query('SELECT payload, updated_at FROM app_content WHERE id = 1');
  const contentRow = contentRows[0];
  const content = contentRow ? safeJson(contentRow.payload) : null;

  const [authRows] = await db.query('SELECT hash, updated_at FROM app_auth WHERE id = 1');
  const authRow = authRows[0];
  const auth = authRow ? { hash: authRow.hash, updatedAt: toIso(authRow.updated_at) } : null;

  const [sessionRows] = await db.query('SELECT id, csrf, ip, user_agent, created_at, last_seen FROM app_sessions');
  const sessions = {};
  for (const row of sessionRows) {
    sessions[row.id] = {
      csrf: row.csrf,
      ip: row.ip || '',
      userAgent: row.user_agent || '',
      createdAt: Number(row.created_at),
      lastSeen: Number(row.last_seen),
    };
  }

  const [messageRows] = await db.query('SELECT id, name, message, approved, created_at FROM app_messages ORDER BY created_at DESC');
  const messages = messageRows.map((row) => ({
    id: row.id,
    name: row.name,
    message: row.message,
    approved: Boolean(row.approved),
    createdAt: row.created_at,
  }));

  const [commentRows] = await db.query('SELECT id, post_slug, name, message, ip, visitor_id, approved, created_at FROM app_comments ORDER BY created_at DESC');
  const comments = commentRows.map((row) => ({
    id: row.id,
    postSlug: row.post_slug,
    name: row.name,
    message: row.message,
    ip: row.ip,
    visitorId: row.visitor_id,
    approved: Boolean(row.approved),
    createdAt: row.created_at,
  }));

  const [counterRows] = await db.query('SELECT kind, slug, value FROM app_counters');
  const postLikes = {};
  const postViews = {};
  for (const row of counterRows) {
    if (row.kind === 'likes') postLikes[row.slug] = Number(row.value);
    else if (row.kind === 'views') postViews[row.slug] = Number(row.value);
  }

  const [dailyRows] = await db.query('SELECT day, pv, likes, comments, messages FROM app_daily_stats');
  const dailyStats = {};
  for (const row of dailyRows) {
    dailyStats[toDay(row.day)] = {
      pv: Number(row.pv),
      likes: Number(row.likes),
      comments: Number(row.comments),
      messages: Number(row.messages),
    };
  }

  const [nickRows] = await db.query('SELECT k, nickname FROM app_nicknames');
  const visitorNicknames = {};
  for (const row of nickRows) visitorNicknames[row.k] = row.nickname;

  const [statsRows] = await db.query('SELECT page_views, last_visited_at FROM app_stats WHERE id = 1');
  const statsRow = statsRows[0];
  const stats = statsRow
    ? { pageViews: Number(statsRow.page_views), lastVisitedAt: statsRow.last_visited_at || null }
    : { pageViews: 0, lastVisitedAt: null };

  return {
    content,
    auth,
    sessions,
    messages,
    comments,
    postLikes,
    postViews,
    dailyStats,
    visitorNicknames,
    stats,
  };
}

/* ---------------- 写穿（async，由门面在更新内存后调用） ---------------- */

async function upsertContent(payload, updatedAt) {
  const db = await initPool();
  await db.query(
    `INSERT INTO app_content (id, payload, updated_at) VALUES (1, ?, ?)
     ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_at = VALUES(updated_at)`,
    [JSON.stringify(payload), toMysqlDate(updatedAt)]
  );
}

async function upsertAuth(hash, updatedAt) {
  const db = await initPool();
  await db.query(
    `INSERT INTO app_auth (id, hash, updated_at) VALUES (1, ?, ?)
     ON DUPLICATE KEY UPDATE hash = VALUES(hash), updated_at = VALUES(updated_at)`,
    [hash, toMysqlDate(updatedAt)]
  );
}

async function upsertSession(id, session) {
  const db = await initPool();
  await db.query(
    `INSERT INTO app_sessions (id, csrf, ip, user_agent, created_at, last_seen)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE csrf = VALUES(csrf), last_seen = VALUES(last_seen)`,
    [id, session.csrf, session.ip || '', session.userAgent || '', session.createdAt, session.lastSeen]
  );
}

async function touchSession(id, lastSeen) {
  const db = await initPool();
  await db.query('UPDATE app_sessions SET last_seen = ? WHERE id = ?', [lastSeen, id]);
}

async function deleteSession(id) {
  const db = await initPool();
  await db.query('DELETE FROM app_sessions WHERE id = ?', [id]);
}

async function clearSessions() {
  const db = await initPool();
  await db.query('DELETE FROM app_sessions');
}

async function insertMessage(item) {
  const db = await initPool();
  await db.query(
    `INSERT INTO app_messages (id, name, message, approved, created_at) VALUES (?, ?, ?, ?, ?)`,
    [item.id, item.name, item.message, item.approved ? 1 : 0, item.createdAt]
  );
}

async function updateMessageApproval(id, approved) {
  const db = await initPool();
  await db.query('UPDATE app_messages SET approved = ? WHERE id = ?', [approved ? 1 : 0, id]);
}

async function deleteMessage(id) {
  const db = await initPool();
  await db.query('DELETE FROM app_messages WHERE id = ?', [id]);
}

async function insertComment(item) {
  const db = await initPool();
  await db.query(
    `INSERT INTO app_comments (id, post_slug, name, message, ip, visitor_id, approved, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [item.id, item.postSlug, item.name, item.message, item.ip || null, item.visitorId || null, item.approved ? 1 : 0, item.createdAt]
  );
}

async function updateComment(id, fields) {
  const db = await initPool();
  const sets = [];
  const params = [];
  if (fields.name !== undefined) { sets.push('name = ?'); params.push(fields.name); }
  if (fields.message !== undefined) { sets.push('message = ?'); params.push(fields.message); }
  if (fields.approved !== undefined) { sets.push('approved = ?'); params.push(fields.approved ? 1 : 0); }
  if (!sets.length) return;
  params.push(id);
  await db.query(`UPDATE app_comments SET ${sets.join(', ')} WHERE id = ?`, params);
}

async function deleteComment(id) {
  const db = await initPool();
  await db.query('DELETE FROM app_comments WHERE id = ?', [id]);
}

async function upsertCounter(kind, slug, value) {
  const db = await initPool();
  await db.query(
    `INSERT INTO app_counters (kind, slug, value) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE value = VALUES(value)`,
    [kind, slug, value]
  );
}

async function upsertDailyStat(day, stats) {
  const db = await initPool();
  await db.query(
    `INSERT INTO app_daily_stats (day, pv, likes, comments, messages) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE pv = VALUES(pv), likes = VALUES(likes),
       comments = VALUES(comments), messages = VALUES(messages)`,
    [day, stats.pv || 0, stats.likes || 0, stats.comments || 0, stats.messages || 0]
  );
}

async function upsertNickname(key, nickname) {
  const db = await initPool();
  await db.query(
    `INSERT INTO app_nicknames (k, nickname) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE nickname = VALUES(nickname)`,
    [key, nickname]
  );
}

async function upsertStats(pageViews, lastVisitedAt) {
  const db = await initPool();
  await db.query(
    `INSERT INTO app_stats (id, page_views, last_visited_at) VALUES (1, ?, ?)
     ON DUPLICATE KEY UPDATE page_views = VALUES(page_views), last_visited_at = VALUES(last_visited_at)`,
    [pageViews, lastVisitedAt]
  );
}

/* ---------------- 工具 ---------------- */

function safeJson(value) {
  if (value == null) return null;
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch (_) { return null; }
}

function toMysqlDate(iso) {
  return iso ? new Date(iso) : new Date();
}

function toIso(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function toDay(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  hasConnection,
  initSchema,
  loadState,
  upsertContent,
  upsertAuth,
  upsertSession,
  touchSession,
  deleteSession,
  clearSessions,
  insertMessage,
  updateMessageApproval,
  deleteMessage,
  insertComment,
  updateComment,
  deleteComment,
  upsertCounter,
  upsertDailyStat,
  upsertNickname,
  upsertStats,
  closePool,
};
