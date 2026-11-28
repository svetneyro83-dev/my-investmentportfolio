const currencyCodes = ['USD', 'EUR', 'CNY'];
const fallback = {
  // Dated close/rate snapshots from the sources linked in the Market screen.
  fx: { date: '2026-11-24', values: { USD: 82.1488, EUR: 90.2815, CNY: 12.2615 } },
  imoex: { date: '2026-11-23', value: 2372.97, previous: 2354.40 },
  sp500: { date: '2026-11-20', value: 6910.39, previous: 7175.83 },
};

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Market source returned HTTP ' + response.status);
  return response;
}
const isoDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const numeric = value => Number(value?.trim().replace(',', '.'));

function lastClose(observations) {
  const sorted = observations.filter(([date, value]) => isoDate(date) && positive(value))
    .sort(([a], [b]) => a.localeCompare(b));
  const latest = sorted.at(-1);
  if (!latest) throw new Error('No valid closing prices');
  return { date: latest[0], value: latest[1], previous: sorted.at(-2)?.[1] ?? null };
}

async function exchangeRates() {
  const response = await get('https://www.cbr.ru/scripts/XML_daily.asp');
  // The extracted names of the XML tags, currency codes and rates use ASCII.
  const xml = await response.text();
  const [, day, month, year] = xml.match(/<ValCurs\b[^>]*\bDate="(\d{2})\.(\d{2})\.(\d{4})"/i) ?? [];
  if (!year) throw new Error('Missing CBR effective date');
  const values = {};
  for (const [, entry] of xml.matchAll(/<Valute\b[^>]*>([\s\S]*?)<\/Valute>/g)) {
    const code = entry.match(/<CharCode>([A-Z]{3})<\/CharCode>/)?.[1];
    if (!currencyCodes.includes(code)) continue;
    const amount = numeric(entry.match(/<Value>([^<]+)<\/Value>/)?.[1]);
    const nominal = numeric(entry.match(/<Nominal>([^<]+)<\/Nominal>/)?.[1]);
    if (positive(amount) && positive(nominal)) values[code] = amount / nominal;
  }
  if (!currencyCodes.every(code => positive(values[code]))) throw new Error('Missing CBR currency rates');
  return { date: [year, month, day].join('-'), values };
}

const recentDate = () => new Date(Date.now() - 35 * 86400000).toISOString().slice(0, 10);

async function moscowClose(readHistory) {
  const endpoint = new URL('https://iss.moex.com/iss/history/engines/stock/markets/index/boards/SNDX/securities/IMOEX.json');
  endpoint.search = new URLSearchParams({
    from: recentDate(), 'iss.meta': 'off', 'iss.only': 'history', 'history.columns': 'TRADEDATE,CLOSE',
  }).toString();
  const { history } = await readHistory(endpoint);
  const dateIndex = history?.columns?.indexOf('TRADEDATE') ?? -1;
  const closeIndex = history?.columns?.indexOf('CLOSE') ?? -1;
  if (dateIndex < 0 || closeIndex < 0 || !Array.isArray(history.data)) throw new Error('Invalid IMOEX history');
  return lastClose(history.data.map(row => [row[dateIndex], row[closeIndex]]));
}

async function usClose() {
  const endpoint = new URL('https://fred.stlouisfed.org/graph/fredgraph.csv');
  endpoint.search = new URLSearchParams({ id: 'SP500', cosd: recentDate() }).toString();
  const data = await (await get(endpoint)).text();
  return lastClose(data.trim().split(/\r?\n/).slice(1).map(line => {
    const [date, value] = line.split(',');
    return [date, numeric(value)];
  }));
}

export function createMarketSnapshot(readMoscowHistory = async endpoint => (await get(endpoint)).json()) {
  const providers = { fx: exchangeRates, imoex: () => moscowClose(readMoscowHistory), sp500: usClose };
  const latest = { ...fallback };
  let checked;

  return async function snapshot() {
    if (checked && Date.now() - checked.time < 60000) return checked.result;
    const records = await Promise.all(Object.entries(providers).map(async ([key, provider]) => {
      try {
        const record = await provider();
        if (record.date >= latest[key].date) {
          latest[key] = record;
          return [key, { ...record, cached: false }];
        }
      } catch {
        // Keep the last confirmed value when one upstream feed fails.
      }
      return [key, { ...latest[key], cached: true }];
    }));
    const result = Object.fromEntries(records);
    checked = { time: Date.now(), result };
    return result;
  };
}
