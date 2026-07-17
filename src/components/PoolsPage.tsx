import { useQuery } from '@tanstack/react-query';
import { usePublicClient } from 'wagmi';
import { formatUnits } from 'viem';
import { CURATED_POOLS } from '../lib/pools';
import { POOL_ABI, ERC20_ABI } from '../lib/contracts';
import { findToken } from '../lib/tokens';
import { fetchTokenPricesUSD } from '../lib/coingecko';
import { formatCompactUSD, formatTokenAmount } from '../lib/format';
import { Loader2, AlertTriangle } from 'lucide-react';
import type { PublicClient, Address } from 'viem';

interface PoolRow {
  label: string;
  address: Address;
  fee: number;
  token0: Address;
  token1: Address;
  symbol0: string;
  symbol1: string;
  decimals0: number;
  decimals1: number;
  balance0: bigint;
  balance1: bigint;
  sqrtPriceX96: bigint;
  tick: number;
  liquidity: bigint;
}

async function loadPool(client: PublicClient, pool: (typeof CURATED_POOLS)[number]): Promise<PoolRow> {
  const [slot0, liquidity, token0, token1] = await Promise.all([
    client.readContract({ address: pool.address, abi: POOL_ABI, functionName: 'slot0' }),
    client.readContract({ address: pool.address, abi: POOL_ABI, functionName: 'liquidity' }),
    client.readContract({ address: pool.address, abi: POOL_ABI, functionName: 'token0' }),
    client.readContract({ address: pool.address, abi: POOL_ABI, functionName: 'token1' }),
  ]);
  const [balance0, balance1] = await Promise.all([
    client.readContract({ address: token0 as Address, abi: ERC20_ABI, functionName: 'balanceOf', args: [pool.address] }),
    client.readContract({ address: token1 as Address, abi: ERC20_ABI, functionName: 'balanceOf', args: [pool.address] }),
  ]);
  const t0 = findToken(token0 as string);
  const t1 = findToken(token1 as string);
  const [sqrtPriceX96, tick] = slot0 as readonly [bigint, number, number, number, number, number, boolean];
  return {
    label: pool.label,
    address: pool.address,
    fee: pool.fee,
    token0: token0 as Address,
    token1: token1 as Address,
    symbol0: t0?.symbol ?? 'TOKEN0',
    symbol1: t1?.symbol ?? 'TOKEN1',
    decimals0: t0?.decimals ?? 18,
    decimals1: t1?.decimals ?? 18,
    balance0: balance0 as bigint,
    balance1: balance1 as bigint,
    sqrtPriceX96,
    tick,
    liquidity: liquidity as bigint,
  };
}

function priceToken1PerToken0(sqrtPriceX96: bigint, decimals0: number, decimals1: number): number {
  // price = (sqrtPriceX96 / 2^96)^2, adjusted for decimals -> gives token1 per token0
  const Q96 = 2 ** 96;
  const sqrt = Number(sqrtPriceX96) / Q96;
  const rawPrice = sqrt * sqrt;
  return rawPrice * 10 ** (decimals0 - decimals1);
}

export default function PoolsPage() {
  const publicClient = usePublicClient();

  const poolsQuery = useQuery({
    queryKey: ['pools'],
    queryFn: async () => {
      if (!publicClient) throw new Error('No RPC client available');
      const rows = await Promise.all(CURATED_POOLS.map((p) => loadPool(publicClient, p)));
      const addresses = Array.from(new Set(rows.flatMap((r) => [r.token0, r.token1])));
      const prices = await fetchTokenPricesUSD(addresses);
      return { rows, prices };
    },
    enabled: !!publicClient,
    refetchInterval: 30000,
  });

  if (poolsQuery.isLoading) {
    return (
      <div className="flex justify-center py-20 text-gray-400">
        <Loader2 className="animate-spin mr-2" /> Loading live pool data from Ethereum mainnet…
      </div>
    );
  }

  if (poolsQuery.isError) {
    return (
      <div className="flex items-center gap-2 text-yellow-400 justify-center py-20">
        <AlertTriangle size={18} /> {(poolsQuery.error as Error).message}
      </div>
    );
  }

  const { rows, prices } = poolsQuery.data!;

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Uniswap V3 Pools</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((row) => {
          const price0 = prices[row.token0.toLowerCase()] ?? 0;
          const price1 = prices[row.token1.toLowerCase()] ?? 0;
          const amount0 = Number(formatUnits(row.balance0, row.decimals0));
          const amount1 = Number(formatUnits(row.balance1, row.decimals1));
          const tvl = amount0 * price0 + amount1 * price1;
          const priceRatio = priceToken1PerToken0(row.sqrtPriceX96, row.decimals0, row.decimals1);
          return (
            <div key={row.address} className="bg-[#131a2a] border border-white/5 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-semibold">{row.label}</h2>
                <span className="text-xs text-gray-400">Fee {row.fee / 10000}%</span>
              </div>
              <div className="space-y-1 text-sm text-gray-300">
                <div className="flex justify-between">
                  <span>Current price</span>
                  <span>
                    1 {row.symbol0} = {formatTokenAmount(priceRatio, 6)} {row.symbol1}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Tick</span>
                  <span>{row.tick}</span>
                </div>
                <div className="flex justify-between">
                  <span>In-range liquidity</span>
                  <span>{row.liquidity.toString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>
                    {row.symbol0} reserves
                  </span>
                  <span>{formatTokenAmount(amount0)}</span>
                </div>
                <div className="flex justify-between">
                  <span>
                    {row.symbol1} reserves
                  </span>
                  <span>{formatTokenAmount(amount1)}</span>
                </div>
                <div className="flex justify-between font-semibold text-white pt-2 border-t border-white/5 mt-2">
                  <span>Estimated TVL</span>
                  <span>{formatCompactUSD(tvl)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
