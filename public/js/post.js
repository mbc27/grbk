/** 文章页交互：点赞（本地去重）与评论提交 */
(function () {
  'use strict';

  var likeBtn = document.getElementById('like-btn');
  var likeCountEl = document.getElementById('like-count');
  var slug = likeBtn ? likeBtn.getAttribute('data-slug') : '';

  var LIKED_KEY = 'pc_liked';
  var VID_KEY = 'pc_vid';

  function readLiked() {
    try { return JSON.parse(localStorage.getItem(LIKED_KEY)) || []; } catch (_) { return []; }
  }
  function writeLiked(list) {
    try { localStorage.setItem(LIKED_KEY, JSON.stringify(list)); } catch (_) { /* 忽略 */ }
  }

  /* 从页面 meta 读取匿名 CSRF 令牌，供写接口双提交校验 */
  function getCsrfToken() {
    var meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') : '';
  }

  /* 浏览器本地访客标识：localStorage 持久，清 cookie 不丢失，用于跨会话固定昵称 */
  function getVisitorId() {
    try {
      var existing = localStorage.getItem(VID_KEY);
      if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
      var vid = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : 'v' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(VID_KEY, vid);
      return vid;
    } catch (_) { return ''; }
  }

  /* 点赞：本地记录已点赞，避免重复提交 */
  if (likeBtn && slug) {
    if (readLiked().indexOf(slug) !== -1) likeBtn.classList.add('is-liked');

    likeBtn.addEventListener('click', function () {
      if (likeBtn.classList.contains('is-liked')) return;
      fetch('/api/posts/' + encodeURIComponent(slug) + '/like', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', accept: 'application/json', 'x-csrf-token': getCsrfToken() },
        body: JSON.stringify({ visitorId: getVisitorId() })
      })
        .then(function (response) {
          return response.json().catch(function () { return {}; })
            .then(function (data) { return { ok: response.ok, data: data }; });
        })
        .then(function (result) {
          if (!result.ok) throw new Error(result.data.error || '点赞失败');
          if (likeCountEl) likeCountEl.textContent = String(result.data.likes);
          likeBtn.classList.add('is-liked');
          var list = readLiked();
          if (list.indexOf(slug) === -1) { list.push(slug); writeLiked(list); }
        })
        .catch(function (error) {
          if (window.alert) window.alert(error.message);
        });
    });
  }

  /* 评论表单 */
  var form = document.getElementById('comment-form');
  if (!form) return;

  var textarea = document.getElementById('comment-text');
  var counter = document.getElementById('comment-count');
  var status = document.getElementById('comment-status');
  var submit = document.getElementById('comment-submit');

  if (textarea && counter) {
    textarea.addEventListener('input', function () {
      counter.textContent = String(textarea.value.length);
    });
  }

  function showStatus(message, type) {
    if (!status) return;
    status.textContent = message;
    status.classList.remove('is-ok', 'is-error');
    if (type) status.classList.add('is-' + type);
  }

  function appendComment(comment) {
    var list = document.getElementById('comment-list');
    if (!list || !comment) return;
    var empty = list.querySelector('.empty-state');
    if (empty) empty.remove();

    var article = document.createElement('article');
    article.className = 'comment-card';
    var avatar = document.createElement('span');
    avatar.className = 'comment-avatar';
    avatar.textContent = (comment.name || '').slice(0, 1);
    var body = document.createElement('div');
    var head = document.createElement('header');
    var strong = document.createElement('strong');
    strong.textContent = comment.name;
    head.appendChild(strong);
    if (comment.maskedIp) {
      var ip = document.createElement('span');
      ip.className = 'comment-ip';
      ip.textContent = comment.maskedIp;
      head.appendChild(ip);
    }
    var time = document.createElement('time');
    time.dateTime = comment.createdAt;
    time.textContent = new Date(comment.createdAt).toLocaleDateString('zh-CN');
    head.appendChild(strong);
    head.appendChild(time);
    var p = document.createElement('p');
    p.textContent = comment.message;
    body.appendChild(head);
    body.appendChild(p);
    article.appendChild(avatar);
    article.appendChild(body);
    list.insertBefore(article, list.firstChild);

    var total = document.getElementById('comment-total');
    if (total) total.textContent = String(list.querySelectorAll('.comment-card').length);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (submit) submit.disabled = true;
    showStatus('正在发送…', null);

    var payload = {
      message: form.elements.message ? form.elements.message.value : '',
      website: form.elements.website ? form.elements.website.value : '',
      visitorId: getVisitorId()
    };

    fetch('/api/posts/' + encodeURIComponent(slug) + '/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', accept: 'application/json', 'x-csrf-token': getCsrfToken() },
      body: JSON.stringify(payload)
    })
      .then(function (response) {
        return response.json().catch(function () { return {}; })
          .then(function (data) { return { ok: response.ok, data: data }; });
      })
      .then(function (result) {
        if (result.ok) {
          form.reset();
          if (counter) counter.textContent = '0';
          if (result.data.comment) appendComment(result.data.comment);
          showStatus('评论已发布，谢谢分享！', 'ok');
        } else {
          showStatus(result.data.error || '发送失败，请稍后再试', 'error');
        }
      })
      .catch(function () {
        showStatus('网络异常，请稍后再试', 'error');
      })
      .finally(function () {
        if (submit) submit.disabled = false;
      });
  });
})();
