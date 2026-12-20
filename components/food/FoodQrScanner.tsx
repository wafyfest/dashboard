'use client';

import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, X } from 'lucide-react';
import { extractCicFromScan } from '@/lib/foodUtils';

interface FoodQrScannerProps {
  onScan: (cicNo: string) => void;
  onClose: () => void;
}

export function FoodQrScanner({ onScan, onClose }: FoodQrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timerId = 0;
    let stopped = false;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const hasBarcodeDetector =
          typeof window !== 'undefined' && 'BarcodeDetector' in window;
        const detector = hasBarcodeDetector
          ? new (window as unknown as {
              BarcodeDetector: new (opts: { formats: string[] }) => {
                detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
              };
            }).BarcodeDetector({ formats: ['qr_code'] })
          : null;

        const scanFrame = async () => {
          if (stopped) return;
          const v = videoRef.current;
          if (v && v.readyState >= 2) {
            if (detector) {
              try {
                const codes = await detector.detect(v);
                if (codes.length > 0 && codes[0].rawValue) {
                  const cic = extractCicFromScan(codes[0].rawValue);
                  if (cic) {
                    onScan(cic);
                    return;
                  }
                }
              } catch {
                // Fall back to jsQR below
              }
            }

            const canvas = canvasRef.current;
            if (canvas) {
              const targetW = Math.min(480, v.videoWidth || 480);
              const ratio = (v.videoHeight || 360) / Math.max(1, v.videoWidth || 480);
              const targetH = Math.round(targetW * ratio);
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, targetW, targetH);
                const imgData = ctx.getImageData(0, 0, targetW, targetH);
                const code = jsQR(imgData.data, targetW, targetH, {
                  inversionAttempts: 'dontInvert',
                });
                if (code?.data) {
                  const cic = extractCicFromScan(code.data);
                  if (cic) {
                    onScan(cic);
                    return;
                  }
                }
              }
            }
          }
          timerId = window.setTimeout(scanFrame, 75);
        };

        scanFrame();
      } catch {
        setError('Camera permission denied or unavailable. Enter CIC No. manually.');
      }
    }

    startCamera();

    return () => {
      stopped = true;
      window.clearTimeout(timerId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [onScan]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-label="Scan Student QR Code"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 p-4 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Camera className="w-4 h-4 text-emerald-600" />
            <span>Fast QR Scanner</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-900 flex items-center justify-center">
          {error ? (
            <p className="px-4 text-center text-xs text-rose-300 font-medium">{error}</p>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-6 border-2 border-emerald-400/80 rounded-2xl" />
            </>
          )}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        <p className="text-[11px] text-center text-slate-500">
          Point camera at student’s Hall Ticket / ID QR code
        </p>
      </div>
    </div>
  );
}
