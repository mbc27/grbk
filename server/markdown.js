'use strict';

/**
 * 极简 Markdown 渲染器：先整体转义 HTML，再做受控替换，
 * 因此后台录入的内容不会引入 XSS。支持标题、段落、有序/无序列表、
 * 引用、代码块、行内代码、加粗、斜体、安全链接与分隔线。
 */

const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(input) {
  return String(input == null ? '' : input).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
}

function isSafeHref(href) {
  if (!href) return false;
  if (/^(https?:\/\/|mailto:)/i.test(href)) return true;
  if (href.startsWith('/') && !href.startsWith('//')) return true;
  return false;
}

function renderInline(text) {
  let out = text;
  // 行内代码优先，避免其中的星号被当作强调
  const codes = [];
  out = out.replace(/`([^`\n]+)`/g, (_m, code) => {
    codes.push(`<code>${code}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  out = out.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
    const decoded = href.replace(/&amp;/g, '&');
    if (!isSafeHref(decoded)) return label;
    return `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  out = out.replace(/\u0000(\d+)\u0000/g, (_m, index) => codes[Number(index)]);
  return out;
}

function renderMarkdown(markdown) {
  if (!markdown) return '';
  const source = escapeHtml(String(markdown).replace(/\r\n?/g, '\n'));
  const lines = source.split('\n');
  const html = [];
  let paragraph = [];
  let listType = null;
  let listItems = [];
  let inCode = false;
  let codeLines = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${renderInline(paragraph.join(' '))}</p>`);
      paragraph = [];
    }
  };
  const flushList = () => {
    if (listType && listItems.length) {
      html.push(`<${listType}>${listItems.map((item) => `<li>${renderInline(item)}</li>`).join('')}</${listType}>`);
    }
    listType = null;
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    if (/^```/.test(line.trim())) {
      if (inCode) {
        html.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
        codeLines = [];
        inCode = false;
      } else {
        flushParagraph();
        flushList();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length + 1; // 页面已有 h1，正文从 h2 起
      const safeLevel = Math.min(level, 5);
      html.push(`<h${safeLevel}>${renderInline(heading[2].trim())}</h${safeLevel}>`);
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      flushParagraph();
      flushList();
      html.push('<hr>');
      continue;
    }

    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      flushList();
      html.push(`<blockquote>${renderInline(quote[1])}</blockquote>`);
      continue;
    }

    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
      }
      listItems.push(ordered[1]);
      continue;
    }

    const unordered = line.match(/^\s*[-*+]\s+(.*)$/);
    if (unordered) {
      flushParagraph();
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
      }
      listItems.push(unordered[1]);
      continue;
    }

    paragraph.push(line.trim());
  }

  if (inCode && codeLines.length) {
    html.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
  }
  flushParagraph();
  flushList();
  return html.join('\n');
}

function plainText(markdown, maxLength = 160) {
  const text = String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`\-]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

module.exports = { escapeHtml, renderMarkdown, plainText, isSafeHref };