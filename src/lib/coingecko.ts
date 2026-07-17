const BASE = 'https://api.coingecko.com/api/v3';

/**
 * Fetch live USD prices for a list of ERC-20 contract addresses on Ethereum
 * mainnet via CoinGecko's public token_price endpoint.
 * Returns a map keyed by lower-cased contract address -> usd price.
 */
export async function fetchTokenPricesUSD(addresses: string[]): Promise<Record<string, number>> {
  if (addresses.length === 0) return {};
  const unique = Array.from(new Set(addresses.map((a) => a.toLowerCase())));
  const url = `${BASE}/simple/token_price/ethereum?contract_addresses=${unique.join(',')}&vs_currencies=usd`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`CoinGecko price fetch failed: ${res.status}`);
  }
  const json = await res.json();
  const out: Record<string, number> = {};
  for (const addr of unique) {
    const entry = json[addr];
    if (entry && typeof entry.usd === 'number') {
      out[addr] = entry.usd;
    }
  }
  return out;
}
