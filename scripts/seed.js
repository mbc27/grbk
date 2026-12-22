#!/usr/bin/env node
'use strict';

/**
 * 重置内容数据：删除 data/store.json，下次启动时自动写入种子内容。
 * 注意：会丢弃后台里改过的所有内容与留言，请先备份（后台「数据备份」）。
 */

const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'data', 'store.json');

if (fs.existsSync(file)) {
  fs.rmSync(file, { force: true });
  console.log('已删除 data/store.json，执行 npm start 后将重新生成种子内容。');
} else {
  console.log('data/store.json 不存在，启动时会自动生成种子内容。');
}