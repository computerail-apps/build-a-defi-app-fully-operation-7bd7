import { Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import SwapPage from './components/SwapPage';
import PoolsPage from './components/PoolsPage';
import PortfolioPage from './components/PortfolioPage';

export default function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-8">
        <Routes>
          <Route path="/" element={<SwapPage />} />
          <Route path="/pools" element={<PoolsPage />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
        </Routes>
      </main>
      <footer className="text-center text-xs text-gray-500 py-6">
        UniSwapLite &mdash; live on-chain data via Ethereum mainnet RPC, Uniswap V3, and CoinGecko.
      </footer>
    </div>
  );
}
