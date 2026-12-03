import React from 'react';
import { getPackageOptions } from '../utils/packagePricing.js';

export default function PackageSelector({ product, variant, value, onChange, currency }) {
  const options = getPackageOptions(product, variant);
  if (options.length < 2) return null;

  return (
    <div className="space-y-2" role="group" aria-label="Select suit package">
      <div className="text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#67615c]">
        Select Package
      </div>
      <div className="grid grid-cols-2 gap-2">
        {options.map(option => (
          <button key={option.code} type="button" aria-pressed={value === option.code}
            onClick={() => onChange(option.code)}
            className={`p-3 text-left border transition-colors cursor-pointer ${value === option.code
              ? 'border-[#1a1814] ring-1 ring-[#1a1814] bg-[#faf8f6] text-[#1a1814]'
              : 'border-neutral-200 bg-white text-[#67615c] hover:border-[#1a1814]'}`}>
            <span className="flex flex-wrap gap-x-2 justify-between text-[13px] font-semibold">
              <span>{option.label}</span>
              <span>{currency.symbol === 'Rs.' ? 'Rs. ' : currency.symbol}{Math.round(option.price * currency.rate).toLocaleString()}</span>
            </span>
            <span className="block text-[11px] leading-snug mt-1">{option.includes}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
