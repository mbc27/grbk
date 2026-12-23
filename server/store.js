'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');
const seedContent = require('./seed-data');
const { validateContent } = require('./validate');
const mysql = require('./db/mysql');

const MAX_MESSAGES = 500;
const MAX_COMMENTS = 500;

// 点赞服务端去重（内存态，重启清空；同一访客在短窗口内不可重复点赞，防脚本刷量）
const LIKE_DEDUP_MS = 60 * 60 * 1000;
const likeDedup = new Map();

function cleanLikeDedup(nowTs) {
  if (likeDedup.size <= 1000) return;
  for (const [k, ts] of likeDedup) {
    if (nowTs - ts > LIKE_DEDUP_MS) likeDedup.delete(k);
  }
}

function now() {
  return new Date().toISOString();
}

function dateKey(iso) {
  return String(iso || now()).slice(0, 10);
}

/* ---------------- 匿名昵称与 IP 脱敏 ---------------- */

const NICK_ADJ = [
  '追风', '拾光', '望月', '听风', '南山', '北辰', '白鹿', '林间',
  '云间', '清川', '晚舟', '星野', '半夏', '牧野', '临溪', '观海',
];

const NICK_NOUN = [
  '小猫', '狐狸', '鹿', '飞鸟', '松鼠', '熊猫', '鲸鱼', '兔子',
  '蜜蜂', '刺猬', '白鹭', '海豚', '萤火', '山羊', '小鹿', '飞鸟',
];

function generateNickname() {
  const adj = NICK_ADJ[crypto.randomInt(NICK_ADJ.length)];
  const noun = NICK_NOUN[crypto.randomInt(NICK_NOUN.length)];
  const suffix = crypto.randomInt(0, 1296).toString(36).padStart(3, '0');
  return `${adj}${noun}${suffix}`;
}

/** 前台展示用脱敏 IP：IPv4 保留前两段，IPv6 保留前两段 */
function maskIp(ip) {
  if (!ip) return '';
  const v4 = String(ip).replace(/^::ffff:/, '');
  if (v4.includes('.')) {
    const parts = v4.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`;
  }
  if (v4.includes(':')) {
    const parts = v4.split(':');
    if (parts.length >= 2) return `${parts[0]}:${parts[1]}:*`;
  }
  return v4;
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function emptyData() {
  const content = clone(seedContent);
  return {
    version: 4,
    content,
    auth: null,
    sessions: {},
    messages: [],
    comments: [],
    postLikes: {},
    postViews: {},
    dailyStats: {},
    visitorNicknames: {},
    stats: { pageViews: 0, lastVisitedAt: null },
    meta: { createdAt: now(), updatedAt: now() },
  };
}

class Store {
  constructor() {
    this.file = config.STORE_FILE;
    this.data = null;
    // 配置了 MySQL 连接（MYSQL_URL 或 MYSQL_HOST）时走托管数据库，否则回退本地 JSON 文件
    this.useMysql = mysql.hasConnection();
  }

  async init() {
    if (this.useMysql) {
      await this.initFromMysql();
    } else {
      this.initFromJson();
    }
    this.purgeSessions();
    return this;
  }

  /* ---------------- 初始化：MySQL ---------------- */

  async initFromMysql() {
    await mysql.initSchema();
    const remote = await mysql.loadState();
    const data = emptyData();
    data.content = remote.content ? deepMerge(clone(seedContent), remote.content) : clone(seedContent);
    data.auth = remote.auth || null;
    data.sessions = remote.sessions || {};
    data.messages = (remote.messages || []).slice(0, MAX_MESSAGES);
    data.comments = (remote.comments || []).slice(0, MAX_COMMENTS);
    data.postLikes = remote.postLikes || {};
    data.postViews = remote.postViews || {};
    data.dailyStats = remote.dailyStats || {};
    data.visitorNicknames = remote.visitorNicknames || {};
    data.stats = Object.assign({ pageViews: 0, lastVisitedAt: null }, remote.stats || {});
    this.data = data;
  }

  /* ---------------- 初始化：本地 JSON 文件 ---------------- */

  initFromJson() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o750 });
    if (fs.existsSync(this.file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        this.data = this.migrate(parsed);
      } catch (error) {
        const backup = `${this.file}.corrupt-${Date.now()}`;
        try {
          fs.renameSync(this.file, backup);
        } catch (_) {
          /* 备份失败也继续，保证服务可用 */
        }
        console.error(`[store] 数据文件损坏，已备份到 ${backup}，将重建默认内容：`, error.message);
        this.data = emptyData();
        this.persist();
      }
    } else {
      this.data = emptyData();
      this.persist();
    }
  }

  migrate(raw) {
    const data = Object.assign(emptyData(), raw || {});
    data.meta = Object.assign({ createdAt: now(), updatedAt: now() }, raw && raw.meta);
    data.sessions = raw && typeof raw.sessions === 'object' && raw.sessions ? raw.sessions : {};
    data.messages = Array.isArray(raw && raw.messages) ? raw.messages.slice(0, MAX_MESSAGES) : [];
    // 旧数据中的留言 IP 哈希不再保留，逐条清除
    data.messages.forEach((item) => { delete item.ipHash; });
    data.comments = Array.isArray(raw && raw.comments) ? raw.comments.slice(0, MAX_COMMENTS) : [];
    data.postLikes = (raw && raw.postLikes && typeof raw.postLikes === 'object') ? raw.postLikes : {};
    data.postViews = (raw && raw.postViews && typeof raw.postViews === 'object') ? raw.postViews : {};
    data.visitorNicknames = (raw && raw.visitorNicknames && typeof raw.visitorNicknames === 'object') ? raw.visitorNicknames : {};
    data.dailyStats = (raw && raw.dailyStats && typeof raw.dailyStats === 'object') ? raw.dailyStats : {};
    data.stats = Object.assign(
      { pageViews: 0, lastVisitedAt: null },
      raw && raw.stats && typeof raw.stats === 'object' ? raw.stats : {}
    );
    // 用当前 seed 中的新增字段补齐旧数据，避免升级后页面缺字段
    data.content = deepMerge(clone(seedContent), raw && raw.content ? raw.content : {});
    return data;
  }

  /** JSON 后端：原子写盘。MySQL 后端：持久化由各写穿函数按表执行，这里为空操作。 */
  persist() {
    if (this.useMysql) return;
    const tmp = `${this.file}.${process.pid}.tmp`;
    const payload = JSON.stringify(this.data);
    fs.writeFileSync(tmp, payload, { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  /** MySQL 写穿：异步落库，未捕获的 rejection 只记日志，不阻塞响应。 */
  _persist(promise) {
    if (!this.useMysql) return;
    Promise.resolve(promise).catch((error) => {
      console.error('[store] MySQL 写穿失败：', error && error.message ? error.message : error);
    });
  }

  get content() {
    return this.data.content;
  }

  saveContent(rawContent) {
    const normalized = validateContent(rawContent);
    this.data.content = normalized;
    this.data.meta.updatedAt = now();
    this.persist();
    if (this.useMysql) this._persist(mysql.upsertContent(normalized, this.data.meta.updatedAt));
    return normalized;
  }

  /* ---------------- 管理员凭证 ---------------- */

  get auth() {
    return this.data.auth;
  }

  setPasswordHash(hash) {
    this.data.auth = { hash, updatedAt: now() };
    this.persist();
    if (this.useMysql) this._persist(mysql.upsertAuth(hash, this.data.auth.updatedAt));
  }

  /* ---------------- 会话 ---------------- */

  createSession({ ip, userAgent, csrf }) {
    const token = crypto.randomBytes(32).toString('base64url');
    const id = sha256(token);
    const createdAt = Date.now();
    const session = {
      csrf,
      ip: ip || '',
      userAgent: String(userAgent || '').slice(0, 200),
      createdAt,
      lastSeen: createdAt,
    };
    this.data.sessions[id] = session;
    this.cleanupSessions();
    this.persist();
    if (this.useMysql) this._persist(mysql.upsertSession(id, session));
    return { token, csrf };
  }

  getSession(token) {
    if (!token || typeof token !== 'string') return null;
    const id = sha256(token);
    const session = this.data.sessions[id];
    if (!session) return null;
    const age = Date.now() - session.createdAt;
    const idle = Date.now() - session.lastSeen;
    if (age > config.SESSION_ABSOLUTE_MS || idle > config.SESSION_IDLE_MS) {
      delete this.data.sessions[id];
      this.persist();
      if (this.useMysql) this._persist(mysql.deleteSession(id));
      return null;
    }
    // 降低写库频率：每 5 分钟才刷新一次 lastSeen
    if (idle > 5 * 60 * 1000) {
      session.lastSeen = Date.now();
      this.persist();
      if (this.useMysql) this._persist(mysql.touchSession(id, session.lastSeen));
    }
    return { id, ...session };
  }

  destroySession(token) {
    if (!token) return;
    const id = sha256(token);
    if (this.data.sessions[id]) {
      delete this.data.sessions[id];
      this.persist();
      if (this.useMysql) this._persist(mysql.deleteSession(id));
    }
  }

  destroyAllSessions() {
    this.data.sessions = {};
    this.persist();
    if (this.useMysql) this._persist(mysql.clearSessions());
  }

  cleanupSessions() {
    const timestamp = Date.now();
    let changed = false;
    for (const [id, session] of Object.entries(this.data.sessions)) {
      const expired =
        timestamp - session.createdAt > config.SESSION_ABSOLUTE_MS ||
        timestamp - session.lastSeen > config.SESSION_IDLE_MS;
      if (expired) {
        delete this.data.sessions[id];
        changed = true;
        if (this.useMysql) this._persist(mysql.deleteSession(id));
      }
    }
    return changed;
  }

  purgeSessions() {
    if (this.cleanupSessions()) this.persist();
    const timer = setInterval(() => {
      if (this.cleanupSessions()) this.persist();
    }, 15 * 60 * 1000);
    if (typeof timer.unref === 'function') timer.unref();
  }

  /* ---------------- 留言 ---------------- */

  listMessages({ approvedOnly = true } = {}) {
    return this.data.messages
      .filter((item) => (approvedOnly ? item.approved : true))
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  addMessage({ name, message }) {
    const item = {
      id: crypto.randomBytes(9).toString('hex'),
      name,
      message,
      approved: false,
      createdAt: now(),
    };
    this.data.messages.unshift(item);
    if (this.data.messages.length > MAX_MESSAGES) {
      this.data.messages = this.data.messages.slice(0, MAX_MESSAGES);
    }
    this.bumpDaily('messages');
    this.persist();
    if (this.useMysql) this._persist(mysql.insertMessage(item));
    return item;
  }

  setMessageApproval(id, approved) {
    const item = this.data.messages.find((message) => message.id === id);
    if (!item) return null;
    item.approved = Boolean(approved);
    this.persist();
    if (this.useMysql) this._persist(mysql.updateMessageApproval(id, item.approved));
    return item;
  }

  deleteMessage(id) {
    const before = this.data.messages.length;
    this.data.messages = this.data.messages.filter((message) => message.id !== id);
    if (this.data.messages.length !== before) {
      this.persist();
      if (this.useMysql) this._persist(mysql.deleteMessage(id));
      return true;
    }
    return false;
  }

  /* ---------------- 文章评论 ---------------- */

  listComments({ approvedOnly = true, postSlug = null } = {}) {
    return this.data.comments
      .filter((item) => (approvedOnly ? item.approved : true))
      .filter((item) => (postSlug ? item.postSlug === postSlug : true))
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  /* 按本地访客 ID 固定昵称；ID 缺失时按 IP 兜底；都没有则随机 */
  getOrCreateNickname(visitorId, ip) {
    let key = '';
    if (visitorId) key = `v:${visitorId}`;
    else if (ip) key = `ip:${ip}`;
    if (!key) return generateNickname();
    if (!this.data.visitorNicknames) this.data.visitorNicknames = {};
    if (!this.data.visitorNicknames[key]) {
      this.data.visitorNicknames[key] = generateNickname();
      if (this.useMysql) this._persist(mysql.upsertNickname(key, this.data.visitorNicknames[key]));
    }
    return this.data.visitorNicknames[key];
  }

  addComment({ postSlug, name, message, ip, visitorId }) {
    const normalizedName = String(name || '').replace(/\s+/g, ' ').trim();
    const item = {
      id: crypto.randomBytes(9).toString('hex'),
      postSlug,
      name: normalizedName || this.getOrCreateNickname(visitorId, ip),
      message,
      ip: ip || null,
      visitorId: visitorId || null,
      approved: true,
      createdAt: now(),
    };
    this.data.comments.unshift(item);
    if (this.data.comments.length > MAX_COMMENTS) {
      this.data.comments = this.data.comments.slice(0, MAX_COMMENTS);
    }
    this.bumpDaily('comments');
    this.persist();
    if (this.useMysql) this._persist(mysql.insertComment(item));
    return item;
  }

  setCommentApproval(id, approved) {
    const item = this.data.comments.find((comment) => comment.id === id);
    if (!item) return null;
    item.approved = Boolean(approved);
    this.persist();
    if (this.useMysql) this._persist(mysql.updateComment(id, { approved: item.approved }));
    return item;
  }

  updateComment(id, { name, message }) {
    const item = this.data.comments.find((comment) => comment.id === id);
    if (!item) return null;
    const fields = {};
    if (typeof name === 'string') { item.name = name.trim(); fields.name = item.name; }
    if (typeof message === 'string') { item.message = message.trim(); fields.message = item.message; }
    this.persist();
    if (this.useMysql) this._persist(mysql.updateComment(id, fields));
    return item;
  }

  deleteComment(id) {
    const before = this.data.comments.length;
    this.data.comments = this.data.comments.filter((comment) => comment.id !== id);
    if (this.data.comments.length !== before) {
      this.persist();
      if (this.useMysql) this._persist(mysql.deleteComment(id));
      return true;
    }
    return false;
  }

  /* ---------------- 文章点赞 ---------------- */

  getPostLikes() {
    return this.data.postLikes || {};
  }

  likeCount(slug) {
    return Number(this.data.postLikes[slug] || 0);
  }

  likePost(slug, dedupKey) {
    const nowTs = Date.now();
    const dk = dedupKey ? `${slug}:${dedupKey}` : '';
    if (dk) {
      const last = likeDedup.get(dk);
      if (last && nowTs - last < LIKE_DEDUP_MS) {
        // 短窗口内已赞，不再重复计数，避免刷高点赞数
        return this.likeCount(slug);
      }
      cleanLikeDedup(nowTs);
      likeDedup.set(dk, nowTs);
    }
    if (!this.data.postLikes[slug]) this.data.postLikes[slug] = 0;
    this.data.postLikes[slug] += 1;
    this.bumpDaily('likes');
    this.persist();
    if (this.useMysql) this._persist(mysql.upsertCounter('likes', slug, this.data.postLikes[slug]));
    return this.data.postLikes[slug];
  }

  /* ---------------- 文章阅读量 ---------------- */

  viewCount(slug) {
    return Number((this.data.postViews || {})[slug] || 0);
  }

  getViews() {
    return this.data.postViews || {};
  }

  incrementView(slug) {
    if (!this.data.postViews) this.data.postViews = {};
    this.data.postViews[slug] = Number(this.data.postViews[slug] || 0) + 1;
    this.persist();
    if (this.useMysql) this._persist(mysql.upsertCounter('views', slug, this.data.postViews[slug]));
    return this.data.postViews[slug];
  }

  /* ---------------- 全站访问统计 ---------------- */

  bumpDaily(key) {
    if (!this.data.dailyStats) this.data.dailyStats = {};
    const day = dateKey();
    if (!this.data.dailyStats[day]) {
      this.data.dailyStats[day] = { pv: 0, likes: 0, comments: 0, messages: 0 };
    }
    this.data.dailyStats[day][key] = Number(this.data.dailyStats[day][key] || 0) + 1;
    this.pruneDailyStats();
    if (this.useMysql) this._persist(mysql.upsertDailyStat(day, this.data.dailyStats[day]));
  }

  pruneDailyStats() {
    const keys = Object.keys(this.data.dailyStats).sort();
    if (keys.length <= 30) return;
    const keep = keys.slice(keys.length - 30);
    const next = {};
    keep.forEach((k) => { next[k] = this.data.dailyStats[k]; });
    this.data.dailyStats = next;
  }

  incrementPageView() {
    if (!this.data.stats) this.data.stats = { pageViews: 0, lastVisitedAt: null };
    this.data.stats.pageViews = Number(this.data.stats.pageViews || 0) + 1;
    this.data.stats.lastVisitedAt = now();
    this.bumpDaily('pv');
    this.persist();
    if (this.useMysql) this._persist(mysql.upsertStats(this.data.stats.pageViews, this.data.stats.lastVisitedAt));
    return this.data.stats.pageViews;
  }

  buildTrend(days = 7) {
    const trend = [];
    const today = new Date();
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(today.getTime());
      d.setDate(today.getDate() - i);
      const key = dateKey(d.toISOString());
      const day = (this.data.dailyStats && this.data.dailyStats[key]) || { pv: 0, likes: 0, comments: 0, messages: 0 };
      trend.push({
        date: key,
        label: key.slice(5),
        pv: Number(day.pv || 0),
        likes: Number(day.likes || 0),
        comments: Number(day.comments || 0),
        messages: Number(day.messages || 0),
      });
    }
    return trend;
  }

  getStats() {
    const posts = this.data.content.posts || [];
    const postLikes = this.data.postLikes || {};
    const postViews = this.data.postViews || {};
    const commentCount = this.data.comments.length;
    const messageCount = this.data.messages.length;
    const totalLikes = Object.values(postLikes).reduce((sum, n) => sum + Number(n || 0), 0);

    const ranked = posts
      .filter((p) => p.published !== false)
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        views: Number(postViews[p.slug] || 0),
        likes: Number(postLikes[p.slug] || 0),
      }))
      .sort((a, b) => b.views - a.views || b.likes - a.likes);

    const latestComment = this.data.comments
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] || null;
    const latestMessage = this.data.messages
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] || null;

    return {
      pageViews: Number(this.data.stats && this.data.stats.pageViews || 0),
      lastVisitedAt: this.data.stats && this.data.stats.lastVisitedAt || null,
      totalLikes,
      postCount: posts.filter((p) => p.published !== false).length,
      projectCount: (this.data.content.projects || []).length,
      commentCount,
      messageCount,
      topPosts: ranked.slice(0, 3),
      trend: this.buildTrend(7),
      latestCommentAt: latestComment ? latestComment.createdAt : null,
      latestMessageAt: latestMessage ? latestMessage.createdAt : null,
    };
  }

  getMeta() {
    return this.data.meta;
  }

  exportData() {
    return {
      exportedAt: now(),
      content: this.data.content,
      messages: this.data.messages,
      comments: this.data.comments,
      postLikes: this.data.postLikes,
      postViews: this.data.postViews,
      visitorNicknames: this.data.visitorNicknames,
      dailyStats: this.data.dailyStats,
      stats: this.data.stats,
    };
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function deepMerge(target, source) {
  if (!isPlainObject(source)) return target;
  for (const [key, value] of Object.entries(source)) {
    if (isPlainObject(value) && isPlainObject(target[key])) {
      target[key] = deepMerge(target[key], value);
    } else if (value !== undefined) {
      target[key] = value;
    }
  }
  return target;
}

module.exports = { Store, sha256, deepMerge, generateNickname, maskIp };
