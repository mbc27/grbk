/**
 * 天气与季节场景：根据实时天气绘制雨、雪、花瓣、落叶、阳光、云雾、星空，
 * 并按季节切换整站配色（<html data-season>）。纯 Canvas 2D，无外部依赖。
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
    particles: [],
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
    city: body.getAttribute('data-city') || ''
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

  function buildScene() {
    var area = state.width * state.height;
    var effect = state.effect;
    var season = state.season;
    state.particles = [];
    state.clouds = [];
    state.stars = [];
    state.fog = [];

    var count = Math.round(Math.min(Math.max(area / 16000, 22), 120));

    if (effect === 'rain' || effect === 'storm' || effect === 'drizzle') {
      var ratio = effect === 'drizzle' ? 0.45 : effect === 'storm' ? 1.35 : 1;
      count = Math.round(count * ratio);
      for (var i = 0; i < count; i++) {
        state.particles.push({
          x: rand(-80, state.width + 80),
          y: rand(-state.height, state.height),
          len: rand(10, 26),
          speed: rand(520, 900),
          alpha: rand(0.18, 0.5),
          wind: rand(60, 160)
        });
      }
      state.clouds = makeClouds(5, 0.22);
    } else if (effect === 'snow') {
      count = Math.round(count * 0.9);
      for (var j = 0; j < count; j++) {
        state.particles.push({
          x: rand(0, state.width),
          y: rand(0, state.height),
          r: rand(1.2, 3.4),
          vy: rand(18, 55),
          drift: rand(8, 26),
          phase: rand(0, Math.PI * 2),
          alpha: rand(0.35, 0.9)
        });
      }
      state.clouds = makeClouds(4, 0.18);
    } else if (effect === 'clear' || effect === 'partly') {
      if (!state.isDay) {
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
      if (effect === 'partly') state.clouds = makeClouds(4, 0.16);
      if (season === 'spring' && effect === 'clear') {
        count = Math.round(count * 0.5);
        for (var p = 0; p < count; p++) {
          state.particles.push({
            x: rand(0, state.width),
            y: rand(-state.height * 0.4, state.height),
            r: rand(2.6, 5.2),
            vy: rand(10, 26),
            drift: rand(10, 30),
            phase: rand(0, Math.PI * 2),
            rot: rand(0, Math.PI),
            spin: rand(-0.6, 0.6),
            kind: 'petal'
          });
        }
      }
      if (season === 'autumn' && effect !== 'storm') {
        count = Math.round(count * 0.42);
        for (var l = 0; l < count; l++) {
          state.particles.push({
            x: rand(0, state.width),
            y: rand(-state.height * 0.4, state.height),
            r: rand(3, 6),
            vy: rand(16, 38),
            drift: rand(14, 40),
            phase: rand(0, Math.PI * 2),
            rot: rand(0, Math.PI),
            spin: rand(-1.2, 1.2),
            kind: 'leaf'
          });
        }
      }
    } else if (effect === 'fog') {
      state.clouds = makeClouds(6, 0.14);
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
    } else if (effect === 'cloudy') {
      state.clouds = makeClouds(7, 0.24);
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
    if (state.isDay) return;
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
      cloud.x += cloud.speed * dt;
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

  function drawRain(dt, t) {
    ctx.lineWidth = 1.1;
    for (var i = 0; i < state.particles.length; i++) {
      var drop = state.particles[i];
      drop.y += drop.speed * dt;
      drop.x += drop.wind * dt;
      if (drop.y > state.height + 30) {
        drop.y = rand(-120, -10);
        drop.x = rand(-80, state.width + 80);
      }
      if (drop.x > state.width + 90) drop.x = -90;
      var alpha = drop.alpha * (state.effect === 'storm' ? 1.25 : 1);
      ctx.strokeStyle = 'rgba(168, 214, 255, ' + Math.min(alpha, 0.7).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.wind * 0.02, drop.y + drop.len);
      ctx.stroke();
    }
    if (state.effect === 'storm' && t > state.nextLightning) {
      state.lightning = 1;
      state.nextLightning = t + rand(4, 11);
    }
    if (state.lightning > 0.01) {
      ctx.fillStyle = 'rgba(226, 240, 255, ' + (state.lightning * 0.28).toFixed(3) + ')';
      ctx.fillRect(0, 0, state.width, state.height);
      state.lightning *= 0.88;
    }
  }

  function drawSnow(dt, t) {
    for (var i = 0; i < state.particles.length; i++) {
      var flake = state.particles[i];
      flake.y += flake.vy * dt;
      flake.x += Math.sin(t * 0.6 + flake.phase) * flake.drift * dt;
      if (flake.y > state.height + 6) {
        flake.y = -8;
        flake.x = rand(0, state.width);
      }
      if (flake.x < -10) flake.x = state.width + 10;
      if (flake.x > state.width + 10) flake.x = -10;
      ctx.fillStyle = 'rgba(255, 255, 255, ' + flake.alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPetals(dt, t) {
    for (var i = 0; i < state.particles.length; i++) {
      var petal = state.particles[i];
      petal.y += petal.vy * dt;
      petal.x += Math.sin(t * 0.8 + petal.phase) * petal.drift * dt;
      petal.rot += petal.spin * dt;
      if (petal.y > state.height + 12) {
        petal.y = -12;
        petal.x = rand(0, state.width);
      }
      if (petal.x < -12) petal.x = state.width + 12;
      if (petal.x > state.width + 12) petal.x = -12;

      ctx.save();
      ctx.translate(petal.x, petal.y);
      ctx.rotate(petal.rot);
      ctx.fillStyle = petal.kind === 'leaf' ? 'rgba(253, 186, 116, 0.78)' : 'rgba(251, 207, 232, 0.88)';
      ctx.beginPath();
      if (petal.kind === 'leaf') {
        ctx.ellipse(0, 0, petal.r * 1.6, petal.r * 0.8, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(0, 0, petal.r, petal.r * 0.55, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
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

    if (state.effect === 'rain' || state.effect === 'drizzle' || state.effect === 'storm') drawRain(dt, t);
    if (state.effect === 'snow') drawSnow(dt, t);
    if (state.particles.length && (state.particles[0].kind === 'petal' || state.particles[0].kind === 'leaf')) {
      drawPetals(dt, t);
    }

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
   * 首次访问自动定位：已授权则静默定位；未授权时每个会话最多询问一次；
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

  // 没有强制预览时：先用缓存坐标，其次自动定位，最后回落到站点默认城市
  if (!previewed) {
    var savedCoords = readCoords();
    if (savedCoords) fetchWeather(savedCoords);
    else autoLocate();
  }
})();