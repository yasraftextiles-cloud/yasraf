import React from 'react';
import { ArrowUpRight, Link2, X } from 'lucide-react';
import { normalizeInstagramPost } from '../utils/productVideo.js';

export default function ProductVideoFields({ value, onChange, disabled }) {
  const raw = value.instagram || '';
  const normalized = normalizeInstagramPost(raw);
  const invalid = raw.trim() !== '' && !normalized;

  return (
    <section className="min-w-0 space-y-4 border border-[#ebe6e0] bg-white p-4 shadow-2xs sm:p-6" aria-labelledby="product-video-heading">
      <h2 id="product-video-heading" className="border-b border-[#ebe6e0] pb-3 text-lg" style={{ fontFamily: 'var(--font-family-editorial)' }}>
        Product Video <span className="text-xs text-[#67615c]">(Instagram link)</span>
      </h2>
      <p className="text-xs leading-relaxed text-[#67615c]">
        Paste a public Instagram Reel or video post URL. No MP4 upload needed.
        The video appears in the existing floating card and opens on the product page.
      </p>
      <label className="block min-w-0 space-y-2 text-xs font-medium" htmlFor="product-instagram-video">
        <span className="flex items-center gap-1.5"><Link2 size={14} aria-hidden="true" /> Instagram Reel URL</span>
        <input
          id="product-instagram-video"
          type="url"
          value={raw}
          onChange={(event) => onChange({ ...value, instagram: event.target.value })}
          disabled={disabled}
          placeholder="https://www.instagram.com/reel/XXXXXXXX/"
          aria-invalid={invalid}
          aria-describedby="instagram-video-help"
          className="block w-full min-w-0 border border-[#ebe6e0] bg-[#faf8f6] px-3 py-3 text-sm outline-none transition-colors focus:border-[#c5a880] disabled:opacity-50"
        />
      </label>
      <div id="instagram-video-help" className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-[11px] ${invalid ? 'text-[#ad3030]' : 'text-[#67615c]'}`}>
          {invalid ? 'Use a public Instagram /reel/ or /p/ link.' : 'The Reel must be public and allow embedding. Playback is controlled by Instagram.'}
        </p>
        <div className="flex items-center gap-3">
          {normalized && (
            <a href={normalized} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-medium underline underline-offset-2">
              Preview Reel <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          )}
          {raw && (
            <button type="button" disabled={disabled} onClick={() => onChange({ ...value, instagram: '' })}
              className="inline-flex items-center gap-1 text-[11px] text-[#9b1c1c] underline underline-offset-2 disabled:opacity-50">
              <X size={13} aria-hidden="true" /> Clear
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
