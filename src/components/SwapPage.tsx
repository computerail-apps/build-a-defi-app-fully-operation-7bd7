import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAccount, usePublicClient, useReadContract, useWriteContract } from 'wagmi';
import { parseUnits, formatUnits, maxUint256 } from 'viem';
import { ArrowDown, Loader2, AlertTriangle } from 'lucide-react';
import TokenSelector from './TokenSelector';
import { TOKENS, Token } from '../lib/tokens';
import { ERC20_ABI, SWAP_ROUTER_02_ABI, SWAP_ROUTER_02_ADDRESS } from '../lib/contracts';
import { getBestQuote } from '../lib/quote';
import { insertSwapHistory } from '../lib/supabase';
import { formatTokenAmount } from '../lib/format';

const SLIPPAGE_BPS = 50n; // 0.50%

export default function SwapPage() {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { writeContractAsync, isPending: isWriting } = useWriteContract();

  const [tokenIn, setTokenIn] = useState<Token>(TOKENS[1]); // USDC
  const [tokenOut, setTokenOut] = useState<Token>(TOKENS[0]); // WETH
  const [amountInStr, setAmountInStr] = useState('');
  const [txStatus, setTxStatus] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  const amountIn = useMemo(() => {
    if (!amountInStr || Number.isNaN(Number(amountInStr))) return 0n;
    try {
      return parseUnits(amountInStr, tokenIn.decimals);
    } catch {
      return 0n;
    }
  }, [amountInStr, tokenIn.decimals]);

  const quoteQuery = useQuery({
    queryKey: ['quote', tokenIn.address, tokenOut.address, amountIn.toString()],
    queryFn: async () => {
      if (!publicClient) throw new Error('No RPC client');
      const best = await getBestQuote(publicClient, tokenIn.address, tokenOut.address, amountIn);
      if (!best) throw new Error('No liquidity found for this pair across standard fee tiers');
      // reference small quote to estimate spot price for price-impact calc
      const referenceAmount = amountIn / 200n > 0n ? amountIn / 200n : amountIn;
      const refBest = await getBestQuote(publicClient, tokenIn.address, tokenOut.address, referenceAmount);
      return { best, refBest, referenceAmount };
    },
    enabled: !!publicClient && amountIn > 0n,
    refetchInterval: 15000,
  });

  const allowanceQuery = useReadContract({
    address: tokenIn.address,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: address ? [address, SWAP_ROUTER_02_ADDRESS] : undefined,
    query: { enabled: !!address },
  });

  const amountOut = quoteQuery.data?.best.amountOut ?? 0n;
  const minimumReceived = amountOut > 0n ? (amountOut * (10_000n - SLIPPAGE_BPS)) / 10_000n : 0n;

  const priceImpactPct = useMemo(() => {
    const data = quoteQuery.data;
    if (!data || !data.refBest || data.referenceAmount === 0n || amountIn === 0n) return null;
    const execRate = Number(formatUnits(data.best.amountOut, tokenOut.decimals)) / Number(formatUnits(amountIn, tokenIn.decimals));
    const spotRate = Number(formatUnits(data.refBest.amountOut, tokenOut.decimals)) / Number(formatUnits(data.referenceAmount, tokenIn.decimals));
    if (spotRate === 0) return null;
    const impact = ((spotRate - execRate) / spotRate) * 100;
    return impact;
  }, [quoteQuery.data, amountIn, tokenIn.decimals, tokenOut.decimals]);

  const needsApproval = !!allowanceQuery.data && amountIn > 0n && (allowanceQuery.data as bigint) < amountIn;

  async function handleApprove() {
    setTxError(null);
    setTxStatus('Requesting approval…');
    try {
      const hash = await writeContractAsync({
        address: tokenIn.address,
        abi: ERC20_ABI,
        functionName: 'approve',
        args: [SWAP_ROUTER_02_ADDRESS, maxUint256],
      });
      setTxStatus('Waiting for approval confirmation…');
      await publicClient?.waitForTransactionReceipt({ hash });
      await allowanceQuery.refetch();
      setTxStatus('Approved.');
    } catch (e: any) {
      setTxError(e?.shortMessage ?? e?.message ?? 'Approval failed');
      setTxStatus(null);
    }
  }

  async function handleSwap() {
    if (!address || !quoteQuery.data) return;
    setTxError(null);
    setTxStatus('Requesting signature…');
    try {
      const hash = await writeContractAsync({
        address: SWAP_ROUTER_02_ADDRESS,
        abi: SWAP_ROUTER_02_ABI,
        functionName: 'exactInputSingle',
        args: [
          {
            tokenIn: tokenIn.address,
            tokenOut: tokenOut.address,
            fee: quoteQuery.data.best.fee,
            recipient: address,
            amountIn,
            amountOutMinimum: minimumReceived,
            sqrtPriceLimitX96: 0n,
          },
        ],
      });
      setTxStatus('Broadcasting… waiting for confirmation');
      const receipt = await publicClient?.waitForTransactionReceipt({ hash });
      if (receipt?.status !== 'success') throw new Error('Transaction reverted on-chain');
      await insertSwapHistory({
        wallet_address: address,
        tx_hash: hash,
        token_in_address: tokenIn.address,
        token_in_symbol: tokenIn.symbol,
        token_out_address: tokenOut.address,
        token_out_symbol: tokenOut.symbol,
        amount_in: amountIn.toString(),
        amount_out: amountOut.toString(),
      });
      setTxStatus('Swap confirmed!');
      setAmountInStr('');
    } catch (e: any) {
      setTxError(e?.shortMessage ?? e?.message ?? 'Swap failed');
      setTxStatus(null);
    }
  }

  function flip() {
    const a = tokenIn;
    setTokenIn(tokenOut);
    setTokenOut(a);
    setAmountInStr('');
  }

  return (
    <div className="max-w-md mx-auto bg-[#131a2a] border border-white/5 rounded-3xl p-4">
      <h1 className="text-lg font-semibold mb-4">Swap</h1>

      <div className="bg-white/5 rounded-2xl p-4 mb-1">
        <div className="flex justify-between items-center mb-2">
          <span className="text-xs text-gray-400">You pay</span>
          <TokenSelector value={tokenIn} onChange={setTokenIn} exclude={tokenOut} />
        </div>
        <input
          type="number"
          min="0"
          value={amountInStr}
          onChange={(e) => setAmountInStr(e.target.value)}
          placeholder="0.0"
          className="w-full bg-transparent text-3xl font-medium outline-none placeholder:text-gray-600"
        />
      </div>

      <div className="flex justify-center -my-3 relative z-10">
        <button
          onClick={flip}
          className="bg-[#131a2a] border-4 border-[#0d111c] rounded-xl p-1.5 hover:bg-white/10"
        >
          <ArrowDown size={16} />
        </button>
      </div>

      <div className="bg-white/5 rounded-2xl p-4 mt-1">
        <div className="flex justify-between items-center mb-2">
          <span className="text-xs text-gray-400">You receive</span>
          <TokenSelector value={tokenOut} onChange={setTokenOut} exclude={tokenIn} />
        </div>
        <div className="w-full text-3xl font-medium text-gray-200 min-h-[40px]">
          {quoteQuery.isFetching ? (
            <Loader2 className="animate-spin text-gray-500" size={24} />
          ) : amountOut > 0n ? (
            formatTokenAmount(Number(formatUnits(amountOut, tokenOut.decimals)))
          ) : (
            <span className="text-gray-600">0.0</span>
          )}
        </div>
      </div>

      {quoteQuery.data && amountIn > 0n && (
        <div className="mt-4 space-y-1 text-xs text-gray-400 px-1">
          <div className="flex justify-between">
            <span>Fee tier</span>
            <span>{quoteQuery.data.best.fee / 10000}%</span>
          </div>
          <div className="flex justify-between">
            <span>Price impact</span>
            <span className={priceImpactPct !== null && priceImpactPct > 3 ? 'text-yellow-400' : ''}>
              {priceImpactPct !== null ? `${priceImpactPct.toFixed(2)}%` : '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Minimum received (0.50% slippage)</span>
            <span>
              {formatTokenAmount(Number(formatUnits(minimumReceived, tokenOut.decimals)))} {tokenOut.symbol}
            </span>
          </div>
        </div>
      )}

      {quoteQuery.isError && (
        <div className="mt-3 flex items-start gap-2 text-xs text-yellow-400">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>{(quoteQuery.error as Error).message}</span>
        </div>
      )}

      <div className="mt-4 space-y-2">
        {!isConnected ? (
          <button disabled className="w-full py-3 rounded-2xl bg-white/10 text-gray-400 font-semibold">
            Connect wallet to swap
          </button>
        ) : needsApproval ? (
          <button
            onClick={handleApprove}
            disabled={isWriting}
            className="w-full py-3 rounded-2xl bg-pink-500 hover:bg-pink-600 disabled:opacity-50 font-semibold"
          >
            {isWriting ? 'Approving…' : `Approve ${tokenIn.symbol}`}
          </button>
        ) : (
          <button
            onClick={handleSwap}
            disabled={isWriting || amountIn === 0n || !quoteQuery.data}
            className="w-full py-3 rounded-2xl bg-pink-500 hover:bg-pink-600 disabled:opacity-50 font-semibold"
          >
            {isWriting ? 'Confirm in wallet…' : 'Swap'}
          </button>
        )}
        {txStatus && <p className="text-xs text-center text-gray-400">{txStatus}</p>}
        {txError && <p className="text-xs text-center text-red-400">{txError}</p>}
      </div>
    </div>
  );
}
