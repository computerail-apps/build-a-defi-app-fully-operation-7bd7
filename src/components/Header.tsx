import { NavLink } from 'react-router-dom';
import { useAccount, useConnect, useDisconnect } from 'wagmi';
import { shortenAddress } from '../lib/format';
import { Wallet, LogOut } from 'lucide-react';

export default function Header() {
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();

  const injectedConnector = connectors.find((c) => c.id === 'injected') ?? connectors[0];

  const linkClass = (isActive: boolean) =>
    `px-3 py-2 rounded-full text-sm font-medium transition-colors ${
      isActive ? 'bg-pink-500/10 text-pink-400' : 'text-gray-300 hover:text-white'
    }`;

  return (
    <header className="w-full border-b border-white/5 sticky top-0 bg-[#0d111c]/90 backdrop-blur z-10">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <span className="text-lg font-bold text-pink-400">UniSwapLite</span>
          <nav className="flex items-center gap-1">
            <NavLink to="/" className={({ isActive }) => linkClass(isActive)} end>
              Swap
            </NavLink>
            <NavLink to="/pools" className={({ isActive }) => linkClass(isActive)}>
              Pools
            </NavLink>
            <NavLink to="/portfolio" className={({ isActive }) => linkClass(isActive)}>
              Portfolio
            </NavLink>
          </nav>
        </div>
        <div className="flex items-center gap-2">
          {error && <span className="text-xs text-red-400 max-w-[180px] truncate">{error.message}</span>}
          {isConnected && address ? (
            <button
              onClick={() => disconnect()}
              className="flex items-center gap-2 bg-white/5 hover:bg-white/10 text-sm px-4 py-2 rounded-full border border-white/10"
            >
              <span className="font-mono">{shortenAddress(address)}</span>
              <LogOut size={14} />
            </button>
          ) : (
            <button
              onClick={() => injectedConnector && connect({ connector: injectedConnector })}
              disabled={isPending || !injectedConnector}
              className="flex items-center gap-2 bg-pink-500 hover:bg-pink-600 disabled:opacity-50 text-sm font-semibold px-4 py-2 rounded-full"
            >
              <Wallet size={16} />
              {isPending ? 'Connecting…' : 'Connect Wallet'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
