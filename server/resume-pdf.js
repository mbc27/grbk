'use strict';

/**
 * 简历 PDF 生成：用本机 Chrome / Chromium 的无头模式把 /resume 页面打印成 PDF。
 * 不引入 puppeteer 等重型依赖；找不到浏览器时由调用方退化为「浏览器打印」方案。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const CACHE_TTL_MS = 60 * 1000; // 同一份内容 1 分钟内复用，避免反复拉起浏览器
const RENDER_TIMEOUT_MS = 45 * 1000;
const TMP_DIR = path.join(os.tmpdir(), 'portfolio-resume-pdf');

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
].filter(Boolean);

let resolvedChrome;
let resolvedOnce = false;

function findChrome() {
  if (resolvedOnce) return resolvedChrome;
  resolvedOnce = true;
  for (const candidate of CANDIDATES) {
    try {
      if (fs.existsSync(candidate)) {
        resolvedChrome = candidate;
        break;
      }
    } catch (_) {
      /* 忽略无权访问的路径 */
    }
  }
  if (resolvedChrome) console.log(`[resume] 使用浏览器生成 PDF：${resolvedChrome}`);
  else console.warn('[resume] 未找到 Chrome/Chromium，简历下载将退化为浏览器打印');
  return resolvedChrome;
}

function ensureTmpDir() {
  if (!fs.existsSync(TMP_DIR)) {
    fs.mkdirSync(TMP_DIR, { recursive: true, mode: 0o700 });
  }
  return TMP_DIR;
}

function cleanupTmpDir() {
  const dir = ensureTmpDir();
  const deadline = Date.now() - 10 * 60 * 1000;
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    try {
      const stat = fs.statSync(file);
      if (stat.mtimeMs < deadline) fs.unlinkSync(file);
    } catch (_) {
      /* 文件可能已被删除，忽略 */
    }
  }
}

let cache = null; // { key, file, at }
let inflight = null; // { key, promise }

function spawnChrome(chrome, pageUrl, outputFile) {
  return new Promise((resolve, reject) => {
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--hide-scrollbars',
      '--no-pdf-header-footer',
      '--virtual-time-budget=4000',
      `--print-to-pdf=${outputFile}`,
      pageUrl,
    ];

    let settled = false;
    const child = spawn(chrome, args, { stdio: 'ignore', windowsHide: true });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch (_) {
        /* 进程可能已退出 */
      }
      reject(new Error('生成简历 PDF 超时'));
    }, RENDER_TIMEOUT_MS);

    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        const stat = fs.statSync(outputFile);
        if (stat.size > 5000) return resolve(outputFile);
        return reject(new Error(`PDF 文件异常（${stat.size} 字节，退出码 ${code}）`));
      } catch (_) {
        return reject(new Error(`未生成 PDF（退出码 ${code}）`));
      }
    });
  });
}

async function renderResumePdf({ pageUrl, cacheKey }) {
  const chrome = findChrome();
  if (!chrome) {
    const error = new Error('服务器未安装 Chrome/Chromium');
    error.code = 'NO_CHROME';
    throw error;
  }

  const now = Date.now();
  if (cache && cache.key === cacheKey && now - cache.at < CACHE_TTL_MS && fs.existsSync(cache.file)) {
    return cache.file;
  }
  if (inflight && inflight.key === cacheKey) return inflight.promise;

  const promise = (async () => {
    const dir = ensureTmpDir();
    cleanupTmpDir();
    const outputFile = path.join(dir, `resume-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`);
    await spawnChrome(chrome, pageUrl, outputFile);
    cache = { key: cacheKey, file: outputFile, at: Date.now() };
    return outputFile;
  })().finally(() => {
    inflight = null;
  });

  inflight = { key: cacheKey, promise };
  return promise;
}

module.exports = { findChrome, renderResumePdf };