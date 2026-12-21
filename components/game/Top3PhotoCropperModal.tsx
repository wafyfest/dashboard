'use client';

import React, { useState, useRef } from 'react';
import { Camera, Check, Loader2, X, ZoomIn } from 'lucide-react';

interface Top3PhotoCropperModalProps {
  cicno: string;
  rank: number;
  onSuccess: (photoUrl: string, updatedLeaderboard: unknown[]) => void;
  onClose: () => void;
}

export function Top3PhotoCropperModal({
  cicno,
  rank,
  onSuccess,
  onClose,
}: Top3PhotoCropperModalProps) {
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setImgSrc(String(reader.result || ''));
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
    };
    reader.readAsDataURL(file);
  };

  const handleCropAndUpload = async () => {
    const img = imgRef.current;
    if (!img || !imgSrc) return;
    setUploading(true);
    setError(null);

    try {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const minSide = Math.min(img.naturalWidth, img.naturalHeight);
      const cropSide = minSide / zoom;
      const maxShiftX = Math.max(0, (img.naturalWidth - cropSide) / 2);
      const maxShiftY = Math.max(0, (img.naturalHeight - cropSide) / 2);

      const sx = (img.naturalWidth - cropSide) / 2 - (offsetX / 100) * maxShiftX;
      const sy = (img.naturalHeight - cropSide) / 2 - (offsetY / 100) * maxShiftY;

      ctx.drawImage(
        img,
        Math.max(0, Math.min(img.naturalWidth - cropSide, sx)),
        Math.max(0, Math.min(img.naturalHeight - cropSide, sy)),
        cropSide,
        cropSide,
        0,
        0,
        size,
        size
      );

      const toBlob = (q: number) =>
        new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Compression failed'))),
            'image/webp',
            q
          );
        });

      // Compress as small as possible (<= 35 KB) without losing visual sharpness
      let q = 0.78;
      let blob = await toBlob(q);
      while (blob.size > 35 * 1024 && q > 0.35) {
        q -= 0.08;
        blob = await toBlob(q);
      }

      const fd = new FormData();
      fd.append('cicno', cicno);
      fd.append('file', blob, 'top3.webp');

      const res = await fetch('/api/game/photo', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Upload failed');
        return;
      }
      onSuccess(data.photo_url, data.leaderboard || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save photo');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="absolute inset-0 z-50 bg-[#2D1B06]/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xs rounded-3xl bg-[#FFF8E7] border-2 border-[#FFFDF5] p-5 text-[#2D1B06] shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFB800]/30 text-[10px] font-extrabold text-[#9A5B13]">
              Rank #{rank} Champion!
            </span>
            <h3 className="font-display font-extrabold text-base mt-1">
              Upload Your Top 3 Photo
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white border border-[#FFB800]/30 text-[#2D1B06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!imgSrc ? (
          <label className="block rounded-2xl border-2 border-dashed border-[#FFB800]/60 bg-white/80 p-6 text-center cursor-pointer hover:bg-white transition-colors">
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <Camera className="w-8 h-8 text-[#E62E2D] mx-auto mb-2" />
            <p className="text-xs font-bold text-[#2D1B06]">
              Choose Photo from Gallery
            </p>
            <p className="text-[10px] text-[#8A4B08] mt-1">
              Shown only while you hold Top 1–3 on the Leaderboard!
            </p>
          </label>
        ) : (
          <div className="space-y-3">
            {/* Square Crop Preview */}
            <div className="relative w-48 h-48 mx-auto rounded-2xl overflow-hidden border-4 border-[#FFB800] bg-slate-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                src={imgSrc}
                alt="Crop preview"
                className="w-full h-full object-cover transition-transform"
                style={{
                  transform: `scale(${zoom}) translate(${offsetX * 0.35}%, ${
                    offsetY * 0.35
                  }%)`,
                }}
              />
            </div>

            <div className="space-y-2 text-[11px] font-bold text-[#4A2C0A]">
              <label className="flex items-center gap-2">
                <ZoomIn className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                <span className="w-10">Zoom</span>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-[#E62E2D]"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-14">Left/Right</span>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="flex-1 accent-[#569E26]"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="w-14">Up/Down</span>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="flex-1 accent-[#569E26]"
                />
              </label>
            </div>

            {error && (
              <p className="text-xs font-bold text-[#E62E2D] text-center">{error}</p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setImgSrc(null)}
                className="px-3 py-2 rounded-xl bg-white border border-[#FFB800]/40 text-xs font-bold cursor-pointer"
              >
                Change
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={handleCropAndUpload}
                className="flex-1 py-2 rounded-xl bg-[#569E26] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{uploading ? 'Saving...' : 'Save Top 3 Photo'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
