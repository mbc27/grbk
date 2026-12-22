'use strict';

const express = require('express');
const fs = require('fs');
const config = require('../config');
const { fetchWeather, seasonOf, seasonMeta } = require('../weather');
const { renderMarkdown, plainText } = require('../markdown');
const { renderResumePdf } = require('../resume-pdf');

const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];

function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || '';
  return `${date.getFullYear()}年${MONTHS[date.getMonth()]}${date.getDate()}日`;
}

function publishedPosts(content) {
  return (content.posts || [])
    .filter((post) => post.published !== false)
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

function categoriesOf(posts) {
  const map = new Map();
  for (const post of posts) {
    map.set(post.category, (map.get(post.category) || 0) + 1);
  }
  return [...map.entries()].map(([name, count]) => ({ name, count }));
}

function createPublicRouter({ store }) {
  const router = express.Router();

  function baseLocals(req, extra = {}) {
    const content = store.content;
    const season = seasonMeta(seasonOf(new Date(), content.weather.latitude));
    return {
      content,
      site: content.site,
      profile: content.profile,
      season,
      currentPath: req.path,
      year: new Date().getFullYear(),
      formatDate,
      ...extra,
    };
  }

  router.get('/', (req, res) => {
    const content = store.content;
    const posts = publishedPosts(content);
    const featured = (content.projects || []).filter((project) => project.featured).slice(0, 3);
    const projects = featured.length ? featured : (content.projects || []).slice(0, 3);
    res.render('index', baseLocals(req, {
      pageTitle: content.site.title,
      pageDescription: content.site.description,
      projects,
      posts: posts.slice(0, 2),
    }));
  });

  router.get('/about', (req, res) => {
    const content = store.content;
    res.render('about', baseLocals(req, {
      pageTitle: `关于我 · ${content.profile.name}`,
      pageDescription: content.profile.summary[0] || content.site.description,
    }));
  });

  router.get('/portfolio', (req, res) => {
    const content = store.content;
    res.render('portfolio', baseLocals(req, {
      pageTitle: `作品集 · ${content.profile.name}`,
      pageDescription: '计算机运维与开发项目作品：服务器部署、局域网建设、企业管理系统与数据处理实践。',
    }));
  });

  router.get('/blog', (req, res) => {
    const content = store.content;
    const all = publishedPosts(content);
    const keyword = String(req.query.q || '').trim().slice(0, 40);
    const category = String(req.query.category || '').trim().slice(0, 30);
    let posts = all;
    if (keyword) {
      const lower = keyword.toLowerCase();
      posts = posts.filter((post) =>
        [post.title, post.excerpt, post.body].join(' ').toLowerCase().includes(lower)
      );
    }
    if (category) posts = posts.filter((post) => post.category === category);
    res.render('blog', baseLocals(req, {
      pageTitle: `博客 · ${content.profile.name}`,
      pageDescription: '服务器部署、网络排障、前端开发与数据处理方面的实践笔记。',
      posts,
      total: all.length,
      keyword,
      activeCategory: category,
      categories: categoriesOf(all),
      recent: all.slice(0, 4),
    }));
  });

  router.get('/blog/:slug', (req, res, next) => {
    const content = store.content;
    const posts = publishedPosts(content);
    const index = posts.findIndex((post) => post.slug === req.params.slug);
    if (index < 0) return next();
    const post = posts[index];
    res.render('post', baseLocals(req, {
      pageTitle: `${post.title} · ${content.profile.name}`,
      pageDescription: post.excerpt || plainText(post.body, 150),
      post,
      html: renderMarkdown(post.body),
      prev: posts[index + 1] || null,
      next: posts[index - 1] || null,
      categories: categoriesOf(posts),
      recent: posts.slice(0, 4),
    }));
  });

  router.get('/contact', (req, res) => {
    res.render('contact', baseLocals(req, {
      pageTitle: `联系我 · ${store.content.profile.name}`,
      pageDescription: '通过邮箱、电话或留言联系星成圣耀。',
      messages: store.listMessages({ approvedOnly: true }).slice(0, 30),
    }));
  });

  // 简历模板：内容全部取自站内资料，谁填了资料，这里就是谁的简历
  router.get('/resume', (req, res) => {
    const content = store.content;
    res.render('resume', baseLocals(req, {
      pageTitle: `${content.profile.name} · 简历`,
      pageDescription: `${content.profile.name}的简历：${content.profile.role}，内容由站点资料自动生成。`,
      embed: req.query.embed === '1',
      autoPrint: req.query.print === '1',
    }));
  });

  // 服务端生成 PDF：调用本机 Chrome 无头模式；环境里没有浏览器时退化为浏览器打印
  router.get('/resume.pdf', async (req, res, next) => {
    const content = store.content;
    const cacheKey = JSON.stringify([
      content.profile,
      content.skills,
      content.experiences,
      content.practice,
      content.education,
      content.projects,
    ]);
    const pageUrl = `http://127.0.0.1:${config.PORT}/resume?embed=1`;
    try {
      const file = await renderResumePdf({ pageUrl, cacheKey });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="resume.pdf"');
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const stream = fs.createReadStream(file);
      stream.on('error', next);
      return stream.pipe(res);
    } catch (error) {
      if (error.code !== 'NO_CHROME') {
        console.warn('[resume] PDF 生成失败，改用浏览器打印：', error.message);
      }
      return res.status(200).render('resume', baseLocals(req, {
        pageTitle: `${content.profile.name} · 简历`,
        embed: false,
        autoPrint: true,
      }));
    }
  });

  router.get('/api/weather', async (req, res) => {
    const defaults = store.content.weather;
    const hasCoords = req.query.lat !== undefined && req.query.lon !== undefined;
    const latitude = hasCoords ? Number(req.query.lat) : defaults.latitude;
    const longitude = hasCoords ? Number(req.query.lon) : defaults.longitude;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return res.status(400).json({ error: '经纬度参数不合法' });
    }
    const payload = await fetchWeather({
      latitude,
      longitude,
      timezone: defaults.timezone,
      city: hasCoords ? '' : defaults.city,
    });
    res.set('Cache-Control', 'private, max-age=300');
    return res.json(payload);
  });

  router.get('/api/messages', (req, res) => {
    const messages = store.listMessages({ approvedOnly: true }).slice(0, 30).map((item) => ({
      id: item.id,
      name: item.name,
      message: item.message,
      createdAt: item.createdAt,
    }));
    res.json({ messages });
  });

  router.post('/api/messages', (req, res) => {
    const body = req.body || {};
    // 蜜罐字段：正常用户看不到，机器人往往会填
    if (body.website) return res.status(202).json({ ok: true, pending: true });

    const name = String(body.name || '').replace(/\s+/g, ' ').trim();
    const message = String(body.message || '').replace(/\r\n?/g, '\n').trim();
    const issues = [];
    if (name.length < 1 || name.length > 20) issues.push('昵称长度需在 1—20 个字符之间');
    if (message.length < 2 || message.length > 300) issues.push('留言长度需在 2—300 个字符之间');
    if (/https?:\/\//i.test(message) && message.length > 120) issues.push('留言中不要包含过多链接');
    if (issues.length) return res.status(400).json({ error: issues.join('；') });

    store.addMessage({
      name,
      message,
      ipHash: require('../store').sha256(req.ip || ''),
    });
    return res.status(201).json({ ok: true, pending: true });
  });

  router.get('/healthz', (req, res) => {
    res.json({ ok: true, uptime: Math.round(process.uptime()), env: config.ENV });
  });

  router.get('/robots.txt', (req, res) => {
    const base = store.content.site.domain
      ? store.content.site.domain.replace(/\/$/, '')
      : `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${base}/sitemap.xml\n`);
  });

  router.get('/sitemap.xml', (req, res) => {
    const base = store.content.site.domain
      ? store.content.site.domain.replace(/\/$/, '')
      : `${req.protocol}://${req.get('host')}`;
    const paths = ['/', '/about', '/portfolio', '/blog', '/resume', '/contact'];
    const posts = publishedPosts(store.content).map((post) => `/blog/${post.slug}`);
    const urls = [...paths, ...posts]
      .map((path) => `  <url><loc>${base}${path}</loc></url>`)
      .join('\n');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  });

  return router;
}

module.exports = { createPublicRouter, formatDate };