'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Download, Share2, Check, Loader2 } from 'lucide-react';
import { getFilenameTimestamp } from '@/lib/utils/csvExport';

export interface PosterInitialData {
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

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const templateImgRef = useRef<HTMLImageElement | null>(null);
  const studentImgRef = useRef<HTMLImageElement | null>(null);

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
      const boxRatio = PHOTO_BOX.w / PHOTO_BOX.h;
      const imgRatio = stuImg.naturalWidth / stuImg.naturalHeight;
      let sx = 0;
      let sy = 0;
      let sW = stuImg.naturalWidth;
      let sH = stuImg.naturalHeight;

      if (imgRatio > boxRatio) {
        sW = stuImg.naturalHeight * boxRatio;
        sx = (stuImg.naturalWidth - sW) / 2;
      } else {
        sH = stuImg.naturalWidth / boxRatio;
        // Slight upper bias so faces stay centered in portrait crops
        sy = Math.max(0, (stuImg.naturalHeight - sH) * 0.25);
      }

      ctx.drawImage(
        stuImg,
        sx,
        sy,
        sW,
        sH,
        PHOTO_BOX.x,
        PHOTO_BOX.y,
        PHOTO_BOX.w,
        PHOTO_BOX.h
      );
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
  }, [initialData.studentName, initialData.itemEnglish]);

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

    const photoCandidates =
      initialData.photoUrls && initialData.photoUrls.length > 0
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
      renderPoster();
    });

    // Celebratory confetti on open
    try {
      if (typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        import('canvas-confetti')
          .then(confettiModule => {
            const confetti = confettiModule.default || confettiModule;
            confetti({
              particleCount: 65,
              spread: 60,
              origin: { y: 0.6 },
            });
          })
          .catch(() => {});
      }
    } catch {
      // Ignore confetti errors
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, templateSrc, initialData.photoUrl, initialData.photoUrls, renderPoster]);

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
            className="w-full h-full object-contain block"
          />

          {isLoadingAssets && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 backdrop-blur-xs text-white text-xs font-heading font-semibold">
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
              <span>Preparing Official Poster...</span>
            </div>
          )}

          <div className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/70 backdrop-blur-md text-amber-300 text-[10px] font-mono font-bold border border-amber-400/30">
            {stageMode === 'offstage' ? 'OFF STAGE' : 'ON STAGE'} • HD
          </div>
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
