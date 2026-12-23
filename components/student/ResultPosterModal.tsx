'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import {
  Download,
  Share2,
  Check,
  Loader2,
  Camera,
  RotateCcw,
  Move,
  ZoomIn,
  ZoomOut,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { getFilenameTimestamp } from '@/lib/utils/csvExport';
import {
  getLocalStudentPhoto,
  saveLocalStudentPhoto,
  clearLocalStudentPhoto,
  getLocalOriginalPhoto,
  saveLocalOriginalPhoto,
  compressImageFileToDataUrl,
  getLocalPhotoTransform,
  saveLocalPhotoTransform,
  clearLocalPhotoTransform,
  DEFAULT_PHOTO_TRANSFORM,
  LocalPhotoTransform,
} from '@/lib/utils/localStudentPhoto';
import { removePortraitBackground } from '@/lib/utils/localBgRemoval';
import { launchAppuppanTaadiFall } from '@/lib/utils/appuppanTaadiFall';

export interface PosterInitialData {
  studentKey?: string;
  studentName: string;
  itemEnglish: string;
  phase: string;
  prize: string;
  rank?: 1 | 2 | 3;
  stageMode?: 'onstage' | 'offstage';
  photoUrl?: string | null;
  photoUrls?: string[];
  collegeName?: string;
  chestNo?: string;
}

interface ResultPosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData: PosterInitialData;
}

const POSTER_W = 1500;
const POSTER_H = 2000;

// Measured coordinates on the 1500x2000 official poster templates
const PHOTO_BOX = { x: 332, y: 650, w: 473, h: 572, r: 18 };
const RED_BAR = { x: 889, y: 1086, h: 47 };
const NAME_AREA = { x: 889, maxW: 510, baseY: 1034, lineHeight: 62 };

function getTemplatePath(stageMode: 'onstage' | 'offstage' = 'onstage', rank: 1 | 2 | 3 = 1): string {
  const stagePrefix = stageMode === 'offstage' ? 'off-stage' : 'on-stage';
  const safeRank = rank === 2 ? 2 : rank === 3 ? 3 : 1;
  return `/images/posters/${stagePrefix}-${safeRank}.jpg`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'WSF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        current = rest;
        break;
      }
    }
  }
  lines.push(current);
  return lines;
}

export function ResultPosterModal({
  isOpen,
  onClose,
  initialData,
}: ResultPosterModalProps) {
  const [isLoadingAssets, setIsLoadingAssets] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(null);
  const [originalPhotoUrl, setOriginalPhotoUrl] = useState<string | null>(null);
  const [isBgRemoved, setIsBgRemoved] = useState(false);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [photoTransform, setPhotoTransform] = useState<LocalPhotoTransform>(DEFAULT_PHOTO_TRANSFORM);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const templateImgRef = useRef<HTMLImageElement | null>(null);
  const studentImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragStartRef = useRef<{ clientX: number; clientY: number; offsetX: number; offsetY: number } | null>(null);

  const storageKey = initialData.studentKey || initialData.chestNo || initialData.studentName;

  const rank: 1 | 2 | 3 = initialData.rank === 2 ? 2 : initialData.rank === 3 ? 3 : 1;
  const stageMode: 'onstage' | 'offstage' = initialData.stageMode === 'offstage' ? 'offstage' : 'onstage';
  const templateSrc = getTemplatePath(stageMode, rank);

  const renderPoster = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = POSTER_W;
    canvas.height = POSTER_H;

    // 1. Official Template Background
    if (templateImgRef.current) {
      ctx.drawImage(templateImgRef.current, 0, 0, POSTER_W, POSTER_H);
    } else {
      ctx.fillStyle = '#F5C431';
      ctx.fillRect(0, 0, POSTER_W, POSTER_H);
    }

    // 2. Student Photo (Cover-cropped inside rounded frame)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(PHOTO_BOX.x, PHOTO_BOX.y, PHOTO_BOX.w, PHOTO_BOX.h, PHOTO_BOX.r);
    ctx.clip();

    const stuImg = studentImgRef.current;
    if (stuImg && stuImg.naturalWidth > 0 && stuImg.naturalHeight > 0) {
      // Soft sunlit studio backdrop behind transparent cutouts (or edge pan)
      const studioGrad = ctx.createLinearGradient(
        PHOTO_BOX.x,
        PHOTO_BOX.y,
        PHOTO_BOX.x,
        PHOTO_BOX.y + PHOTO_BOX.h
      );
      studioGrad.addColorStop(0, '#FFFDF5');
      studioGrad.addColorStop(0.65, '#FEF3C7');
      studioGrad.addColorStop(1, '#FDE68A');
      ctx.fillStyle = studioGrad;
      ctx.fillRect(PHOTO_BOX.x, PHOTO_BOX.y, PHOTO_BOX.w, PHOTO_BOX.h);

      const zoom = customPhotoUrl ? Math.min(2.5, Math.max(1, photoTransform.zoom)) : 1;
      const baseScale = Math.max(PHOTO_BOX.w / stuImg.naturalWidth, PHOTO_BOX.h / stuImg.naturalHeight);
      const drawW = stuImg.naturalWidth * baseScale * zoom;
      const drawH = stuImg.naturalHeight * baseScale * zoom;

      // Center horizontally; slight upper bias on tall portraits for face framing
      const baseX = PHOTO_BOX.x + (PHOTO_BOX.w - drawW) / 2;
      const baseY = PHOTO_BOX.y + (PHOTO_BOX.h - drawH) * 0.25;
      const ox = customPhotoUrl ? photoTransform.offsetX : 0;
      const oy = customPhotoUrl ? photoTransform.offsetY : 0;

      // Clamp pan so photo keeps covering the frame when zoomed or larger than box,
      // while still allowing gentle manual adjustment (+/- 180px) if needed
      const minX = Math.min(PHOTO_BOX.x + PHOTO_BOX.w - drawW, PHOTO_BOX.x) - 40;
      const maxX = Math.max(PHOTO_BOX.x, PHOTO_BOX.x + PHOTO_BOX.w - drawW) + 40;
      const minY = Math.min(PHOTO_BOX.y + PHOTO_BOX.h - drawH, PHOTO_BOX.y) - 40;
      const maxY = Math.max(PHOTO_BOX.y, PHOTO_BOX.y + PHOTO_BOX.h - drawH) + 40;

      const drawX = Math.min(maxX, Math.max(minX, baseX + ox));
      const drawY = Math.min(maxY, Math.max(minY, baseY + oy));

      ctx.drawImage(stuImg, drawX, drawY, drawW, drawH);
    } else {
      // Clean warm fallback if student photo is unavailable
      const fallbackGrad = ctx.createLinearGradient(
        PHOTO_BOX.x,
        PHOTO_BOX.y,
        PHOTO_BOX.x,
        PHOTO_BOX.y + PHOTO_BOX.h
      );
      fallbackGrad.addColorStop(0, '#FEF3C7');
      fallbackGrad.addColorStop(1, '#FDE68A');
      ctx.fillStyle = fallbackGrad;
      ctx.fillRect(PHOTO_BOX.x, PHOTO_BOX.y, PHOTO_BOX.w, PHOTO_BOX.h);

      ctx.fillStyle = '#92400E';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 120px Georgia, "Times New Roman", serif';
      ctx.fillText(
        getInitials(initialData.studentName || 'Participant'),
        PHOTO_BOX.x + PHOTO_BOX.w / 2,
        PHOTO_BOX.y + PHOTO_BOX.h / 2
      );
    }
    ctx.restore();

    // 3. Student Name (Bold dark text above the red bar)
    const rawName = (initialData.studentName || 'Participant').trim();
    if (rawName) {
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#141414';

      let nameFontSize = 56;
      ctx.font = `700 ${nameFontSize}px "Mokoko", Georgia, "Times New Roman", serif`;
      let lines = wrapTextLines(ctx, rawName, NAME_AREA.maxW, 2);

      // Shrink font size if a single line or wrapped line still overflows
      while (
        nameFontSize > 34 &&
        lines.some(line => ctx.measureText(line).width > NAME_AREA.maxW)
      ) {
        nameFontSize -= 2;
        ctx.font = `700 ${nameFontSize}px "Mokoko", Georgia, "Times New Roman", serif`;
        lines = wrapTextLines(ctx, rawName, NAME_AREA.maxW, 2);
      }

      const lineStep = Math.round(nameFontSize * 1.12);
      const startY =
        lines.length === 1
          ? NAME_AREA.baseY
          : NAME_AREA.baseY - lineStep;

      lines.forEach((line, idx) => {
        ctx.fillText(line, NAME_AREA.x, startY + idx * lineStep, NAME_AREA.maxW);
      });
      ctx.restore();
    }

    // 4. Event Name (White text inside the red gradient bar)
    const rawItem = (initialData.itemEnglish || 'Arts Fest Event').trim();
    if (rawItem) {
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';

      const maxItemW = 460;
      let itemFontSize = 31;
      ctx.font = `500 ${itemFontSize}px "Mokoko", system-ui, -apple-system, sans-serif`;
      while (itemFontSize > 20 && ctx.measureText(rawItem).width > maxItemW) {
        itemFontSize -= 1;
        ctx.font = `500 ${itemFontSize}px "Mokoko", system-ui, -apple-system, sans-serif`;
      }

      ctx.fillText(rawItem, RED_BAR.x + 12, RED_BAR.y + RED_BAR.h / 2 + 1, maxItemW);
      ctx.restore();
    }
  }, [initialData.studentName, initialData.itemEnglish, customPhotoUrl, photoTransform]);

  const renderPosterRef = useRef(renderPoster);
  renderPosterRef.current = renderPoster;

  // Re-render poster immediately when position/zoom changes
  useEffect(() => {
    if (isOpen && !isLoadingAssets) {
      renderPoster();
    }
  }, [isOpen, isLoadingAssets, renderPoster]);

  // Load template + student photo whenever modal opens or data changes
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setIsLoadingAssets(true);
    templateImgRef.current = null;
    studentImgRef.current = null;

    const loadImage = (src: string): Promise<HTMLImageElement | null> =>
      new Promise(resolve => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
        img.onerror = () => resolve(null);
        img.src = src;
      });

    const loadFirstAvailablePhoto = async (urls: string[]): Promise<HTMLImageElement | null> => {
      for (const url of urls) {
        if (!url) continue;
        const loaded = await loadImage(url);
        if (loaded) return loaded;
      }
      return null;
    };

    const localPhoto = getLocalStudentPhoto(storageKey);
    const localOrig = getLocalOriginalPhoto(storageKey);
    const localTransform = getLocalPhotoTransform(storageKey);
    setCustomPhotoUrl(localPhoto);
    setOriginalPhotoUrl(localOrig);
    setIsBgRemoved(Boolean(localPhoto && localOrig && localPhoto !== localOrig));
    setIsRemovingBg(false);
    setPhotoTransform(localPhoto ? localTransform : DEFAULT_PHOTO_TRANSFORM);
    setPhotoError(null);

    const photoCandidates = localPhoto
      ? [localPhoto]
      : initialData.photoUrls && initialData.photoUrls.length > 0
        ? initialData.photoUrls
        : initialData.photoUrl
          ? [initialData.photoUrl]
          : [];

    const loadFonts =
      typeof document !== 'undefined' && 'fonts' in document
        ? Promise.all([
            document.fonts.load('700 56px "Mokoko"'),
            document.fonts.load('500 31px "Mokoko"'),
          ]).catch(() => {})
        : Promise.resolve();

    Promise.all([
      loadImage(templateSrc),
      loadFirstAvailablePhoto(photoCandidates),
      loadFonts,
    ]).then(([tmpl, stu]) => {
      if (cancelled) return;
      templateImgRef.current = tmpl;
      studentImgRef.current = stu;
      setIsLoadingAssets(false);
      renderPosterRef.current();
    });

    // Celebratory Appuppan Taadi seed shower on open
    launchAppuppanTaadiFall({ count: 30 });

    return () => {
      cancelled = true;
    };
  }, [isOpen, templateSrc, initialData.photoUrl, initialData.photoUrls, storageKey]);

  const applyStudentImageSrc = (src: string | null) => {
    if (!src) {
      studentImgRef.current = null;
      renderPoster();
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      studentImgRef.current = img.naturalWidth > 0 ? img : null;
      renderPoster();
    };
    img.onerror = () => {
      studentImgRef.current = null;
      renderPoster();
    };
    img.src = src;
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isImageFile =
      file.type.startsWith('image/') ||
      (!file.type && /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(file.name));
    if (!isImageFile) {
      setPhotoError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    setPhotoError(null);
    try {
      const origUrl = await compressImageFileToDataUrl(file);
      saveLocalOriginalPhoto(storageKey, origUrl);
      saveLocalStudentPhoto(storageKey, origUrl);
      saveLocalPhotoTransform(storageKey, DEFAULT_PHOTO_TRANSFORM);
      setOriginalPhotoUrl(origUrl);
      setCustomPhotoUrl(origUrl);
      setIsBgRemoved(false);
      setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
      applyStudentImageSrc(origUrl);

      // Automatically remove portrait background locally on upload
      setIsRemovingBg(true);
      try {
        const cutoutUrl = await removePortraitBackground(origUrl);
        saveLocalStudentPhoto(storageKey, cutoutUrl);
        setCustomPhotoUrl(cutoutUrl);
        setIsBgRemoved(true);
        applyStudentImageSrc(cutoutUrl);
      } catch (bgErr) {
        console.warn('Local background removal skipped:', bgErr);
      } finally {
        setIsRemovingBg(false);
      }
    } catch (err: any) {
      setPhotoError(err?.message || 'Failed to load image.');
    }
  };

  const handleToggleBackground = async () => {
    if (!customPhotoUrl || isRemovingBg) return;
    if (isBgRemoved && originalPhotoUrl) {
      saveLocalStudentPhoto(storageKey, originalPhotoUrl);
      setCustomPhotoUrl(originalPhotoUrl);
      setIsBgRemoved(false);
      applyStudentImageSrc(originalPhotoUrl);
      return;
    }
    const sourceUrl = originalPhotoUrl || customPhotoUrl;
    setIsRemovingBg(true);
    try {
      const cutoutUrl = await removePortraitBackground(sourceUrl);
      if (!originalPhotoUrl) saveLocalOriginalPhoto(storageKey, sourceUrl);
      saveLocalStudentPhoto(storageKey, cutoutUrl);
      setOriginalPhotoUrl(sourceUrl);
      setCustomPhotoUrl(cutoutUrl);
      setIsBgRemoved(true);
      applyStudentImageSrc(cutoutUrl);
    } catch (err: any) {
      setPhotoError(err?.message || 'Could not remove background on this image.');
    } finally {
      setIsRemovingBg(false);
    }
  };

  const updateTransform = (next: LocalPhotoTransform) => {
    const clamped: LocalPhotoTransform = {
      offsetX: Math.max(-300, Math.min(300, Math.round(next.offsetX))),
      offsetY: Math.max(-300, Math.min(300, Math.round(next.offsetY))),
      zoom: Math.min(2.5, Math.max(1, Number(next.zoom.toFixed(2)))),
    };
    setPhotoTransform(clamped);
    saveLocalPhotoTransform(storageKey, clamped);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!customPhotoUrl || isLoadingAssets) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingPhoto(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      offsetX: photoTransform.offsetX,
      offsetY: photoTransform.offsetY,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingPhoto || !dragStartRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const scale = rect.width > 0 ? POSTER_W / rect.width : 1;
    const dx = (e.clientX - dragStartRef.current.clientX) * scale;
    const dy = (e.clientY - dragStartRef.current.clientY) * scale;
    setPhotoTransform((prev) => ({
      ...prev,
      offsetX: Math.max(-300, Math.min(300, Math.round(dragStartRef.current!.offsetX + dx))),
      offsetY: Math.max(-300, Math.min(300, Math.round(dragStartRef.current!.offsetY + dy))),
    }));
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingPhoto) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDraggingPhoto(false);
    dragStartRef.current = null;
    saveLocalPhotoTransform(storageKey, photoTransform);
  };

  const handleResetPhoto = async () => {
    clearLocalStudentPhoto(storageKey);
    clearLocalPhotoTransform(storageKey);
    setCustomPhotoUrl(null);
    setOriginalPhotoUrl(null);
    setIsBgRemoved(false);
    setIsRemovingBg(false);
    setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
    setPhotoError(null);
    const candidates =
      initialData.photoUrls && initialData.photoUrls.length > 0
        ? initialData.photoUrls
        : initialData.photoUrl
          ? [initialData.photoUrl]
          : [];
    for (const url of candidates) {
      if (!url) continue;
      const loaded = await new Promise<HTMLImageElement | null>(resolve => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
        img.onerror = () => resolve(null);
        img.src = url;
      });
      if (loaded) {
        studentImgRef.current = loaded;
        renderPoster();
        return;
      }
    }
    studentImgRef.current = null;
    renderPoster();
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas || isLoadingAssets) return;

    setIsDownloading(true);
    try {
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      const link = document.createElement('a');
      const safeName = (initialData.studentName || 'Participant').replace(/[^a-zA-Z0-9]/g, '_');
      const safeItem = (initialData.itemEnglish || 'Event').replace(/[^a-zA-Z0-9]/g, '_');
      const timestamp = getFilenameTimestamp();
      link.download = `Wafy_Fest_Poster_${safeName}_${safeItem}_${timestamp}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Download error:', err);
    } finally {
      setTimeout(() => setIsDownloading(false), 600);
    }
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isLoadingAssets) return;

    try {
      canvas.toBlob(
        async blob => {
          if (!blob) return;
          const file = new File(
            [blob],
            `Wafy_Fest_Result_${(initialData.studentName || 'Winner').replace(/[^a-zA-Z0-9]/g, '_')}.png`,
            { type: 'image/png' }
          );

          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `14th Wafy Wafiyya State Arts Fest - ${initialData.prize || 'Winner'}`,
              text: `Proud to share my achievement in ${initialData.itemEnglish} at the 14th Wafy Wafiyya State Arts Fest 2026!`,
              files: [file],
            });
            setIsShared(true);
            setTimeout(() => setIsShared(false), 3000);
          } else {
            handleDownload();
            const shareText = encodeURIComponent(
              `Alhamdulillah! Secured ${initialData.prize} in ${initialData.itemEnglish} at the 14th Wafy Wafiyya State Arts Fest 2026!`
            );
            window.open(`https://api.whatsapp.com/send?text=${shareText}`, '_blank');
          }
        },
        'image/png',
        1.0
      );
    } catch (err) {
      console.error('Share error:', err);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Official Result Poster"
      description="Preview and download your 14th Wafy Wafiyya State Arts Fest achievement poster."
      maxWidth="lg"
    >
      <div className="flex flex-col items-center space-y-4 pt-1">
        {/* Poster Preview */}
        <div className="w-full max-w-[380px] aspect-[3/4] rounded-2xl overflow-hidden shadow-elevated border border-[var(--border-subtle)] bg-[#F5C431]/15 relative">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            className={`w-full h-full object-contain block ${
              customPhotoUrl
                ? (isDraggingPhoto ? 'cursor-grabbing touch-none' : 'cursor-grab touch-none')
                : ''
            }`}
          />

          {(isLoadingAssets || isRemovingBg) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 backdrop-blur-xs text-white text-xs font-heading font-semibold pointer-events-none">
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
              <span>{isRemovingBg ? 'Removing Background Locally...' : 'Preparing Official Poster...'}</span>
            </div>
          )}

          <div className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/70 backdrop-blur-md text-amber-300 text-[10px] font-mono font-bold border border-amber-400/30">
            {stageMode === 'offstage' ? 'OFF STAGE' : 'ON STAGE'} • HD
          </div>
        </div>

        {/* Local Poster Photo Controls (stored only in browser localStorage) */}
        <div className="w-full max-w-[380px] space-y-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoUpload}
            className="hidden"
          />
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoadingAssets}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 text-xs font-heading font-semibold gap-1.5 cursor-pointer border-[var(--border-medium)] hover:bg-[var(--bg-hover)]"
            >
              <Camera className="w-3.5 h-3.5 text-amber-500" />
              <span>{customPhotoUrl ? 'Change Local Photo' : 'Upload Photo for Poster'}</span>
            </Button>

            {customPhotoUrl && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetPhoto}
                className="text-xs font-heading font-semibold gap-1 cursor-pointer border-[var(--border-medium)] hover:bg-[var(--bg-hover)]"
                title="Reset to official photo"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>Reset</span>
              </Button>
            )}
          </div>

          {/* Position, Zoom & Background Controls for Uploaded Photo */}
          {customPhotoUrl && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-heading font-semibold text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <Move className="w-3 h-3 text-amber-500" />
                  <span>Drag photo on poster or nudge</span>
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isRemovingBg}
                    onClick={handleToggleBackground}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{isRemovingBg ? 'Removing BG...' : (isBgRemoved ? 'Keep Original BG' : 'Remove BG')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTransform(DEFAULT_PHOTO_TRANSFORM)}
                    className="text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Center
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                {/* Zoom slider */}
                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => updateTransform({ ...photoTransform, zoom: photoTransform.zoom - 0.1 })}
                    className="p-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={1}
                    max={2.5}
                    step={0.05}
                    value={photoTransform.zoom}
                    aria-label="Zoom uploaded photo"
                    onChange={(e) => updateTransform({ ...photoTransform, zoom: parseFloat(e.target.value) })}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => updateTransform({ ...photoTransform, zoom: photoTransform.zoom + 0.1 })}
                    className="p-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[10px] font-mono text-[var(--text-muted)] w-8 text-right shrink-0">
                    {photoTransform.zoom.toFixed(1)}×
                  </span>
                </div>

                {/* Directional nudge buttons */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Move photo left"
                    onClick={() => updateTransform({ ...photoTransform, offsetX: photoTransform.offsetX - 18 })}
                    className="p-1.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move photo up"
                    onClick={() => updateTransform({ ...photoTransform, offsetY: photoTransform.offsetY - 18 })}
                    className="p-1.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move photo down"
                    onClick={() => updateTransform({ ...photoTransform, offsetY: photoTransform.offsetY + 18 })}
                    className="p-1.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move photo right"
                    onClick={() => updateTransform({ ...photoTransform, offsetX: photoTransform.offsetX + 18 })}
                    className="p-1.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          )}
          {photoError ? (
            <p className="text-[11px] text-rose-500 font-sans">{photoError}</p>
          ) : (
            <p className="text-[10.5px] text-[var(--text-muted)] font-sans text-center">
              {customPhotoUrl
                ? 'Using your local uploaded photo (saved on this device only).'
                : 'Optional: upload a photo from your device to replace the poster photo.'}
            </p>
          )}
        </div>

        {/* Download & Share Actions */}
        <div className="w-full max-w-[380px] flex items-center gap-2.5">
          <Button
            type="button"
            onClick={handleDownload}
            disabled={isLoadingAssets || isDownloading}
            className="flex-1 bg-[var(--f-saffron)] hover:bg-[var(--f-saffron-hover)] text-[#090d1a] font-heading font-bold py-2.5 text-xs shadow-md shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--f-saffron)]"
          >
            <Download className="w-4 h-4" />
            <span>{isDownloading ? 'Exporting HD...' : 'Download Poster (PNG)'}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleShare}
            disabled={isLoadingAssets}
            className="px-4 py-2.5 border-[var(--border-medium)] hover:bg-[var(--bg-hover)] text-xs font-heading font-semibold flex items-center gap-1.5 cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--f-saffron)]"
            title="Share to WhatsApp / Social Media"
          >
            {isShared ? <Check className="w-4 h-4 text-emerald-500" /> : <Share2 className="w-4 h-4 text-sky-500" />}
            <span>{isShared ? 'Shared!' : 'Share'}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
