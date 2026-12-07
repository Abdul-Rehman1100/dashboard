# Fieldnotes / Economics

A lightweight, client-side economic reference dashboard built with vanilla HTML, CSS and JavaScript.

## Visual direction

- Off-white page, white data surfaces, restrained borders and a single forest-green accent.
- Editorial serif display type paired with system sans-serif labels and tabular figures.
- Responsive grid, compact source labels, explicit observation dates and honest empty/error states.
- CSS-drawn 3D-style globe and an SVG exchange-rate chart; no external charting or 3D libraries.

## Public data sources

| Provider | Use | Update characteristics |
| --- | --- | --- |
| World Bank Indicators API | Country directory, GDP per capita, inflation, population and land area | Annual observations; reporting lags |
| CountriesNow API | Country-to-currency directory | Public endpoint; browser-cached |
| ExchangeRate-API Open Access | USD-based reference rates | Daily update schedule |
| Frankfurter API | Historical daily USD exchange-rate trend | ECB reference series; weekends and holidays omitted |
| CoinGecko API | BTC, ETH and USDT market prices and 24-hour change | Public market endpoint; may apply fair-use limits |
| BigDataCloud | Reverse-geocode World Bank country reference coordinates | Public endpoint; used for nearby geographic context |

All requests use HTTPS and JSON. Responses are cached in memory to reduce repeat traffic; a browser refresh starts a new session cache. Free public services can change availability and rate policies, so the dashboard shows unavailable states rather than implying guaranteed uptime or unlimited requests. Currency conversions are indicative only, and macroeconomic figures are not real-time.

## Local use

Serve this folder over HTTP(S) and open `index.html`. The content security policy in the page permits only the listed data hosts and same-origin assets.
