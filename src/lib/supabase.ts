import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  // eslint-disable-next-line no-console
  console.warn('Supabase env vars are not set; swap history will not persist.');
}

export const supabase = createClient(url ?? '', anonKey ?? '');

export interface SwapHistoryRow {
  id: string;
  wallet_address: string;
  tx_hash: string;
  token_in_address: string;
  token_in_symbol: string;
  token_out_address: string;
  token_out_symbol: string;
  amount_in: string;
  amount_out: string;
  chain_id: number;
  created_at: string;
}

export async function insertSwapHistory(row: {
  wallet_address: string;
  tx_hash: string;
  token_in_address: string;
  token_in_symbol: string;
  token_out_address: string;
  token_out_symbol: string;
  amount_in: string;
  amount_out: string;
}) {
  const { error } = await supabase.from('swap_history').insert({
    ...row,
    wallet_address: row.wallet_address.toLowerCase(),
    chain_id: 1,
  });
  if (error) throw error;
}

export async function fetchSwapHistory(walletAddress: string): Promise<SwapHistoryRow[]> {
  const { data, error } = await supabase
    .from('swap_history')
    .select('*')
    .eq('wallet_address', walletAddress.toLowerCase())
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
