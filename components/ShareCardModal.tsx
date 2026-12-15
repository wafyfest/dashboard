'use client';

import React, { useEffect, useState } from 'react';
import { X, Download, Share2, Loader2, Sparkles } from 'lucide-react';
import {
  BADGE_META,
  StudentBadgeId,
  getStudentAvatarUrl,
  getStudentInitials,
} from '@/lib/festMoodUtils';

export interface ShareCardPayload {
  cicno: string;
  student_name: string;
  college_name: string;
  aff_no: string;
  drive_file_id?: string | null;
  badges?: StudentBadgeId[];
  quote: string;
  kind: 'buzz' | 'story';
}

interface ShareCardModalProps {
  payload: ShareCardPayload;
  onClose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawRubElHizb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(-size / 2, -size / 2, size, size);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-size / 2, -size / 2, size, size);
  ctx.restore();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 8);
}

async function loadImageCors(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export function ShareCardModal({ payload, onClose }: ShareCardModalProps) {
  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [pngBlob, setPngBlob] = useState<Blob | null>(null);
  const [rendering, setRendering] = useState(true);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  useEffect(() => {
    let activeUrl: string | null = null;
    let cancelled = false;

    async function generateCard() {
      setRendering(true);
      const W = 1080;
      const H = 1920;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Warm Ivory / Soft Alabaster Light Poster Background
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, '#FFFDF7');
      bgGrad.addColorStop(0.5, '#F8FAFC');
      bgGrad.addColorStop(1, '#FFFBEB');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Soft pastel festival corner glows
      const orb1 = ctx.createRadialGradient(160, 260, 20, 160, 260, 440);
      orb1.addColorStop(0, 'rgba(5, 150, 105, 0.14)');
      orb1.addColorStop(1, 'rgba(5, 150, 105, 0)');
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, W, H);

      const orb2 = ctx.createRadialGradient(920, 1600, 20, 920, 1600, 460);
      orb2.addColorStop(0, 'rgba(245, 158, 11, 0.18)');
      orb2.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, W, H);

      // Geometric architectural Rub el Hizb corner motifs & border
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 48);
      ctx.stroke();

      drawRubElHizb(ctx, 130, 130, 64, 'rgba(5, 150, 105, 0.22)');
      drawRubElHizb(ctx, W - 130, 130, 64, 'rgba(245, 158, 11, 0.26)');
      drawRubElHizb(ctx, 130, H - 130, 64, 'rgba(79, 70, 229, 0.2)');
      drawRubElHizb(ctx, W - 130, H - 130, 64, 'rgba(5, 150, 105, 0.22)');

      // 2. Top Header
      ctx.textAlign = 'center';
      ctx.fillStyle = '#059669';
      ctx.font = '800 32px system-ui, -apple-system, sans-serif';
      ctx.fillText('WAFY ARTS FEST 2026 • FEST MOOD', W / 2, 175);

      ctx.fillStyle = '#475569';
      ctx.font = '600 26px system-ui, -apple-system, sans-serif';
      ctx.fillText('ഇസ്ലാം: ലളിതം സുന്ദരം', W / 2, 225);

      // 3. Center Crisp White Card
      const cardX = 84;
      const cardY = 320;
      const cardW = W - 168;
      const cardH = 1190;

      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
      ctx.shadowBlur = 48;
      ctx.shadowOffsetY = 18;
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 56);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();

      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 56);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.95)';
      ctx.stroke();

      // 4. Circular Student Drive Avatar
      const avatarSize = 210;
      const avatarX = W / 2;
      const avatarY = cardY + 185;

      const ringGrad = ctx.createLinearGradient(
        avatarX - 115,
        avatarY - 115,
        avatarX + 115,
        avatarY + 115
      );
      ringGrad.addColorStop(0, '#F59E0B');
      ringGrad.addColorStop(0.5, '#E11D48');
      ringGrad.addColorStop(1, '#059669');
      ctx.beginPath();
      ctx.arc(avatarX, avatarY, avatarSize / 2 + 10, 0, Math.PI * 2);
      ctx.fillStyle = ringGrad;
      ctx.fill();

      const avatarUrl = getStudentAvatarUrl({
        cicno: payload.cicno,
        drive_file_id: payload.drive_file_id,
      });
      const loadedImg = await loadImageCors(avatarUrl);

      ctx.save();
      ctx.beginPath();
      ctx.arc(avatarX, avatarY, avatarSize / 2, 0, Math.PI * 2);
      ctx.clip();

      if (loadedImg) {
        ctx.drawImage(
          loadedImg,
          avatarX - avatarSize / 2,
          avatarY - avatarSize / 2,
          avatarSize,
          avatarSize
        );
      } else {
        ctx.fillStyle = '#059669';
        ctx.fillRect(
          avatarX - avatarSize / 2,
          avatarY - avatarSize / 2,
          avatarSize,
          avatarSize
        );
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 72px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(getStudentInitials(payload.student_name), avatarX, avatarY);
      }
      ctx.restore();

      // 5. Student Name (Deep Slate)
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 50px system-ui, -apple-system, sans-serif';
      ctx.fillText(payload.student_name, W / 2, avatarY + 175);

      // 6. Emerald & Gold College Pill
      const affLabel = `AFF-${payload.aff_no} • ${payload.college_name.slice(0, 32)}`;
      ctx.font = '700 26px system-ui, -apple-system, sans-serif';
      const pillW = Math.min(cardW - 80, ctx.measureText(affLabel).width + 64);
      const pillX = W / 2 - pillW / 2;
      const pillY = avatarY + 205;
      drawRoundedRect(ctx, pillX, pillY, pillW, 56, 28);
      ctx.fillStyle = '#ECFDF5';
      ctx.fill();
      ctx.strokeStyle = '#6EE7B7';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#065F46';
      ctx.fillText(affLabel, W / 2, pillY + 37);

      // 7. Earned Badges Row
      let quoteStartY = pillY + 145;
      if (payload.badges && payload.badges.length > 0) {
        const badgeText = payload.badges
          .map((id) => `${BADGE_META[id].emoji} ${BADGE_META[id].label}`)
          .join('   •   ');
        ctx.fillStyle = '#B45309';
        ctx.font = '700 25px system-ui, -apple-system, sans-serif';
        ctx.fillText(badgeText, W / 2, pillY + 110);
        quoteStartY = pillY + 200;
      }

      // 8. Full Campus Buzz Quote or Story Caption
      ctx.fillStyle = '#1E293B';
      ctx.font = '600 44px Georgia, serif';
      const lines = wrapText(ctx, `“${payload.quote}”`, cardW - 140);
      const lineHeight = 64;
      lines.forEach((line, idx) => {
        ctx.fillText(line, W / 2, quoteStartY + idx * lineHeight);
      });

      // 9. Bottom Footer CTA
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      ctx.fillText('Live now — Open the Fest Website & flip to Fest Mood ⚡', W / 2, 1690);

      ctx.fillStyle = '#059669';
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.fillText('wafyfest.org • Campus Hub', W / 2, 1745);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );

      if (!cancelled && blob) {
        activeUrl = URL.createObjectURL(blob);
        setPngBlob(blob);
        setPngUrl(activeUrl);
        setRendering(false);
      }
    }

    generateCard();

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [payload]);

  const handleNativeShare = async () => {
    if (!pngBlob) return;
    const file = new File([pngBlob], `wafy-fest-mood-${payload.cicno}.png`, {
      type: 'image/png',
    });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: 'Wafy Arts Fest 2026 • Fest Mood',
          text: `${payload.student_name} on Fest Mood ⚡`,
          files: [file],
        });
        return;
      } catch {
        // User cancelled or share failed
      }
    }
    handleDownload();
  };

  const handleDownload = () => {
    if (!pngUrl) return;
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `wafy-fest-mood-${payload.cicno}.png`;
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-label="Share WhatsApp Status Card"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 p-5 text-slate-900 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <h3 className="font-display font-bold text-xl">Share Card (9:16)</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-[9/16] max-h-[58vh] mx-auto rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
          {rendering || !pngUrl ? (
            <div className="flex flex-col items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <span>Rendering 1080×1920 Poster...</span>
            </div>
          ) : (
            <img
              src={pngUrl}
              alt="WhatsApp Status Share Card"
              className="w-full h-full object-contain"
            />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {canNativeShare && (
            <button
              type="button"
              disabled={rendering || !pngBlob}
              onClick={handleNativeShare}
              className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 transition-transform"
            >
              <Share2 className="w-4 h-4" />
              <span>Share to WhatsApp</span>
            </button>
          )}
          <button
            type="button"
            disabled={rendering || !pngUrl}
            onClick={handleDownload}
            className={`py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 transition-transform ${
              canNativeShare ? '' : 'sm:col-span-2'
            }`}
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Download Image</span>
          </button>
        </div>
      </div>
    </div>
  );
}
