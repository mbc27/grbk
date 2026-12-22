'use strict';

const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, keylen: 64 };

function toBase64(buffer) {
  return Buffer.from(buffer).toString('base64');
}

/** 生成 scrypt 哈希，格式：scrypt$N$r$p$salt$hash */
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, SCRYPT_PARAMS.keylen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: 64 * 1024 * 1024,
  });
  return ['scrypt', SCRYPT_PARAMS.N, SCRYPT_PARAMS.r, SCRYPT_PARAMS.p, toBase64(salt), toBase64(derived)].join('$');
}

async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, nRaw, rRaw, pRaw, saltRaw, hashRaw] = parts;
  const N = Number(nRaw);
  const r = Number(rRaw);
  const p = Number(pRaw);
  if (![N, r, p].every((num) => Number.isInteger(num) && num > 0)) return false;
  const salt = Buffer.from(saltRaw, 'base64');
  const expected = Buffer.from(hashRaw, 'base64');
  try {
    const derived = await scrypt(password, salt, expected.length, { N, r, p, maxmem: 64 * 1024 * 1024 });
    return crypto.timingSafeEqual(derived, expected);
  } catch (_) {
    return false;
  }
}

function passwordIssues(password) {
  const issues = [];
  const value = String(password || '');
  if (value.length < 10) issues.push('密码至少 10 位');
  if (value.length > 128) issues.push('密码不能超过 128 位');
  if (!/[a-zA-Z]/.test(value)) issues.push('密码需包含字母');
  if (!/[0-9]/.test(value)) issues.push('密码需包含数字');
  const weak = ['123456789', 'password', 'admin123456', 'qwertyui', '11111111'];
  if (weak.some((item) => value.toLowerCase().includes(item))) issues.push('密码过于常见，请更换');
  return issues;
}

module.exports = { hashPassword, verifyPassword, passwordIssues };