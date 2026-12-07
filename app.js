'use strict';

const API = {
  countries: 'https://countriesnow.space/api/v0.1/countries/currency',
  worldBankCountries: 'https://api.worldbank.org/v2/country?format=json&per_page=300',
  exchangeRates: 'https://open.er-api.com/v6/latest/USD',
  crypto: 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin%2Cethereum%2Ctether&price_change_percentage=24h',
};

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

const state = {
  countries: [],
  selected: null,
  controller: null,
  requestId: 0,
  exchangeData: null,
  cryptoData: null,
};

const cache = new Map();
const CACHE_TTL = {
  countries: 24 * 60 * 60 * 1000,
  exchangeRates: 30 * 60 * 1000,
  crypto: 3 * 60 * 1000,
  profile: 24 * 60 * 60 * 1000,
  indicator: 12 * 60 * 60 * 1000,
  history: 6 * 60 * 60 * 1000,
};

const dom = Object.fromEntries([
  'status-text', 'updated-at', 'refresh-button', 'region-filter', 'country-search', 'country-options',
  'country-code', 'country-name', 'country-region', 'capital', 'currency-label', 'population', 'coordinates',
  'fx-source', 'fx-value', 'fx-foot', 'inflation-value', 'inflation-foot', 'gdp-value', 'gdp-foot',
  'bitcoin-value', 'bitcoin-foot', 'chart-currency', 'chart-current', 'chart-change', 'fx-chart',
  'chart-start', 'chart-end', 'chart-note', 'market-currency', 'asset-list', 'market-updated',
  'globe-point', 'globe-caption', 'geo-region', 'income-level', 'land-area', 'rate-to-code',
  'rate-to-value', 'rate-list', 'rate-note', 'source-details-button', 'source-details',
].map((id) => [id, document.getElementById(id)]));

function assertHttpsUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') throw new Error('Blocked insecure data source.');
  return parsed.toString();
}

async function fetchJson(url, cacheKey, ttl, signal) {
  const safeUrl = assertHttpsUrl(url);
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < ttl) return cached.value;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    const response = await fetch(safeUrl, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Data source returned HTTP ${response.status}.`);
    const value = await response.json();
    if (!controller.signal.aborted) cache.set(cacheKey, { value, savedAt: Date.now() });
    return value;
  } finally {
    clearTimeout(timeout);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function svgEl(tag, attrs, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs || {})) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = String(text);
  return node;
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
  } catch {
    return `${formatNumber(value, { maximumFractionDigits: maxDigits })} ${currency}`;
  }
}

function formatCompact(value) {
  return typeof value === 'number' && Number.isFinite(value)
    ? formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 })
    : '—';
}

function renderMessage(container, message, retry) {
  const box = el('div', 'state-message');
  box.append(el('span', '', message));
  if (retry) {
    const button = el('button', '', 'Retry');
    button.type = 'button';
    button.addEventListener('click', retry);
    box.append(button);
  }
  container.replaceChildren(box);
}

function renderMetricError(valueNode, footNode, message) {
  valueNode.textContent = '—';
  footNode.textContent = message;
}

function setStatus(message, isError = false) {
  dom['status-text'].textContent = message;
  dom['status-text'].parentElement.classList.toggle('is-error', isError);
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
  const currentRegion = dom['region-filter'].value;
  const regions = [...new Set(state.countries.map((country) => country.region).filter(Boolean))].sort();
  const options = [el('option', '', 'All regions')];
  options[0].value = 'all';
  for (const region of regions) {
    const option = el('option', '', region);
    option.value = region;
    options.push(option);
  }
  dom['region-filter'].replaceChildren(...options);
  if (regions.includes(currentRegion)) dom['region-filter'].value = currentRegion;
}

function populateCountries() {
  const region = dom['region-filter'].value;
  const filtered = state.countries.filter((country) => region === 'all' || country.region === region);
  const options = filtered.map((country) => {
    const option = el('option', '', `${country.name} (${country.currency})`);
    option.value = country.name;
    return option;
  });
  dom['country-options'].replaceChildren(...options);
  if (state.selected && filtered.some((country) => country.iso3 === state.selected.iso3)) {
    dom['country-search'].value = state.selected.name;
  } else if (filtered.length && state.selected) {
    selectCountry(filtered[0]);
  }
}

function selectCountry(country) {
  if (!country) return;
  state.selected = country;
  dom['country-search'].value = country.name;
  renderCountryProfile(country);
  loadCountryData(country);
}

function renderCountryProfile(country) {
  dom['country-code'].textContent = country.iso2 || '—';
  dom['country-name'].textContent = country.name;
  dom['country-region'].textContent = `${country.region || 'Region unavailable'} · Loading profile…`;
  dom['capital'].textContent = country.capital || '—';
  dom['currency-label'].textContent = `${country.currency || '—'} · ${country.name}`;
  dom['population'].textContent = country.population ? formatCompact(country.population) : 'Loading…';
  dom['coordinates'].textContent = Number.isFinite(country.lat) && Number.isFinite(country.lon)
    ? `${country.lat.toFixed(2)}°, ${country.lon.toFixed(2)}°`
    : 'Unavailable';
  dom['geo-region'].textContent = country.region || '—';
  dom['income-level'].textContent = country.incomeLevel || '—';
  dom['land-area'].textContent = country.area ? `${formatCompact(country.area)} km²` : '—';
  dom['chart-currency'].textContent = country.currency || '—';
  dom['market-currency'].textContent = country.currency || '—';
  dom['rate-to-code'].textContent = country.currency || '—';

  const longitudePosition = Number.isFinite(country.lon) ? Math.max(12, Math.min(82, 50 + country.lon / 180 * 35)) : 66;
  const latitudePosition = Number.isFinite(country.lat) ? Math.max(14, Math.min(82, 50 - country.lat / 90 * 35)) : 38;
  dom['globe-point'].style.left = `${longitudePosition}%`;
  dom['globe-point'].style.top = `${latitudePosition}%`;
  dom['globe-caption'].textContent = Number.isFinite(country.lat) && Number.isFinite(country.lon)
    ? `${country.lat.toFixed(1)}° / ${country.lon.toFixed(1)}°`
    : 'GLOBAL POSITION';

  renderMetricError(dom['fx-value'], dom['fx-foot'], 'Loading public reference rate…');
  renderMetricError(dom['inflation-value'], dom['inflation-foot'], 'Loading latest reported observation…');
  renderMetricError(dom['gdp-value'], dom['gdp-foot'], 'Loading latest reported observation…');
  renderMetricError(dom['bitcoin-value'], dom['bitcoin-foot'], 'Loading global market price…');
  dom['chart-current'].textContent = '—';
  dom['chart-change'].textContent = 'Loading daily reference series…';
  dom['fx-chart'].replaceChildren(el('div', 'chart-skeleton'));
  dom['asset-list'].replaceChildren(...[1, 2, 3].map(() => {
    const row = el('div', 'asset-row skeleton-row');
    row.append(el('span'), el('i'));
    return row;
  }));
  dom['rate-list'].replaceChildren(...[1, 2, 3].map(() => el('div', 'rate-skeleton')));
}

function parseWorldBank(response) {
  return Array.isArray(response) && Array.isArray(response[1]) ? response[1] : [];
}

async function fetchIndicator(country, indicator, signal) {
  const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(country.iso3)}/indicator/${indicator}?format=json&per_page=10`;
  const data = await fetchJson(url, `wb:${country.iso3}:${indicator}`, CACHE_TTL.indicator, signal);
  const rows = parseWorldBank(data);
  return rows.find((row) => typeof row.value === 'number') || null;
}

async function fetchProfile(country, signal) {
  if (!Number.isFinite(country.lat) || !Number.isFinite(country.lon)) throw new Error('Capital coordinates are unavailable.');
  const query = `latitude=${encodeURIComponent(country.lat)}&longitude=${encodeURIComponent(country.lon)}&localityLanguage=en`;
  const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`;
  return fetchJson(url, `geo:${country.iso3}`, CACHE_TTL.profile, signal);
}

function previousDaysIso(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

async function fetchFxHistory(currency, signal) {
  if (!FRANKFURTER_CURRENCIES.has(currency)) return null;
  const from = previousDaysIso(35);
  const to = new Date().toISOString().slice(0, 10);
  const url = `https://api.frankfurter.dev/v1/${from}..${to}?from=USD&to=${encodeURIComponent(currency)}`;
  return fetchJson(url, `fx-history:${currency}:${from}:${to}`, CACHE_TTL.history, signal);
}

function updateFx(exchange, country) {
  state.exchangeData = exchange;
  const currency = country.currency;
  const rate = exchange?.rates?.[currency];
  if (typeof rate === 'number') {
    dom['fx-value'].textContent = formatNumber(rate, { maximumFractionDigits: rate > 100 ? 2 : 4 });
    dom['fx-foot'].textContent = `USD / ${currency} · updated ${exchange.time_last_update_utc || 'per provider schedule'}`;
    dom['fx-source'].textContent = 'EXCHANGERATE-API';
    dom['rate-to-value'].textContent = formatNumber(rate, { maximumFractionDigits: rate > 100 ? 2 : 4 });
    dom['rate-note'].textContent = `Daily reference rate · next provider update ${exchange.time_next_update_utc || 'not published'}. Not for transaction execution.`;

    const comparisons = ['EUR', 'GBP', 'JPY'].filter((code) => code !== currency && typeof exchange.rates?.[code] === 'number');
    dom['rate-list'].replaceChildren(...comparisons.slice(0, 3).map((code) => {
      const cell = el('div', 'rate-cell');
      cell.append(el('span', '', code), el('strong', 'number', formatNumber(exchange.rates[code], { maximumFractionDigits: exchange.rates[code] > 100 ? 2 : 4 })));
      return cell;
    }));
  } else {
    renderMetricError(dom['fx-value'], dom['fx-foot'], `No USD/${currency || 'local'} quote in the reference feed.`);
    dom['rate-to-value'].textContent = '—';
    dom['rate-note'].textContent = 'This currency is not currently listed by the reference-rate source.';
    renderMessage(dom['rate-list'], 'Reference rates for this currency are unavailable.', null);
  }
}

function renderHistory(history, currency) {
  if (!history || !history.rates) {
    dom['chart-change'].textContent = 'No daily reference series for this currency.';
    dom['chart-note'].textContent = 'Frankfurter history is available only for currencies covered by the European Central Bank reference series.';
    dom['fx-chart'].replaceChildren(el('div', 'state-message', 'No historical reference series for this currency.'));
    dom['chart-start'].textContent = '—';
    dom['chart-end'].textContent = '—';
    return;
  }

  const points = Object.entries(history.rates)
    .map(([date, rates]) => ({ date, value: rates[currency] }))
    .filter((point) => typeof point.value === 'number')
    .sort((a, b) => a.date.localeCompare(b.date));
  if (points.length < 2) {
    dom['chart-change'].textContent = 'Not enough observations for a trend.';
    dom['fx-chart'].replaceChildren(el('div', 'state-message', 'A trend will appear when more reference observations are available.'));
    return;
  }

  const width = 680;
  const height = 170;
  const left = 5;
  const right = 675;
  const top = 14;
  const bottom = 150;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(max * 0.02, 0.01);
  const positions = points.map((point, index) => ({
    x: left + (right - left) * index / (points.length - 1),
    y: bottom - (point.value - min) / span * (bottom - top),
  }));
  const pathData = positions.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none', role: 'presentation', 'aria-hidden': 'true' });
  for (let index = 0; index < 3; index++) {
    const y = top + index * (bottom - top) / 2;
    svg.append(svgEl('line', { x1: left, y1: y, x2: right, y2: y, stroke: '#e8ece7', 'stroke-width': 1 }));
  }
  const area = `${pathData} L${right},${bottom} L${left},${bottom} Z`;
  svg.append(svgEl('path', { d: area, fill: '#e8f1e9', opacity: .8 }));
  svg.append(svgEl('path', { d: pathData, fill: 'none', stroke: '#2f6848', 'stroke-width': 2.2, 'vector-effect': 'non-scaling-stroke', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  const last = positions[positions.length - 1];
  svg.append(svgEl('circle', { cx: last.x, cy: last.y, r: 4, fill: '#fff', stroke: '#2f6848', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }));
  dom['fx-chart'].replaceChildren(svg);
  dom['chart-current'].textContent = formatNumber(points[points.length - 1].value, { maximumFractionDigits: points[points.length - 1].value > 100 ? 2 : 4 });

  const change = ((points[points.length - 1].value - points[0].value) / points[0].value) * 100;
  const direction = change > 0 ? 'stronger' : change < 0 ? 'weaker' : 'unchanged';
  dom['chart-change'].textContent = `USD ${Math.abs(change).toFixed(2)}% ${direction} vs. first observation`;
  dom['chart-start'].textContent = points[0].date;
  dom['chart-end'].textContent = points[points.length - 1].date;
  dom['chart-note'].textContent = `USD / ${currency} · ${points.length} daily ECB reference observations. Weekends and market holidays are omitted.`;
}

function renderCrypto(coins, exchange, country) {
  if (!Array.isArray(coins) || !coins.length) {
    renderMessage(dom['asset-list'], 'Market data is currently unavailable.', refreshDashboard);
    renderMetricError(dom['bitcoin-value'], dom['bitcoin-foot'], 'CoinGecko market feed unavailable.');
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
    quote.append(
      el('span', 'asset-price', localPrice === null ? `${formatMoney(coin.current_price, 'USD')} · USD` : formatMoney(localPrice, country.currency)),
      el('span', `asset-change ${coin.price_change_percentage_24h >= 0 ? 'positive' : 'negative'}`, `${coin.price_change_percentage_24h >= 0 ? '+' : ''}${formatNumber(coin.price_change_percentage_24h, { maximumFractionDigits: 2 })}% · 24H`)
    );
    row.append(main, quote);
    return row;
  });
  dom['asset-list'].replaceChildren(...rows);

  const bitcoin = coins.find((coin) => coin.id === 'bitcoin');
  if (bitcoin && typeof localRate === 'number') {
    dom['bitcoin-value'].textContent = formatMoney(bitcoin.current_price * localRate, country.currency, 0);
    dom['bitcoin-foot'].textContent = `${formatMoney(bitcoin.current_price, 'USD', 0)} spot · converted at daily USD/${country.currency} rate`;
  } else if (bitcoin) {
    dom['bitcoin-value'].textContent = formatMoney(bitcoin.current_price, 'USD', 0);
    dom['bitcoin-foot'].textContent = `Local currency conversion unavailable · ${formatMoney(bitcoin.current_price, 'USD', 0)} global spot`;
  }
  const latest = coins.map((coin) => coin.last_updated).filter(Boolean).sort().pop();
  dom['market-updated'].textContent = latest ? new Date(latest).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' }) : 'LATEST';
}

function renderCountryDetail(country, profile, populationRow, areaRow) {
  if (populationRow?.value) country.population = populationRow.value;
  if (areaRow?.value) country.area = areaRow.value;
  dom['population'].textContent = country.population ? formatCompact(country.population) : 'Not reported';
  dom['land-area'].textContent = country.area ? `${formatCompact(country.area)} km²` : 'Not reported';
  const locality = profile?.city || profile?.locality || country.capital;
  const subregion = profile?.principalSubdivision;
  const location = [locality, subregion, country.region].filter(Boolean).join(' · ');
  dom['country-region'].textContent = location || 'Geographic profile unavailable';
  dom['geo-region'].textContent = country.region || 'Not reported';
  if (profile?.countryCode && profile.countryCode !== country.iso2) {
    dom['country-region'].textContent = `${country.region || 'Region'} · capital geocode returned ${profile.countryCode}`;
  }
}

async function loadCountryData(country) {
  if (state.controller) state.controller.abort();
  const controller = new AbortController();
  state.controller = controller;
  const requestId = ++state.requestId;
  const { signal } = controller;

  setStatus(`Updating ${country.name} indicators`);
  const tasks = await Promise.allSettled([
    fetchJson(API.exchangeRates, 'exchangeRates:USD', CACHE_TTL.exchangeRates, signal),
    fetchJson(API.crypto, 'crypto:market', CACHE_TTL.crypto, signal),
    fetchIndicator(country, 'FP.CPI.TOTL.ZG', signal),
    fetchIndicator(country, 'NY.GDP.PCAP.CD', signal),
    fetchIndicator(country, 'SP.POP.TOTL', signal),
    fetchIndicator(country, 'AG.LND.TOTL.K2', signal),
    fetchProfile(country, signal),
    fetchFxHistory(country.currency, signal),
  ]);
  if (signal.aborted || requestId !== state.requestId) return;

  const [exchangeRes, cryptoRes, inflationRes, gdpRes, populationRes, areaRes, profileRes, historyRes] = tasks;
  const ok = (result) => result.status === 'fulfilled';

  if (ok(exchangeRes)) {
    state.exchangeData = exchangeRes.value;
    updateFx(exchangeRes.value, country);
  } else {
    renderMetricError(dom['fx-value'], dom['fx-foot'], 'Reference-rate feed unavailable. Try refreshing.');
    renderMessage(dom['rate-list'], 'Reference-rate feed unavailable.', refreshDashboard);
    dom['rate-to-value'].textContent = '—';
    dom['rate-note'].textContent = 'The public reference-rate feed could not be reached.';
  }

  if (ok(cryptoRes)) {
    state.cryptoData = cryptoRes.value;
    renderCrypto(cryptoRes.value, ok(exchangeRes) ? exchangeRes.value : null, country);
  } else {
    renderMetricError(dom['bitcoin-value'], dom['bitcoin-foot'], 'CoinGecko market feed unavailable.');
    renderMessage(dom['asset-list'], 'Market data feed unavailable. Try refreshing.', refreshDashboard);
  }

  if (ok(inflationRes) && inflationRes.value) {
    const record = inflationRes.value;
    dom['inflation-value'].textContent = `${formatNumber(record.value, { maximumFractionDigits: 2 })}%`;
    dom['inflation-foot'].textContent = `World Bank · ${record.date} annual observation`;
  } else {
    renderMetricError(dom['inflation-value'], dom['inflation-foot'], 'Latest annual observation unavailable.');
  }

  if (ok(gdpRes) && gdpRes.value) {
    const record = gdpRes.value;
    dom['gdp-value'].textContent = formatMoney(record.value, 'USD', 0);
    dom['gdp-foot'].textContent = `World Bank · ${record.date} current US dollars per person`;
  } else {
    renderMetricError(dom['gdp-value'], dom['gdp-foot'], 'Latest annual observation unavailable.');
  }

  const population = ok(populationRes) ? populationRes.value : null;
  const area = ok(areaRes) ? areaRes.value : null;
  if (ok(profileRes)) renderCountryDetail(country, profileRes.value, population, area);
  else renderCountryDetail(country, null, population, area);

  if (ok(historyRes)) renderHistory(historyRes.value, country.currency);
  else {
    dom['chart-change'].textContent = 'Daily reference series unavailable.';
    dom['chart-note'].textContent = 'Frankfurter history could not be reached. The spot reference above may still be available.';
    renderMessage(dom['fx-chart'], 'Historical FX series unavailable. Try refreshing.', refreshDashboard);
  }

  const failures = tasks.filter((result) => result.status === 'rejected').length;
  const now = new Date();
  dom['updated-at'].textContent = `Updated ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  setStatus(failures ? `${country.name} · some sources unavailable` : `${country.name} · public data connected`, failures > 0);
}

function refreshDashboard() {
  if (state.selected) loadCountryData(state.selected);
  else bootDashboard();
}

async function bootDashboard() {
  setStatus('Loading public country directory');
  dom['country-search'].disabled = true;
  dom['region-filter'].disabled = true;

  const results = await Promise.allSettled([
    fetchJson(API.countries, 'countries:currency', CACHE_TTL.countries),
    fetchJson(API.worldBankCountries, 'worldbank:countries', CACHE_TTL.countries),
  ]);
  const countryResult = results[0];
  const bankResult = results[1];
  const directoryData = countryResult.status === 'fulfilled' && !countryResult.value.error && Array.isArray(countryResult.value.data)
    ? countryResult.value.data
    : [];
  const bankRows = bankResult.status === 'fulfilled' ? parseWorldBank(bankResult.value) : [];
  const discovered = makeCountryDirectory(directoryData, bankRows);

  if (discovered.length) {
    state.countries = discovered;
  } else {
    state.countries = FALLBACK_COUNTRIES.slice();
    setStatus('Country directory unavailable · using a small offline selection', true);
  }

  dom['country-search'].disabled = false;
  dom['region-filter'].disabled = false;
  populateRegions();
  populateCountries();

  const defaultCountry = state.countries.find((country) => country.iso3 === 'JPN') || state.countries[0];
  if (defaultCountry) {
    dom['region-filter'].value = 'all';
    populateCountries();
    selectCountry(defaultCountry);
  }
}

dom['region-filter'].addEventListener('change', populateCountries);
dom['country-search'].addEventListener('change', () => {
  const query = dom['country-search'].value.trim().toLocaleLowerCase();
  const country = state.countries.find((item) => item.name.toLocaleLowerCase() === query);
  if (country) {
    if (dom['region-filter'].value !== 'all' && country.region !== dom['region-filter'].value) {
      dom['region-filter'].value = country.region;
      populateCountries();
    }
    selectCountry(country);
  } else {
    dom['country-search'].value = state.selected?.name || '';
    setStatus('Choose a country from the available list', true);
  }
});
dom['country-search'].addEventListener('keydown', (event) => {
  if (event.key === 'Enter') dom['country-search'].dispatchEvent(new Event('change'));
});
dom['refresh-button'].addEventListener('click', refreshDashboard);
dom['source-details-button'].addEventListener('click', () => {
  const expanded = dom['source-details-button'].getAttribute('aria-expanded') === 'true';
  dom['source-details-button'].setAttribute('aria-expanded', String(!expanded));
  dom['source-details'].hidden = expanded;
  dom['source-details-button'].lastElementChild.textContent = expanded ? '+' : '−';
});

bootDashboard();
