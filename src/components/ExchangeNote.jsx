import React from 'react';
import { EXCHANGE_COURIER } from '../data/seoContent.js';

export default function ExchangeNote() {
  return (
    <p className="text-xs leading-5 text-[#544d46]">
      <a href="/shipping" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
        7-day exchange
      </a> from delivery · No cash refunds
      <span className="block">{EXCHANGE_COURIER}</span>
    </p>
  );
}
