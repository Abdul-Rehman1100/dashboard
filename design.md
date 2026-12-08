# Fieldnotes / Economic Pulse

Vanilla HTML, CSS and JavaScript dashboard for exploring public macroeconomic, FX and digital-asset signals. No frameworks or charting packages are required.

## Interface

- Mission-control layout with a responsive Bento grid, red-pink glass navigation, a dark gradient theme and a soft rose gradient in light mode.
- Clearer dashboard typography pairs a refined system-serif display face with a readable sans-serif UI, with larger labels and more generous line spacing across desktop and mobile.
- Four KPI cards use data-backed sparklines: ECB FX history, World Bank annual indicators and CoinGecko's 7-day market series.
- Separate SVG trend cards show World Bank annual inflation, GDP per capita, and seven-day BTC/ETH/USDT performance indexed to 100.
- A separate country-ranking section compares the latest available annual inflation, nominal GDP and real GDP growth observations for the top ten countries in each category; the reporting year is shown per country.
- The main SVG chart supports 7/30/90-day ECB history, native point tooltips and optional normalized currency comparison (both series indexed to 100). For currencies outside ECB history coverage, it uses a clearly labeled seven-day Bitcoin-price fallback; local conversion uses today's reference rate and is not historical FX.
- The geography panel loads Natural Earth world boundaries over HTTPS and renders them on a rotatable orthographic globe. Click or keyboard-activate a mapped country to update the dashboard; country search remains available.
- Automated insights describe cross-source coincidences without claiming causation. The event ticker summarizes source observations and can be paused.
- API health drawer records HTTP result, latency, request/cache state and endpoint host. CSV export includes current values and observation dates.

## Public data providers

| Provider | Dashboard use | Update characteristics |
| --- | --- | --- |
| World Bank Indicators API | Country directory, GDP per capita, inflation, population and land area, country rankings for inflation, nominal GDP and real GDP growth | Annual observations; reporting lags |
| CountriesNow API | Country-to-currency directory | Public endpoint |
| ExchangeRate-API Open Access | USD-based reference rates | Daily update schedule |
| Frankfurter API | Historical daily USD FX series | ECB reference series; weekends and market holidays omitted |
| CoinGecko API | BTC, ETH and USDT market prices, 24-hour change and 7-day sparklines | Public market endpoint; may apply fair-use limits |
| BigDataCloud | Reverse-geocode World Bank country reference coordinates | Public endpoint; geographic context only |
| Natural Earth | 1:110m country boundaries for the interactive globe | Public-domain GeoJSON loaded from the Natural Earth Vector repository; see [Natural Earth](https://www.naturalearthdata.com/) |

API requests and map boundaries use HTTPS and are restricted to approved hosts by the page CSP. API response caching is maintained in memory and localStorage with service-specific TTLs; saved data may be used for up to seven days when a source is unreachable. Free services can change availability and rate policies, so the app does not imply unlimited requests. FX conversions are indicative; macroeconomic observations are not real-time.

## Local use

Serve this folder over HTTP(S) and open `index.html`. The dashboard refreshes market and country data periodically while respecting the client cache.
