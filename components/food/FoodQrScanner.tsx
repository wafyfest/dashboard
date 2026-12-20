'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import { Camera, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { extractCicFromScan } from '@/lib/foodUtils';

interface FoodQrScannerProps {
  onScan: (cicNo: string) => void;
  onClose: () => void;
}

export function FoodQrScanner({ onScan, onClose }: FoodQrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number>(0);
  const stoppedRef = useRef(false);

  const [status, setStatus] = useState<'requesting' | 'active' | 'denied' | 'insecure'>(
    'requesting'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    stoppedRef.current = true;
    window.clearTimeout(timerRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const requestAndStartCamera = useCallback(async () => {
    stopCamera();
    stoppedRef.current = false;
    setErrorMsg(null);
    setStatus('requesting');

    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setStatus('insecure');
      setErrorMsg(
        'Camera access requires HTTPS. Please open the site using https:// (or localhost).'
      );
      return;
    }

    if (!navigator?.mediaDevices?.getUserMedia) {
      setStatus('denied');
      setErrorMsg('Camera API is not supported in this browser.');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
      } catch {
        // Fallback for laptops/devices that reject environment facingMode
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      if (stoppedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      setStatus('active');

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
        if (stoppedRef.current) return;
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
        timerRef.current = window.setTimeout(scanFrame, 75);
      };

      scanFrame();
    } catch (err: unknown) {
      setStatus('denied');
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMsg(
          'Camera permission was blocked. Tap "Allow Camera" below (or enable Camera in browser site settings) to grant permission.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorMsg('No camera was detected on this device.');
      } else {
        setErrorMsg(
          'Could not start camera. Tap "Allow Camera" to retry or enter CIC No. manually.'
        );
      }
    }
  }, [onScan, stopCamera]);

  useEffect(() => {
    requestAndStartCamera();
    return () => {
      stopCamera();
    };
  }, [requestAndStartCamera, stopCamera]);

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
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-slate-900 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${
              status === 'active' ? 'block' : 'hidden'
            }`}
          />

          {status === 'active' && (
            <div className="pointer-events-none absolute inset-6 border-2 border-emerald-400/80 rounded-2xl" />
          )}

          {status === 'requesting' && (
            <div className="px-5 text-center space-y-3">
              <Camera className="w-8 h-8 text-emerald-400 mx-auto animate-pulse" />
              <p className="text-xs text-slate-200 font-medium">
                Waiting for camera permission...
              </p>
              <button
                type="button"
                onClick={requestAndStartCamera}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Allow Camera</span>
              </button>
            </div>
          )}

          {(status === 'denied' || status === 'insecure') && (
            <div className="px-5 text-center space-y-3">
              <ShieldAlert className="w-8 h-8 text-amber-400 mx-auto" />
              <p className="text-xs text-rose-200 font-medium leading-relaxed">
                {errorMsg}
              </p>
              {status === 'denied' && (
                <button
                  type="button"
                  onClick={requestAndStartCamera}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Allow Camera</span>
                </button>
              )}
            </div>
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
