/** 站点交互：导航、项目筛选、留言、复制、滚动状态 */
(function () {
  'use strict';

  function getCsrfToken() {
    var meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') : '';
  }

  var header = document.getElementById('site-header');
  var toggle = document.getElementById('nav-toggle');
  var nav = document.getElementById('nav-links');

  if (header) {
    var onScroll = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (event) {
      if (event.target.tagName === 'A') {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }

  /* 作品集筛选 */
  var filterBar = document.getElementById('project-filter');
  if (filterBar) {
    var cards = Array.prototype.slice.call(document.querySelectorAll('#project-grid .project-card'));
    var empty = document.getElementById('project-empty');

    var applyFilter = function (key) {
      var visible = 0;
      cards.forEach(function (card) {
        var match = key === 'all' || card.getAttribute('data-category') === key;
        card.classList.toggle('is-hidden', !match);
        if (match) visible += 1;
      });
      if (empty) empty.hidden = visible !== 0;
    };

    filterBar.addEventListener('click', function (event) {
      var button = event.target.closest('.filter-btn');
      if (!button) return;
      filterBar.querySelectorAll('.filter-btn').forEach(function (item) {
        item.classList.toggle('is-active', item === button);
      });
      applyFilter(button.getAttribute('data-filter') || 'all');
    });
  }

  /* 复制按钮 */
  document.querySelectorAll('.copy-btn').forEach(function (button) {
    button.addEventListener('click', function () {
      var text = button.getAttribute('data-copy') || '';
      var done = function () {
        var original = button.textContent;
        button.textContent = '已复制';
        button.classList.add('is-copied');
        setTimeout(function () {
          button.textContent = original;
          button.classList.remove('is-copied');
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
      } else {
        fallbackCopy(text, done);
      }
    });
  });

  function fallbackCopy(text, done) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      done();
    } catch (error) {
      /* 忽略 */
    }
    document.body.removeChild(area);
  }

  /* 留言表单 */
  var form = document.getElementById('message-form');
  if (form) {
    var status = document.getElementById('message-status');
    var textarea = document.getElementById('msg-text');
    var counter = document.getElementById('msg-count');
    var submit = document.getElementById('message-submit');

    if (textarea && counter) {
      textarea.addEventListener('input', function () {
        counter.textContent = String(textarea.value.length);
      });
    }

    var showStatus = function (message, type) {
      if (!status) return;
      status.textContent = message;
      status.classList.remove('is-ok', 'is-error');
      if (type) status.classList.add('is-' + type);
    };

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (submit) submit.disabled = true;
      showStatus('正在发送…', null);

      var payload = {
        name: form.elements.name ? form.elements.name.value : '',
        message: form.elements.message ? form.elements.message.value : '',
        website: form.elements.website ? form.elements.website.value : ''
      };

      fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', accept: 'application/json', 'x-csrf-token': getCsrfToken() },
        body: JSON.stringify(payload)
      })
        .then(function (response) {
          return response.json().catch(function () { return {}; }).then(function (data) {
            return { ok: response.ok, status: response.status, data: data };
          });
        })
        .then(function (result) {
          if (result.ok) {
            form.reset();
            if (counter) counter.textContent = '0';
            showStatus('留言已提交，审核通过后会显示在留言墙，谢谢！', 'ok');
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
  }
})();