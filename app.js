'use strict';

const API = {
  countries: 'https://countriesnow.space/api/v0.1/countries/currency',
  worldBankCountries: 'https://api.worldbank.org/v2/country?format=json&per_page=300',
  exchangeRates: 'https://open.er-api.com/v6/latest/USD',
  crypto: 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin%2Cethereum%2Ctether&price_change_percentage=24h&sparkline=true',
  globe: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson',
};

const SERVICES = [
  { key: 'worldbank', label: 'World Bank Indicators', host: 'api.worldbank.org', policy: '12h local cache · annual series' },
  { key: 'countriesnow', label: 'CountriesNow', host: 'countriesnow.space', policy: '24h local cache · directory' },
  { key: 'exchangerate', label: 'ExchangeRate-API', host: 'open.er-api.com', policy: '30m local cache · daily feed' },
  { key: 'frankfurter', label: 'Frankfurter · ECB rates', host: 'api.frankfurter.dev', policy: '6h local cache · daily history' },
  { key: 'coingecko', label: 'CoinGecko Markets', host: 'api.coingecko.com', policy: '3m local cache · fair use' },
  { key: 'geocode', label: 'BigDataCloud Geocoding', host: 'api.bigdatacloud.net', policy: '24h local cache · geocode' },
  { key: 'worldmap', label: 'Natural Earth boundaries', host: 'raw.githubusercontent.com', policy: 'Public GeoJSON · browser cache' },
];

const FALLBACK_COUNTRIES = [
  { name: 'Japan', iso2: 'JP', iso3: 'JPN', currency: 'JPY', region: 'East Asia & Pacific', capital: 'Tokyo', lat: 35.6762, lon: 139.6503 },
  { name: 'Pakistan', iso2: 'PK', iso3: 'PAK', currency: 'PKR', region: 'South Asia', capital: 'Islamabad', lat: 33.6844, lon: 73.0479 },
  { name: 'United States', iso2: 'US', iso3: 'USA', currency: 'USD', region: 'North America', capital: 'Washington, D.C.', lat: 38.9072, lon: -77.0369 },
  { name: 'United Kingdom', iso2: 'GB', iso3: 'GBR', currency: 'GBP', region: 'Europe & Central Asia', capital: 'London', lat: 51.5072, lon: -0.1276 },
  { name: 'Germany', iso2: 'DE', iso3: 'DEU', currency: 'EUR', region: 'Europe & Central Asia', capital: 'Berlin', lat: 52.52, lon: 13.405 },
  { name: 'India', iso2: 'IN', iso3: 'IND', currency: 'INR', region: 'South Asia', capital: 'New Delhi', lat: 28.6139, lon: 77.209 },
  { name: 'Brazil', iso2: 'BR', iso3: 'BRA', currency: 'BRL', region: 'Latin America & Caribbean', capital: 'Brasilia', lat: -15.7939, lon: -47.8828 },
  { name: 'Australia', iso2: 'AU', iso3: 'AUS', currency: 'AUD', region: 'East Asia & Pacific', capital: 'Canberra', lat: -35.2809, lon: 149.13 },
];

const FRANKFURTER_CURRENCIES = new Set([
  'AUD', 'BGN', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP',
  'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR',
  'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
]);

const CACHE_TTL = {
  countries: 24 * 60 * 60 * 1000,
  exchangeRates: 30 * 60 * 1000,
  crypto: 3 * 60 * 1000,
  profile: 24 * 60 * 60 * 1000,
  indicator: 12 * 60 * 60 * 1000,
  history: 6 * 60 * 60 * 1000,
};

const STALE_CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const cache = new Map();
const apiHealth = new Map(SERVICES.map((service) => [service.key, {
  status: 'waiting',
  httpStatus: null,
  latency: null,
  savedAt: null,
  message: '',
}]));

const state = {
  countries: [],
  rankingCountries: [],
  selected: null,
  globeFeatures: [],
  globeCenterLon: 0,
  globeCenterLat: 0,
  globeDrag: null,
  globeSuppressClick: false,
  compareCountry: null,
  compareEnabled: false,
  rangeDays: 30,
  controller: null,
  requestId: 0,
  rankingRequestId: 0,
  directoryFallback: false,
  exchangeData: null,
  cryptoData: [],
  inflation: null,
  gdp: null,
  fxHistory: null,
  compareHistory: null,
  tickerPaused: false,
};

const dom = Object.fromEntries([
  'country-search', 'country-options', 'region-filter', 'refresh-button', 'export-button', 'theme-toggle',
  'live-status', 'status-text', 'updated-at', 'country-code', 'country-name', 'country-region',
  'capital', 'currency-label', 'population', 'fx-source', 'fx-value', 'fx-delta', 'fx-foot', 'fx-sparkline',
  'inflation-value', 'inflation-delta', 'inflation-foot', 'inflation-sparkline',
  'gdp-value', 'gdp-delta', 'gdp-foot', 'gdp-sparkline',
  'bitcoin-value', 'bitcoin-delta', 'bitcoin-foot', 'bitcoin-sparkline',
  'currency-chart-title', 'chart-current', 'chart-change', 'chart-unit-label',
  'chart-legend', 'fx-chart', 'chart-start', 'chart-end', 'chart-axis-caption', 'chart-note', 'range-select',
  'inflation-trend-value', 'inflation-trend-date', 'inflation-trend-chart', 'inflation-trend-start',
  'inflation-trend-end', 'inflation-trend-note', 'gdp-trend-value', 'gdp-trend-date', 'gdp-trend-chart',
  'gdp-trend-start', 'gdp-trend-end', 'gdp-trend-note', 'asset-trend-value', 'asset-trend-date',
  'asset-trend-chart', 'asset-trend-legend', 'asset-trend-note',
  'compare-mode', 'compare-country', 'world-globe', 'globe-grid', 'globe-countries', 'globe-marker',
  'globe-marker-halo', 'globe-reset', 'globe-caption', 'globe-count', 'geo-region', 'income-level',
  'land-area', 'coordinates', 'geo-locality', 'market-currency', 'asset-list', 'market-updated',
  'insight-status', 'insight-copy', 'insight-mark', 'insight-body', 'ticker-toggle', 'event-feed', 'feed-country', 'feed-updated',
  'health-drawer', 'health-dot', 'health-count', 'health-list',
].map((id) => [id, document.getElementById(id)]));

function assertHttpsUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') throw new Error('Blocked insecure data source.');
  return parsed.toString();
}

function serviceForUrl(url) {
  const host = new URL(url).hostname;
  return SERVICES.find((service) => service.host === host);
}

function recordHealth(service, details) {
  if (!service) return;
  apiHealth.set(service.key, { ...apiHealth.get(service.key), ...details });
  renderHealth();
}

function readStoredCache(cacheKey) {
  try {
    const raw = localStorage.getItem(`fieldnotes-cache:${cacheKey}`);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || typeof entry.savedAt !== 'number' || !('value' in entry)) return null;
    return entry;
  } catch (error) {
    console.warn('Dashboard cache could not be read.', error);
    return null;
  }
}

function writeStoredCache(cacheKey, entry) {
  try {
    localStorage.setItem(`fieldnotes-cache:${cacheKey}`, JSON.stringify(entry));
  } catch (error) {
    console.warn('Dashboard cache could not be saved.', error);
  }
}

async function fetchJson(url, cacheKey, ttl, signal, force = false) {
  const safeUrl = assertHttpsUrl(url);
  const service = serviceForUrl(safeUrl);
  const now = Date.now();
  const memoryEntry = cache.get(cacheKey);
  const storedEntry = memoryEntry || readStoredCache(cacheKey);
  if (storedEntry && !force && now - storedEntry.savedAt < ttl) {
    cache.set(cacheKey, storedEntry);
    recordHealth(service, {
      status: 'cached',
      httpStatus: storedEntry.httpStatus || 200,
      latency: storedEntry.latency || 0,
      savedAt: storedEntry.savedAt,
      message: 'Served from browser cache',
    });
    return storedEntry.value;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const startedAt = performance.now();
  recordHealth(service, { status: 'checking', message: 'Request in progress' });

  try {
    const response = await fetch(safeUrl, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const value = await response.json();
    const entry = {
      value,
      savedAt: Date.now(),
      latency: Math.round(performance.now() - startedAt),
      httpStatus: response.status,
    };
    cache.set(cacheKey, entry);
    writeStoredCache(cacheKey, entry);
    recordHealth(service, {
      status: 'ok',
      httpStatus: response.status,
      latency: entry.latency,
      savedAt: entry.savedAt,
      message: 'Request completed successfully',
    });
    return value;
  } catch (error) {
    if (signal?.aborted) throw error;
    const latency = Math.round(performance.now() - startedAt);
    if (storedEntry && Date.now() - storedEntry.savedAt < STALE_CACHE_MAX_AGE) {
      const staleEntry = { ...storedEntry, latency: storedEntry.latency || latency };
      cache.set(cacheKey, staleEntry);
      recordHealth(service, {
        status: 'stale',
        httpStatus: storedEntry.httpStatus || null,
        latency: staleEntry.latency,
        savedAt: storedEntry.savedAt,
        message: 'Network failed; using saved response',
      });
      return storedEntry.value;
    }
    recordHealth(service, {
      status: 'error',
      httpStatus: /^HTTP \d+/.test(error.message) ? Number(error.message.slice(5)) : null,
      latency,
      savedAt: null,
      message: error.message || 'Request failed',
    });
    throw error;
  } finally {
    clearTimeout(timeout);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = String(text);
  return node;
}

const GLOBE_CENTER = 180;
const GLOBE_RADIUS = 164;
const DEG_TO_RAD = Math.PI / 180;

function normalizedLongitude(longitude) {
  return ((longitude + 180) % 360 + 360) % 360 - 180;
}

function projectGlobePoint(coordinate) {
  const longitude = (coordinate[0] - state.globeCenterLon) * DEG_TO_RAD;
  const latitude = coordinate[1] * DEG_TO_RAD;
  const centerLatitude = state.globeCenterLat * DEG_TO_RAD;
  const cosLatitude = Math.cos(latitude);
  const x = cosLatitude * Math.sin(longitude);
  const y = Math.cos(centerLatitude) * Math.sin(latitude)
    - Math.sin(centerLatitude) * cosLatitude * Math.cos(longitude);
  const visibility = Math.sin(centerLatitude) * Math.sin(latitude)
    + Math.cos(centerLatitude) * cosLatitude * Math.cos(longitude);
  return {
    x: GLOBE_CENTER + GLOBE_RADIUS * x,
    y: GLOBE_CENTER - GLOBE_RADIUS * y,
    visibility,
  };
}

function interpolateGeoPoint(start, end, amount) {
  let longitudeDelta = end[0] - start[0];
  if (longitudeDelta > 180) longitudeDelta -= 360;
  if (longitudeDelta < -180) longitudeDelta += 360;
  return [
    start[0] + longitudeDelta * amount,
    start[1] + (end[1] - start[1]) * amount,
  ];
}

function findGlobeHorizon(start, end, startVisible) {
  let low = 0;
  let high = 1;
  for (let iteration = 0; iteration < 16; iteration += 1) {
    const midpoint = (low + high) / 2;
    const point = projectGlobePoint(interpolateGeoPoint(start, end, midpoint));
    if ((point.visibility >= 0) === startVisible) low = midpoint;
    else high = midpoint;
  }
  return projectGlobePoint(interpolateGeoPoint(start, end, (low + high) / 2));
}

function sampleGeoRing(ring) {
  const points = [];
  for (let index = 0; index < ring.length - 1; index += 1) {
    const start = ring[index];
    const end = ring[index + 1];
    let longitudeDelta = end[0] - start[0];
    if (longitudeDelta > 180) longitudeDelta -= 360;
    if (longitudeDelta < -180) longitudeDelta += 360;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(longitudeDelta), Math.abs(end[1] - start[1])) / 4));
    for (let step = 0; step < steps; step += 1) {
      points.push(interpolateGeoPoint(start, [start[0] + longitudeDelta, end[1]], step / steps));
    }
  }
  return points;
}

function projectGlobeLine(points, closed = false) {
  if (points.length < 2) return '';
  const pathPoints = closed ? [...points, points[0]] : points;
  let path = '';
  let drawing = false;
  for (let index = 0; index < pathPoints.length - 1; index += 1) {
    const start = pathPoints[index];
    const end = pathPoints[index + 1];
    const startPoint = projectGlobePoint(start);
    const endPoint = projectGlobePoint(end);
    const startVisible = startPoint.visibility >= 0;
    const endVisible = endPoint.visibility >= 0;
    if (startVisible && endVisible) {
      if (!drawing) path += `M${startPoint.x.toFixed(2)},${startPoint.y.toFixed(2)}`;
      path += `L${endPoint.x.toFixed(2)},${endPoint.y.toFixed(2)}`;
      drawing = true;
    } else if (startVisible !== endVisible) {
      const horizon = findGlobeHorizon(start, end, startVisible);
      if (startVisible) {
        if (!drawing) path += `M${startPoint.x.toFixed(2)},${startPoint.y.toFixed(2)}`;
        path += `L${horizon.x.toFixed(2)},${horizon.y.toFixed(2)}`;
        drawing = false;
      } else {
        path += `M${horizon.x.toFixed(2)},${horizon.y.toFixed(2)}L${endPoint.x.toFixed(2)},${endPoint.y.toFixed(2)}`;
        drawing = true;
      }
    } else {
      drawing = false;
    }
  }
  if (closed && points.every((coordinate) => projectGlobePoint(coordinate).visibility >= 0)) path += 'Z';
  return path;
}

function projectGeoRing(ring) {
  const points = sampleGeoRing(ring);
  if (points.length < 3) return { path: '', fullyVisible: false };
  const fullyVisible = points.every((coordinate) => projectGlobePoint(coordinate).visibility >= 0);
  return {
    path: projectGlobeLine(points, fullyVisible),
    fullyVisible,
  };
}

function renderGlobeGrid() {
  const paths = [];
  for (let latitude = -60; latitude <= 60; latitude += 30) {
    const points = [];
    for (let longitude = -180; longitude <= 180; longitude += 4) points.push([longitude, latitude]);
    paths.push(svgEl('path', { d: projectGlobeLine(points), class: 'globe-graticule' }));
  }
  for (let longitude = -180; longitude < 180; longitude += 30) {
    const points = [];
    for (let latitude = -88; latitude <= 88; latitude += 4) points.push([longitude, latitude]);
    paths.push(svgEl('path', { d: projectGlobeLine(points), class: 'globe-graticule' }));
  }
  dom['globe-grid'].replaceChildren(...paths);
}

function polygonPath(polygon) {
  const rings = polygon.map(projectGeoRing).filter((ring) => ring.path);
  return {
    path: rings.map((ring) => ring.path).join(' '),
    fullyVisible: rings.length > 0 && rings.every((ring) => ring.fullyVisible),
  };
}

function renderGlobeMarker(country) {
  if (!country || !Number.isFinite(country.lat) || !Number.isFinite(country.lon)) {
    dom['globe-marker'].setAttribute('hidden', '');
    dom['globe-marker-halo'].setAttribute('hidden', '');
    return;
  }
  const point = projectGlobePoint([country.lon, country.lat]);
  if (point.visibility < 0) {
    dom['globe-marker'].setAttribute('hidden', '');
    dom['globe-marker-halo'].setAttribute('hidden', '');
    return;
  }
  for (const marker of [dom['globe-marker'], dom['globe-marker-halo']]) {
    marker.removeAttribute('hidden');
    marker.setAttribute('cx', point.x.toFixed(2));
    marker.setAttribute('cy', point.y.toFixed(2));
  }
}

function renderGlobe() {
  if (!state.globeFeatures.length) return;
  const countriesByCode = new Map(state.countries.map((country) => [country.iso3, country]));
  const selectableCodes = new Set(state.globeFeatures
    .map((feature) => feature.properties.iso3)
    .filter((code) => countriesByCode.has(code)));
  const keyboardCodes = new Set();
  const paths = [];
  for (const feature of state.globeFeatures) {
    const code = feature.properties.iso3;
    const country = countriesByCode.get(code);
    const geometry = feature.geometry;
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
    for (const polygon of polygons) {
      const projected = polygonPath(polygon);
      if (!projected.path) continue;
      const selected = country && state.selected?.iso3 === code;
      const className = `globe-country ${country ? 'is-selectable' : 'is-unavailable'}${selected ? ' is-selected' : ''}`;
      const keyboardTarget = country && !keyboardCodes.has(code);
      if (country) keyboardCodes.add(code);
      const attributes = {
        d: projected.path,
        class: className,
        'fill-rule': 'evenodd',
        'data-country-code': country ? code : '',
        'aria-label': country ? `Select ${country.name}` : feature.properties.name,
        'aria-pressed': country ? String(Boolean(selected)) : 'false',
        ...(country ? { role: 'button', tabindex: keyboardTarget ? '0' : '-1' } : { 'aria-hidden': 'true' }),
      };
      const path = svgEl('path', attributes);
      path.append(svgEl('title', {}, country ? `Select ${country.name}` : feature.properties.name));
      if (projected.fullyVisible) path.classList.add('is-filled');
      paths.push(path);
    }
  }
  dom['globe-countries'].replaceChildren(...paths);
  renderGlobeGrid();
  renderGlobeMarker(state.selected);
  dom['globe-caption'].textContent = state.selected
    ? `${state.selected.name.toUpperCase()} · ${Number.isFinite(state.selected.lat) ? `${Math.abs(state.selected.lat).toFixed(1)}°${state.selected.lat >= 0 ? 'N' : 'S'}` : '—'} ${Number.isFinite(state.selected.lon) ? `${Math.abs(state.selected.lon).toFixed(1)}°${state.selected.lon >= 0 ? 'E' : 'W'}` : ''}`
    : 'DRAG TO ROTATE THE WORLD';
  dom['globe-count'].textContent = `${formatNumber(selectableCodes.size)} COUNTRIES · ROTATE TO EXPLORE`;
}

function centerGlobeOnCountry(country) {
  if (Number.isFinite(country?.lat) && Number.isFinite(country?.lon)) {
    state.globeCenterLon = country.lon;
    state.globeCenterLat = Math.max(-80, Math.min(80, country.lat));
  }
  renderGlobe();
}

async function loadGlobeData() {
  const url = assertHttpsUrl(API.globe);
  const service = serviceForUrl(url);
  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  recordHealth(service, { status: 'checking', message: 'Loading country boundaries' });
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/geo+json, application/json' },
      cache: 'force-cache',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`World map request failed with HTTP ${response.status}`);
    const collection = await response.json();
    if (collection?.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
      throw new Error('World map response is not a GeoJSON feature collection.');
    }
    state.globeFeatures = collection.features.map((feature) => {
      const properties = feature?.properties || {};
      return {
        properties: {
          iso3: properties.ADM0_A3 || properties.ISO_A3_EH || properties.ISO_A3,
          name: properties.ADMIN || properties.NAME,
        },
        geometry: feature.geometry,
      };
    }).filter((feature) => (
      typeof feature.properties.iso3 === 'string'
      && feature.properties.iso3 !== '-99'
      && typeof feature.properties.name === 'string'
      && feature.geometry
      && ['Polygon', 'MultiPolygon'].includes(feature.geometry.type)
    ));
    recordHealth(service, {
      status: 'ok',
      httpStatus: response.status,
      latency: Math.round(performance.now() - startedAt),
      savedAt: Date.now(),
      message: 'Country boundaries loaded',
    });
    renderGlobe();
  } catch (error) {
    dom['globe-caption'].textContent = 'WORLD MAP UNAVAILABLE · USE COUNTRY SEARCH';
    dom['globe-count'].textContent = '';
    recordHealth(service, {
      status: 'error',
      latency: Math.round(performance.now() - startedAt),
      message: error instanceof Error ? error.message : 'Country map request failed',
    });
    console.error('Interactive world map could not be loaded.', error);
  } finally {
    window.clearTimeout(timeout);
  }
}

function formatNumber(value, options = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', options).format(value);
}

function formatMoney(value, currency, maxDigits = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      notation: value > 100000000 ? 'compact' : 'standard',
      maximumFractionDigits: maxDigits,
    }).format(value);
  } catch (error) {
    console.warn('Currency formatting fell back to a plain number.', error);
    return `${formatNumber(value, { maximumFractionDigits: maxDigits })} ${currency}`;
  }
}

function setStatus(message, isError = false) {
  dom['status-text'].textContent = message;
  dom['live-status'].classList.toggle('is-error', isError);
}

function setDelta(node, message, tone = 'neutral') {
  node.textContent = message;
  node.className = `delta-chip${tone === 'neutral' ? '' : ` ${tone}`}`;
}

function renderMessage(container, message, retry) {
  const box = el('div', 'state-message');
  box.append(el('span', '', message));
  if (retry) {
    const button = el('button', '', 'Retry');
    button.type = 'button';
    button.addEventListener('click', () => refreshDashboard(true));
    box.append(button);
  }
  container.replaceChildren(box);
}

function renderHealth() {
  const rows = SERVICES.map((service) => {
    const status = apiHealth.get(service.key);
    const row = el('div', 'health-row');
    const label = el('div', 'health-service');
    label.append(el('strong', '', service.label), el('span', '', service.host), el('span', '', service.policy));
    const health = el('div', `health-stat ${status.status === 'ok' || status.status === 'cached' ? 'ok' : status.status === 'stale' || status.status === 'checking' ? 'warning' : status.status === 'error' ? 'error' : ''}`);
    const http = status.httpStatus ? `HTTP ${status.httpStatus}` : status.status.toUpperCase();
    const ageMinutes = status.savedAt ? Math.max(1, Math.round((Date.now() - status.savedAt) / 60000)) : 0;
    const ageLabel = ageMinutes >= 1440 ? `${Math.floor(ageMinutes / 1440)}d old` : `${ageMinutes}m old`;
    const latencyLabel = status.latency === null
      ? '—'
      : `${status.latency} ms${status.status === 'cached' ? ' · cache' : status.status === 'stale' ? ` · ${ageLabel}` : ''}`;
    health.append(el('div', '', http), el('div', '', latencyLabel));
    row.title = status.message || service.label;
    row.append(label, health);
    return row;
  });
  dom['health-list'].replaceChildren(...rows);

  const values = [...apiHealth.values()];
  const healthy = values.filter((item) => item.status === 'ok' || item.status === 'cached').length;
  const pending = values.some((item) => item.status === 'checking' || item.status === 'waiting');
  const degraded = values.some((item) => item.status === 'error' || item.status === 'stale');
  dom['health-count'].textContent = `${healthy}/${SERVICES.length} responding${pending ? ' · checking' : ''}`;
  dom['health-dot'].classList.toggle('is-warning', degraded);
}

function renderSparkline(container, values, tone = 'accent') {
  const clean = values.filter((value) => typeof value === 'number' && Number.isFinite(value));
  if (clean.length < 2) {
    container.replaceChildren(el('div', 'sparkline-empty'));
    return;
  }
  const width = 110;
  const height = 40;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const range = max - min || Math.max(Math.abs(max) * .02, .01);
  const points = clean.map((value, index) => ({
    x: index * width / (clean.length - 1),
    y: height - 3 - (value - min) / range * (height - 6),
  }));
  const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none', role: 'presentation' });
  svg.append(svgEl('path', { d: path, fill: 'none', class: `sparkline-path ${tone}`, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
  container.replaceChildren(svg);
}

function parseWorldBank(response) {
  return Array.isArray(response) && Array.isArray(response[1]) ? response[1] : [];
}

function makeCountryDirectory(countryData, worldBankRows) {
  const bankByCode = new Map();
  for (const entry of worldBankRows) {
    if (!entry || typeof entry !== 'object') continue;
    if (entry.region?.id && entry.region.id !== 'NA' && entry.id) bankByCode.set(entry.id, entry);
  }
  const countries = [];
  for (const entry of countryData) {
    if (!entry || typeof entry !== 'object') continue;
    const bank = bankByCode.get(entry.iso3);
    if (!bank || !entry.iso2 || !entry.currency) continue;
    countries.push({
      name: bank.name,
      iso2: entry.iso2,
      iso3: entry.iso3,
      currency: entry.currency,
      region: (bank.region.value || '').trim(),
      incomeLevel: bank.incomeLevel?.value || '',
      capital: bank.capitalCity || '',
      lat: Number(bank.latitude),
      lon: Number(bank.longitude),
      population: null,
      area: null,
    });
  }
  return countries.sort((a, b) => a.name.localeCompare(b.name));
}

function populateRegions() {
  const current = dom['region-filter'].value;
  const regions = [...new Set(state.countries.map((country) => country.region).filter(Boolean))].sort();
  const options = [el('option', '', 'All regions')];
  options[0].value = 'all';
  for (const region of regions) {
    const option = el('option', '', region);
    option.value = region;
    options.push(option);
  }
  dom['region-filter'].replaceChildren(...options);
  if (regions.includes(current)) dom['region-filter'].value = current;
}

function populateCountryOptions(autoSelect = true) {
  const region = dom['region-filter'].value;
  const filtered = state.countries.filter((country) => region === 'all' || country.region === region);
  const options = filtered.map((country) => {
    const option = el('option', '', `${country.name} (${country.currency})`);
    option.value = country.name;
    return option;
  });
  dom['country-options'].replaceChildren(...options);
  if (autoSelect && state.selected && !filtered.some((country) => country.iso3 === state.selected.iso3) && filtered.length) {
    selectCountry(filtered[0]);
  }
}

function populateCompareOptions() {
  if (!state.selected) return;
  const candidates = state.countries.filter((country) => country.iso3 !== state.selected.iso3 && country.currency !== state.selected.currency);
  const options = candidates.map((country) => {
    const option = el('option', '', `${country.name} · ${country.currency}`);
    option.value = country.iso3;
    return option;
  });
  dom['compare-country'].replaceChildren(...options);
  const preferred = candidates.find((country) => country.iso3 === state.compareCountry?.iso3)
    || candidates.find((country) => country.iso3 === 'DEU')
    || candidates[0]
    || null;
  state.compareCountry = preferred;
  if (preferred) dom['compare-country'].value = preferred.iso3;
}

function renderCountryProfile(country) {
  dom['country-code'].textContent = country.iso2 || '—';
  dom['country-name'].textContent = country.name;
  dom['country-region'].textContent = `${country.region || 'Region unavailable'} · Loading profile…`;
  dom['capital'].textContent = country.capital || '—';
  dom['currency-label'].textContent = `${country.currency || '—'} · ${country.name}`;
  dom['population'].textContent = country.population ? formatNumber(country.population, { notation: 'compact', maximumFractionDigits: 1 }) : 'Loading…';
  dom['geo-region'].textContent = country.region || '—';
  dom['income-level'].textContent = country.incomeLevel || '—';
  dom['land-area'].textContent = country.area ? `${formatNumber(country.area, { notation: 'compact', maximumFractionDigits: 1 })} km²` : '—';
  dom['coordinates'].textContent = Number.isFinite(country.lat) && Number.isFinite(country.lon)
    ? `${country.lat.toFixed(2)}°, ${country.lon.toFixed(2)}°`
    : 'Unavailable';
  dom['market-currency'].textContent = country.currency || '—';
  dom['currency-chart-title'].textContent = `Dollar against ${country.currency || 'local currency'}`;
  dom['chart-unit-label'].textContent = `USD / ${country.currency || '—'}`;
  dom['feed-country'].textContent = country.name.toUpperCase();
}

function setKpiLoading(isLoading) {
  for (const id of ['fx-value', 'inflation-value', 'gdp-value', 'bitcoin-value']) {
    dom[id].classList.toggle('is-loading', isLoading);
  }
}

function selectCountry(country, force = false) {
  if (!country || (state.selected?.iso3 === country.iso3 && !force)) return;
  if (dom['region-filter'].value !== 'all' && country.region !== dom['region-filter'].value) {
    dom['region-filter'].value = country.region || 'all';
    populateCountryOptions(false);
  }
  state.selected = country;
  dom['country-search'].value = country.name;
  setKpiLoading(true);
  setTrendLoading();
  renderCountryProfile(country);
  centerGlobeOnCountry(country);
  populateCompareOptions();
  loadCountryData(country, force);
}

function previousDaysIso(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

async function fetchIndicator(country, indicator, signal, force) {
  const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(country.iso3)}/indicator/${indicator}?format=json&per_page=12`;
  const data = await fetchJson(url, `wb:${country.iso3}:${indicator}`, CACHE_TTL.indicator, signal, force);
  const rows = parseWorldBank(data)
    .filter((row) => row && typeof row.value === 'number' && Number.isFinite(row.value))
    .sort((a, b) => Number(a.date) - Number(b.date));
  return {
    latest: rows[rows.length - 1] || null,
    previous: rows[rows.length - 2] || null,
    series: rows,
  };
}

async function fetchCountryRanking(indicator, force) {
  const endYear = new Date().getUTCFullYear();
  const startYear = endYear - 5;
  const url = `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&date=${startYear}:${endYear}&per_page=20000`;
  return fetchJson(url, `wb:ranking:${indicator}:${startYear}:${endYear}`, CACHE_TTL.indicator, null, force);
}

async function fetchProfile(country, signal, force) {
  if (!Number.isFinite(country.lat) || !Number.isFinite(country.lon)) throw new Error('Country reference coordinates unavailable.');
  const query = `latitude=${encodeURIComponent(country.lat)}&longitude=${encodeURIComponent(country.lon)}&localityLanguage=en`;
  const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`;
  return fetchJson(url, `geo:${country.iso3}`, CACHE_TTL.profile, signal, force);
}

async function fetchFxHistory(currency, days, signal, force) {
  if (!FRANKFURTER_CURRENCIES.has(currency)) return null;
  const from = previousDaysIso(days + 5);
  const to = new Date().toISOString().slice(0, 10);
  const url = `https://api.frankfurter.dev/v1/${from}..${to}?from=USD&to=${encodeURIComponent(currency)}`;
  return fetchJson(url, `fx-history:${currency}:${from}:${to}`, CACHE_TTL.history, signal, force);
}

function historyPoints(history, currency, days) {
  if (!history?.rates) return [];
  const cutoff = previousDaysIso(days);
  return Object.entries(history.rates)
    .filter(([date]) => date >= cutoff)
    .map(([date, rates]) => ({ date, value: rates[currency] }))
    .filter((point) => typeof point.value === 'number' && Number.isFinite(point.value))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function updateFx(exchange, country) {
  state.exchangeData = exchange;
  const rate = exchange?.rates?.[country.currency];
  if (typeof rate !== 'number') {
    dom['fx-value'].textContent = '—';
    dom['fx-foot'].textContent = `No USD/${country.currency || 'local'} quote in the reference feed.`;
    return;
  }
  dom['fx-value'].textContent = formatNumber(rate, { maximumFractionDigits: rate > 100 ? 2 : 4 });
  dom['fx-foot'].textContent = `${country.currency} · updated ${exchange.time_last_update_utc || 'per provider schedule'}`;
  dom['fx-source'].textContent = 'EXCHANGERATE-API';
}

function setMetricFailure(valueId, deltaId, footId, message) {
  dom[valueId].textContent = '—';
  dom[footId].textContent = message;
  setDelta(dom[deltaId], 'Unavailable');
}

function setSeriesDelta(node, latest, previous, mode) {
  if (!latest || !previous || previous.value === 0) {
    setDelta(node, 'Annual series');
    return;
  }
  const change = ((latest.value - previous.value) / Math.abs(previous.value)) * 100;
  if (mode === 'inflation') {
    const points = latest.value - previous.value;
    setDelta(node, `${points > 0 ? '+' : ''}${points.toFixed(1)} pp YoY`, points > 0 ? 'negative' : 'positive');
  } else {
    setDelta(node, `${change > 0 ? '+' : ''}${change.toFixed(1)}% YoY`, change > 0 ? 'positive' : 'negative');
  }
}

function updateMetrics(exchange, coins, inflation, gdp, history, country) {
  const rate = exchange?.rates?.[country.currency];
  const fxPoints = historyPoints(history, country.currency, state.rangeDays);
  if (typeof rate === 'number') {
    dom['fx-value'].textContent = formatNumber(rate, { maximumFractionDigits: rate > 100 ? 2 : 4 });
    dom['fx-foot'].textContent = `${country.currency} · updated ${exchange.time_last_update_utc || 'per provider schedule'}`;
    if (fxPoints.length > 1) {
      const change = ((fxPoints.at(-1).value - fxPoints[0].value) / fxPoints[0].value) * 100;
      setDelta(dom['fx-delta'], `${change > 0 ? '+' : ''}${change.toFixed(2)}% USD`, change > 0 ? 'negative' : 'positive');
      renderSparkline(dom['fx-sparkline'], fxPoints.map((point) => point.value), 'accent');
    } else {
      setDelta(dom['fx-delta'], 'No FX trend');
      renderSparkline(dom['fx-sparkline'], []);
    }
  } else {
    dom['fx-value'].textContent = '—';
    dom['fx-foot'].textContent = `No USD/${country.currency} quote in the reference feed.`;
    setDelta(dom['fx-delta'], 'Unavailable');
    renderSparkline(dom['fx-sparkline'], []);
  }

  if (inflation?.latest) {
    dom['inflation-value'].textContent = `${formatNumber(inflation.latest.value, { maximumFractionDigits: 2 })}%`;
    dom['inflation-foot'].textContent = `World Bank · ${inflation.latest.date} annual`;
    setSeriesDelta(dom['inflation-delta'], inflation.latest, inflation.previous, 'inflation');
    renderSparkline(dom['inflation-sparkline'], inflation.series.map((row) => row.value).slice(-10), 'amber');
  } else {
    setMetricFailure('inflation-value', 'inflation-delta', 'inflation-foot', 'Latest annual observation unavailable.');
    renderSparkline(dom['inflation-sparkline'], []);
  }

  if (gdp?.latest) {
    dom['gdp-value'].textContent = formatMoney(gdp.latest.value, 'USD', 0);
    dom['gdp-foot'].textContent = `World Bank · ${gdp.latest.date} current US dollars`;
    setSeriesDelta(dom['gdp-delta'], gdp.latest, gdp.previous, 'gdp');
    renderSparkline(dom['gdp-sparkline'], gdp.series.map((row) => row.value).slice(-10), 'emerald');
  } else {
    setMetricFailure('gdp-value', 'gdp-delta', 'gdp-foot', 'Latest annual observation unavailable.');
    renderSparkline(dom['gdp-sparkline'], []);
  }

  const bitcoin = coins.find((coin) => coin.id === 'bitcoin');
  if (bitcoin) {
    const localRate = rate;
    const localPrice = typeof localRate === 'number' ? bitcoin.current_price * localRate : null;
    dom['bitcoin-value'].textContent = localPrice === null
      ? formatMoney(bitcoin.current_price, 'USD', 0)
      : formatMoney(localPrice, country.currency, 0);
    dom['bitcoin-foot'].textContent = localPrice === null
      ? 'Local conversion unavailable · shown in USD'
      : `${formatMoney(bitcoin.current_price, 'USD', 0)} spot · indicative conversion`;
    const change = bitcoin.price_change_percentage_24h;
    setDelta(dom['bitcoin-delta'], `${change > 0 ? '+' : ''}${formatNumber(change, { maximumFractionDigits: 2 })}% 24H`, change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral');
    renderSparkline(dom['bitcoin-sparkline'], bitcoin.sparkline_in_7d?.price || [], change >= 0 ? 'emerald' : 'coral');
  } else {
    setMetricFailure('bitcoin-value', 'bitcoin-delta', 'bitcoin-foot', 'Market price unavailable.');
    renderSparkline(dom['bitcoin-sparkline'], []);
  }
}

function addChartLegend(label, colorClass) {
  const item = el('span', 'legend-item');
  item.append(el('i', `legend-swatch ${colorClass}`), el('span', '', label));
  return item;
}

function renderSeriesPlot(container, series, options = {}) {
  const plotted = series.map((item) => ({
    ...item,
    points: item.points.filter((point) => typeof point.value === 'number' && Number.isFinite(point.value)),
  })).filter((item) => item.points.length > 1);
  if (!plotted.length) {
    container.replaceChildren(el('p', 'trend-empty', options.emptyMessage || 'Not enough observations to draw this trend.'));
    return null;
  }

  const width = options.width || 520;
  const height = options.height || 176;
  const left = options.showYAxis === false ? 8 : 48;
  const right = width - 10;
  const top = 12;
  const bottom = height - 24;
  const values = plotted.flatMap((item) => item.points.map((point) => point.value));
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    const padding = Math.abs(max) * .03 || 1;
    min -= padding;
    max += padding;
  } else {
    const padding = (max - min) * .08;
    min -= padding;
    max += padding;
  }
  const span = max - min;
  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    preserveAspectRatio: 'none',
    role: 'img',
    'aria-label': options.ariaLabel || 'Economic data trend chart',
  });
  for (let index = 0; index < 4; index += 1) {
    const ratio = index / 3;
    const y = top + ratio * (bottom - top);
    const value = max - ratio * span;
    svg.append(svgEl('line', {
      x1: left,
      y1: y,
      x2: right,
      y2: y,
      stroke: 'var(--chart-grid)',
      'stroke-width': 1,
    }));
    if (options.showYAxis !== false) {
      svg.append(svgEl('text', {
        x: left - 7,
        y: y + 3,
        class: 'trend-y-label',
        'text-anchor': 'end',
      }, options.formatAxis ? options.formatAxis(value) : formatNumber(value, { maximumFractionDigits: 1 })));
    }
  }

  for (const item of plotted) {
    const points = item.points.map((point, index) => ({
      ...point,
      x: left + (right - left) * index / (item.points.length - 1),
      y: bottom - (point.value - min) / span * (bottom - top),
    }));
    const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
    if (options.fillSingle && plotted.length === 1) {
      svg.append(svgEl('path', {
        d: `${path} L${right},${bottom} L${left},${bottom} Z`,
        fill: options.fillColor || 'var(--chart-fill)',
      }));
    }
    svg.append(svgEl('path', {
      d: path,
      fill: 'none',
      stroke: item.color || 'var(--accent)',
      'stroke-width': item.strokeWidth || 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'vector-effect': 'non-scaling-stroke',
    }));
    const interval = Math.max(1, Math.floor(points.length / 14));
    points.forEach((point, index) => {
      if (index % interval !== 0 && index !== points.length - 1) return;
      const marker = svgEl('circle', {
        cx: point.x,
        cy: point.y,
        r: index === points.length - 1 ? 3 : 2,
        fill: item.color || 'var(--accent)',
        stroke: 'var(--surface)',
        'stroke-width': 1.4,
      });
      const date = point.date || `sample ${index + 1}`;
      const value = options.formatPoint ? options.formatPoint(point.value) : formatNumber(point.value, { maximumFractionDigits: 2 });
      marker.append(svgEl('title', {}, `${item.label} · ${date} · ${value}`));
      svg.append(marker);
    });
  }
  container.replaceChildren(svg);
  return { min, max, points: plotted[0].points };
}

function setTrendLoading() {
  const charts = ['inflation-trend-chart', 'gdp-trend-chart', 'asset-trend-chart'];
  for (const id of charts) {
    const skeleton = el('div', 'trend-skeleton');
    for (let index = 0; index < 8; index += 1) skeleton.append(el('i'));
    dom[id].replaceChildren(skeleton);
  }
  for (const id of ['inflation-trend-value', 'gdp-trend-value', 'asset-trend-value']) dom[id].textContent = '—';
  dom['inflation-trend-date'].textContent = 'Loading annual series…';
  dom['gdp-trend-date'].textContent = 'Loading annual series…';
  dom['asset-trend-date'].textContent = 'Loading market series…';
  dom['asset-trend-legend'].replaceChildren();
}

function renderTrendCards(country, inflation, gdp, coins) {
  const indicatorCards = [
    {
      data: inflation,
      valueId: 'inflation-trend-value',
      dateId: 'inflation-trend-date',
      chartId: 'inflation-trend-chart',
      startId: 'inflation-trend-start',
      endId: 'inflation-trend-end',
      noteId: 'inflation-trend-note',
      label: 'Annual inflation',
      unit: '%',
      color: 'var(--amber)',
      empty: `${country.name} does not have enough reported inflation observations for a trend.`,
      formatValue: (value) => `${formatNumber(value, { maximumFractionDigits: 2 })}%`,
      formatAxis: (value) => `${value.toFixed(1)}%`,
      formatPoint: (value) => `${formatNumber(value, { maximumFractionDigits: 2 })}%`,
      ariaLabel: `${country.name} annual consumer inflation`,
    },
    {
      data: gdp,
      valueId: 'gdp-trend-value',
      dateId: 'gdp-trend-date',
      chartId: 'gdp-trend-chart',
      startId: 'gdp-trend-start',
      endId: 'gdp-trend-end',
      noteId: 'gdp-trend-note',
      label: 'GDP per capita',
      unit: 'current USD',
      color: 'var(--emerald)',
      empty: `${country.name} does not have enough reported GDP observations for a trend.`,
      formatValue: (value) => formatMoney(value, 'USD', 0),
      formatAxis: (value) => formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 }),
      formatPoint: (value) => formatMoney(value, 'USD', 0),
      ariaLabel: `${country.name} annual GDP per capita in current US dollars`,
    },
  ];

  for (const card of indicatorCards) {
    const points = (card.data?.series || [])
      .filter((row) => typeof row.value === 'number' && Number.isFinite(row.value))
      .map((row) => ({ date: row.date, value: row.value }));
    const latest = card.data?.latest;
    dom[card.valueId].textContent = latest ? card.formatValue(latest.value) : '—';
    dom[card.dateId].textContent = latest ? `Latest report · ${latest.date}` : 'World Bank data unavailable';
    dom[card.noteId].textContent = latest
      ? `${card.label} · ${card.unit} · World Bank annual observations.`
      : `No latest ${card.label.toLowerCase()} report is available for ${country.name}.`;
    const plot = renderSeriesPlot(dom[card.chartId], [{
      label: card.label,
      color: card.color,
      points,
    }], {
      ariaLabel: card.ariaLabel,
      formatAxis: card.formatAxis,
      formatPoint: card.formatPoint,
      emptyMessage: card.empty,
    });
    dom[card.startId].textContent = plot?.points[0]?.date || '—';
    dom[card.endId].textContent = plot?.points.at(-1)?.date || '—';
  }

  const definitions = [
    { id: 'bitcoin', label: 'BTC', color: 'var(--accent)', legend: 'accent' },
    { id: 'ethereum', label: 'ETH', color: 'var(--emerald)', legend: 'emerald' },
    { id: 'tether', label: 'USDT', color: 'var(--amber)', legend: 'amber' },
  ];
  const assetSeries = definitions.flatMap((definition) => {
    const coin = coins.find((item) => item.id === definition.id);
    const prices = coin?.sparkline_in_7d?.price?.filter((value) => typeof value === 'number' && Number.isFinite(value)) || [];
    if (prices.length < 2 || prices[0] <= 0) return [];
    return [{
      label: definition.label,
      color: definition.color,
      points: prices.map((value) => ({ value: value / prices[0] * 100 })),
    }];
  });
  const bitcoinSeries = assetSeries.find((item) => item.label === 'BTC');
  if (bitcoinSeries) {
    const change = bitcoinSeries.points.at(-1).value - 100;
    dom['asset-trend-value'].textContent = `${change > 0 ? '+' : ''}${change.toFixed(2)}%`;
    dom['asset-trend-value'].classList.toggle('negative', change < 0);
    dom['asset-trend-value'].classList.toggle('positive', change >= 0);
    dom['asset-trend-date'].textContent = 'Bitcoin · seven-day movement';
  } else {
    dom['asset-trend-value'].textContent = '—';
    dom['asset-trend-value'].classList.remove('negative', 'positive');
    dom['asset-trend-date'].textContent = 'CoinGecko series unavailable';
  }
  renderSeriesPlot(dom['asset-trend-chart'], assetSeries, {
    ariaLabel: 'Seven-day Bitcoin, Ethereum, and Tether price performance indexed to 100',
    formatAxis: (value) => formatNumber(value, { maximumFractionDigits: 0 }),
    formatPoint: (value) => `index ${formatNumber(value, { maximumFractionDigits: 2 })}`,
    emptyMessage: 'Seven-day digital asset history is not available right now.',
  });
  dom['asset-trend-legend'].replaceChildren(...assetSeries.map((item, index) => (
    addChartLegend(item.label, definitions.find((definition) => definition.label === item.label)?.legend || 'accent')
  )));
  dom['asset-trend-note'].textContent = 'Global USD prices, each series indexed to 100 at the start of the seven-day window.';
}

function renderCountryRanking(container, rows, countries, formatValue, indicator) {
  const countriesByCode = new Map(countries.map((country) => [country.iso3, country]));
  const latestByCountry = new Map();
  for (const row of parseWorldBank(rows)) {
    const country = countriesByCode.get(row.countryiso3code);
    if (!country || typeof row.value !== 'number' || !Number.isFinite(row.value)) continue;
    const current = latestByCountry.get(country.iso3);
    if (!current || Number(row.date) > Number(current.date)) {
      latestByCountry.set(country.iso3, { country, date: row.date, value: row.value });
    }
  }
  const ranked = [...latestByCountry.values()]
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
  if (!ranked.length) {
    renderRankingMessage(container, 'No recent country observations are available.');
    return;
  }

  const entries = ranked.map((item, index) => {
    const row = el('li', 'ranking-row');
    row.append(el('span', 'ranking-position', String(index + 1).padStart(2, '0')));
    const country = el('span', 'ranking-country');
    country.append(el('strong', '', item.country.name), el('small', 'ranking-year', item.date));
    const value = el('span', `ranking-value${indicator === 'growth' ? (item.value < 0 ? ' negative' : ' positive') : ''}`, formatValue(item.value));
    row.append(country, value);
    return row;
  });
  container.replaceChildren(...entries);
}

function renderRankingMessage(container, message, retry = false) {
  const row = el('li', 'ranking-empty', message);
  if (retry) {
    const button = el('button', 'text-button', 'Retry');
    button.type = 'button';
    button.addEventListener('click', () => loadCountryRankings(true));
    row.append(button);
  }
  container.replaceChildren(row);
}

async function loadCountryRankings(force = false) {
  if (!state.rankingCountries.length) {
    for (const id of ['inflation-ranking', 'gdp-ranking', 'growth-ranking']) {
      renderRankingMessage(document.getElementById(id), 'Country directory unavailable; rankings cannot be filtered.');
    }
    return;
  }
  const requestId = ++state.rankingRequestId;
  const definitions = [
    { key: 'inflation', indicator: 'FP.CPI.TOTL.ZG', element: document.getElementById('inflation-ranking'), format: (value) => `${formatNumber(value, { maximumFractionDigits: 2 })}%` },
    { key: 'gdp', indicator: 'NY.GDP.MKTP.CD', element: document.getElementById('gdp-ranking'), format: (value) => formatMoney(value, 'USD', 2) },
    { key: 'growth', indicator: 'NY.GDP.MKTP.KD.ZG', element: document.getElementById('growth-ranking'), format: (value) => `${value > 0 ? '+' : ''}${formatNumber(value, { maximumFractionDigits: 2 })}%` },
  ];
  const results = await Promise.allSettled(definitions.map((item) => fetchCountryRanking(item.indicator, force)));
  if (requestId !== state.rankingRequestId) return;
  results.forEach((result, index) => {
    const definition = definitions[index];
    if (result.status === 'fulfilled') {
      renderCountryRanking(definition.element, result.value, state.rankingCountries, definition.format, definition.key);
    } else {
      console.error(`Country ${definition.key} rankings could not be loaded.`, result.reason);
      renderRankingMessage(definition.element, 'Ranking data unavailable. Try again.', true);
    }
  });
}

function renderMarketFallbackChart(country) {
  const bitcoin = state.cryptoData.find((coin) => coin.id === 'bitcoin');
  const prices = bitcoin?.sparkline_in_7d?.price?.filter((value) => typeof value === 'number' && Number.isFinite(value)) || [];
  if (prices.length < 2) {
    dom['chart-current'].textContent = '—';
    dom['chart-change'].textContent = 'ECB FX history is unavailable for this currency.';
    dom['chart-note'].textContent = 'No market history is available to use as an alternative. The current reference rate remains above.';
    dom['chart-start'].textContent = '—';
    dom['chart-end'].textContent = '—';
    dom['chart-axis-caption'].textContent = 'HISTORY NOT AVAILABLE';
    renderMessage(dom['fx-chart'], `No ${country.currency} FX history or recent Bitcoin series is available.`, null);
    dom['chart-legend'].replaceChildren();
    return null;
  }

  const exchangeRate = state.exchangeData?.rates?.[country.currency];
  const hasLocalRate = typeof exchangeRate === 'number' && Number.isFinite(exchangeRate);
  const displayCurrency = hasLocalRate ? country.currency : 'USD';
  const multiplier = hasLocalRate ? exchangeRate : 1;
  const points = prices.map((price, index) => ({ value: price * multiplier, index }));
  const change = (points.at(-1).value / points[0].value - 1) * 100;
  state.rangeDays = 7;
  dom['range-select'].value = '7';
  dom['range-select'].disabled = true;
  dom['currency-chart-title'].textContent = `Bitcoin in ${displayCurrency}`;
  dom['chart-unit-label'].textContent = `BTC / ${displayCurrency}`;
  dom['chart-current'].textContent = formatMoney(points.at(-1).value, displayCurrency, 0);
  dom['chart-change'].textContent = `BTC ${change > 0 ? '+' : ''}${change.toFixed(2)}% over 7 days`;
  dom['chart-change'].classList.toggle('negative', change < 0);
  dom['chart-axis-caption'].textContent = 'COINGECKO · BTC 7-DAY SPOT SERIES';
  dom['chart-note'].textContent = hasLocalRate
    ? `Frankfurter does not cover ${country.currency}. Bitcoin prices are translated using today's USD/${country.currency} reference; FX movement is not included.`
    : `Frankfurter does not cover ${country.currency}, and no local conversion is available. Showing Bitcoin in USD instead.`;
  dom['chart-start'].textContent = '7D AGO';
  dom['chart-end'].textContent = 'NOW';
  dom['chart-legend'].replaceChildren(addChartLegend(`BTC · ${displayCurrency}`, 'accent'));
  renderSeriesPlot(dom['fx-chart'], [{
    label: `Bitcoin / ${displayCurrency}`,
    color: 'var(--accent)',
    points,
  }], {
    width: 760,
    height: 238,
    showYAxis: false,
    fillSingle: true,
    formatPoint: (value) => formatMoney(value, displayCurrency, 0),
    ariaLabel: `Bitcoin price over seven days shown in ${displayCurrency}`,
  });
  return null;
}

function renderChart(history, compareHistory, country, compareCountry) {
  const primaryPoints = historyPoints(history, country.currency, state.rangeDays);
  if (primaryPoints.length < 2) {
    dom['range-select'].disabled = false;
    return renderMarketFallbackChart(country);
  }

  dom['range-select'].disabled = false;
  const comparePoints = state.compareEnabled && compareCountry
    ? historyPoints(compareHistory, compareCountry.currency, state.rangeDays)
    : [];
  const indexed = state.compareEnabled && comparePoints.length > 1;
  dom['currency-chart-title'].textContent = indexed
    ? 'Relative currency performance'
    : `Dollar against ${country.currency}`;
  const series = [{
    label: `${country.name} · ${country.currency}`,
    points: indexed ? primaryPoints.map((point) => ({ ...point, value: point.value / primaryPoints[0].value * 100 })) : primaryPoints,
    tone: 'primary',
  }];
  if (indexed) {
    series.push({
      label: `${compareCountry.name} · ${compareCountry.currency}`,
      points: comparePoints.map((point) => ({ ...point, value: point.value / comparePoints[0].value * 100 })),
      tone: 'compare',
    });
  }

  const width = 760;
  const height = 238;
  const left = 8;
  const right = 750;
  const top = 14;
  const bottom = 216;
  const values = series.flatMap((item) => item.points.map((point) => point.value));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(Math.abs(max) * .02, .01);
  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    preserveAspectRatio: 'none',
    role: 'img',
    'aria-label': indexed
      ? `${country.name} and ${compareCountry.name} currency trends indexed to 100`
      : `One US dollar in ${country.currency} over the selected time range`,
  });
  for (let index = 0; index < 4; index++) {
    const y = top + index * (bottom - top) / 3;
    svg.append(svgEl('line', { x1: left, y1: y, x2: right, y2: y, stroke: 'var(--chart-grid)', 'stroke-width': 1 }));
  }

  const rendered = [];
  for (const item of series) {
    const points = item.points.map((point, index) => ({
      ...point,
      x: left + (right - left) * index / Math.max(item.points.length - 1, 1),
      y: bottom - (point.value - min) / span * (bottom - top),
    }));
    const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
    if (item.tone === 'primary') {
      svg.append(svgEl('path', { d: `${path} L${right},${bottom} L${left},${bottom} Z`, fill: 'var(--chart-fill)' }));
    }
    svg.append(svgEl('path', {
      d: path,
      fill: 'none',
      stroke: item.tone === 'primary' ? 'var(--accent)' : 'var(--amber)',
      'stroke-width': item.tone === 'primary' ? 2.4 : 1.8,
      'vector-effect': 'non-scaling-stroke',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }));
    const interval = Math.max(1, Math.floor(points.length / 18));
    points.forEach((point, index) => {
      if (index % interval !== 0 && index !== points.length - 1) return;
      const dot = svgEl('circle', {
        cx: point.x,
        cy: point.y,
        r: index === points.length - 1 ? 3.2 : 2,
        fill: item.tone === 'primary' ? 'var(--accent)' : 'var(--amber)',
        stroke: 'var(--surface)',
        'stroke-width': 1.5,
      });
      dot.append(svgEl('title', {}, `${point.date}: ${item.label} ${formatNumber(point.value, { maximumFractionDigits: 4 })}`));
      svg.append(dot);
    });
    rendered.push({ ...item, points });
  }

  dom['fx-chart'].replaceChildren(svg);
  dom['chart-legend'].replaceChildren(
    addChartLegend(indexed ? `${country.name} · indexed` : `USD / ${country.currency}`, 'primary'),
    ...(indexed ? [addChartLegend(`${compareCountry.name} · indexed`, 'compare')] : [])
  );
  dom['chart-start'].textContent = primaryPoints[0].date;
  dom['chart-end'].textContent = primaryPoints[primaryPoints.length - 1].date;
  dom['chart-axis-caption'].textContent = 'DAILY ECB REFERENCE OBSERVATIONS';

  const currentPoint = primaryPoints.at(-1);
  const primaryChange = (currentPoint.value / primaryPoints[0].value - 1) * 100;
  dom['chart-current'].textContent = indexed
    ? `100 → ${formatNumber(currentPoint.value / primaryPoints[0].value * 100, { maximumFractionDigits: 2 })}`
    : formatNumber(currentPoint.value, { maximumFractionDigits: currentPoint.value > 100 ? 2 : 4 });
  if (indexed) {
    const compareChange = (comparePoints.at(-1).value / comparePoints[0].value - 1) * 100;
    dom['chart-change'].textContent = `${country.currency} ${primaryChange > 0 ? '+' : ''}${primaryChange.toFixed(2)}% · ${compareCountry.currency} ${compareChange > 0 ? '+' : ''}${compareChange.toFixed(2)}%`;
    dom['chart-unit-label'].textContent = 'INDEXED TO 100';
    dom['chart-note'].textContent = 'Each series starts at 100; relative change is comparable, not absolute FX value. Daily ECB reference observations.';
  } else {
    dom['chart-change'].textContent = `USD ${Math.abs(primaryChange).toFixed(2)}% ${primaryChange > 0 ? 'stronger' : primaryChange < 0 ? 'weaker' : 'unchanged'} over ${state.rangeDays} days`;
    dom['chart-unit-label'].textContent = `USD / ${country.currency}`;
    dom['chart-note'].textContent = state.compareEnabled && compareCountry
      ? `${compareCountry.currency} comparison history is unavailable; showing ${country.currency} alone. Frankfurter ECB daily references.`
      : `Frankfurter · ${primaryPoints.length} daily ECB reference observations. Weekends and market holidays are omitted.`;
  }
  dom['chart-change'].classList.toggle('negative', primaryChange > 0);
  return { primaryChange, comparePoints, primaryPoints, indexed, rendered };
}

function renderCrypto(coins, exchange, country) {
  if (!Array.isArray(coins) || !coins.length) {
    renderMessage(dom['asset-list'], 'Market data unavailable. Retry the feed.', true);
    return;
  }
  const localRate = exchange?.rates?.[country.currency];
  const rows = coins.map((coin) => {
    const code = String(coin.symbol || '').toUpperCase();
    const row = el('div', 'asset-row');
    const main = el('div', 'asset-main');
    main.append(el('span', 'asset-symbol', code.slice(0, 3)), el('span', 'asset-name-wrap'));
    const nameWrap = main.lastElementChild;
    nameWrap.append(el('span', 'asset-name', coin.name || code), el('span', 'asset-code', code));
    const quote = el('div', 'asset-quote');
    const localPrice = typeof localRate === 'number' ? coin.current_price * localRate : null;
    const change = Number(coin.price_change_percentage_24h) || 0;
    quote.append(
      el('span', 'asset-price', localPrice === null ? `${formatMoney(coin.current_price, 'USD')} · USD` : formatMoney(localPrice, country.currency)),
      el('span', `asset-change ${change >= 0 ? 'positive' : 'negative'}`, `${change >= 0 ? '+' : ''}${formatNumber(change, { maximumFractionDigits: 2 })}% · 24H`)
    );
    row.append(main, quote);
    return row;
  });
  dom['asset-list'].replaceChildren(...rows);
  const latest = coins.map((coin) => coin.last_updated).filter(Boolean).sort().pop();
  dom['market-updated'].textContent = latest
    ? new Date(latest).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' })
    : 'LATEST';
}

function renderCountryDetail(country, profile, population, area) {
  if (population?.latest?.value) country.population = population.latest.value;
  if (area?.latest?.value) country.area = area.latest.value;
  dom['population'].textContent = country.population ? formatNumber(country.population, { notation: 'compact', maximumFractionDigits: 1 }) : 'Not reported';
  dom['land-area'].textContent = country.area ? `${formatNumber(country.area, { notation: 'compact', maximumFractionDigits: 1 })} km²` : 'Not reported';
  const locality = profile?.city || profile?.locality;
  const subregion = profile?.principalSubdivision;
  dom['geo-locality'].textContent = locality
    ? `Reference point near ${[locality, subregion].filter(Boolean).join(', ')}. Coordinates are illustrative country references, not city-centre GPS.`
    : 'Coordinates are World Bank country reference points; the globe is illustrative.';
  dom['country-region'].textContent = `${country.region || 'Region unavailable'} · ${country.incomeLevel || 'Income class unavailable'}`;
}

function renderInsights(country, inflation, crypto, fxResult) {
  const inflationValue = inflation?.latest?.value;
  const bitcoin = crypto.find((coin) => coin.id === 'bitcoin');
  const cryptoChange = bitcoin?.price_change_percentage_24h;
  const fxChange = fxResult?.primaryChange;
  const currency = country.currency;
  let tone = 'ANALYTICAL READ';
  let toneClass = '';
  let insight;

  if (typeof inflationValue === 'number' && inflationValue >= 5 && typeof fxChange === 'number' && fxChange > 1) {
    tone = 'COST PRESSURE WATCH';
    toneClass = 'warning';
    insight = `${country.name} reports ${inflationValue.toFixed(1)}% annual inflation while the USD gained ${fxChange.toFixed(2)}% against ${currency} over ${state.rangeDays} days. These concurrent signals may matter for import costs; they do not establish causation.`;
  } else if (typeof fxChange === 'number' && typeof cryptoChange === 'number') {
    const fxDirection = fxChange > 0 ? 'strengthened' : fxChange < 0 ? 'weakened' : 'was broadly unchanged';
    const btcDirection = cryptoChange > 0 ? 'rose' : cryptoChange < 0 ? 'fell' : 'was broadly unchanged';
    const inflationCopy = typeof inflationValue === 'number' ? ` Annual inflation was ${inflationValue.toFixed(1)}% in ${inflation.latest.date}.` : '';
    insight = `Over ${state.rangeDays} days the USD ${fxDirection} ${Math.abs(fxChange).toFixed(2)}% against ${currency}; Bitcoin ${btcDirection} ${Math.abs(cryptoChange).toFixed(2)}% in its 24-hour window.${inflationCopy} Timeframes differ; read these as context, not a causal link.`;
  } else if (typeof inflationValue === 'number') {
    tone = 'MACRO SNAPSHOT';
    insight = `${country.name}'s latest reported consumer inflation is ${inflationValue.toFixed(2)}% (${inflation.latest.date}). FX and market signals are shown alongside this annual observation for context.`;
  } else {
    tone = 'SIGNALS LOADING';
    insight = 'Waiting for at least two independent data sources before writing a cross-market observation.';
  }
  dom['insight-status'].textContent = tone;
  dom['insight-status'].className = `insight-status ${toneClass}`;
  dom['insight-mark'].className = `insight-mark ${toneClass}`;
  dom['insight-body'].className = `insight-body ${toneClass}`;
  dom['insight-copy'].textContent = insight;
}

function renderEventFeed(country, exchange, inflation, gdp, crypto, chart) {
  const now = new Date();
  const items = [];
  const rate = exchange?.rates?.[country.currency];
  if (typeof rate === 'number') {
    const tone = typeof chart?.primaryChange === 'number'
      ? chart.primaryChange > 0 ? 'negative' : 'positive'
      : 'neutral';
    items.push({ tone, source: 'FX REFERENCE', text: `USD / ${country.currency} at ${formatNumber(rate, { maximumFractionDigits: rate > 100 ? 2 : 4 })} · ${exchange.time_last_update_utc || 'daily snapshot'}` });
  }
  if (inflation?.latest) {
    items.push({ tone: inflation.latest.value >= 5 ? 'warning' : 'neutral', source: 'WORLD BANK · CPI', text: `${country.name} inflation ${formatNumber(inflation.latest.value, { maximumFractionDigits: 2 })}% · ${inflation.latest.date} observation` });
  }
  if (gdp?.latest) {
    items.push({ tone: 'positive', source: 'WORLD BANK · GDP', text: `GDP per capita ${formatMoney(gdp.latest.value, 'USD', 0)} · ${gdp.latest.date} observation` });
  }
  const bitcoin = crypto.find((coin) => coin.id === 'bitcoin');
  if (bitcoin) {
    const change = Number(bitcoin.price_change_percentage_24h) || 0;
    items.push({ tone: change >= 0 ? 'positive' : 'negative', source: 'COINGECKO · BTC', text: `Bitcoin ${change >= 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(2)}% over 24 hours · global market` });
  }
  if (!items.length) {
    const empty = el('li', 'event-item', 'No source events to display yet.');
    dom['event-feed'].replaceChildren(empty);
    return;
  }

  const makeItem = (item) => {
    const row = el('li', 'event-item');
    row.dataset.tone = item.tone;
    row.append(el('span', 'event-time', `${item.source} · ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`));
    row.append(el('span', 'event-text', item.text));
    return row;
  };
  const rows = items.map(makeItem);
  const duplicateRows = items.map((item) => {
    const row = makeItem(item);
    row.setAttribute('aria-hidden', 'true');
    return row;
  });
  dom['event-feed'].replaceChildren(...rows, ...duplicateRows);
  dom['event-feed'].classList.toggle('is-paused', state.tickerPaused);
  dom['feed-updated'].textContent = `UPDATED ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

async function loadCountryData(country, force = false) {
  if (state.controller) state.controller.abort();
  const controller = new AbortController();
  state.controller = controller;
  const requestId = ++state.requestId;
  const { signal } = controller;
  setStatus(`SYNCING ${country.name.toUpperCase()}`);

  const requests = [
    fetchJson(API.exchangeRates, 'exchangeRates:USD', CACHE_TTL.exchangeRates, signal, force),
    fetchJson(API.crypto, 'crypto:market', CACHE_TTL.crypto, signal, force),
    fetchIndicator(country, 'FP.CPI.TOTL.ZG', signal, force),
    fetchIndicator(country, 'NY.GDP.PCAP.CD', signal, force),
    fetchIndicator(country, 'SP.POP.TOTL', signal, force),
    fetchIndicator(country, 'AG.LND.TOTL.K2', signal, force),
    fetchProfile(country, signal, force),
    fetchFxHistory(country.currency, state.rangeDays, signal, force),
  ];
  if (state.compareEnabled && state.compareCountry) {
    requests.push(fetchFxHistory(state.compareCountry.currency, state.rangeDays, signal, force));
  } else {
    requests.push(Promise.resolve(null));
  }
  const results = await Promise.allSettled(requests);
  if (signal.aborted || requestId !== state.requestId) return;

  const [exchangeRes, cryptoRes, inflationRes, gdpRes, populationRes, areaRes, profileRes, historyRes, compareHistoryRes] = results;
  const fulfilled = (result) => result.status === 'fulfilled';
  state.exchangeData = fulfilled(exchangeRes) ? exchangeRes.value : null;
  state.cryptoData = fulfilled(cryptoRes) && Array.isArray(cryptoRes.value) ? cryptoRes.value : [];
  state.inflation = fulfilled(inflationRes) ? inflationRes.value : null;
  state.gdp = fulfilled(gdpRes) ? gdpRes.value : null;
  state.fxHistory = fulfilled(historyRes) ? historyRes.value : null;
  state.compareHistory = fulfilled(compareHistoryRes) ? compareHistoryRes.value : null;

  if (!fulfilled(exchangeRes)) {
    dom['fx-value'].textContent = '—';
    dom['fx-foot'].textContent = 'Reference-rate feed unavailable.';
    setDelta(dom['fx-delta'], 'Unavailable');
    renderSparkline(dom['fx-sparkline'], []);
  }
  if (!fulfilled(cryptoRes)) {
    renderMessage(dom['asset-list'], 'Market data unavailable. Try refresh.', true);
    setMetricFailure('bitcoin-value', 'bitcoin-delta', 'bitcoin-foot', 'Market data unavailable.');
    renderSparkline(dom['bitcoin-sparkline'], []);
  } else {
    renderCrypto(state.cryptoData, state.exchangeData, country);
  }
  if (!fulfilled(inflationRes)) {
    state.inflation = null;
    setMetricFailure('inflation-value', 'inflation-delta', 'inflation-foot', 'World Bank observation unavailable.');
    renderSparkline(dom['inflation-sparkline'], []);
  }
  if (!fulfilled(gdpRes)) {
    state.gdp = null;
    setMetricFailure('gdp-value', 'gdp-delta', 'gdp-foot', 'World Bank observation unavailable.');
    renderSparkline(dom['gdp-sparkline'], []);
  }

  updateMetrics(state.exchangeData, state.cryptoData, state.inflation, state.gdp, state.fxHistory, country);
  const profile = fulfilled(profileRes) ? profileRes.value : null;
  renderCountryDetail(country, profile, fulfilled(populationRes) ? populationRes.value : null, fulfilled(areaRes) ? areaRes.value : null);
  const chart = renderChart(state.fxHistory, state.compareHistory, country, state.compareCountry);
  renderTrendCards(country, state.inflation, state.gdp, state.cryptoData);
  renderInsights(country, state.inflation, state.cryptoData, chart);
  renderEventFeed(country, state.exchangeData, state.inflation, state.gdp, state.cryptoData, chart);
  setKpiLoading(false);

  const rejected = results.filter((result) => result.status === 'rejected').length;
  const stale = [...apiHealth.values()].some((item) => item.status === 'stale');
  const updated = new Date();
  dom['updated-at'].textContent = `SYNC ${updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
  setStatus(
    rejected ? `${country.name.toUpperCase()} · DEGRADED` : stale || state.directoryFallback ? `${country.name.toUpperCase()} · CACHED FALLBACK` : `${country.name.toUpperCase()} · LIVE`,
    rejected > 0 || stale || state.directoryFallback
  );
}

async function bootDashboard(force = false) {
  setStatus('LOADING COUNTRY DIRECTORY');
  dom['country-search'].disabled = true;
  dom['region-filter'].disabled = true;

  const results = await Promise.allSettled([
    fetchJson(API.countries, 'countries:currency', CACHE_TTL.countries, null, force),
    fetchJson(API.worldBankCountries, 'worldbank:countries', CACHE_TTL.countries, null, force),
  ]);
  const countryResult = results[0];
  const bankResult = results[1];
  const directoryData = countryResult.status === 'fulfilled' && !countryResult.value.error && Array.isArray(countryResult.value.data)
    ? countryResult.value.data
    : [];
  const bankRows = bankResult.status === 'fulfilled' ? parseWorldBank(bankResult.value) : [];
  const discovered = makeCountryDirectory(directoryData, bankRows);
  state.directoryFallback = discovered.length === 0;
  state.rankingCountries = bankRows
    .filter((country) => country?.id && country.region?.id && country.region.id !== 'NA' && country.name)
    .map((country) => ({ iso3: country.id, name: country.name }));
  state.countries = discovered.length ? discovered : FALLBACK_COUNTRIES.slice();
  loadCountryRankings(force);
  dom['country-search'].disabled = false;
  dom['region-filter'].disabled = false;
  populateRegions();
  populateCountryOptions();

  const preferred = state.countries.find((country) => country.iso3 === 'JPN') || state.countries[0];
  if (preferred) {
    const compare = state.countries.find((country) => country.iso3 === 'DEU') || state.countries.find((country) => country.currency !== preferred.currency);
    state.compareCountry = compare || null;
    dom['region-filter'].value = 'all';
    populateCountryOptions();
    selectCountry(preferred);
  } else {
    setStatus('NO COUNTRY DATA AVAILABLE', true);
  }
}

async function refreshDashboard(force = true) {
  if (state.selected) await Promise.all([loadCountryData(state.selected, force), loadCountryRankings(force)]);
  else await bootDashboard(force);
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === 'dark';
  dom['theme-toggle'].setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  document.querySelector('meta[name="theme-color"]').content = isDark ? '#0b090a' : '#f7f4f2';
  try {
    localStorage.setItem('fieldnotes-theme', theme);
  } catch (error) {
    console.warn('Theme preference could not be saved.', error);
  }
}

function downloadCsv() {
  const country = state.selected;
  if (!country) {
    setStatus('NO COUNTRY SELECTED TO EXPORT', true);
    return;
  }
  const exchange = state.exchangeData;
  const rate = exchange?.rates?.[country.currency];
  const bitcoin = state.cryptoData.find((coin) => coin.id === 'bitcoin');
  const rows = [
    ['Fieldnotes economic pulse', 'Value', 'Unit', 'Source', 'Observation'],
    ['Country', country.name, '', 'World Bank / CountriesNow', country.iso3],
    ['Region', country.region, '', 'World Bank', ''],
    ['Currency', country.currency, '', 'CountriesNow', ''],
    ['USD reference rate', rate ?? '', `${country.currency} per USD`, 'ExchangeRate-API Open Access', exchange?.time_last_update_utc || ''],
    ['Inflation', state.inflation?.latest?.value ?? '', '%', 'World Bank', state.inflation?.latest?.date || ''],
    ['GDP per capita', state.gdp?.latest?.value ?? '', 'current USD', 'World Bank', state.gdp?.latest?.date || ''],
    ['Bitcoin spot', bitcoin?.current_price ?? '', 'USD', 'CoinGecko', bitcoin?.last_updated || ''],
    ['Bitcoin 24h change', bitcoin?.price_change_percentage_24h ?? '', '%', 'CoinGecko', '24 hour window'],
    ['Exported at', new Date().toISOString(), '', 'Fieldnotes', ''],
  ];
  const csv = rows.map((row) => row.map((field) => `"${String(field).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = el('a');
  link.href = url;
  link.download = `fieldnotes-${country.iso3.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function onCountrySearch() {
  const query = dom['country-search'].value.trim().toLocaleLowerCase();
  const country = state.countries.find((item) => item.name.toLocaleLowerCase() === query);
  if (!country) {
    dom['country-search'].value = state.selected?.name || '';
    setStatus('SELECT A COUNTRY FROM THE LIST', true);
    return;
  }
  if (dom['region-filter'].value !== 'all' && country.region !== dom['region-filter'].value) {
    dom['region-filter'].value = country.region;
    populateCountryOptions(false);
  }
  selectCountry(country);
}

dom['region-filter'].addEventListener('change', populateCountryOptions);
dom['country-search'].addEventListener('change', onCountrySearch);
dom['country-search'].addEventListener('keydown', (event) => {
  if (event.key === 'Enter') onCountrySearch();
});
dom['world-globe'].addEventListener('click', (event) => {
  if (state.globeSuppressClick) {
    state.globeSuppressClick = false;
    return;
  }
  if (!(event.target instanceof Element)) return;
  const path = event.target.closest('.globe-country.is-selectable');
  if (!path) return;
  const country = state.countries.find((item) => item.iso3 === path.getAttribute('data-country-code'));
  if (country) selectCountry(country);
});
dom['world-globe'].addEventListener('keydown', (event) => {
  if (!['Enter', ' '].includes(event.key) || !(event.target instanceof Element)) return;
  const path = event.target.closest('.globe-country.is-selectable');
  if (!path) return;
  event.preventDefault();
  const country = state.countries.find((item) => item.iso3 === path.getAttribute('data-country-code'));
  if (country) selectCountry(country);
});
dom['world-globe'].addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  state.globeSuppressClick = false;
  state.globeDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    lastX: event.clientX,
    lastY: event.clientY,
    moved: false,
  };
});
document.addEventListener('pointermove', (event) => {
  const drag = state.globeDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  const totalMovement = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
  if (totalMovement > 4 && !drag.moved) {
    drag.moved = true;
    dom['world-globe'].setPointerCapture(event.pointerId);
  }
  if (!drag.moved) return;
  const diameter = Math.max(dom['world-globe'].getBoundingClientRect().width, 1);
  state.globeCenterLon = normalizedLongitude(state.globeCenterLon - ((event.clientX - drag.lastX) / diameter) * 180);
  state.globeCenterLat = Math.max(-80, Math.min(80, state.globeCenterLat + ((event.clientY - drag.lastY) / diameter) * 180));
  drag.lastX = event.clientX;
  drag.lastY = event.clientY;
  renderGlobe();
});
function finishGlobeDrag(event) {
  const drag = state.globeDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  state.globeDrag = null;
  if (drag.moved) state.globeSuppressClick = true;
}
document.addEventListener('pointerup', finishGlobeDrag);
document.addEventListener('pointercancel', finishGlobeDrag);
dom['globe-reset'].addEventListener('click', () => {
  if (state.selected) centerGlobeOnCountry(state.selected);
  else {
    state.globeCenterLon = 0;
    state.globeCenterLat = 0;
    renderGlobe();
  }
});
dom['refresh-button'].addEventListener('click', () => refreshDashboard(true));
dom['export-button'].addEventListener('click', downloadCsv);
dom['theme-toggle'].addEventListener('click', () => {
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});
dom['range-select'].addEventListener('change', () => {
  state.rangeDays = Number(dom['range-select'].value) || 30;
  if (state.selected) loadCountryData(state.selected);
});
dom['compare-mode'].addEventListener('change', () => {
  state.compareEnabled = dom['compare-mode'].checked;
  dom['compare-country'].disabled = !state.compareEnabled || !state.compareCountry;
  if (state.selected) loadCountryData(state.selected);
});
dom['compare-country'].addEventListener('change', () => {
  state.compareCountry = state.countries.find((country) => country.iso3 === dom['compare-country'].value) || null;
  if (state.selected && state.compareEnabled) loadCountryData(state.selected);
});
dom['ticker-toggle'].addEventListener('click', () => {
  state.tickerPaused = !state.tickerPaused;
  dom['event-feed'].classList.toggle('is-paused', state.tickerPaused);
  dom['ticker-toggle'].textContent = state.tickerPaused ? 'Resume' : 'Pause';
  dom['ticker-toggle'].setAttribute('aria-pressed', String(state.tickerPaused));
});

try {
  const savedTheme = localStorage.getItem('fieldnotes-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;
} catch (error) {
  console.warn('Saved theme preference could not be read.', error);
}
const initialTheme = document.documentElement.dataset.theme;
dom['theme-toggle'].setAttribute('aria-label', initialTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
document.querySelector('meta[name="theme-color"]').content = initialTheme === 'dark' ? '#0b090a' : '#f7f4f2';

renderHealth();
loadGlobeData();
bootDashboard();
window.setInterval(() => {
  if (state.selected && document.visibilityState === 'visible') loadCountryData(state.selected);
}, 5 * 60 * 1000);
