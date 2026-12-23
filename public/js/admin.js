/** 内容管理后台：按 schema 渲染表单，集中保存整份内容 JSON */
(function () {
  'use strict';

  var csrfMeta = document.querySelector('meta[name="csrf-token"]');
  var csrf = csrfMeta ? csrfMeta.getAttribute('content') : '';
  var state = { content: null, messages: [], comments: [], meta: null, stats: null, active: 'profile', dirty: false };
  var idSeq = 0;

  var navEl = document.getElementById('admin-nav');
  var panelsEl = document.getElementById('admin-panels');
  var errorEl = document.getElementById('admin-error');
  var statusEl = document.getElementById('save-status');
  var savebarEl = document.getElementById('savebar-status');
  var titleEl = document.getElementById('panel-title');
  var toastEl = document.getElementById('toast');

  var CATEGORY_OPTIONS = [
    { value: 'dev', label: '软件开发' },
    { value: 'ops', label: '系统运维' },
    { value: 'data', label: '数据处理' },
    { value: 'other', label: '其他' }
  ];

  var CITY_GROUPS = [
    {
      label: '宁夏回族自治区',
      options: ['银川市', '石嘴山市', '吴忠市', '中卫市', '固原市']
    },
    {
      label: '北京市',
      options: ['北京市']
    },
    {
      label: '上海市',
      options: ['上海市']
    },
    {
      label: '天津市',
      options: ['天津市']
    },
    {
      label: '重庆市',
      options: ['重庆市']
    },
    {
      label: '广东省',
      options: ['广州市', '深圳市', '珠海市', '佛山市', '东莞市', '中山市', '汕头市', '惠州市']
    },
    {
      label: '浙江省',
      options: ['杭州市', '宁波市', '温州市', '嘉兴市', '湖州市', '绍兴市', '金华市', '台州市', '舟山市', '衢州市', '丽水市']
    },
    {
      label: '江苏省',
      options: ['南京市', '苏州市', '无锡市', '徐州市', '扬州市', '南通市', '常州市', '盐城市', '泰州市', '镇江市', '淮安市', '连云港市', '宿迁市']
    },
    {
      label: '四川省',
      options: ['成都市', '绵阳市', '德阳市', '宜宾市', '南充市']
    },
    {
      label: '陕西省',
      options: ['西安市', '宝鸡市', '咸阳市']
    },
    {
      label: '湖北省',
      options: ['武汉市', '宜昌市', '襄阳市', '黄石市']
    },
    {
      label: '湖南省',
      options: ['长沙市', '岳阳市', '株洲市', '湘潭市']
    },
    {
      label: '河南省',
      options: ['郑州市', '洛阳市', '开封市', '新乡市']
    },
    {
      label: '安徽省',
      options: ['合肥市', '芜湖市', '蚌埠市', '安庆市', '马鞍山市']
    },
    {
      label: '福建省',
      options: ['福州市', '厦门市', '泉州市', '漳州市']
    },
    {
      label: '云南省',
      options: ['昆明市', '大理市']
    },
    {
      label: '广西壮族自治区',
      options: ['南宁市', '柳州市', '桂林市']
    },
    {
      label: '贵州省',
      options: ['贵阳市', '遵义市']
    },
    {
      label: '甘肃省',
      options: ['兰州市', '天水市']
    },
    {
      label: '新疆维吾尔自治区',
      options: ['乌鲁木齐市', '喀什市']
    },
    {
      label: '内蒙古自治区',
      options: ['呼和浩特市', '包头市', '鄂尔多斯市']
    },
    {
      label: '青海省',
      options: ['西宁市']
    },
    {
      label: '西藏自治区',
      options: ['拉萨市']
    },
    {
      label: '辽宁省',
      options: ['沈阳市', '大连市', '鞍山市']
    },
    {
      label: '吉林省',
      options: ['长春市', '吉林市']
    },
    {
      label: '黑龙江省',
      options: ['哈尔滨市', '齐齐哈尔市']
    },
    {
      label: '河北省',
      options: ['石家庄市', '唐山市', '保定市']
    },
    {
      label: '山西省',
      options: ['太原市', '大同市']
    },
    {
      label: '山东省',
      options: ['济南市', '青岛市', '烟台市', '潍坊市']
    },
    {
      label: '江西省',
      options: ['南昌市', '赣州市', '九江市']
    },
    {
      label: '海南省',
      options: ['海口市', '三亚市']
    }
  ].map(function (group) {
    return {
      label: group.label,
      options: group.options.map(function (city) { return { value: city, label: city }; })
    };
  });

  var PANELS = [
    {
      id: 'posts',
      title: '博客文章',
      sections: [
        {
          title: '文章列表',
          hint: '正文支持 Markdown：## 标题、- 列表、**加粗**。日期格式 YYYY-MM-DD，链接名留空会自动生成。',
          fields: [
            {
              key: 'posts',
              label: '',
              type: 'repeat',
              itemTitle: '文章',
              max: 60,
              newItem: function () {
                return {
                  slug: '',
                  title: '',
                  date: new Date().toISOString().slice(0, 10),
                  category: '系统运维',
                  readTime: 5,
                  excerpt: '',
                  body: '',
                  published: false
                };
              },
              fields: [
                { key: 'title', label: '标题', type: 'text', max: 120 },
                { key: 'slug', label: '链接名（英文小写）', type: 'text', max: 80 },
                { key: 'date', label: '日期', type: 'date' },
                { key: 'category', label: '分类', type: 'text', max: 30 },
                { key: 'readTime', label: '阅读时长（分钟）', type: 'number', min: 1, max: 120 },
                { key: 'excerpt', label: '摘要', type: 'textarea', rows: 2, max: 300 },
                { key: 'body', label: '正文（Markdown）', type: 'textarea', rows: 12, max: 60000 },
                { key: 'published', label: '已发布', type: 'checkbox' }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'projects',
      title: '项目作品',
      sections: [
        {
          title: '项目列表',
          hint: '留空封面时，会自动使用带分类色的字母封面。',
          fields: [
            {
              key: 'projects',
              label: '',
              type: 'repeat',
              itemTitle: '项目',
              max: 30,
              newItem: function () {
                return { title: '', category: 'dev', summary: '', tags: [], cover: '', demoUrl: '', codeUrl: '', featured: false };
              },
              fields: [
                { key: 'title', label: '项目名称', type: 'text', max: 90 },
                { key: 'category', label: '分类', type: 'select', options: CATEGORY_OPTIONS },
                { key: 'summary', label: '项目简介', type: 'textarea', rows: 3, max: 500 },
                { key: 'tags', label: '技术标签（每行一个）', type: 'lines', rows: 3 },
                { key: 'cover', label: '封面图片地址（可留空）', type: 'url' },
                { key: 'demoUrl', label: '在线预览链接', type: 'url' },
                { key: 'codeUrl', label: '源码链接', type: 'url' },
                { key: 'featured', label: '在首页精选展示', type: 'checkbox' }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'profile',
      title: '个人资料',
      sections: [
        {
          title: '基本资料',
          fields: [
            { key: 'profile.name', label: '姓名', type: 'text', max: 40 },
            { key: 'profile.englishName', label: '英文名 / 拼音', type: 'text', max: 60 },
            { key: 'profile.role', label: '职位', type: 'text', max: 60 },
            { key: 'profile.tagline', label: '一句话标签', type: 'text', max: 120 },
            { key: 'profile.summary', label: '个人简介（每行一段）', type: 'lines', rows: 7 },
            { key: 'profile.location', label: '所在地', type: 'text', max: 60 },
            { key: 'profile.email', label: '邮箱', type: 'email', max: 120 },
            { key: 'profile.github', label: 'GitHub 链接', type: 'url' },
            { key: 'profile.avatarUrl', label: '头像图片地址（留空则显示姓名首字）', type: 'url' },
            { key: 'profile.availability', label: '求职状态文案', type: 'text', max: 140 }
          ]
        },
        {
          title: '首页技能标签',
          fields: [{ key: 'skills.cloud', label: '标签（每行一个）', type: 'lines', rows: 7 }]
        },
        {
          title: '技能分组',
          hint: '关于页按分组展示，最多 10 组。',
          fields: [
            {
              key: 'skills.groups',
              label: '',
              type: 'repeat',
              itemTitle: '技能组',
              max: 10,
              newItem: function () { return { title: '', items: [] }; },
              fields: [
                { key: 'title', label: '分组名称', type: 'text', max: 40 },
                { key: 'items', label: '技能（每行一个）', type: 'lines', rows: 4 }
              ]
            }
          ]
        },
        {
          title: '工作 / 实习经历',
          hint: '按时间倒序排列，最多 12 条。',
          fields: [
            {
              key: 'experiences',
              label: '',
              type: 'repeat',
              itemTitle: '经历',
              max: 12,
              newItem: function () { return { period: '', role: '', company: '', type: '', highlights: [] }; },
              fields: [
                { key: 'period', label: '时间（如 2024.10 — 2025.02）', type: 'text', max: 40 },
                { key: 'role', label: '职位', type: 'text', max: 80 },
                { key: 'company', label: '公司', type: 'text', max: 100 },
                { key: 'type', label: '类型（全职 / 实习）', type: 'text', max: 20 },
                { key: 'highlights', label: '工作内容（每行一条）', type: 'lines', rows: 5 }
              ]
            }
          ]
        },
        {
          title: '社会实践',
          fields: [
            {
              key: 'practice',
              label: '',
              type: 'repeat',
              itemTitle: '实践',
              max: 8,
              newItem: function () { return { period: '', role: '', company: '', highlights: [] }; },
              fields: [
                { key: 'period', label: '时间', type: 'text', max: 40 },
                { key: 'role', label: '角色', type: 'text', max: 80 },
                { key: 'company', label: '单位', type: 'text', max: 100 },
                { key: 'highlights', label: '内容（每行一条）', type: 'lines', rows: 4 }
              ]
            }
          ]
        },
        {
          title: '学历',
          fields: [
            {
              key: 'education',
              label: '',
              type: 'repeat',
              itemTitle: '学历',
              max: 8,
              newItem: function () { return { degree: '', school: '', period: '', highlights: [] }; },
              fields: [
                { key: 'degree', label: '学历与专业', type: 'text', max: 80 },
                { key: 'school', label: '学校', type: 'text', max: 100 },
                { key: 'period', label: '时间', type: 'text', max: 40 },
                { key: 'highlights', label: '亮点（每行一条）', type: 'lines', rows: 4 }
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'contact',
      title: '联系与推广',
      sections: [
        {
          title: '联系页信息',
          fields: [
            { key: 'contact.intro', label: '开场介绍', type: 'textarea', rows: 3, max: 500 },
            { key: 'contact.email', label: '邮箱（中转邮箱）', type: 'email', max: 120 },
            { key: 'contact.location', label: '所在地', type: 'text', max: 60 },
            { key: 'contact.github', label: 'GitHub', type: 'url' },
            { key: 'contact.wechatOfficial', label: '公众号名称或链接（留空不展示）', type: 'text', max: 120 },
            { key: 'contact.wechatQr', label: '小程序 / 微信二维码图片地址', type: 'url' },
            { key: 'contact.note', label: '留言提示', type: 'text', max: 240 }
          ]
        }
      ]
    },
    {
      id: 'site',
      title: '站点配置',
      sections: [
        {
          title: '首屏文案',
          fields: [
            { key: 'hero.greeting', label: '问候语', type: 'text', max: 24 },
            { key: 'hero.headline', label: '主标题（姓名）', type: 'text', max: 40 },
            { key: 'hero.subheadline', label: '副标题', type: 'text', max: 90 },
            { key: 'hero.description', label: '描述', type: 'textarea', rows: 3, max: 320 }
          ]
        },
        {
          title: '站点与 SEO',
          fields: [
            { key: 'site.name', label: '站点名称', type: 'text', max: 40 },
            { key: 'site.title', label: '首页标题', type: 'text', max: 90 },
            { key: 'site.description', label: '站点描述', type: 'textarea', rows: 2, max: 220 },
            { key: 'site.keywords', label: '关键词（逗号分隔）', type: 'text', max: 220 },
            { key: 'site.domain', label: '站点域名（含 https://，用于 sitemap）', type: 'url' },
            { key: 'site.footerNote', label: '页脚签名', type: 'text', max: 140 },
            { key: 'site.icp', label: '备案号（可留空）', type: 'text', max: 80 }
          ]
        },
        {
          title: '默认天气城市',
          hint: '访客授权定位后按其所在位置显示天气；未授权或定位失败时，回落到这里配置的城市。只需要城市名，无需填写经纬度。',
          fields: [
            { key: 'weather.city', label: '默认城市', type: 'select', groups: CITY_GROUPS }
          ]
        }
      ]
    },
  ];

  /* ---------------- 工具函数 ---------------- */

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function getValue(path) {
    return path.split('.').reduce(function (acc, key) {
      return acc && typeof acc === 'object' ? acc[key] : undefined;
    }, state.content);
  }

  function setValue(path, value) {
    var parts = path.split('.');
    var last = parts.pop();
    var target = parts.reduce(function (acc, key) {
      if (!acc[key] || typeof acc[key] !== 'object') acc[key] = {};
      return acc[key];
    }, state.content);
    target[last] = value;
  }

  function toast(message, type) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.className = 'toast is-visible' + (type ? ' is-' + type : '');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      toastEl.className = 'toast';
    }, 3600);
  }

  function markDirty() {
    state.dirty = true;
    if (statusEl) statusEl.textContent = '有未保存的修改';
    if (savebarEl) savebarEl.textContent = '有未保存的修改，请注意保存';
  }

  function api(path, options) {
    var opts = options || {};
    var headers = Object.assign({ accept: 'application/json' }, opts.headers || {});
    if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    if (opts.method && opts.method !== 'GET') headers['x-csrf-token'] = csrf;
    return fetch(path, Object.assign({}, opts, { headers: headers, credentials: 'same-origin' })).then(function (response) {
      if (response.status === 401) {
        window.location.href = '/admin/login';
        throw new Error('未登录');
      }
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          var error = new Error(data.error || ('请求失败 ' + response.status));
          error.details = data.details;
          throw error;
        }
        return data;
      });
    });
  }

  /* ---------------- 表单渲染 ---------------- */

  function fieldId() {
    idSeq += 1;
    return 'f' + idSeq;
  }

  function renderInput(field, value, onChange) {
    var id = fieldId();

    if (field.type === 'checkbox') {
      var checkWrap = make('div', 'checkbox-field');
      var box = document.createElement('input');
      box.type = 'checkbox';
      box.id = id;
      box.checked = Boolean(value);
      box.addEventListener('change', function () { onChange(box.checked); markDirty(); });
      var boxLabel = make('label', null, field.label || '');
      boxLabel.setAttribute('for', id);
      checkWrap.appendChild(box);
      checkWrap.appendChild(boxLabel);
      return checkWrap;
    }

    var wrap = make('div', 'form-field');
    if (field.label) {
      var label = make('label', null, field.label);
      label.setAttribute('for', id);
      wrap.appendChild(label);
    }

    if (field.type === 'select') {
      var select = document.createElement('select');
      select.id = id;
      var allOptionValues = [];
      if (field.groups && field.groups.length) {
        field.groups.forEach(function (group) {
          var groupEl = document.createElement('optgroup');
          groupEl.label = group.label;
          (group.options || []).forEach(function (option) {
            var opt = document.createElement('option');
            opt.value = option.value;
            opt.textContent = option.label;
            groupEl.appendChild(opt);
            allOptionValues.push(option.value);
          });
          select.appendChild(groupEl);
        });
      } else {
        (field.options || []).forEach(function (option) {
          var opt = document.createElement('option');
          opt.value = option.value;
          opt.textContent = option.label;
          select.appendChild(opt);
          allOptionValues.push(option.value);
        });
      }
      if (value && allOptionValues.indexOf(value) === -1) {
        var currentOpt = document.createElement('option');
        currentOpt.value = value;
        currentOpt.textContent = value;
        select.appendChild(currentOpt);
      }
      select.value = value || allOptionValues[0] || '';
      select.addEventListener('change', function () { onChange(select.value); });
      wrap.appendChild(select);
      return wrap;
    }

    var multiline = field.type === 'textarea' || field.type === 'lines';
    var input = document.createElement(multiline ? 'textarea' : 'input');
    input.id = id;
    if (multiline) {
      input.rows = field.rows || 4;
    } else {
      input.type = field.type === 'number' ? 'number' : field.type === 'email' ? 'email' : field.type === 'url' ? 'url' : field.type === 'date' ? 'date' : 'text';
      if (field.max) input.maxLength = field.max;
      if (field.min != null) input.min = field.min;
      if (field.max != null && field.type === 'number') input.max = field.max;
      if (field.step != null) input.step = field.step;
    }
    if (field.max && multiline) input.maxLength = field.max;

    var current = field.type === 'lines' ? (Array.isArray(value) ? value.join('\n') : '') : value == null ? '' : value;
    input.value = current;

    input.addEventListener('input', function () {
      var next = input.value;
      if (field.type === 'lines') {
        next = next.split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
      } else if (field.type === 'number') {
        next = next === '' ? 0 : Number(next);
      }
      onChange(next);
      markDirty();
    });

    wrap.appendChild(input);
    return wrap;
  }

  function renderRepeat(field, value, onChange) {
    var items = Array.isArray(value) ? value.slice() : [];
    var wrapper = make('div', 'repeatable');

    function rebuild() {
      wrapper.textContent = '';
      if (!items.length) {
        wrapper.appendChild(make('p', 'admin-empty', '暂无内容，点击下方按钮添加。'));
      }
      items.forEach(function (item, index) {
        var card = make('div', 'repeat-item');
        var head = make('div', 'repeat-head');
        head.appendChild(make('span', null, (field.itemTitle || '项目') + ' ' + (index + 1)));
        var remove = make('button', 'repeat-remove', '删除');
        remove.type = 'button';
        remove.addEventListener('click', function () {
          items.splice(index, 1);
          onChange(items);
          markDirty();
          rebuild();
        });
        head.appendChild(remove);
        card.appendChild(head);

        (field.fields || []).forEach(function (sub) {
          var subValue = item[sub.key];
          var node = renderInput(sub, subValue, function (next) {
            item[sub.key] = next;
            onChange(items);
          });
          card.appendChild(node);
        });

        wrapper.appendChild(card);
      });

      if (items.length < (field.max || 50)) {
        var add = make('button', 'btn btn-soft repeat-add', '+ 添加' + (field.itemTitle || '一项'));
        add.type = 'button';
        add.addEventListener('click', function () {
          items.push(field.newItem ? field.newItem() : {});
          onChange(items);
          markDirty();
          rebuild();
        });
        wrapper.appendChild(add);
      }
    }

    rebuild();
    return wrapper;
  }

  function renderSection(section) {
    var node = make('section', 'admin-section');
    node.appendChild(make('h2', null, section.title));
    if (section.hint) node.appendChild(make('p', 'hint', section.hint));
    var form = make('div', 'admin-form');
    (section.fields || []).forEach(function (field) {
      if (field.type === 'repeat') {
        form.appendChild(renderRepeat(field, getValue(field.key), function (next) { setValue(field.key, next); }));
        return;
      }
      form.appendChild(renderInput(field, getValue(field.key), function (next) { setValue(field.key, next); }));
    });
    node.appendChild(form);
    return node;
  }

  /* ---------------- 自定义面板 ---------------- */

  function renderMessagesPanel() {
    var node = make('section', 'admin-section');
    node.appendChild(make('h2', null, '留言与评论'));
    node.appendChild(make('p', 'hint', '文章评论提交后直接展示，后台可查看、编辑或删除；访客留言需审核通过后才展示到前台。'));

    node.appendChild(renderMessageGroup('访客留言', state.messages, 'messages'));
    node.appendChild(renderMessageGroup('文章评论', state.comments, 'comments'));
    return node;
  }

  function renderMessageGroup(title, items, kind) {
    var group = make('div', 'admin-message-group');
    group.appendChild(make('h3', null, title + '（' + items.length + '）'));
    if (!items.length) {
      group.appendChild(make('p', 'admin-empty', '暂无内容。'));
      return group;
    }
    items.forEach(function (item) {
      group.appendChild(renderMessageCard(item, kind));
    });
    return group;
  }

  function renderMessageCard(item, kind) {
    var card = make('div', 'admin-message');
    var head = make('header');
    head.appendChild(make('strong', null, item.name));
    var badge = make('span', 'badge ' + (item.approved ? 'badge-ok' : 'badge-wait'), item.approved ? '已展示' : '待审核');
    head.appendChild(badge);
    var time = make('span', null, new Date(item.createdAt).toLocaleString('zh-CN'));
    head.appendChild(time);
    card.appendChild(head);

    if (kind === 'comments') {
      card.appendChild(make('p', 'admin-message-ref', '所属文章：' + (item.postTitle || item.postSlug)));
      if (item.ip) card.appendChild(make('p', 'admin-message-ref', '访客 IP：' + item.ip));
    }
    card.appendChild(make('p', null, item.message));

    var actions = make('div', 'admin-message-actions');
    if (kind === 'comments') {
      var edit = make('button', 'btn btn-soft', '编辑');
      edit.type = 'button';
      edit.addEventListener('click', function () {
        toggleCommentEdit(card, item, actions);
      });
      actions.appendChild(edit);
    }
    var toggle = make('button', 'btn btn-soft', item.approved ? '取消展示' : '通过审核');
    toggle.type = 'button';
    toggle.addEventListener('click', function () {
      var endpoint = kind === 'comments' ? '/admin/api/comments/' : '/admin/api/messages/';
      api(endpoint + encodeURIComponent(item.id), {
        method: 'PATCH',
        body: JSON.stringify({ approved: !item.approved })
      }).then(function () {
        toast(item.approved ? '已取消展示' : '已通过审核', 'ok');
        loadMessages(true);
      }).catch(function (error) { toast(error.message, 'error'); });
    });
    actions.appendChild(toggle);

    var del = make('button', 'repeat-remove', '删除');
    del.type = 'button';
    del.addEventListener('click', function () {
      if (!window.confirm('确定删除这条' + (kind === 'comments' ? '评论' : '留言') + '吗？')) return;
      var endpoint = kind === 'comments' ? '/admin/api/comments/' : '/admin/api/messages/';
      api(endpoint + encodeURIComponent(item.id), { method: 'DELETE' })
        .then(function () {
          toast('已删除', 'ok');
          loadMessages(true);
        })
        .catch(function (error) { toast(error.message, 'error'); });
    });
    actions.appendChild(del);
    card.appendChild(actions);
    return card;
  }

  function fmtTime(iso) {
    return iso ? new Date(iso).toLocaleString('zh-CN') : '—';
  }

  function toggleCommentEdit(card, item, actions) {
    var existing = card.querySelector('.comment-edit-form');
    if (existing) { existing.remove(); return; }

    var form = make('div', 'comment-edit-form');
    form.appendChild(make('label', null, '昵称'));
    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 20;
    nameInput.value = item.name;
    form.appendChild(nameInput);

    form.appendChild(make('label', null, '内容'));
    var msgInput = document.createElement('textarea');
    msgInput.rows = 3;
    msgInput.maxLength = 300;
    msgInput.value = item.message;
    form.appendChild(msgInput);

    var row = make('div', 'comment-edit-actions');
    var saveBtn = make('button', 'btn btn-primary', '保存');
    saveBtn.type = 'button';
    var cancelBtn = make('button', 'repeat-remove', '取消');
    cancelBtn.type = 'button';
    row.appendChild(saveBtn);
    row.appendChild(cancelBtn);
    form.appendChild(row);

    cancelBtn.addEventListener('click', function () { form.remove(); });
    saveBtn.addEventListener('click', function () {
      var name = nameInput.value.trim();
      var message = msgInput.value.trim();
      if (name.length < 1 || name.length > 20) { toast('昵称长度需在 1—20 个字符之间', 'error'); return; }
      if (message.length < 2 || message.length > 300) { toast('评论长度需在 2—300 个字符之间', 'error'); return; }
      saveBtn.disabled = true;
      api('/admin/api/comments/' + encodeURIComponent(item.id), {
        method: 'PATCH',
        body: JSON.stringify({ name: name, message: message })
      }).then(function () {
        toast('评论已更新', 'ok');
        loadMessages(true);
      }).catch(function (error) { toast(error.message, 'error'); saveBtn.disabled = false; });
    });

    card.insertBefore(form, actions);
  }

  function renderAccountPanel() {
    var node = make('section', 'admin-section');
    node.appendChild(make('h2', null, '修改密码'));
    node.appendChild(make('p', 'hint', '密码至少 10 位并包含字母与数字；修改后所有登录状态会失效。'));

    var form = make('form', 'admin-form');
    var current = renderInput({ label: '当前密码', type: 'password' }, '', function () {});
    var currentInput = current.querySelector('input');
    currentInput.type = 'password';
    currentInput.autocomplete = 'current-password';
    var next = renderInput({ label: '新密码', type: 'password' }, '', function () {});
    var nextInput = next.querySelector('input');
    nextInput.type = 'password';
    nextInput.autocomplete = 'new-password';
    var confirm = renderInput({ label: '确认新密码', type: 'password' }, '', function () {});
    var confirmInput = confirm.querySelector('input');
    confirmInput.type = 'password';
    confirmInput.autocomplete = 'new-password';

    var button = make('button', 'btn btn-primary', '更新密码');
    button.type = 'submit';

    form.appendChild(current);
    form.appendChild(next);
    form.appendChild(confirm);
    form.appendChild(button);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (nextInput.value !== confirmInput.value) {
        toast('两次输入的新密码不一致', 'error');
        return;
      }
      button.disabled = true;
      api('/admin/api/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: currentInput.value, newPassword: nextInput.value })
      }).then(function () {
        toast('密码已更新，请重新登录', 'ok');
        setTimeout(function () { window.location.href = '/admin/login'; }, 1200);
      }).catch(function (error) {
        toast(error.message, 'error');
        button.disabled = false;
      });
    });
    node.appendChild(form);
    return node;
  }

  function renderDataPanel() {
    var node = make('section', 'admin-section');
    node.appendChild(make('h2', null, '数据备份与恢复'));
    node.appendChild(make('p', 'hint', '免费部署平台重启后本地文件可能被重置，建议定期导出 JSON 备份。'));

    var actions = make('div', 'admin-actions');
    var exportLink = make('a', 'btn btn-soft', '导出全部内容');
    exportLink.href = '/admin/api/export';
    actions.appendChild(exportLink);
    node.appendChild(actions);

    var importWrap = make('div', 'admin-form');
    var label = make('label', null, '导入 JSON 文件（导入后需点击「保存全部修改」）');
    var file = document.createElement('input');
    file.type = 'file';
    file.accept = 'application/json,.json';
    file.addEventListener('change', function () {
      var selected = file.files && file.files[0];
      if (!selected) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          var content = parsed.content || parsed;
          if (!content || !content.profile || !content.site) throw new Error('文件结构不正确');
          state.content = content;
          markDirty();
          renderAll();
          toast('已导入，请检查后保存', 'ok');
        } catch (error) {
          toast('导入失败：' + error.message, 'error');
        }
      };
      reader.readAsText(selected);
    });
    importWrap.appendChild(label);
    importWrap.appendChild(file);
    node.appendChild(importWrap);
    return node;
  }

  function renderStatsPanel() {
    var node = make('section', 'admin-section');
    node.appendChild(make('h2', null, '数据统计'));
    node.appendChild(make('p', 'hint', '实时汇总站点访问、阅读与互动数据；停留在本面板时每 30 秒自动刷新一次。'));

    var stats = state.stats;
    if (!stats) {
      node.appendChild(make('p', 'admin-empty', '正在加载统计数据…'));
      return node;
    }

    var cards = make('div', 'stat-grid');
    [
      { label: '网站访问量（PV）', value: stats.pageViews },
      { label: '文章总数', value: stats.postCount },
      { label: '点赞总数', value: stats.totalLikes },
      { label: '评论总数', value: stats.commentCount },
      { label: '留言总数', value: stats.messageCount },
      { label: '项目总数', value: stats.projectCount }
    ].forEach(function (it) {
      var card = make('div', 'stat-card');
      card.appendChild(make('div', 'stat-value', String(it.value)));
      card.appendChild(make('div', 'stat-label', it.label));
      cards.appendChild(card);
    });
    node.appendChild(cards);

    node.appendChild(renderTrendChart(stats.trend));

    var top = make('div', 'admin-top-list');
    top.appendChild(make('h3', null, '阅读量前三'));
    top.appendChild(renderTopBars(stats.topPosts));
    node.appendChild(top);

    var recent = make('div', 'admin-recent');
    recent.appendChild(make('h3', null, '最近动态'));
    var rows = [];
    if (stats.latestCommentAt) rows.push('最近评论：' + fmtTime(stats.latestCommentAt));
    if (stats.latestMessageAt) rows.push('最近留言：' + fmtTime(stats.latestMessageAt));
    if (stats.lastVisitedAt) rows.push('最近访问：' + fmtTime(stats.lastVisitedAt));
    if (!rows.length) recent.appendChild(make('p', 'admin-empty', '暂无动态。'));
    else rows.forEach(function (r) { recent.appendChild(make('p', null, r)); });
    node.appendChild(recent);
    return node;
  }

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }

  function renderTrendChart(trend) {
    var block = make('div', 'chart-block');
    block.appendChild(make('h3', null, '近 7 天访问与互动趋势'));

    var data = Array.isArray(trend) ? trend : [];
    var series = [
      { key: 'pv', label: '访问量', color: '#7dd3fc' },
      { key: 'likes', label: '点赞', color: '#86efac' },
      { key: 'comments', label: '评论', color: '#f0abfc' }
    ];

    var legend = make('div', 'chart-legend');
    series.forEach(function (s) {
      var item = make('span', 'legend-item');
      var swatch = make('span', 'legend-swatch');
      swatch.style.background = s.color;
      item.appendChild(swatch);
      item.appendChild(document.createTextNode(s.label));
      legend.appendChild(item);
    });
    block.appendChild(legend);

    if (!data.length) {
      block.appendChild(make('p', 'admin-empty', '暂无趋势数据。'));
      return block;
    }

    var W = 640, H = 220, L = 38, R = 16, T = 16, B = 28;
    var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'trend-svg', preserveAspectRatio: 'none' });

    var max = 1;
    data.forEach(function (d) {
      series.forEach(function (s) { max = Math.max(max, Number(d[s.key] || 0)); });
    });

    var ticks = 4;
    for (var t = 0; t <= ticks; t += 1) {
      var gy = T + (H - T - B) * (t / ticks);
      svg.appendChild(svgEl('line', { x1: L, y1: gy, x2: W - R, y2: gy, class: 'grid-line' }));
      var label = svgEl('text', { x: L - 6, y: gy + 4, class: 'axis-label', 'text-anchor': 'end' });
      label.textContent = Math.round(max * (1 - t / ticks));
      svg.appendChild(label);
    }

    var innerW = W - L - R;
    var innerH = H - T - B;
    function x(i) { return L + (data.length === 1 ? innerW / 2 : innerW * i / (data.length - 1)); }
    function y(v) { return T + innerH * (1 - v / max); }

    series.forEach(function (s) {
      var pts = data.map(function (d, i) { return [x(i), y(Number(d[s.key] || 0))]; });
      var dPath = pts.map(function (p, i) { return (i === 0 ? 'M' : 'L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
      svg.appendChild(svgEl('path', { d: dPath, fill: 'none', stroke: s.color, 'stroke-width': 2, class: 'trend-line' }));
      pts.forEach(function (p, i) {
        var dot = svgEl('circle', { cx: p[0], cy: p[1], r: 3.5, fill: s.color, class: 'trend-dot' });
        var title = svgEl('title');
        title.textContent = data[i].label + ' ' + s.label + '：' + Number(data[i][s.key] || 0);
        dot.appendChild(title);
        svg.appendChild(dot);
      });
    });

    data.forEach(function (d, i) {
      var xl = svgEl('text', { x: x(i), y: H - 8, class: 'axis-label', 'text-anchor': 'middle' });
      xl.textContent = d.label;
      svg.appendChild(xl);
    });

    block.appendChild(svg);
    return block;
  }

  function renderTopBars(topPosts) {
    var wrap = make('div', 'top-bars');
    if (!topPosts || !topPosts.length) {
      wrap.appendChild(make('p', 'admin-empty', '暂无文章数据。'));
      return wrap;
    }
    var max = Math.max.apply(null, topPosts.map(function (p) { return Number(p.views || 0); }).concat([1]));
    topPosts.forEach(function (p, i) {
      var row = make('div', 'bar-row');
      var head = make('div', 'bar-head');
      head.appendChild(make('span', 'top-rank', (i + 1) + '.'));
      head.appendChild(make('span', 'top-title', p.title));
      head.appendChild(make('span', 'top-meta', '👁 ' + p.views + ' 阅读 · 👍 ' + p.likes + ' 赞'));
      row.appendChild(head);
      var track = make('div', 'bar-track');
      var bar = make('div', 'bar-fill');
      bar.style.width = Math.round((Number(p.views || 0) / max) * 100) + '%';
      track.appendChild(bar);
      row.appendChild(track);
      wrap.appendChild(row);
    });
    return wrap;
  }

  /* ---------------- 渲染与交互 ---------------- */

  function renderNav() {
    navEl.textContent = '';
    PANELS.forEach(function (panel) {
      var button = make('button', state.active === panel.id ? 'is-active' : '', panel.title);
      button.type = 'button';
      button.addEventListener('click', function () {
        state.active = panel.id;
        renderNav();
        renderPanels();
      });
      navEl.appendChild(button);
    });
    var statsButton = make('button', state.active === 'stats' ? 'is-active' : '', '数据统计');
    statsButton.type = 'button';
    statsButton.addEventListener('click', function () {
      state.active = 'stats';
      renderNav();
      renderPanels();
    });
    navEl.appendChild(statsButton);

    var msgButton = make('button', state.active === 'messages' ? 'is-active' : '', '留言与评论');
    msgButton.type = 'button';
    msgButton.addEventListener('click', function () {
      state.active = 'messages';
      renderNav();
      renderPanels();
    });
    navEl.appendChild(msgButton);

    var accountButton = make('button', state.active === 'account' ? 'is-active' : '', '账号与备份');
    accountButton.type = 'button';
    accountButton.addEventListener('click', function () {
      state.active = 'account';
      renderNav();
      renderPanels();
    });
    navEl.appendChild(accountButton);
  }

  function renderPanels() {
    panelsEl.textContent = '';
    var panel = PANELS.filter(function (item) { return item.id === state.active; })[0];
    if (panel) {
      if (titleEl) titleEl.textContent = panel.title;
      panel.sections.forEach(function (section) {
        panelsEl.appendChild(renderSection(section));
      });
      return;
    }
    if (state.active === 'stats') {
      if (titleEl) titleEl.textContent = '数据统计';
      try {
        panelsEl.appendChild(renderStatsPanel());
      } catch (e) {
        panelsEl.appendChild(make('p', 'admin-empty', '渲染错误：' + (e && e.message ? e.message : e)));
      }
      return;
    }
    if (state.active === 'messages') {
      if (titleEl) titleEl.textContent = '留言与评论';
      panelsEl.appendChild(renderMessagesPanel());
      return;
    }
    if (state.active === 'account') {
      if (titleEl) titleEl.textContent = '账号与备份';
      panelsEl.appendChild(renderAccountPanel());
      panelsEl.appendChild(renderDataPanel());
      return;
    }
  }

  function renderAll() {
    renderNav();
    renderPanels();
  }

  function showErrors(details) {
    errorEl.textContent = '';
    if (!details || !details.length) return;
    var box = make('ul', 'admin-error-list');
    details.slice(0, 20).forEach(function (item) {
      box.appendChild(make('li', null, item));
    });
    errorEl.appendChild(box);
  }

  function save() {
    if (!state.content) return;
    showErrors(null);
    var buttons = ['save', 'save-bottom'].map(function (id) { return document.getElementById(id); }).filter(Boolean);
    buttons.forEach(function (button) { button.disabled = true; });
    api('/admin/api/content', { method: 'PUT', body: JSON.stringify({ content: state.content }) })
      .then(function (data) {
        state.content = data.content;
        state.dirty = false;
        var stamp = data.meta && data.meta.updatedAt ? new Date(data.meta.updatedAt).toLocaleString('zh-CN') : '';
        if (statusEl) statusEl.textContent = '已保存 · ' + stamp;
        if (savebarEl) savebarEl.textContent = '所有修改已保存';
        toast('保存成功', 'ok');
        renderAll();
      })
      .catch(function (error) {
        showErrors(error.details || [error.message]);
        toast(error.message, 'error');
      })
      .finally(function () {
        buttons.forEach(function (button) { button.disabled = false; });
      });
  }

  function loadMessages(silent) {
    return Promise.all([
      api('/admin/api/messages'),
      api('/admin/api/comments')
    ]).then(function (results) {
      state.messages = results[0].messages || [];
      state.comments = results[1].comments || [];
      if (state.active === 'messages') renderPanels();
      if (!silent) toast('留言与评论已刷新', 'ok');
    }).catch(function (error) {
      toast(error.message, 'error');
    });
  }

  function loadStats() {
    return api('/admin/api/stats').then(function (data) {
      state.stats = data.stats;
      if (state.active === 'stats') renderPanels();
    }).catch(function (error) {
      toast(error.message, 'error');
    });
  }

  function load() {
    if (statusEl) statusEl.textContent = '正在读取数据…';
    api('/admin/api/content')
      .then(function (data) {
        state.content = data.content;
        state.messages = data.messages || [];
        state.meta = data.meta;
        state.dirty = false;
        renderAll();
        loadMessages(true);
        loadStats();
        var stamp = data.meta && data.meta.updatedAt ? new Date(data.meta.updatedAt).toLocaleString('zh-CN') : '';
        if (statusEl) statusEl.textContent = '已载入 · 最后保存 ' + stamp;
        if (savebarEl) savebarEl.textContent = '改动需点击「保存全部修改」后生效';
        showErrors(null);
      })
      .catch(function (error) {
        toast(error.message, 'error');
        panelsEl.textContent = '';
        panelsEl.appendChild(make('p', 'admin-empty', '加载失败：' + error.message));
      });
  }

  document.getElementById('save').addEventListener('click', save);
  document.getElementById('save-bottom').addEventListener('click', save);
  document.getElementById('reload').addEventListener('click', function () {
    if (state.dirty && !window.confirm('有未保存的修改，确定要放弃吗？')) return;
    load();
  });
  document.getElementById('logout').addEventListener('click', function () {
    api('/admin/logout', { method: 'POST' }).then(function () {
      window.location.href = '/admin/login';
    }).catch(function () {
      window.location.href = '/admin/login';
    });
  });

  window.addEventListener('beforeunload', function (event) {
    if (!state.dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });

  setInterval(function () {
    if (state.active === 'stats') loadStats();
  }, 30000);

  load();
})();
