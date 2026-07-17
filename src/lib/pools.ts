import type { Address } from 'viem';

export interface CuratedPool {
  label: string;
  address: Address;
  fee: number;
}

// Curated list of high-liquidity Uniswap V3 mainnet pools
export const CURATED_POOLS: CuratedPool[] = [
  { label: 'WETH / USDC 0.05%', address: '0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640', fee: 500 },
  { label: 'WETH / USDT 0.3%', address: '0x4e68Ccd3E89f51C3074ca5072bbAC773960dFa36', fee: 3000 },
  { label: 'WBTC / WETH 0.3%', address: '0xCBCdF9626bC03E24f779434178A73a0B4bad62eD', fee: 3000 },
];
