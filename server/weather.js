'use strict';

const config = require('./config');

/**
 * 天气服务：服务端代理 Open-Meteo（免费、无需 API Key），
 * 10 分钟缓存，前端不需要暴露任何密钥，也避免浏览器跨域。
 */

const cache = new Map();
const geocodeCache = new Map();

const WMO = {
  0: { key: 'clear', label: '晴' },
  1: { key: 'partly', label: '晴间多云' },
  2: { key: 'partly', label: '多云' },
  3: { key: 'cloudy', label: '阴' },
  45: { key: 'fog', label: '有雾' },
  48: { key: 'fog', label: '雾凇' },
  51: { key: 'drizzle', label: '小毛毛雨' },
  53: { key: 'drizzle', label: '毛毛雨' },
  55: { key: 'drizzle', label: '浓毛毛雨' },
  56: { key: 'rain', label: '冻毛毛雨' },
  57: { key: 'rain', label: '强冻毛毛雨' },
  61: { key: 'rain', label: '小雨' },
  63: { key: 'rain', label: '中雨' },
  65: { key: 'rain', label: '大雨' },
  66: { key: 'rain', label: '冻雨' },
  67: { key: 'rain', label: '强冻雨' },
  71: { key: 'snow', label: '小雪' },
  73: { key: 'snow', label: '中雪' },
  75: { key: 'snow', label: '大雪' },
  77: { key: 'snow', label: '雪粒' },
  80: { key: 'rain', label: '阵雨' },
  81: { key: 'rain', label: '强阵雨' },
  82: { key: 'rain', label: '暴雨' },
  85: { key: 'snow', label: '阵雪' },
  86: { key: 'snow', label: '强阵雪' },
  95: { key: 'storm', label: '雷阵雨' },
  96: { key: 'storm', label: '雷阵雨伴冰雹' },
  99: { key: 'storm', label: '强雷雨伴冰雹' },
};

const SEASON_LABELS = {
  spring: { name: '春', phrase: '生机盎然，万物生长' },
  summer: { name: '夏', phrase: '阳光热烈，蝉鸣正盛' },
  autumn: { name: '秋', phrase: '金风送爽，落叶知秋' },
  winter: { name: '冬', phrase: '朔风清冽，静待雪花' },
};

function seasonOf(date = new Date(), latitude = 38.984) {
  const month = date.getMonth() + 1;
  const northern = latitude >= 0;
  const table = northern
    ? { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] }
    : { spring: [9, 10, 11], summer: [12, 1, 2], autumn: [3, 4, 5], winter: [6, 7, 8] };
  for (const [season, months] of Object.entries(table)) {
    if (months.includes(month)) return season;
  }
  return northern ? 'winter' : 'summer';
}

function seasonMeta(season) {
  return { key: season, name: SEASON_LABELS[season].name, phrase: SEASON_LABELS[season].phrase };
}

function buildFallback({ latitude, longitude, city, reason }) {
  const season = seasonOf(new Date(), latitude);
  return {
    ok: false,
    source: 'fallback',
    reason: reason || 'weather-unavailable',
    city: city || '',
    latitude,
    longitude,
    temperature: null,
    apparentTemperature: null,
    humidity: null,
    windSpeed: null,
    weatherCode: null,
    condition: { key: 'cloudy', label: '天气暂不可用' },
    isDay: true,
    season: seasonMeta(season),
    observedAt: new Date().toISOString(),
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/** 按城市名解析经纬度（后台只维护城市名，不录入经纬度） */
async function geocodeCity(name) {
  const city = String(name || '').trim();
  if (!city) return null;
  const cached = geocodeCache.get(city);
  if (cached && Date.now() - cached.at < config.WEATHER_TTL_MS) return cached.coords;

  const query = city.replace(/(市|地区|自治州|盟|县|区|街道)$/g, '');
  const params = new URLSearchParams({ name: query, count: '1', language: 'zh' });
  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`, {
    headers: { 'user-agent': 'portfolio-site/2.0 (+geocode)' },
    signal: AbortSignal.timeout(config.WEATHER_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`地理编码上游返回 ${response.status}`);
  const data = await response.json();
  const first = Array.isArray(data.results) ? data.results[0] : null;
  if (!first || !Number.isFinite(first.latitude) || !Number.isFinite(first.longitude)) return null;
  const coords = { latitude: first.latitude, longitude: first.longitude, name: first.name || city };
  geocodeCache.set(city, { at: Date.now(), coords });
  if (geocodeCache.size > 100) {
    const oldest = [...geocodeCache.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, 30);
    for (const [oldKey] of oldest) geocodeCache.delete(oldKey);
  }
  return coords;
}

async function fetchWeather({ latitude, longitude, timezone, city }) {
  let lat = Number(latitude);
  let lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    try {
      const geo = await geocodeCity(city);
      if (geo) {
        lat = geo.latitude;
        lon = geo.longitude;
      }
    } catch (error) {
      // 地理编码失败时落到降级结果，不影响页面
    }
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return buildFallback({ city, reason: 'city-not-resolved' });
  }
  lat = clamp(lat, -90, 90);
  lon = clamp(lon, -180, 180);
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = cache.get(key);
  const timestamp = Date.now();
  if (cached && timestamp - cached.at < config.WEATHER_TTL_MS) {
    return { ...cached.payload, cached: true };
  }

  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day',
    timezone: timezone || 'auto',
    forecast_days: '1',
    wind_speed_unit: 'kmh',
  });

  try {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      headers: { 'user-agent': 'portfolio-site/2.0 (+weather-proxy)' },
      signal: AbortSignal.timeout(config.WEATHER_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`上游返回 ${response.status}`);
    const data = await response.json();
    const current = data && data.current;
    if (!current) throw new Error('上游数据缺少 current 字段');

    const code = Number(current.weather_code);
    const condition = WMO[code] || { key: 'cloudy', label: '未知天气' };
    const season = seasonOf(new Date(), lat);
    const payload = {
      ok: true,
      source: 'open-meteo',
      city: city || data.timezone || '',
      latitude: lat,
      longitude: lon,
      temperature: typeof current.temperature_2m === 'number' ? Math.round(current.temperature_2m) : null,
      apparentTemperature:
        typeof current.apparent_temperature === 'number' ? Math.round(current.apparent_temperature) : null,
      humidity: typeof current.relative_humidity_2m === 'number' ? Math.round(current.relative_humidity_2m) : null,
      windSpeed: typeof current.wind_speed_10m === 'number' ? Math.round(current.wind_speed_10m) : null,
      weatherCode: code,
      condition,
      isDay: current.is_day === 1 || current.is_day === true,
      season: seasonMeta(season),
      observedAt: current.time || new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
      cached: false,
    };
    cache.set(key, { at: timestamp, payload });
    if (cache.size > 200) {
      const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, 50);
      for (const [oldKey] of oldest) cache.delete(oldKey);
    }
    return payload;
  } catch (error) {
    const fallback = buildFallback({ latitude: lat, longitude: lon, city, reason: error.message });
    cache.set(key, { at: timestamp, payload: fallback });
    return fallback;
  }
}

module.exports = { fetchWeather, seasonOf, seasonMeta, WMO };