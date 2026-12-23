/**
 * 天气与季节场景：4 季节 × 5 天气组合矩阵。
 * 每个组合 = 主体粒子 + 辅助粒子 + 氛围参数（云量/雾/风/地面积雪/水花/蝴蝶/闪电）。
 * 纯 Canvas 2D，无外部依赖。
 */
(function () {
  'use strict';

  var body = document.body;
  if (!body) return;

  var canvas = document.getElementById('weather-canvas');
  var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  var chip = document.getElementById('weather-chip');
  var tempEl = document.getElementById('weather-temp');
  var descEl = document.getElementById('weather-desc');
  var iconEl = document.getElementById('weather-icon');
  var locateBtn = document.getElementById('weather-locate');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var state = {
    effect: 'clear',
    season: body.getAttribute('data-season') || 'winter',
    isDay: true,
    particles: [],   // 主体/辅助漂浮粒子
    drops: [],      // 雨丝 / 冰粒
    splashes: [],   // 地面水花
    butterflies: [],// 偶发飞虫
    clouds: [],
    stars: [],
    fog: [],
    width: 0,
    height: 0,
    dpr: 1,
    lightning: 0,
    nextLightning: 0,
    time: 0,
    last: 0,
    running: false,
    city: body.getAttribute('data-city') || '',
    atmos: { windMul: 1, groundSnow: false, splash: false, lightning: false, fog: false, branches: false }
  };

  var ICONS = {
    clear: '☀',
    partly: '⛅',
    cloudy: '☁',
    fog: '🌫',
    drizzle: '🌦',
    rain: '🌧',
    snow: '❄',
    storm: '⛈'
  };

  var SEASON_NAMES = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
  var SEASON_PHRASES = {
    spring: '生机盎然，万物生长',
    summer: '阳光热烈，蝉鸣正盛',
    autumn: '金风送爽，落叶知秋',
    winter: '朔风清冽，静待雪花'
  };

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function range(arr, dflt) {
    if (!arr) return dflt || [0, 0];
    return arr;
  }

  function resize() {
    if (!canvas) return;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    canvas.style.width = state.width + 'px';
    canvas.style.height = state.height + 'px';
    if (ctx) ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    buildScene();
  }

  function baseCount() {
    return Math.round(Math.min(Math.max((state.width * state.height) / 16000, 22), 120));
  }

  /** 把上游天气代码归并到五档：晴 / 多云 / 阴 / 雨 / 雪 */
  function categoryOf(effect) {
    if (effect === 'snow') return 'snow';
    if (effect === 'rain' || effect === 'storm' || effect === 'drizzle') return 'rain';
    if (effect === 'cloudy' || effect === 'fog') return 'cloudy';
    if (effect === 'partly' || effect === 'wind') return 'partly';
    return 'clear';
  }

  /* ---------------- 粒子外观定义 ---------------- */

  var MOTES = {
    petal:      { color: [251, 207, 232], shape: 'petal',  alpha: [0.7, 0.9] },
    wiltpetal:  { color: [176, 158, 140], shape: 'petal',  alpha: [0.5, 0.72] },
    leaf:       { color: [253, 186, 116], shape: 'leaf',   alpha: [0.65, 0.85] },
    wiltleaf:   { color: [158, 124, 86],  shape: 'leaf',   alpha: [0.6, 0.8] },
    leafgreen:  { color: [168, 196, 104], shape: 'leaf',   alpha: [0.65, 0.82] },
    leafyellow: { color: [226, 188, 96],  shape: 'leaf',   alpha: [0.6, 0.78] },
    catkin:     { color: [248, 244, 232], shape: 'puff',   alpha: [0.32, 0.58] },
    dust:       { color: [180, 176, 168], shape: 'dot',    alpha: [0.1, 0.26] },
    hail:       { color: [232, 240, 250], shape: 'pellet', alpha: [0.65, 0.85] },
    icegrain:   { color: [236, 244, 255], shape: 'pellet', alpha: [0.55, 0.75] },
    snowflake:  { color: [255, 255, 255], shape: 'flake',  alpha: [0.35, 0.9] }
  };

  /* ---------------- 4 × 5 组合矩阵 ---------------- */
  /* main: 主体粒子  aux: 辅助粒子  drops: 雨丝/冰粒  cloud: 云量与浓度 */

  var MATRIX = {
    spring: {
      clear: {
        main: { kind: 'petal', mul: 0.55, vy: [10, 26], drift: [10, 30] },
        aux: { kind: 'catkin', mul: 0.22, vy: [6, 14], drift: [24, 46] },
        cloud: { n: 4, a: 0.16 }, windMul: 1, sunDust: true
      },
      partly: {
        main: { kind: 'petal', mul: 0.32, vy: [8, 20], drift: [12, 34] },
        aux: { kind: 'catkin', mul: 0.16, vy: [5, 12], drift: [28, 52] },
        cloud: { n: 4, a: 0.14 }, windMul: 1
      },
      cloudy: {
        main: { kind: 'wiltpetal', mul: 0.4, vy: [12, 24], drift: [10, 26] },
        aux: { kind: 'dust', mul: 0.5 },
        cloud: { n: 6, a: 0.26 }, fog: true, windMul: 0.8
      },
      rain: {
        main: { kind: 'petal', mul: 0.3, vy: [26, 44], drift: [12, 30] },
        drops: { mul: 1, speed: [520, 900], len: [10, 26], slant: 120 },
        cloud: { n: 6, a: 0.3 }, splash: true
      },
      snow: {
        main: { kind: 'snowflake', mul: 0.5, vy: [12, 34], r: [1, 2.2] },
        aux: { kind: 'wiltpetal', mul: 0.2, vy: [14, 26], drift: [10, 24] },
        cloud: { n: 5, a: 0.22 }
      }
    },

    summer: {
      clear: {
        main: { kind: 'catkin', mul: 0.45, vy: [6, 16], drift: [26, 52] },
        aux: { kind: 'dust', mul: 0.3 },
        cloud: { n: 3, a: 0.12 }, butterflies: 1, sunDust: true
      },
      partly: {
        main: { kind: 'catkin', mul: 0.3, vy: [5, 13], drift: [34, 60] },
        cloud: { n: 4, a: 0.16 }, windMul: 1.1
      },
      cloudy: {
        main: { kind: 'leafgreen', mul: 0.35, vy: [14, 28], drift: [14, 32] },
        aux: { kind: 'dust', mul: 0.5 },
        cloud: { n: 7, a: 0.24 }
      },
      rain: {
        drops: { mul: 1.35, speed: [620, 980], len: [12, 30], slant: 150, lightning: true },
        cloud: { n: 7, a: 0.32 }, splash: true
      },
      snow: {
        main: { kind: 'hail', mul: 0.6 },
        aux: { kind: 'dust', mul: 0.2 },
        cloud: { n: 5, a: 0.24 }
      }
    },

    autumn: {
      clear: {
        main: { kind: 'leaf', mul: 0.55, vy: [16, 34], drift: [14, 38] },
        aux: { kind: 'catkin', mul: 0.12 },
        cloud: { n: 3, a: 0.12 }, sunDust: true
      },
      partly: {
        main: { kind: 'leaf', mul: 0.4, vy: [16, 38], drift: [18, 44] },
        aux: { kind: 'catkin', mul: 0.18 },
        cloud: { n: 4, a: 0.16 }, windMul: 1.3
      },
      cloudy: {
        main: { kind: 'wiltleaf', mul: 0.4, vy: [18, 34], drift: [20, 46] },
        aux: { kind: 'dust', mul: 0.5 },
        cloud: { n: 6, a: 0.26 }, windMul: 1.4
      },
      rain: {
        main: { kind: 'leafyellow', mul: 0.3, vy: [20, 38], drift: [12, 30] },
        drops: { mul: 1, speed: [480, 820], len: [10, 24], slant: 110 },
        cloud: { n: 6, a: 0.28 }, splash: true
      },
      snow: {
        main: { kind: 'snowflake', mul: 0.45, vy: [14, 36] },
        aux: { kind: 'leafyellow', mul: 0.18 },
        cloud: { n: 5, a: 0.22 }
      }
    },

    winter: {
      clear: {
        main: { kind: 'leafyellow', mul: 0.15, vy: [12, 26] },
        aux: { kind: 'snowflake', mul: 0.2, vy: [10, 28] },
        cloud: { n: 2, a: 0.1 }, sunDust: true
      },
      partly: {
        main: { kind: 'snowflake', mul: 0.3, vy: [16, 40], drift: [20, 40] },
        aux: { kind: 'dust', mul: 0.25 },
        cloud: { n: 4, a: 0.18 }, branches: true
      },
      cloudy: {
        main: { kind: 'icegrain', mul: 0.5, vy: [120, 220] },
        aux: { kind: 'dust', mul: 0.5 },
        cloud: { n: 7, a: 0.26 }, fog: true, windMul: 0.7
      },
      rain: {
        main: { kind: 'icegrain', mul: 0.6, vy: [150, 280] },
        drops: { mul: 0.3, speed: [460, 720], len: [8, 18], slant: 80 },
        cloud: { n: 6, a: 0.28 }
      },
      snow: {
        main: { kind: 'snowflake', mul: 1.1, vy: [18, 55], r: [1.6, 3.8] },
        cloud: { n: 5, a: 0.22 }, groundSnow: true
      }
    }
  };

  /* ---------------- 场景构建 ---------------- */

  function spawnMote(kind, mul, params) {
    var def = MOTES[kind];
    if (!def) return [];
    var n = Math.max(2, Math.round(baseCount() * mul));
    var items = [];
    for (var i = 0; i < n; i++) {
      var p = {
        kind: kind,
        x: rand(0, state.width),
        y: rand(-state.height * 0.5, state.height),
        phase: rand(0, Math.PI * 2),
        rot: rand(0, Math.PI),
        spin: rand(-0.8, 0.8),
        alpha: rand(def.alpha[0], def.alpha[1])
      };
      var shape = def.shape;
      if (shape === 'dot') {
        p.r = rand(0.6, 1.6);
        p.vy = rand(2, 8);
        p.drift = rand(6, 14);
      } else if (shape === 'puff') {
        p.r = rand(2.4, 4.6);
        p.vy = rand(range(params.vy, [6, 14])[0], range(params.vy, [6, 14])[1]);
        p.drift = rand(range(params.drift, [24, 46])[0], range(params.drift, [24, 46])[1]);
      } else if (shape === 'pellet') {
        p.r = rand(1.6, 3.0);
        p.vy = kind === 'hail' ? rand(320, 520) : rand(150, 280);
        p.wobble = rand(8, 20);
      } else if (shape === 'flake') {
        p.r = rand(range(params.r, [1.2, 3.4])[0], range(params.r, [1.2, 3.4])[1]);
        p.vy = rand(range(params.vy, [18, 55])[0], range(params.vy, [18, 55])[1]);
        p.drift = rand(range(params.drift, [8, 26])[0], range(params.drift, [8, 26])[1]);
      } else {
        p.r = rand(2.6, 5.2);
        p.vy = rand(range(params.vy, [14, 28])[0], range(params.vy, [14, 28])[1]);
        p.drift = rand(range(params.drift, [14, 32])[0], range(params.drift, [14, 32])[1]);
      }
      items.push(p);
    }
    return items;
  }

  function spawnDrops(cfg) {
    var n = Math.round(baseCount() * cfg.mul);
    var speed = range(cfg.speed, [520, 900]);
    var len = range(cfg.len, [10, 26]);
    var items = [];
    for (var i = 0; i < n; i++) {
      items.push({
        x: rand(-80, state.width + 80),
        y: rand(-state.height, state.height),
        len: rand(len[0], len[1]),
        speed: rand(speed[0], speed[1]),
        wind: rand((cfg.slant || 120) * 0.6, (cfg.slant || 120) * 1.2),
        alpha: rand(0.18, 0.5)
      });
    }
    return items;
  }

  function spawnSplashes() {
    var list = [];
    for (var i = 0; i < 12; i++) {
      list.push({
        x: rand(0, state.width),
        y: state.height - rand(0, 18),
        vy: rand(-40, -100),
        life: 0,
        max: rand(0.25, 0.5),
        r: rand(0.8, 1.6)
      });
    }
    return list;
  }

  function spawnButterflies(n) {
    var list = [];
    for (var i = 0; i < n; i++) {
      list.push({
        x: rand(state.width * 0.2, state.width * 0.8),
        y: rand(state.height * 0.25, state.height * 0.6),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.6, 1.2),
        drift: rand(30, 60)
      });
    }
    return list;
  }

  function buildScene() {
    state.particles = [];
    state.drops = [];
    state.splashes = [];
    state.butterflies = [];
    state.clouds = [];
    state.stars = [];
    state.fog = [];
    state.atmos = { windMul: 1, groundSnow: false, splash: false, lightning: false, fog: false, branches: false };

    var season = MATRIX[state.season] || MATRIX.winter;
    var recipe = season[categoryOf(state.effect)] || season.clear;

    state.atmos.windMul = recipe.windMul || 1;
    state.atmos.groundSnow = !!recipe.groundSnow;
    state.atmos.splash = !!recipe.splash;
    state.atmos.lightning = !!(recipe.drops && recipe.drops.lightning);
    state.atmos.fog = !!recipe.fog;
    state.atmos.branches = !!recipe.branches;

    if (recipe.main) state.particles = state.particles.concat(spawnMote(recipe.main.kind, recipe.main.mul, recipe.main));
    if (recipe.aux) state.particles = state.particles.concat(spawnMote(recipe.aux.kind, recipe.aux.mul, recipe.aux));
    if (recipe.drops) state.drops = spawnDrops(recipe.drops);
    if (recipe.splash) state.splashes = spawnSplashes();
    if (recipe.butterflies) state.butterflies = spawnButterflies(recipe.butterflies);

    var cloud = recipe.cloud || { n: 3, a: 0.16 };
    state.clouds = makeClouds(cloud.n, cloud.a);

    if (recipe.fog) {
      for (var f = 0; f < 5; f++) {
        state.fog.push({
          y: rand(state.height * 0.25, state.height * 0.9),
          w: rand(state.width * 0.5, state.width * 1.2),
          h: rand(40, 130),
          x: rand(-state.width * 0.3, state.width),
          speed: rand(4, 16),
          alpha: rand(0.05, 0.14)
        });
      }
    }

    if (!state.isDay && (state.effect === 'clear' || state.effect === 'partly')) {
      var starCount = Math.round(Math.min(state.width / 12, 110));
      for (var s = 0; s < starCount; s++) {
        state.stars.push({
          x: rand(0, state.width),
          y: rand(0, state.height * 0.72),
          r: rand(0.4, 1.5),
          phase: rand(0, Math.PI * 2),
          speed: rand(0.4, 1.4)
        });
      }
    }
  }

  function makeClouds(n, alpha) {
    var list = [];
    for (var i = 0; i < n; i++) {
      list.push({
        x: rand(-state.width * 0.2, state.width),
        y: rand(state.height * 0.05, state.height * 0.55),
        r: rand(90, 220),
        speed: rand(4, 14),
        alpha: alpha * rand(0.6, 1.2)
      });
    }
    return list;
  }

  /* ---------------- 绘制 ---------------- */

  function drawSun() {
    if (!state.isDay) return;
    var cx = state.width * 0.86;
    var cy = state.height * 0.12;
    var radius = Math.min(state.width, state.height) * 0.055;
    var warm = state.season === 'summer' ? '255, 214, 128' : state.season === 'winter' ? '236, 244, 255' : '255, 228, 168';

    var glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 4);
    glow.addColorStop(0, 'rgba(' + warm + ', 0.32)');
    glow.addColorStop(0.45, 'rgba(' + warm + ', 0.1)');
    glow.addColorStop(1, 'rgba(' + warm + ', 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.time * 0.02);
    ctx.strokeStyle = 'rgba(' + warm + ', 0.09)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 12; i++) {
      var angle = (Math.PI * 2 * i) / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * radius * 1.5, Math.sin(angle) * radius * 1.5);
      ctx.lineTo(Math.cos(angle) * radius * (2.4 + (i % 3) * 0.12), Math.sin(angle) * radius * (2.4 + (i % 3) * 0.12));
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(' + warm + ', 0.82)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMoon() {
    if (!state.isDay) return;
    var cx = state.width * 0.8;
    var cy = state.height * 0.15;
    var r = Math.min(state.width, state.height) * 0.045;
    var glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 4);
    glow.addColorStop(0, 'rgba(226, 236, 255, 0.35)');
    glow.addColorStop(1, 'rgba(226, 236, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(232, 240, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawStars() {
    if (state.isDay) return;
    var t = state.time;
    for (var i = 0; i < state.stars.length; i++) {
      var star = state.stars[i];
      var twinkle = 0.35 + Math.abs(Math.sin(t * star.speed + star.phase)) * 0.65;
      ctx.fillStyle = 'rgba(255, 255, 255, ' + twinkle.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawClouds(dt) {
    for (var i = 0; i < state.clouds.length; i++) {
      var cloud = state.clouds[i];
      cloud.x += cloud.speed * dt * state.atmos.windMul;
      if (cloud.x - cloud.r > state.width + 60) cloud.x = -cloud.r - 60;
      var grad = ctx.createRadialGradient(cloud.x, cloud.y, cloud.r * 0.15, cloud.x, cloud.y, cloud.r);
      grad.addColorStop(0, 'rgba(255, 255, 255, ' + cloud.alpha.toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cloud.x, cloud.y, cloud.r, cloud.r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFog(dt, t) {
    for (var i = 0; i < state.fog.length; i++) {
      var band = state.fog[i];
      band.x += band.speed * dt;
      if (band.x > state.width + band.w * 0.2) band.x = -band.w;
      var wobble = Math.sin(t * 0.2 + i) * 10;
      var grad = ctx.createLinearGradient(band.x, band.y, band.x + band.w, band.y);
      grad.addColorStop(0, 'rgba(226, 236, 248, 0)');
      grad.addColorStop(0.5, 'rgba(226, 236, 248, ' + band.alpha.toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(226, 236, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(band.x + band.w / 2, band.y + wobble, band.w / 2, band.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBranches() {
    ctx.strokeStyle = 'rgba(28, 32, 42, 0.32)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    function twig(x, y, angle, len, depth) {
      var ex = x + Math.cos(angle) * len;
      var ey = y + Math.sin(angle) * len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      if (depth <= 0) return;
      twig(ex, ey, angle - 0.35, len * 0.62, depth - 1);
      twig(ex, ey, angle + 0.3, len * 0.55, depth - 1);
    }
    twig(-10, 10, Math.PI * 0.32, 90, 2);
    twig(state.width + 10, 10, Math.PI * 0.68, 90, 2);
  }

  function drawGroundSnow() {
    var h = state.height * 0.06;
    var g = ctx.createLinearGradient(0, state.height - h, 0, state.height);
    g.addColorStop(0, 'rgba(245, 249, 255, 0)');
    g.addColorStop(1, 'rgba(245, 249, 255, 0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, state.height - h, state.width, h);
  }

  function drawDrops(dt, t) {
    ctx.lineWidth = 1.1;
    for (var i = 0; i < state.drops.length; i++) {
      var drop = state.drops[i];
      drop.y += drop.speed * dt;
      drop.x += drop.wind * dt;
      if (drop.y > state.height + 30) {
        drop.y = rand(-120, -10);
        drop.x = rand(-80, state.width + 80);
      }
      if (drop.x > state.width + 90) drop.x = -90;
      var color = state.season === 'winter' ? '226, 236, 255' : '168, 214, 255';
      ctx.strokeStyle = 'rgba(' + color + ', ' + Math.min(drop.alpha, 0.7).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.wind * 0.02, drop.y + drop.len);
      ctx.stroke();
    }
    if (state.atmos.lightning && t > state.nextLightning) {
      state.lightning = 1;
      state.nextLightning = t + rand(4, 11);
    }
    if (state.lightning > 0.01) {
      ctx.fillStyle = 'rgba(226, 240, 255, ' + (state.lightning * 0.28).toFixed(3) + ')';
      ctx.fillRect(0, 0, state.width, state.height);
      state.lightning *= 0.88;
    }
  }

  function drawMotes(dt, t) {
    for (var i = 0; i < state.particles.length; i++) {
      var p = state.particles[i];
      var def = MOTES[p.kind];
      if (!def) continue;
      var shape = def.shape;

      if (shape === 'dot') {
        p.y += p.vy * dt;
        p.x += Math.sin(t * 0.4 + p.phase) * p.drift * dt;
      } else if (shape === 'puff') {
        p.y += p.vy * dt;
        p.x += Math.sin(t * 0.7 + p.phase) * p.drift * dt;
      } else if (shape === 'pellet') {
        p.y += p.vy * dt;
        p.x += Math.sin(t * 3 + p.phase) * p.wobble * dt;
      } else if (shape === 'flake') {
        p.y += p.vy * dt;
        p.x += Math.sin(t * 0.6 + p.phase) * p.drift * dt;
      } else {
        p.y += p.vy * dt;
        p.x += Math.sin(t * 0.8 + p.phase) * p.drift * dt;
        p.rot += p.spin * dt;
      }

      if (p.y > state.height + 12) {
        p.y = -12;
        p.x = rand(0, state.width);
      }
      if (p.x < -12) p.x = state.width + 12;
      if (p.x > state.width + 12) p.x = -12;

      var color = def.color;
      var alpha = p.alpha;

      if (shape === 'dot') {
        ctx.fillStyle = 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (shape === 'puff') {
        var grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        grad.addColorStop(0, 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + alpha.toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (shape === 'pellet') {
        ctx.fillStyle = 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (shape === 'flake') {
        ctx.fillStyle = 'rgba(255, 255, 255, ' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        if (shape === 'leaf') {
          ctx.ellipse(0, 0, p.r * 1.6, p.r * 0.8, 0, 0, Math.PI * 2);
        } else {
          ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawButterflies(dt, t) {
    for (var i = 0; i < state.butterflies.length; i++) {
      var b = state.butterflies[i];
      b.x += Math.sin(t * b.speed + b.phase) * b.drift * dt;
      b.y += Math.cos(t * b.speed * 0.8 + b.phase) * 14 * dt;
      if (b.x < 40 || b.x > state.width - 40) b.phase += Math.PI;
      if (b.y < state.height * 0.15 || b.y > state.height * 0.7) b.phase += Math.PI;
      var wing = 0.45 + 0.55 * Math.abs(Math.sin(t * 8 + b.phase));
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = 'rgba(255, 236, 190, 0.8)';
      ctx.beginPath();
      ctx.ellipse(-3 * wing, 0, 3 * wing, 2.2, 0, 0, Math.PI * 2);
      ctx.ellipse(3 * wing, 0, 3 * wing, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawSplashes(dt) {
    for (var i = 0; i < state.splashes.length; i++) {
      var s = state.splashes[i];
      s.life += dt;
      s.y += s.vy * dt;
      s.vy += 260 * dt;
      if (s.life >= s.max || s.y > state.height) {
        s.x = rand(0, state.width);
        s.y = state.height - rand(0, 18);
        s.vy = rand(-40, -100);
        s.life = 0;
        s.max = rand(0.25, 0.5);
      }
      var a = 0.35 * (1 - s.life / s.max);
      ctx.fillStyle = 'rgba(210, 230, 255, ' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function frame(timestamp) {
    if (!state.running) return;
    if (!state.last) state.last = timestamp;
    var dt = Math.min((timestamp - state.last) / 1000, 0.05);
    state.last = timestamp;
    state.time += dt;
    var t = state.time;

    ctx.clearRect(0, 0, state.width, state.height);

    if (state.effect === 'clear' || state.effect === 'partly') {
      state.isDay ? drawSun() : drawMoon();
      drawStars();
    }
    if (state.clouds.length) drawClouds(dt);
    if (state.fog.length) drawFog(dt, t);
    if (state.atmos.branches) drawBranches();
    if (state.atmos.groundSnow) drawGroundSnow();
    if (state.drops.length) drawDrops(dt, t);
    if (state.particles.length) drawMotes(dt, t);
    if (state.butterflies.length) drawButterflies(dt, t);
    if (state.splashes.length) drawSplashes(dt);

    requestAnimationFrame(frame);
  }

  function start() {
    if (!ctx || reduceMotion) return;
    if (state.running) return;
    state.running = true;
    state.last = 0;
    requestAnimationFrame(frame);
  }

  function stop() {
    state.running = false;
  }

  function setEffect(effect, season, isDay) {
    var changed = effect !== state.effect || season !== state.season || isDay !== state.isDay;
    state.effect = effect || 'clear';
    if (season) state.season = season;
    state.isDay = isDay !== false;
    document.documentElement.setAttribute('data-season', state.season);
    document.documentElement.setAttribute('data-tod', state.isDay ? 'day' : 'night');
    document.documentElement.setAttribute('data-weather', state.effect);
    body.setAttribute('data-weather', state.effect);
    body.setAttribute('data-season', state.season);
    body.setAttribute('data-tod', state.isDay ? 'day' : 'night');
    if (changed) buildScene();
  }

  function updateChip(data) {
    if (!tempEl || !descEl) return;
    var effect = data.effect || 'clear';
    if (iconEl) iconEl.textContent = ICONS[effect] || '☁';
    var temp = data.temperature;
    tempEl.textContent = typeof temp === 'number' ? temp + '°' : '--°';
    var parts = [];
    if (data.condition && data.condition.label) parts.push(data.condition.label);
    if (data.city) parts.push(data.city);
    if (!parts.length && data.season) parts.push(SEASON_NAMES[data.season.key] + '季');
    descEl.textContent = parts.join(' · ') || '天气';
    if (chip) {
      chip.title = [
        data.city,
        data.condition && data.condition.label,
        typeof temp === 'number' ? temp + '°C' : '',
        data.humidity != null ? '湿度 ' + data.humidity + '%' : '',
        data.windSpeed != null ? '风速 ' + data.windSpeed + ' km/h' : ''
      ].filter(Boolean).join(' · ');
    }
  }

  function updateSeasonText(key) {
    if (!key || !SEASON_NAMES[key]) return;
    var label = SEASON_NAMES[key] + '季 · ' + (SEASON_PHRASES[key] || '');
    var nodes = document.querySelectorAll('[data-season-text]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = label;
    var dots = document.querySelectorAll('[data-season-dot]');
    for (var j = 0; j < dots.length; j++) dots[j].setAttribute('data-season-dot', key);
  }

  function applyWeather(data) {
    if (!data) return;
    if (data.season && data.season.key) state.season = data.season.key;
    var effect = data.ok ? (data.condition && data.condition.key ? data.condition.key : 'clear') : state.season === 'winter' ? 'snow' : state.effect;
    if (data.ok && data.effect) effect = data.effect;
    // 仅在天气不可用时保留季节默认氛围
    if (!data.ok) {
      effect = state.season === 'winter' ? 'snow' : state.season === 'spring' ? 'clear' : state.season === 'summer' ? 'clear' : 'clear';
    }
    setEffect(effect, data.season && data.season.key, data.isDay);
    updateSeasonText(data.season && data.season.key);
    updateChip(Object.assign({}, data, { effect: effect }));
  }

  function fetchWeather(coords) {
    var query = '';
    if (coords && typeof coords.lat === 'number') {
      query = '?lat=' + encodeURIComponent(coords.lat.toFixed(4)) + '&lon=' + encodeURIComponent(coords.lon.toFixed(4));
    }
    return fetch('/api/weather' + query, { headers: { accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('天气接口返回 ' + response.status);
        return response.json();
      })
      .then(function (data) {
        if (coords) data.city = '我的位置';
        applyWeather(data);
        return data;
      })
      .catch(function () {
        if (descEl) descEl.textContent = '天气暂不可用';
        setEffect(state.season === 'winter' ? 'snow' : 'clear', state.season, true);
      });
  }

  function readCoords() {
    try {
      var saved = JSON.parse(localStorage.getItem('weather:coords') || 'null');
      if (saved && typeof saved.lat === 'number' && Date.now() - saved.at < 6 * 60 * 60 * 1000) return saved;
    } catch (error) {
      /* ignore */
    }
    return null;
  }

  var GEO_ASKED_KEY = 'weather:geo-asked';

  function savePosition(position) {
    var coords = { lat: position.coords.latitude, lon: position.coords.longitude, at: Date.now() };
    try { localStorage.setItem('weather:coords', JSON.stringify(coords)); } catch (error) { /* ignore */ }
    fetchWeather(coords);
  }

  function getPosition(onSuccess, onFailure, silent) {
    if (!navigator.geolocation) {
      if (!silent && descEl) descEl.textContent = '浏览器不支持定位';
      onFailure();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      function (error) {
        if (!silent && descEl) descEl.textContent = error && error.code === 1 ? '已拒绝定位授权，显示默认城市' : '定位失败，显示默认城市';
        onFailure();
      },
      { timeout: 9000, maximumAge: 30 * 60 * 1000 }
    );
  }

  /**
   * 首次访问主动定位：已授权则静默定位；未授权时每个会话最多询问一次；
   * 拒绝后直接用站点默认城市，不反复打扰访客。
   */
  function autoLocate() {
    var asked = false;
    try { asked = sessionStorage.getItem(GEO_ASKED_KEY) === '1'; } catch (error) { asked = false; }

    function askOnce() {
      if (asked) {
        fetchWeather();
        return;
      }
      try { sessionStorage.setItem(GEO_ASKED_KEY, '1'); } catch (error) { /* ignore */ }
      getPosition(savePosition, function () { fetchWeather(); }, true);
    }

    if (!navigator.permissions || !navigator.permissions.query) {
      askOnce();
      return;
    }

    navigator.permissions.query({ name: 'geolocation' }).then(function (status) {
      if (status.state === 'granted') {
        getPosition(savePosition, function () { fetchWeather(); }, true);
      } else if (status.state === 'prompt') {
        askOnce();
      } else {
        fetchWeather();
      }
    }).catch(askOnce);
  }

  if (locateBtn) {
    locateBtn.addEventListener('click', function () {
      locateBtn.classList.add('is-loading');
      if (descEl) descEl.textContent = '定位中…';
      getPosition(
        function (position) {
          locateBtn.classList.remove('is-loading');
          savePosition(position);
        },
        function () {
          locateBtn.classList.remove('is-loading');
          fetchWeather();
        },
        false
      );
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else start();
  });

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 200);
  });

  resize();
  start();

  // 效果预览：网址后加 ?season=spring&weather=rain&tod=night 可强制查看指定季节/天气
  var previewed = (function previewFromQuery() {
    var params = new URLSearchParams(window.location.search);
    var season = params.get('season');
    var weather = params.get('weather');
    if (!season && !weather) return false;
    if (['spring', 'summer', 'autumn', 'winter'].indexOf(season) === -1) season = null;
    if (['clear', 'partly', 'cloudy', 'fog', 'rain', 'snow', 'storm', 'wind'].indexOf(weather) === -1) weather = null;
    if (!season && !weather) return false;
    var isDay = params.get('tod') !== 'night';
    var finalSeason = season || state.season;
    setEffect(weather || (finalSeason === 'winter' ? 'snow' : 'clear'), season, isDay);
    updateSeasonText(finalSeason);
    if (descEl) descEl.textContent = (season ? SEASON_NAMES[season] + '季' : '') + '效果预览';
    if (iconEl) iconEl.textContent = ICONS[weather || 'clear'] || '☁';
    if (tempEl) tempEl.textContent = '--°';
    return true;
  })();

  // 没有强制预览时：先用缓存坐标，其次主动定位，最后回落到站点默认城市
  if (!previewed) {
    var savedCoords = readCoords();
    if (savedCoords) fetchWeather(savedCoords);
    else autoLocate();
  }
})();