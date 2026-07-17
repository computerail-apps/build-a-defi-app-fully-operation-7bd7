import type { PublicClient } from 'viem';
import { QUOTER_V2_ABI, QUOTER_V2_ADDRESS, FEE_TIERS } from './contracts';
import type { Address } from 'viem';

export interface BestQuote {
  fee: number;
  amountOut: bigint;
  gasEstimate: bigint;
}

/**
 * Queries QuoterV2.quoteExactInputSingle across the standard fee tiers via
 * eth_call simulation and returns the tier with the best output.
 */
export async function getBestQuote(
  publicClient: PublicClient,
  tokenIn: Address,
  tokenOut: Address,
  amountIn: bigint,
): Promise<BestQuote | null> {
  if (amountIn <= 0n) return null;
  let best: BestQuote | null = null;
  for (const fee of FEE_TIERS) {
    try {
      const { result } = await publicClient.simulateContract({
        address: QUOTER_V2_ADDRESS,
        abi: QUOTER_V2_ABI,
        functionName: 'quoteExactInputSingle',
        args: [
          {
            tokenIn,
            tokenOut,
            amountIn,
            fee,
            sqrtPriceLimitX96: 0n,
          },
        ],
      });
      const [amountOut, , , gasEstimate] = result as readonly [bigint, bigint, number, bigint];
      if (!best || amountOut > best.amountOut) {
        best = { fee, amountOut, gasEstimate };
      }
    } catch {
      // pool for this fee tier likely doesn't exist; skip
    }
  }
  return best;
}
