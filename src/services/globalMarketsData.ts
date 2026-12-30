import { GLOBAL_MARKET_INDICATORS, GLOBAL_MARKET_REGIONS } from '../data/globalMarketsCoverage';

export interface HistoricalMacroObservation {
  regionId: string;
  regionName: string;
  countryCode: string;
  countryName: string;
  indicatorId: string;
  indicatorName: string;
  year: string;
  value: number;
  unit: string;
  sourceName: 'World Bank — World Development Indicators';
  sourceUrl: string;
  collectedAt: string;
}

interface WorldBankObservation {
  country?: { id?: string; value?: string };
  countryiso3code?: string;
  date?: string;
  value?: number | null;
  indicator?: { id?: string; value?: string };
}

const API_BASE = 'https://api.worldbank.org/v2';

export async function fetchHistoricalMacroData(startYear = 2015, endYear = 2024): Promise<HistoricalMacroObservation[]> {
  if (!Number.isInteger(startYear) || !Number.isInteger(endYear) ||
      startYear < 1960 || endYear > new Date().getFullYear() - 1 ||
      startYear > endYear || endYear - startYear > 30) {
    throw new Error('Choose a valid historical year range of up to 30 years, ending no later than last year.');
  }

  const countryCodes = [...new Set(GLOBAL_MARKET_REGIONS.flatMap((region) => region.representativeCountries))];
  const regionByCountry = new Map<string, (typeof GLOBAL_MARKET_REGIONS)[number]>();
  for (const region of GLOBAL_MARKET_REGIONS) {
    for (const country of region.representativeCountries) regionByCountry.set(country, region);
  }

  const collectedAt = new Date().toISOString();
  const results = await Promise.all(GLOBAL_MARKET_INDICATORS.map(async (indicator) => {
    const url = `${API_BASE}/country/${countryCodes.join(';')}/indicator/${indicator.code}?date=${startYear}:${endYear}&format=json&per_page=2000`;
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`World Bank API returned HTTP ${response.status} for ${indicator.label}`);
    const payload = await response.json() as [unknown, WorldBankObservation[]?];
    return (payload[1] ?? []).flatMap((item) => {
      const countryCode = item.countryiso3code ?? '';
      const region = regionByCountry.get(countryCode);
      if (!region || item.value === null || item.value === undefined || !item.date) return [];
      return [{
        regionId: region.id,
        regionName: region.name,
        countryCode,
        countryName: item.country?.value ?? countryCode,
        indicatorId: indicator.id,
        indicatorName: item.indicator?.value ?? indicator.label,
        year: item.date,
        value: item.value,
        unit: indicator.unit,
        sourceName: 'World Bank — World Development Indicators' as const,
        sourceUrl: url,
        collectedAt,
      }];
    });
  }));

  return results.flat().sort((a, b) =>
    a.regionName.localeCompare(b.regionName) ||
    a.countryName.localeCompare(b.countryName) ||
    a.indicatorId.localeCompare(b.indicatorId) ||
    a.year.localeCompare(b.year)
  );
}
