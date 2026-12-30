# Qryntex Global Markets — 14-region provider and licensing matrix

**Planning matrix reviewed 30 December 2026.** Not a licence opinion or evidence of provider permission. No exchange market-price feed is enabled.

## Global rules
- Publicly viewable does not mean reusable, bulk-downloadable, storable or redistributable.
- Historical, end-of-day, delayed, derived and non-display uses may have separate rights.
- Obtain written terms covering purpose, storage, retention, display, derived analytics, AI/ML, API access, territory, attribution and onward distribution before production use.
- This is a private, non-commercial development pilot. No customer redistribution, data resale, investment recommendations or trading.
- World Bank Indicators API is enabled only for historical macroeconomic country data, not exchange prices. Its API docs state no key is required.

## 14-region exchange coverage

| Region | Exchanges / markets | Official licensing checkpoint | Qryntex status |
|---|---|---|---|
| India | NSE, BSE | NSE Data Sharing & Usage Policy; BSE Information Products/tariff. Historical/EOD prices not assumed free. | Registry only; prices disabled |
| European Union | Euronext, Deutsche Börse/Xetra, Borsa Italiana, SIX | Euronext distinguishes internal, display, non-display and redistribution; each venue has terms. | Registry only; prices disabled |
| UAE | ADX, DFM | Confirm historical data, display and redistribution agreements. | Registry only; prices disabled |
| United Kingdom | London Stock Exchange | LSE licensing covers redistribution, derived data, service facilitation, non-display and application usage. | Registry only; prices disabled |
| Malaysia | Bursa Malaysia | Confirm Bursa market-data and vendor agreements. | Registry only; prices disabled |
| Japan | JPX / Tokyo Stock Exchange | JPX offers paid historical market-data products; confirm contract and intended use. | Registry only; prices disabled |
| South Korea | Korea Exchange | Confirm KRX historical, display and vendor redistribution rights. | Registry only; prices disabled |
| Hong Kong | HKEX | Confirm HKEX historical use, display and onward distribution. | Registry only; prices disabled |
| Australia | ASX | Confirm ASX market-data licence and derived usage. | Registry only; prices disabled |
| New Zealand | NZX | Confirm NZX data services and distribution terms. | Registry only; prices disabled |
| Singapore | SGX | SGX offers historical/reference products; obtain intended-use terms. | Registry only; prices disabled |
| United States | NYSE, Nasdaq, Cboe | Exchange/vendor agreements vary; Nasdaq index EOD/historical redistribution requires direct licensing/approval. SEC filings are a separate source. | Registry only; SEC candidate; prices disabled |
| Canada | TSX, TSX Venture | Confirm TMX Datalinx historical, display, derived and redistribution rights. | Registry only; prices disabled |
| Latin America | B3, BMV, BYMA, Bolsa de Santiago | Separate country/exchange rights and local vendor agreements. | Registry only; prices disabled |

## Provider shortlist

| Source | Dataset | Access | Development status | Commercial distribution |
|---|---|---|---|---|
| World Bank Indicators API v2 | Historical macro indicators | Public API; no key | Enabled for read-only pilot with attribution | Review World Bank terms and dataset licence |
| SEC EDGAR data.sec.gov | US issuer submissions and XBRL facts | No API key; fair-access identification | Candidate only; not enabled | Review SEC terms, fair access and third-party content |
| FRED | US macro series | Free API key required | Not enabled; excluded from zero-key start | Check FRED terms and each series source rights |
| ECB Data Portal | European macro/monetary statistics | Public API | Candidate; not enabled | Review reuse notice and third-party source restrictions |
| Exchange/issuer portals | Official prices, filings, corporate actions | Varies | Reference links only; no scraping/bulk ingestion | Written permission/licence as required |

## Enabled historical indicators
- GDP (current US$): NY.GDP.MKTP.CD
- GDP growth (annual %): NY.GDP.MKTP.KD.ZG
- Inflation (annual %): FP.CPI.TOTL.ZG

Representative economies are used for regional macro context; they do not imply complete exchange issuer coverage.

## Release gates before exchange prices are enabled
1. Written confirmation of exact product, historical period, territory and use case.
2. Rights for storage, display, derived analytics, AI/ML processing and customer-facing display.
3. Redistribution/API rights if applicable.
4. Attribution and exchange/provider notices implemented.
5. Retention/deletion and audit requirements implemented.
6. Legal review for Indian operations and cross-border distribution.
7. Feature flag remains off until all gates pass.

## Official references
- NSE policy: https://nseindia.in/static/market-data/nse-data-policy
- NSE historical subscription: https://www.nse.in/static/market-data/eod-historical-data-subscription
- BSE Information Products: https://www.bseindia.com/downloads1/Information_Products_Pricing_Sheet.pdf
- Euronext policies: https://www.euronext.com/en/data/real-time-data/pricing-specs-agreements/market-data-pricing-policies
- LSE licensing: https://www.londonstockexchange.com/en/markets-products/market-data/market-data-licensing
- JPX historical data: https://www.jpx.co.jp/english/markets/paid-info-equities/historical/01.html
- SGX data/connectivity: https://www.sgx.com/data-connectivity
- Nasdaq redistribution notice: https://www.nasdaqtrader.com/TraderNews.aspx?id=DN2024-5
- World Bank API docs: https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
- SEC EDGAR APIs: https://www.sec.gov/search-filings/edgar-application-programming-interfaces

Last reviewed: 2026-12-30. Re-check provider agreements before activation.
