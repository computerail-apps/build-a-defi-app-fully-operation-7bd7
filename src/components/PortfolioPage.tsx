import { useQuery } from '@tanstack/react-query';
import { useAccount, usePublicClient } from 'wagmi';
import { formatUnits } from 'viem';
import { TOKENS } from '../lib/tokens';
import { ERC20_ABI } from '../lib/contracts';
import { fetchTokenPricesUSD } from '../lib/coingecko';
import { fetchSwapHistory } from '../lib/supabase';
import { formatCompactUSD, formatTokenAmount, shortenAddress } from '../lib/format';
import { Loader2, AlertTriangle, ExternalLink } from 'lucide-react';
import type { PublicClient, Address } from 'viem';

async function loadBalances(client: PublicClient, owner: Address) {
  const results = await Promise.all(
    TOKENS.map((t) =>
      client.readContract({ address: t.address, abi: ERC20_ABI, functionName: 'balanceOf', args: [owner] }),
    ),
  );
  return TOKENS.map((t, i) => ({ token: t, balance: results[i] as bigint }));
}

export default function PortfolioPage() {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();

  const balancesQuery = useQuery({
    queryKey: ['balances', address],
    queryFn: async () => {
      if (!publicClient || !address) throw new Error('Wallet not connected');
      const balances = await loadBalances(publicClient, address);
      const prices = await fetchTokenPricesUSD(balances.map((b) => b.token.address));
      return { balances, prices };
    },
    enabled: !!publicClient && !!address,
    refetchInterval: 30000,
  });

  const historyQuery = useQuery({
    queryKey: ['swap-history', address],
    queryFn: () => fetchSwapHistory(address as string),
    enabled: !!address,
  });

  if (!isConnected || !address) {
    return (
      <div className="text-center py-20 text-gray-400">
        Connect your wallet to view your live on-chain portfolio and swap history.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-xl font-semibold mb-4">Portfolio</h1>
        {balancesQuery.isLoading ? (
          <div className="flex items-center gap-2 text-gray-400">
            <Loader2 className="animate-spin" /> Reading balances from Ethereum mainnet…
          </div>
        ) : balancesQuery.isError ? (
          <div className="flex items-center gap-2 text-yellow-400">
            <AlertTriangle size={18} /> {(balancesQuery.error as Error).message}
          </div>
        ) : (
          <div className="bg-[#131a2a] border border-white/5 rounded-2xl divide-y divide-white/5">
            {balancesQuery.data!.balances.map(({ token, balance }) => {
              const amount = Number(formatUnits(balance, token.decimals));
              const price = balancesQuery.data!.prices[token.address.toLowerCase()] ?? 0;
              return (
                <div key={token.address} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="font-medium">{token.symbol}</p>
                    <p className="text-xs text-gray-500">{token.name}</p>
                  </div>
                  <div className="text-right">
                    <p>{formatTokenAmount(amount)}</p>
                    <p className="text-xs text-gray-500">{formatCompactUSD(amount * price)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-4">Swap History ({shortenAddress(address)})</h2>
        {historyQuery.isLoading ? (
          <div className="flex items-center gap-2 text-gray-400">
            <Loader2 className="animate-spin" /> Loading history…
          </div>
        ) : historyQuery.isError ? (
          <div className="flex items-center gap-2 text-yellow-400">
            <AlertTriangle size={18} /> {(historyQuery.error as Error).message}
          </div>
        ) : historyQuery.data && historyQuery.data.length > 0 ? (
          <div className="bg-[#131a2a] border border-white/5 rounded-2xl divide-y divide-white/5">
            {historyQuery.data.map((row) => (
              <div key={row.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <div>
                  <p>
                    {row.token_in_symbol} &rarr; {row.token_out_symbol}
                  </p>
                  <p className="text-xs text-gray-500">{new Date(row.created_at).toLocaleString()}</p>
                </div>
                <a
                  href={`https://etherscan.io/tx/${row.tx_hash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-pink-400 hover:text-pink-300 text-xs"
                >
                  {shortenAddress(row.tx_hash)} <ExternalLink size={12} />
                </a>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-gray-500 text-sm py-8 text-center border border-white/5 rounded-2xl">
            No swaps recorded yet. Completed swaps from the Swap page will appear here.
          </div>
        )}
      </section>
    </div>
  );
}
