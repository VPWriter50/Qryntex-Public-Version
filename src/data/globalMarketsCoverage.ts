export type MarketDataRightsStatus = 'enabled-public-macro' | 'reference-only' | 'licence-review-required';

export interface GlobalMarketRegion {
  id: string;
  name: string;
  flag: string;
  exchanges: string[];
  representativeCountries: string[];
  rightsStatus: MarketDataRightsStatus;
  note: string;
}

export const GLOBAL_MARKET_REGIONS: GlobalMarketRegion[] = [
  { id: 'india', name: 'India', flag: '🇮🇳', exchanges: ['NSE', 'BSE'], representativeCountries: ['IND'], rightsStatus: 'licence-review-required', note: 'Historical/EOD prices require rights review; public macro indicators enabled.' },
  { id: 'eu', name: 'European Union', flag: '🇪🇺', exchanges: ['Euronext', 'Deutsche Börse / Xetra', 'Borsa Italiana', 'SIX'], representativeCountries: ['DEU', 'FRA', 'NLD', 'ITA'], rightsStatus: 'licence-review-required', note: 'Multiple exchanges; public macro indicators enabled.' },
  { id: 'uae', name: 'UAE', flag: '🇦🇪', exchanges: ['ADX', 'DFM'], representativeCountries: ['ARE'], rightsStatus: 'licence-review-required', note: 'Exchange historical-data rights not yet reviewed.' },
  { id: 'uk', name: 'United Kingdom', flag: '🇬🇧', exchanges: ['London Stock Exchange'], representativeCountries: ['GBR'], rightsStatus: 'licence-review-required', note: 'LSE licensing required for redistribution and several application uses.' },
  { id: 'malaysia', name: 'Malaysia', flag: '🇲🇾', exchanges: ['Bursa Malaysia'], representativeCountries: ['MYS'], rightsStatus: 'licence-review-required', note: 'Bursa data agreement required before price ingestion.' },
  { id: 'japan', name: 'Japan', flag: '🇯🇵', exchanges: ['JPX / Tokyo Stock Exchange'], representativeCountries: ['JPN'], rightsStatus: 'licence-review-required', note: 'JPX lists paid historical data products.' },
  { id: 'south-korea', name: 'South Korea', flag: '🇰🇷', exchanges: ['Korea Exchange'], representativeCountries: ['KOR'], rightsStatus: 'licence-review-required', note: 'KRX historical and display rights require confirmation.' },
  { id: 'hong-kong', name: 'Hong Kong', flag: '🇭🇰', exchanges: ['HKEX'], representativeCountries: ['HKG'], rightsStatus: 'licence-review-required', note: 'HKEX data terms require review.' },
  { id: 'australia', name: 'Australia', flag: '🇦🇺', exchanges: ['ASX'], representativeCountries: ['AUS'], rightsStatus: 'licence-review-required', note: 'ASX market-data terms require review.' },
  { id: 'new-zealand', name: 'New Zealand', flag: '🇳🇿', exchanges: ['NZX'], representativeCountries: ['NZL'], rightsStatus: 'licence-review-required', note: 'NZX market-data terms require review.' },
  { id: 'singapore', name: 'Singapore', flag: '🇸🇬', exchanges: ['SGX'], representativeCountries: ['SGP'], rightsStatus: 'licence-review-required', note: 'SGX historical/reference product terms to be confirmed.' },
  { id: 'us', name: 'United States', flag: '🇺🇸', exchanges: ['NYSE', 'Nasdaq', 'Cboe'], representativeCountries: ['USA'], rightsStatus: 'reference-only', note: 'SEC filings are a future candidate; exchange prices remain disabled.' },
  { id: 'canada', name: 'Canada', flag: '🇨🇦', exchanges: ['TSX', 'TSX Venture'], representativeCountries: ['CAN'], rightsStatus: 'licence-review-required', note: 'TMX data licensing to be reviewed.' },
  { id: 'latin-america', name: 'Latin America', flag: '🌎', exchanges: ['B3', 'BMV', 'BYMA', 'Bolsa de Santiago'], representativeCountries: ['BRA', 'MEX', 'ARG', 'CHL'], rightsStatus: 'licence-review-required', note: 'Multiple national exchanges; separate rights reviews required.' },
];

export const GLOBAL_MARKET_INDICATORS = [
  { id: 'gdp', label: 'GDP (current US$)', code: 'NY.GDP.MKTP.CD', unit: 'USD', description: 'Annual nominal GDP.' },
  { id: 'gdp-growth', label: 'GDP growth (annual %)', code: 'NY.GDP.MKTP.KD.ZG', unit: '%', description: 'Annual real GDP growth.' },
  { id: 'inflation', label: 'Inflation (annual %)', code: 'FP.CPI.TOTL.ZG', unit: '%', description: 'Annual consumer price inflation.' },
] as const;

export const GLOBAL_MARKET_PROVIDER_RIGHTS = [
  { id: 'world-bank', name: 'World Bank Indicators API v2', dataset: 'Historical macroeconomic indicators', access: 'Public API; no key required', status: 'enabled-public-macro', url: 'https://datahelpdesk.worldbank.org/knowledgebase/articles/889392', note: 'Enabled for historical macro only; not exchange prices.' },
  { id: 'sec-edgar', name: 'SEC EDGAR APIs', dataset: 'US issuer submissions and XBRL facts', access: 'No API key; fair-access identification required', status: 'candidate-not-enabled', url: 'https://www.sec.gov/search-filings/edgar-application-programming-interfaces', note: 'Future candidate; review reuse and attribution before enabling.' },
  { id: 'fred', name: 'FRED', dataset: 'US macroeconomic series', access: 'Free API key required', status: 'not-enabled', url: 'https://fred.stlouisfed.org/docs/api/terms_of_use.html', note: 'Excluded from zero-key initial implementation.' },
  { id: 'ecb', name: 'ECB Data Portal', dataset: 'European macro and monetary statistics', access: 'Public API', status: 'candidate-not-enabled', url: 'https://data.ecb.europa.eu/help/api/overview', note: 'Review dataset-specific reuse and third-party restrictions.' },
] as const;
