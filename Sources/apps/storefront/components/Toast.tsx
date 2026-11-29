'use client';

import React from 'react';
import { useCart } from '../context/CartContext';
import { Check } from 'lucide-react';

export default function Toast() {
  const { toastMessage } = useCart();

  if (!toastMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[8000] bg-swiss-dark text-white px-5 py-3 rounded-full text-xs font-medium tracking-wide shadow-2xl flex items-center gap-2.5 animate-fade-up pointer-events-none"
    >
      <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
        <Check className="w-2.5 h-2.5" />
      </span>
      <span>{toastMessage}</span>
    </div>
  );
}
