/** 文章页交互：点赞（本地去重）与评论提交 */
(function () {
  'use strict';

  var likeBtn = document.getElementById('like-btn');
  var likeCountEl = document.getElementById('like-count');
  var slug = likeBtn ? likeBtn.getAttribute('data-slug') : '';

  var LIKED_KEY = 'pc_liked';

  function readLiked() {
    try { return JSON.parse(localStorage.getItem(LIKED_KEY)) || []; } catch (_) { return []; }
  }
  function writeLiked(list) {
    try { localStorage.setItem(LIKED_KEY, JSON.stringify(list)); } catch (_) { /* 忽略 */ }
  }

  /* 点赞：本地记录已点赞，避免重复提交 */
  if (likeBtn && slug) {
    if (readLiked().indexOf(slug) !== -1) likeBtn.classList.add('is-liked');

    likeBtn.addEventListener('click', function () {
      if (likeBtn.classList.contains('is-liked')) return;
      fetch('/api/posts/' + encodeURIComponent(slug) + '/like', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', accept: 'application/json' }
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

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (submit) submit.disabled = true;
    showStatus('正在发送…', null);

    var payload = {
      name: form.elements.name ? form.elements.name.value : '',
      message: form.elements.message ? form.elements.message.value : '',
      website: form.elements.website ? form.elements.website.value : ''
    };

    fetch('/api/posts/' + encodeURIComponent(slug) + '/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', accept: 'application/json' },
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
          showStatus('评论已提交，审核通过后会展示在评论区，谢谢！', 'ok');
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
