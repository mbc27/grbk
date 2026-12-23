'use strict';

/**
 * 内容校验与归一化：后台提交的所有数据都必须经过这里，
 * 不信任任何客户端输入。校验失败抛出 ValidationError（400）。
 */

class ValidationError extends Error {
  constructor(details) {
    super('内容校验未通过');
    this.name = 'ValidationError';
    this.statusCode = 400;
    this.details = details;
  }
}

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIMEZONE_RE = /^[A-Za-z_]+\/[A-Za-z_+-]+$/;
const PROJECT_CATEGORIES = ['dev', 'ops', 'data', 'other'];

function text(value, field, { max = 200, min = 0, multiline = false, required = false, errors }) {
  if (value == null) value = '';
  if (typeof value !== 'string') {
    errors.push(`${field} 必须是字符串`);
    return '';
  }
  let output = value.replace(CONTROL_CHARS, '').replace(/\r\n?/g, '\n');
  output = multiline ? output.trim() : output.replace(/\s+/g, ' ').trim();
  if (required && !output) {
    errors.push(`${field} 不能为空`);
    return '';
  }
  if (output.length < min) errors.push(`${field} 至少需要 ${min} 个字符`);
  if (output.length > max) {
    errors.push(`${field} 不能超过 ${max} 个字符`);
    output = output.slice(0, max);
  }
  return output;
}

function int(value, field, { min = 0, max = 100, fallback = 0, errors }) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    errors.push(`${field} 必须是数字`);
    return fallback;
  }
  const rounded = Math.round(num);
  if (rounded < min || rounded > max) {
    errors.push(`${field} 需要在 ${min} 到 ${max} 之间`);
    return Math.min(Math.max(rounded, min), max);
  }
  return rounded;
}

function bool(value) {
  return value === true || value === 'true' || value === 1 || value === '1';
}

function email(value, field, { errors, required = false }) {
  const output = text(value, field, { max: 120, errors });
  if (!output) {
    if (required) errors.push(`${field} 不能为空`);
    return '';
  }
  if (!EMAIL_RE.test(output)) errors.push(`${field} 不是合法的邮箱地址`);
  return output;
}

function phone(value, field, { errors }) {
  const output = text(value, field, { max: 32, errors });
  if (output && !/^[0-9+\-()\s]{5,32}$/.test(output)) {
    errors.push(`${field} 只能包含数字、空格和 + - ( )`);
  }
  return output;
}

function url(value, field, { errors, required = false, allowMailto = false }) {
  const output = text(value, field, { max: 300, errors });
  if (!output) {
    if (required) errors.push(`${field} 不能为空`);
    return '';
  }
  const pattern = allowMailto ? /^(https?:\/\/|mailto:|\/)/i : /^(https?:\/\/|\/)/i;
  if (!pattern.test(output) || output.startsWith('//') || /[\s"<>]/.test(output)) {
    errors.push(`${field} 必须是 http(s) 链接或以 / 开头的站内路径`);
    return '';
  }
  return output;
}

function list(value, field, { maxItems = 20, itemMax = 100, errors }) {
  if (!Array.isArray(value)) {
    errors.push(`${field} 必须是数组`);
    return [];
  }
  if (value.length > maxItems) {
    errors.push(`${field} 最多 ${maxItems} 项`);
  }
  return value.slice(0, maxItems).map((item, index) =>
    text(item, `${field}[${index}]`, { max: itemMax, errors, required: true })
  ).filter(Boolean);
}

function objectList(value, field, maxItems, mapper, errors) {
  if (!Array.isArray(value)) {
    errors.push(`${field} 必须是数组`);
    return [];
  }
  if (value.length > maxItems) errors.push(`${field} 最多 ${maxItems} 项`);
  return value.slice(0, maxItems).map((item, index) => {
    if (!item || typeof item !== 'object') {
      errors.push(`${field}[${index}] 格式不正确`);
      return null;
    }
    return mapper(item, `${field}[${index}]`);
  }).filter(Boolean);
}

function slugify(title) {
  const base = String(title || '')
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || `post-${Date.now().toString(36)}`;
}

function validateContent(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') {
    throw new ValidationError(['内容格式不正确']);
  }

  const site = raw.site || {};
  const profile = raw.profile || {};
  const hero = raw.hero || {};
  const skills = raw.skills || {};
  const contact = raw.contact || {};
  const weather = raw.weather || {};

  const normalized = {
    site: {
      name: text(site.name, 'site.name', { max: 40, errors, required: true }),
      title: text(site.title, 'site.title', { max: 90, errors, required: true }),
      description: text(site.description, 'site.description', { max: 220, multiline: true, errors }),
      keywords: text(site.keywords, 'site.keywords', { max: 220, errors }),
      domain: text(site.domain, 'site.domain', { max: 120, errors }),
      footerNote: text(site.footerNote, 'site.footerNote', { max: 140, errors }),
      icp: text(site.icp, 'site.icp', { max: 80, errors }),
    },
    profile: {
      name: text(profile.name, 'profile.name', { max: 40, errors, required: true }),
      englishName: text(profile.englishName, 'profile.englishName', { max: 60, errors }),
      role: text(profile.role, 'profile.role', { max: 60, errors, required: true }),
      tagline: text(profile.tagline, 'profile.tagline', { max: 120, errors }),
      summary: list(profile.summary, 'profile.summary', { maxItems: 5, itemMax: 600, errors }),
      location: text(profile.location, 'profile.location', { max: 60, errors }),
      email: email(profile.email, 'profile.email', { errors }),
      phone: phone(profile.phone, 'profile.phone', { errors }),
      wechatId: text(profile.wechatId, 'profile.wechatId', { max: 40, errors }),
      github: url(profile.github, 'profile.github', { errors }),
      avatarUrl: url(profile.avatarUrl, 'profile.avatarUrl', { errors }),
      resumeUrl: url(profile.resumeUrl, 'profile.resumeUrl', { errors }),
      availability: text(profile.availability, 'profile.availability', { max: 140, errors }),
    },
    hero: {
      greeting: text(hero.greeting, 'hero.greeting', { max: 24, errors }),
      headline: text(hero.headline, 'hero.headline', { max: 40, errors, required: true }),
      subheadline: text(hero.subheadline, 'hero.subheadline', { max: 90, errors }),
      description: text(hero.description, 'hero.description', { max: 320, multiline: true, errors }),
      primaryCta: {
        label: text(hero.primaryCta && hero.primaryCta.label, 'hero.primaryCta.label', { max: 24, errors }),
        href: url(hero.primaryCta && hero.primaryCta.href, 'hero.primaryCta.href', { errors }),
      },
      secondaryCta: {
        label: text(hero.secondaryCta && hero.secondaryCta.label, 'hero.secondaryCta.label', { max: 24, errors }),
        href: url(hero.secondaryCta && hero.secondaryCta.href, 'hero.secondaryCta.href', { errors }),
      },
      stats: objectList(hero.stats, 'hero.stats', 4, (item, field) => ({
        value: text(item.value, `${field}.value`, { max: 16, errors }),
        label: text(item.label, `${field}.label`, { max: 40, errors }),
      }), errors),
    },
    skills: {
      cloud: list(skills.cloud, 'skills.cloud', { maxItems: 24, itemMax: 40, errors }),
      groups: objectList(skills.groups, 'skills.groups', 10, (item, field) => ({
        title: text(item.title, `${field}.title`, { max: 40, errors, required: true }),
        items: list(item.items, `${field}.items`, { maxItems: 12, itemMax: 60, errors }),
      }), errors),
    },
    experiences: objectList(raw.experiences, 'experiences', 12, (item, field) => ({
      period: text(item.period, `${field}.period`, { max: 40, errors }),
      role: text(item.role, `${field}.role`, { max: 80, errors, required: true }),
      company: text(item.company, `${field}.company`, { max: 100, errors }),
      type: text(item.type, `${field}.type`, { max: 20, errors }),
      highlights: list(item.highlights, `${field}.highlights`, { maxItems: 10, itemMax: 400, errors }),
    }), errors),
    practice: objectList(raw.practice, 'practice', 8, (item, field) => ({
      period: text(item.period, `${field}.period`, { max: 40, errors }),
      role: text(item.role, `${field}.role`, { max: 80, errors, required: true }),
      company: text(item.company, `${field}.company`, { max: 100, errors }),
      highlights: list(item.highlights, `${field}.highlights`, { maxItems: 10, itemMax: 400, errors }),
    }), errors),
    education: objectList(raw.education, 'education', 8, (item, field) => ({
      degree: text(item.degree, `${field}.degree`, { max: 80, errors, required: true }),
      school: text(item.school, `${field}.school`, { max: 100, errors }),
      period: text(item.period, `${field}.period`, { max: 40, errors }),
      highlights: list(item.highlights, `${field}.highlights`, { maxItems: 8, itemMax: 300, errors }),
    }), errors),
    projects: objectList(raw.projects, 'projects', 30, (item, field) => {
      const category = PROJECT_CATEGORIES.includes(item.category) ? item.category : 'other';
      return {
        title: text(item.title, `${field}.title`, { max: 90, errors, required: true }),
        category,
        summary: text(item.summary, `${field}.summary`, { max: 500, multiline: true, errors }),
        tags: list(item.tags, `${field}.tags`, { maxItems: 8, itemMax: 30, errors }),
        cover: url(item.cover, `${field}.cover`, { errors }),
        demoUrl: url(item.demoUrl, `${field}.demoUrl`, { errors }),
        codeUrl: url(item.codeUrl, `${field}.codeUrl`, { errors }),
        featured: bool(item.featured),
      };
    }, errors),
    posts: [],
    contact: {
      intro: text(contact.intro, 'contact.intro', { max: 500, multiline: true, errors }),
      email: email(contact.email, 'contact.email', { errors }),
      phone: phone(contact.phone, 'contact.phone', { errors }),
      location: text(contact.location, 'contact.location', { max: 60, errors }),
      github: url(contact.github, 'contact.github', { errors }),
      wechatOfficial: text(contact.wechatOfficial, 'contact.wechatOfficial', { max: 120, errors }),
      wechatQr: url(contact.wechatQr, 'contact.wechatQr', { errors }),
      note: text(contact.note, 'contact.note', { max: 240, errors }),
    },
    weather: {
      city: text(weather.city, 'weather.city', { max: 40, errors }),
      latitude: Number.isFinite(Number(weather.latitude)) && Math.abs(Number(weather.latitude)) <= 90
        ? Number(Number(weather.latitude).toFixed(4))
        : (errors.push('weather.latitude 必须在 -90 到 90 之间'), 38.984),
      longitude: Number.isFinite(Number(weather.longitude)) && Math.abs(Number(weather.longitude)) <= 180
        ? Number(Number(weather.longitude).toFixed(4))
        : (errors.push('weather.longitude 必须在 -180 到 180 之间'), 106.384),
      timezone: TIMEZONE_RE.test(String(weather.timezone || '')) ? String(weather.timezone) : 'Asia/Shanghai',
    },
  };

  // 文章：slug 唯一化，日期与分类做兜底
  const usedSlugs = new Set();
  const posts = Array.isArray(raw.posts) ? raw.posts.slice(0, 60) : [];
  if (!Array.isArray(raw.posts)) errors.push('posts 必须是数组');
  normalized.posts = posts.map((item, index) => {
    const field = `posts[${index}]`;
    if (!item || typeof item !== 'object') {
      errors.push(`${field} 格式不正确`);
      return null;
    }
    const title = text(item.title, `${field}.title`, { max: 120, errors, required: true });
    let slug = String(item.slug || '').trim().toLowerCase();
    if (!SLUG_RE.test(slug) || slug.length > 80) slug = slugify(title);
    let unique = slug;
    let counter = 2;
    while (usedSlugs.has(unique)) {
      unique = `${slug}-${counter}`;
      counter += 1;
    }
    usedSlugs.add(unique);

    let date = String(item.date || '').trim();
    if (!DATE_RE.test(date)) {
      const parsed = new Date(date);
      date = Number.isNaN(parsed.getTime())
        ? new Date().toISOString().slice(0, 10)
        : parsed.toISOString().slice(0, 10);
    }

    return {
      slug: unique,
      title,
      date,
      category: text(item.category, `${field}.category`, { max: 30, errors }) || '随笔',
      readTime: int(item.readTime, `${field}.readTime`, { min: 1, max: 120, fallback: 5, errors }),
      excerpt: text(item.excerpt, `${field}.excerpt`, { max: 300, multiline: true, errors }),
      body: text(item.body, `${field}.body`, { max: 60000, multiline: true, errors }),
      published: item.published === undefined ? true : bool(item.published),
    };
  }).filter(Boolean);

  if (errors.length) throw new ValidationError(errors);

  return normalized;
}

module.exports = { validateContent, ValidationError, slugify, PROJECT_CATEGORIES };