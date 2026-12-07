<div align="center">
  <p><strong>FIELDNOTES&nbsp; / &nbsp;ECONOMIC PULSE</strong></p>
  <h1>Capital moves.<br>Context matters.</h1>
  <p>A country-first dashboard for exploring currencies, macroeconomic signals, and global markets.</p>
  <p>
    <img src="https://img.shields.io/badge/Vanilla-HTML%20%2F%20CSS%20%2F%20JS-b4232a?style=flat-square" alt="Vanilla HTML, CSS and JavaScript">
    <img src="https://img.shields.io/badge/Dependencies-None-171112?style=flat-square" alt="No dependencies">
    <img src="https://img.shields.io/badge/Data-Public%20%26%20Keyless-5b665f?style=flat-square" alt="Public data sources without API keys">
  </p>
</div>

---

Fieldnotes turns public economic data into a responsive, interactive mission-control dashboard. Choose a country from the search, region filter, or rotatable world globe and explore its currency, inflation, income baseline, and market context.

## At a glance

| Explore | What you get |
| --- | --- |
| **Country profile** | Currency, region, capital, population, income class, land area, and reference coordinates |
| **Market indicators** | USD exchange rate, annual inflation, GDP per capita, and Bitcoin translated to local currency |
| **Trend cards** | Separate annual inflation and GDP-per-capita histories, plus a seven-day indexed BTC/ETH/USDT market chart |
| **Currency history** | 7-, 30-, and 90-day ECB reference views, with an optional normalized comparison between countries |
| **Interactive globe** | Natural Earth country boundaries; click a country, drag to rotate, or re-center on the selection |
| **Operational tools** | API health and latency, cross-source observations, a pausable event feed, and CSV export |
| **Two themes** | Black-and-red dark mode and a warm, high-contrast light mode |

Built with native browser APIs and SVG: **no frameworks, chart libraries, build step, API keys, or package installation**.

## Get started

Serve this folder over HTTP rather than opening `index.html` directly. The dashboard fetches public data and map boundaries from the browser.

```powershell
# From the project folder
py -m http.server 8000
```

Then open **http://localhost:8000**. If the `py` launcher is unavailable, use `python -m http.server 8000`.

## Using the dashboard

- **Choose a country:** search by name or filter the country list by World Bank region. Selecting a country refreshes the dashboard.
- **Explore the globe:** drag to rotate; click or keyboard-activate a visible country to select it. Use **Re-center** to bring the current selection back to the middle. Search is available for countries on the far side of the globe.
- **Compare currencies:** enable **Compare mode** and select another country. Both series are indexed to 100 so their movement can be compared without implying that their absolute rates are equivalent.
- **Change the history window:** choose 7D, 30D, or 90D above the currency chart when the currency is covered by Frankfurter's ECB reference series.
- **Unsupported FX history:** for currencies outside Frankfurter's coverage, the main chart switches to Bitcoin's seven-day price series. When available, it is translated using today's USD/local-currency reference rate; this is not historical FX data, and the chart labels that limitation.
- **Refresh or export:** use **Refresh** to request current data or **Export** to download a CSV report for the selected country.
- **Inspect source health:** expand **API Health** for each source’s response, latency, HTTP status, and cache state.
- **Switch appearance:** use the theme button in the command bar. The preference is saved in local storage.

## Data sources

| Source | Used for | Notes |
| --- | --- | --- |
| [World Bank Indicators](https://datahelpdesk.worldbank.org/knowledgebase/articles/889392) | Country profiles, GDP per capita, inflation, population, and land area | Macroeconomic observations are annual and may be reported with a delay. |
| [CountriesNow](https://countriesnow.space/) | Country and currency directory | Public endpoint; availability may vary. |
| [ExchangeRate-API Open Access](https://www.exchangerate-api.com/docs/free) | USD-based reference exchange rates | Indicative daily rates, not a local exchange quote. |
| [Frankfurter](https://frankfurter.dev/) | Historical FX series | ECB reference data; weekends and market holidays are omitted, and supported currencies are limited. |
| [CoinGecko](https://www.coingecko.com/en/api) | Bitcoin, Ethereum, and Tether prices and 24-hour movement | Public endpoint subject to provider fair-use limits. |
| [BigDataCloud](https://www.bigdatacloud.com/) | Geographic context for country reference coordinates | Reverse-geocoded context; coordinates are not city-centre GPS. |
| [Natural Earth](https://www.naturalearthdata.com/) | Country boundaries for the globe | Public-domain 1:110m boundaries, loaded over HTTPS from the Natural Earth Vector GeoJSON repository. |

Providers can change availability and rate policies. The dashboard handles source failures independently and may show cached values when a provider is unavailable; it does not promise unlimited requests or real-time macroeconomic reporting.

## Caching and refresh

API responses are cached in memory and local storage using source-specific lifetimes. Directory and geographic profile data are cached for 24 hours, World Bank indicators for 12 hours, reference FX rates for 30 minutes, Frankfurter history for 6 hours, and CoinGecko data for 3 minutes. When a request fails, saved API data may be used for up to seven days. The browser manages caching for the static map resource.

Market and country data refresh automatically every five minutes while the page is visible. Manual refresh bypasses fresh API cache entries.

## Implementation and safety

- **Vanilla frontend:** semantic HTML, responsive CSS, and modular JavaScript; trend charts and the interactive globe are rendered with SVG.
- **Safer rendering:** API values are added with text nodes and DOM/SVG APIs rather than interpolated into HTML.
- **Transport and policy:** API requests use HTTPS; the page’s Content Security Policy limits scripts, styles, and connections to the required sources.
- **Resilience:** independent requests use settled-result handling, timeouts, loading and fallback states, and cache recovery.
- **No credentials:** the project does not ask users to create accounts or supply API keys.
- **Privacy:** theme and cached provider responses are kept in browser local storage; there is no project analytics or account system.

Prices and FX conversions are indicative, and nothing on the dashboard is financial advice.

## Project files

| File | Purpose |
| --- | --- |
| [`index.html`](./index.html) | Dashboard structure, controls, and Content Security Policy |
| [`style.css`](./style.css) | Responsive layout, globe styling, and dark/light themes |
| [`app.js`](./app.js) | Data loading, caching, rendering, interactions, and export |
| [`design.md`](./design.md) | Interface and data-source notes |

