import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Link2, Upload, X } from 'lucide-react';
import { getProductVideoUrl } from '../services/productVideoService.js';
import { normalizeInstagramPost, validateProductVideo } from '../utils/productVideo.js';

export default function ProductVideoFields({ value, onChange, disabled, progress }) {
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const selectedFileRef = useRef(null);
  const raw = value.instagram || '';
  const normalized = normalizeInstagramPost(raw);
  const invalid = raw.trim() !== '' && !normalized;

  useEffect(() => () => {
    if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
  }, [preview]);

  function chooseVideo(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const message = validateProductVideo(file);
    setError(message || '');
    if (message) return;
    selectedFileRef.current = file;
    setPreview(null);
    // File lives in refs, never in React state or the database payload.
    onChange({ ...value, fileName: file.name }, file);
  }

  async function showPreview() {
    setError('');
    setLoading(true);
    try {
      if (value.fileName && selectedFileRef.current) {
        setPreview(URL.createObjectURL(selectedFileRef.current));
      } else if (value.path) {
        setPreview(await getProductVideoUrl(value.path));
      } else {
        setError('Select an MP4 to preview.');
      }
    } catch (err) {
      setError(err?.message || 'Video preview is unavailable.');
    } finally {
      setLoading(false);
    }
  }

  function removeVideo() {
    selectedFileRef.current = null;
    setPreview(null);
    setError('');
    onChange({ ...value, path: null, fileName: null }, null);
  }

  return (
    <section className="min-w-0 space-y-4 border border-[#ebe6e0] bg-white p-4 shadow-2xs sm:p-6" aria-labelledby="product-video-heading">
      <h2 id="product-video-heading" className="border-b border-[#ebe6e0] pb-3 text-lg" style={{ fontFamily: 'var(--font-family-editorial)' }}>
        Product Video <span className="text-xs text-[#67615c]">(Optional)</span>
      </h2>
      <p className="text-xs leading-relaxed text-[#67615c]">
        For full, smooth playback inside the YASRAF product page, upload the original MP4 (up to 25 MB).
        File upload starts only when you update or publish the product.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className={`inline-flex min-h-10 items-center gap-2 border border-[#1a1814] px-3 py-2 text-xs font-medium ${disabled ? 'opacity-50' : 'cursor-pointer hover:bg-[#faf8f6]'}`}>
          <Upload size={15} aria-hidden="true" />
          {value.path || value.fileName ? 'Replace MP4' : 'Select MP4'}
          <input className="sr-only" type="file" accept="video/mp4,.mp4"
            disabled={disabled} onChange={chooseVideo} />
        </label>
        {(value.path || value.fileName) && (
          <>
            <button type="button" disabled={disabled || loading} onClick={showPreview}
              className="text-xs underline underline-offset-2 disabled:opacity-50">
              {loading ? 'Opening preview…' : 'Preview video'}
            </button>
            <button type="button" disabled={disabled} onClick={removeVideo}
              className="inline-flex items-center gap-1 text-xs text-[#9b1c1c] underline underline-offset-2 disabled:opacity-50">
              <X size={13} aria-hidden="true" /> Remove MP4
            </button>
          </>
        )}
      </div>
      {value.fileName && <p className="break-all text-xs text-[#2c6e56]">Ready to upload: {value.fileName}</p>}
      {value.path && !value.fileName && <p className="text-xs text-[#2c6e56]">Saved MP4 available — plays directly on this product page.</p>}
      {preview && !disabled && (
        <div className="space-y-2">
          <video src={preview} controls playsInline preload="metadata" className="max-h-64 max-w-full bg-black"
            onError={() => setError('Video preview could not play. Please use an H.264 MP4.')} />
          <button type="button" className="block text-xs underline" onClick={() => setPreview(null)}>Close preview</button>
        </div>
      )}
      {progress !== null && (
        <div role="status" className="space-y-1 text-xs">
          <progress value={progress} max="100" className="w-full" aria-label="Video upload progress" />
          Uploading MP4: {progress}%
        </div>
      )}
      {error && <p role="alert" className="text-xs text-[#9b1c1c]">{error}</p>}
      <div className="border-t border-[#ebe6e0] pt-4">
        <label className="block min-w-0 space-y-2 text-xs font-medium" htmlFor="product-instagram-video">
          <span className="flex items-center gap-1.5"><Link2 size={14} aria-hidden="true" /> Instagram Reel link (optional)</span>
          <input id="product-instagram-video" type="url" value={raw} disabled={disabled}
            onChange={(event) => onChange({ ...value, instagram: event.target.value })}
            placeholder="https://www.instagram.com/reel/XXXXXXXX/"
            aria-invalid={invalid} aria-describedby="instagram-video-help"
            className="block w-full min-w-0 border border-[#ebe6e0] bg-[#faf8f6] px-3 py-3 text-sm outline-none focus:border-[#c5a880] disabled:opacity-50" />
        </label>
        <div id="instagram-video-help" className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className={`text-[11px] ${invalid ? 'text-[#ad3030]' : 'text-[#67615c]'}`}>
            {invalid ? 'Use a valid Instagram Reel or post URL.' : 'Instagram-only links may open Instagram. Add MP4 above for guaranteed on-page playback.'}
          </p>
          {normalized && <a href={normalized} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] underline">
            Open Reel <ArrowUpRight size={13} aria-hidden="true" />
          </a>}
        </div>
      </div>
    </section>
  );
}
