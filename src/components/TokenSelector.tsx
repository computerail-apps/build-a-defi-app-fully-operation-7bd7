import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { TOKENS, Token } from '../lib/tokens';

interface Props {
  value: Token;
  onChange: (token: Token) => void;
  exclude?: Token;
}

export default function TokenSelector({ value, onChange, exclude }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 bg-white/10 hover:bg-white/15 rounded-full px-3 py-1.5 font-semibold text-sm"
      >
        {value.symbol}
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-56 bg-[#1b1f2b] border border-white/10 rounded-xl shadow-xl z-20 overflow-hidden">
          {TOKENS.filter((t) => t.address !== exclude?.address).map((t) => (
            <button
              key={t.address}
              onClick={() => {
                onChange(t);
                setOpen(false);
              }}
              className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/5 text-left"
            >
              <span className="font-medium text-sm">{t.symbol}</span>
              <span className="text-xs text-gray-400">{t.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
