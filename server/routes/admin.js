'use strict';

const express = require('express');
const crypto = require('crypto');
const config = require('../config');
const { hashPassword, verifyPassword, passwordIssues } = require('../auth');
const { ValidationError } = require('../validate');
const { matchProfanity } = require('../profanity');
const {
  setCookie,
  clearCookie,
  requireAdmin,
  requireCsrf,
  loginThrottle,
  registerFailure,
  clearFailures,
  ensureAnonCsrf,
  loginLimiter,
  apiLimiter,
} = require('../security');

function createAdminRouter({ store }) {
  const router = express.Router();

  router.use((req, res, next) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/login', ensureAnonCsrf, (req, res) => {
    if (req.session) return res.redirect('/admin');
    return res.render('admin/login', {
      title: '管理员登录',
      error: null,
      notice: null,
      csrfToken: res.locals.csrfToken,
      adminEnabled: Boolean(store.auth),
      username: config.ADMIN_USERNAME,
      year: new Date().getFullYear(),
    });
  });

  router.post('/login', ensureAnonCsrf, loginLimiter, loginThrottle, async (req, res) => {
    const renderError = (message, status = 401) =>
      res.status(status).render('admin/login', {
        title: '管理员登录',
        error: message,
        notice: null,
        csrfToken: res.locals.csrfToken,
        adminEnabled: Boolean(store.auth),
        username: config.ADMIN_USERNAME,
        year: new Date().getFullYear(),
      });

    if (!store.auth) {
      return renderError('服务端尚未配置管理员密码：请在环境变量中设置 ADMIN_PASSWORD 后重启服务。', 503);
    }

    const expected = req.cookies[config.CSRF_COOKIE] || '';
    const provided = String(req.body._csrf || '');
    if (!expected || expected.length < 32 || provided.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) {
      return renderError('页面已过期，请刷新后重试。', 403);
    }

    const username = String(req.body.username || '').trim().slice(0, 60);
    const password = String(req.body.password || '');

    if (username !== config.ADMIN_USERNAME || password.length === 0 || password.length > 128) {
      registerFailure(req.ip || 'unknown');
      return renderError('用户名或密码不正确');
    }

    const valid = await verifyPassword(password, store.auth.hash);
    if (!valid) {
      registerFailure(req.ip || 'unknown');
      return renderError('用户名或密码不正确');
    }

    clearFailures(req.ip || 'unknown');
    if (req.sessionToken) store.destroySession(req.sessionToken);

    const csrf = crypto.randomBytes(32).toString('base64url');
    const session = store.createSession({ ip: req.ip || '', userAgent: req.get('user-agent') || '', csrf });
    setCookie(res, config.COOKIE_NAME, session.token, {
      maxAge: config.SESSION_ABSOLUTE_MS,
      sameSite: 'Strict',
    });
    clearCookie(res, config.CSRF_COOKIE);
    return res.redirect('/admin');
  });

  router.get('/', requireAdmin, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.render('admin/dashboard', {
      title: '内容管理',
      csrfToken: req.session.csrf,
      username: config.ADMIN_USERNAME,
      year: new Date().getFullYear(),
    });
  });

  router.post('/logout', requireAdmin, requireCsrf, (req, res) => {
    store.destroySession(req.sessionToken);
    clearCookie(res, config.COOKIE_NAME);
    res.json({ ok: true });
  });

  /* ---------------- 管理 API ---------------- */

  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(requireAdmin);
  api.use(apiLimiter);

  api.get('/content', (req, res) => {
    const allMessages = store.listMessages({ approvedOnly: false });
    res.json({
      content: store.content,
      meta: store.getMeta(),
      messages: allMessages,
      stats: {
        messages: allMessages.length,
        pending: allMessages.filter((item) => !item.approved).length,
      },
    });
  });

  api.get('/stats', (req, res) => {
    res.json({ stats: store.getStats() });
  });

  api.put('/content', requireCsrf, (req, res) => {
    try {
      const content = store.saveContent(req.body && req.body.content);
      res.json({ ok: true, content, meta: store.getMeta() });
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({ error: '内容校验未通过', details: error.details });
      }
      throw error;
    }
  });

  api.post('/password', requireCsrf, async (req, res) => {
    const current = String(req.body.currentPassword || '');
    const next = String(req.body.newPassword || '');
    if (!store.auth) return res.status(503).json({ error: '尚未配置管理员密码' });
    const valid = await verifyPassword(current, store.auth.hash);
    if (!valid) return res.status(401).json({ error: '当前密码不正确' });
    const issues = passwordIssues(next);
    if (issues.length) return res.status(400).json({ error: issues.join('；') });
    const hash = await hashPassword(next);
    store.setPasswordHash(hash);
    store.destroyAllSessions();
    clearCookie(res, config.COOKIE_NAME);
    return res.json({ ok: true, relogin: true });
  });

  api.get('/messages', (req, res) => {
    res.json({ messages: store.listMessages({ approvedOnly: false }) });
  });

  api.patch('/messages/:id', requireCsrf, (req, res) => {
    const approved = Boolean(req.body && req.body.approved);
    const item = store.setMessageApproval(String(req.params.id), approved);
    if (!item) return res.status(404).json({ error: '留言不存在' });
    return res.json({ ok: true, message: item });
  });

  api.delete('/messages/:id', requireCsrf, (req, res) => {
    const removed = store.deleteMessage(String(req.params.id));
    if (!removed) return res.status(404).json({ error: '留言不存在' });
    return res.json({ ok: true });
  });

  api.get('/comments', (req, res) => {
    const titleBySlug = {};
    (store.content.posts || []).forEach((post) => { titleBySlug[post.slug] = post.title; });
    const comments = store.listComments({ approvedOnly: false }).map((item) => ({
      ...item,
      postTitle: titleBySlug[item.postSlug] || item.postSlug,
    }));
    res.json({ comments });
  });

  api.patch('/comments/:id', requireCsrf, (req, res) => {
    const body = req.body || {};
    const id = String(req.params.id);

    // 编辑昵称 / 内容
    if (body.name !== undefined || body.message !== undefined) {
      const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim() : undefined;
      const message = typeof body.message === 'string' ? body.message.replace(/\r\n?/g, '\n').trim() : undefined;
      const issues = [];
      if (name !== undefined && (name.length < 1 || name.length > 20)) issues.push('昵称长度需在 1—20 个字符之间');
      if (message !== undefined && (message.length < 2 || message.length > 300)) issues.push('评论长度需在 2—300 个字符之间');
      if (issues.length) return res.status(400).json({ error: issues.join('；') });
      if (name !== undefined && matchProfanity(name)) return res.status(400).json({ error: '昵称包含违规内容' });
      if (message !== undefined && matchProfanity(message)) return res.status(400).json({ error: '评论包含违规或不友善内容' });
      const item = store.updateComment(id, { name, message });
      if (!item) return res.status(404).json({ error: '评论不存在' });
      return res.json({ ok: true, comment: item });
    }

    // 审核 / 隐藏
    const approved = Boolean(body.approved);
    const item = store.setCommentApproval(id, approved);
    if (!item) return res.status(404).json({ error: '评论不存在' });
    return res.json({ ok: true, comment: item });
  });

  api.delete('/comments/:id', requireCsrf, (req, res) => {
    const removed = store.deleteComment(String(req.params.id));
    if (!removed) return res.status(404).json({ error: '评论不存在' });
    return res.json({ ok: true });
  });

  api.get('/export', (req, res) => {
    const payload = JSON.stringify(store.exportData(), null, 2);
    res.set({
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="portfolio-content-${new Date().toISOString().slice(0, 10)}.json"`,
    });
    res.send(payload);
  });

  router.use('/api', api);
  return router;
}

module.exports = { createAdminRouter };