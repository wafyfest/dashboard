'use client';

import React, { useState } from 'react';
import { X, ImagePlus, Type, Sparkles, Loader2, CheckCircle2 } from 'lucide-react';
import {
  CollegeStoryItem,
  HYPE_GRADIENTS,
  MAX_DAILY_STORIES,
  StudentCacheRow,
  compressStoryImageToWebP,
} from '@/lib/festMoodUtils';
import { dispatchCheerBurst } from '@/components/CheerCanvasOverlay';

interface AddStoryModalProps {
  verifiedStudent: StudentCacheRow | null;
  remainingQuota: number;
  onVerified: (student: StudentCacheRow, remaining: number) => void;
  onStoryCreated: (story: CollegeStoryItem, remaining: number) => void;
  onClose: () => void;
}

export function AddStoryModal({
  verifiedStudent,
  remainingQuota,
  onVerified,
  onStoryCreated,
  onClose,
}: AddStoryModalProps) {
  const [cicInput, setCicInput] = useState(verifiedStudent?.cicno || '');
  const [verifying, setVerifying] = useState(false);
  const [mediaType, setMediaType] = useState<'image' | 'text'>('text');
  const [caption, setCaption] = useState('');
  const [selectedGradient, setSelectedGradient] = useState(HYPE_GRADIENTS[0].css);
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleVerifyCic = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setVerifying(true);
    try {
      const res = await fetch('/api/fest-mood/verify-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cicno: cicInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not verify CIC No.');
      } else {
        onVerified(data.student, data.dailyStoriesRemaining);
      }
    } catch {
      setError('Network error while verifying CIC No.');
    } finally {
      setVerifying(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const webpBlob = await compressStoryImageToWebP(file);
      setCompressedBlob(webpBlob);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(webpBlob));
    } catch {
      setError('Could not process image. Please try another photo.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmitStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedStudent) return;
    setError(null);
    setSubmitting(true);

    try {
      let res: Response;
      if (mediaType === 'image') {
        if (!compressedBlob) {
          setError('Please select a photo first.');
          setSubmitting(false);
          return;
        }
        const form = new FormData();
        form.append('cicno', verifiedStudent.cicno);
        form.append('media_type', 'image');
        form.append('caption_or_text', caption.trim());
        form.append('file', compressedBlob, 'story.webp');

        res = await fetch('/api/stories/create', {
          method: 'POST',
          body: form,
        });
      } else {
        res = await fetch('/api/stories/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cicno: verifiedStudent.cicno,
            media_type: 'text',
            caption_or_text: caption.trim(),
            bg_gradient: selectedGradient,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to publish story.');
      } else {
        dispatchCheerBurst(undefined, undefined, 'story');
        onStoryCreated(data.story, data.remainingQuota ?? Math.max(0, remainingQuota - 1));
        onClose();
      }
    } catch {
      setError('Network error while publishing story.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-label="Add Fest Story"
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 text-slate-900 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-2xl text-slate-900">
              Share to Fest Mood
            </h3>
            <p className="text-xs text-slate-500">
              Auto-expires after 24 hours • {remainingQuota}/{MAX_DAILY_STORIES} left today
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!verifiedStudent ? (
          <form onSubmit={handleVerifyCic} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Enter your Wafy CIC No. (saved on this device)
              </label>
              <input
                type="text"
                value={cicInput}
                onChange={(e) => setCicInput(e.target.value)}
                placeholder="e.g. WF2401"
                required
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
            <button
              type="submit"
              disabled={verifying}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 font-bold text-xs uppercase tracking-wider text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-95 transition-transform"
            >
              {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Verify Student ID</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmitStory} className="space-y-4">
            <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-semibold text-slate-900 truncate">
                  {verifiedStudent.student_name} (AFF-{verifiedStudent.aff_no})
                </span>
              </div>
              <span className="text-[11px] font-bold text-amber-700 shrink-0">
                {remainingQuota}/{MAX_DAILY_STORIES} left
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMediaType('text')}
                className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer active:scale-95 ${
                  mediaType === 'text'
                    ? 'bg-amber-50 border-amber-400 text-amber-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                <span>Text Hype Card</span>
              </button>
              <button
                type="button"
                onClick={() => setMediaType('image')}
                className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer active:scale-95 ${
                  mediaType === 'image'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Photo Story (WebP)</span>
              </button>
            </div>

            {mediaType === 'text' ? (
              <>
                <div
                  className="h-44 rounded-2xl p-5 flex items-center justify-center text-center shadow-inner"
                  style={{ background: selectedGradient }}
                >
                  <p className="font-display font-bold text-xl text-white drop-shadow">
                    {caption || 'Your Hype Card preview...'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {HYPE_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setSelectedGradient(g.css)}
                      aria-label={g.label}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        selectedGradient === g.css
                          ? 'border-slate-900 scale-110'
                          : 'border-white shadow-xs'
                      }`}
                      style={{ background: g.css }}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <label className="block border-2 border-dashed border-slate-200 rounded-2xl p-4 text-center cursor-pointer hover:border-emerald-500 transition-colors bg-slate-50/70">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {compressing ? (
                    <div className="py-6 flex flex-col items-center gap-2 text-xs text-slate-600">
                      <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                      <span>Compressing to WebP (max 720×1280)...</span>
                    </div>
                  ) : previewUrl && compressedBlob ? (
                    <div className="space-y-2">
                      <img
                        src={previewUrl}
                        alt="Story preview"
                        className="max-h-40 w-auto max-w-full mx-auto rounded-xl object-contain bg-slate-100"
                      />
                      <p className="text-[11px] text-emerald-700 font-semibold">
                        Ready: {(compressedBlob.size / 1024).toFixed(1)} KB WebP
                      </p>
                    </div>
                  ) : (
                    <div className="py-6 flex flex-col items-center gap-1.5 text-xs text-slate-500">
                      <ImagePlus className="w-6 h-6 text-emerald-600" />
                      <span>Tap to choose photo (auto-compressed ~80 KB)</span>
                    </div>
                  )}
                </label>
              </div>
            )}

            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={180}
              placeholder={
                mediaType === 'text'
                  ? 'Write your campus shoutout...'
                  : 'Add an optional caption...'
              }
              required={mediaType === 'text'}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />

            {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

            <button
              type="submit"
              disabled={submitting || remainingQuota <= 0}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 font-bold text-xs uppercase tracking-wider text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-95 transition-transform shadow-md"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>Publish Story</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
