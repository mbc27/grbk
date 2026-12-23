'use strict';

/**
 * 轻量敏感词过滤：服务端兜底，拦截辱骂、色情、赌博毒品、违法引流等违规内容。
 * 具体词条维护在同目录的 profanity-words.json（可自行追加），引擎负责归一化与匹配。
 * 匹配前先做归一化：全角转半角、大小写统一、去除空格与常见分隔符号，
 * 以识别插入空格、符号拆分的变体。
 */

const fs = require('fs');
const path = require('path');

const WORDS_FILE = path.join(__dirname, 'profanity-words.json');

// 兜底内置词表：只保留中性、可公开描述的违规类别词；辱骂类词条由词表文件维护
const FALLBACK_WORDS = [
  '赌场', '赌博', '博彩', '下注', '外围彩',
  '毒品', '海洛因', '冰毒', '大麻', '摇头丸', '吸毒',
  '枪支', '军火', '子弹',
  '黄片', '色情', '裸体', '裸聊', '约炮', '一夜情', '卖淫', '嫖娼', '毛片', '包养',
  '办证', '假发票', '走私', '刷单', '刷信誉', '套现', '外挂', '代刷', '翻墙软件', '黑客攻击', '私家侦探', '追债',
];

function loadWords() {
  try {
    const raw = JSON.parse(fs.readFileSync(WORDS_FILE, 'utf8'));
    const list = Array.isArray(raw.words) ? raw.words : [];
    const cleaned = list.map((w) => String(w || '').trim()).filter(Boolean);
    return cleaned.length ? cleaned : FALLBACK_WORDS;
  } catch (_) {
    return FALLBACK_WORDS;
  }
}

const BLOCKED = loadWords();

/** 归一化：全角转半角、小写、去掉空格与常见分隔符号 */
function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[！-～]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[\s·.,*_\-—~!@#$%^&+=|\/\\()\[\]{}"'`;:？?！!，。、…]/g, '')
    .trim();
}

/** 返回命中的敏感词条目（原始写法），未命中返回 null */
function matchProfanity(text) {
  const normalized = normalize(text);
  if (!normalized) return null;
  for (const word of BLOCKED) {
    const w = normalize(word);
    if (w && normalized.includes(w)) return word;
  }
  return null;
}

function containsProfanity(text) {
  return matchProfanity(text) !== null;
}

module.exports = { normalize, matchProfanity, containsProfanity, BLOCKED };
