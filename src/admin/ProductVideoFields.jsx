import React, { useEffect, useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { getProductVideoUrl } from '../services/productVideoService.js';
import { validateProductVideo } from '../utils/productVideo.js';

export default function ProductVideoFields({ path, onSelectFile, onRemove, disabled, progress }) {
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState('');
  const selectedFileRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => () => {
    if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
  }, [preview]);

  function acceptFile(file) {
    if (disabled || !file) return;
    const message = validateProductVideo(file);
    setError(message || '');
    if (message) return;
    selectedFileRef.current = file;
    setPreview(null);
    setFileName(file.name);
    onSelectFile(file);
  }

  function chooseVideo(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    acceptFile(file);
  }

  function dropVideo(event) {
    event.preventDefault();
    event.stopPropagation();
    if (disabled) return;
    const files = event.dataTransfer.files;
    if (files.length !== 1) {
      setError('Drop one MP4 video at a time.');
      return;
    }
    acceptFile(files[0]);
  }

  async function showPreview() {
    setError('');
    setLoading(true);
    try {
      if (fileName && selectedFileRef.current) {
        setPreview(URL.createObjectURL(selectedFileRef.current));
      } else if (path) {
        setPreview(await getProductVideoUrl(path));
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
    setFileName('');
    setPreview(null);
    setError('');
    onRemove();
  }

  return (
    <section className="min-w-0 space-y-4 border border-[#ebe6e0] bg-white p-4 shadow-2xs sm:p-6" aria-labelledby="product-video-heading">
      <h2 id="product-video-heading" className="border-b border-[#ebe6e0] pb-3 text-lg" style={{ fontFamily: 'var(--font-family-editorial)' }}>
        Product Video <span className="text-xs text-[#67615c]">(Optional)</span>
      </h2>
      <p className="text-xs leading-relaxed text-[#67615c]">
        Upload an MP4 up to 25 MB. A vertical H.264 video works best. Upload begins when you update or publish the product.
      </p>
      <div data-video-drop-zone onDragOver={(event) => { event.preventDefault(); event.stopPropagation(); }} onDrop={dropVideo}
        className="flex min-h-24 flex-col items-center justify-center gap-2 border border-dashed border-[#c5a880] bg-[#faf8f6] p-4 text-center">
        <p className="text-xs font-medium">Drag and drop an MP4 here</p>
        <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-10 items-center gap-2 border border-[#1a1814] bg-white px-3 py-2 text-xs font-medium disabled:opacity-50">
          <Upload size={15} aria-hidden="true" />
          {path || fileName ? 'Replace MP4' : 'Select MP4'}
        </button>
        <input ref={inputRef} hidden type="file" accept="video/mp4,.mp4" disabled={disabled} onChange={chooseVideo} />
      </div>
      {(path || fileName) && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={disabled || loading} onClick={showPreview}
            className="text-xs underline underline-offset-2 disabled:opacity-50">
            {loading ? 'Opening preview…' : 'Preview video'}
          </button>
          <button type="button" disabled={disabled} onClick={removeVideo}
            className="inline-flex items-center gap-1 text-xs text-[#9b1c1c] underline underline-offset-2 disabled:opacity-50">
            <X size={13} aria-hidden="true" /> Remove MP4
          </button>
        </div>
      )}
      {fileName && <p className="break-all text-xs text-[#2c6e56]">Ready to upload: {fileName}</p>}
      {path && !fileName && <p className="text-xs text-[#2c6e56]">Saved MP4 available — plays directly on this product page.</p>}
      {preview && !disabled && (
        <div className="space-y-2">
          <video src={preview} controls playsInline preload="none" className="max-h-64 max-w-full bg-black"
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
    </section>
  );
}
