'use client';

let segmenterPromise: Promise<any> | null = null;

/**
 * MediaPipe's TFLite WASM runtime writes harmless C++ "INFO:" lines (e.g. XNNPACK delegate)
 * to stderr, which Next.js Dev Overlay intercepts as a Console Error. Redirect those INFO
 * messages to console.debug while preserving real errors.
 */
function withFilteredTfliteLogs<T>(fn: () => T): T {
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    if (/^(INFO|WARNING):\s*Created TensorFlow Lite/i.test(first) || /^INFO:\s/i.test(first)) {
      console.debug(...args);
      return;
    }
    origError.apply(console, args);
  };
  try {
    const res = fn();
    if (res && typeof (res as unknown as Promise<unknown>).finally === 'function') {
      return (res as unknown as Promise<unknown>).finally(() => {
        console.error = origError;
      }) as unknown as T;
    }
    console.error = origError;
    return res;
  } catch (err) {
    console.error = origError;
    throw err;
  }
}

async function getSelfieSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      return await withFilteredTfliteLogs(() =>
        ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/selfie_segmenter.tflite',
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        })
      );
    })().catch((err) => {
      segmenterPromise = null;
      throw err;
    });
  }
  return segmenterPromise;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for segmentation'));
    img.src = src;
  });
}

/**
 * Removes background from a portrait data URL completely locally in the browser
 * using MediaPipe Selfie Segmentation, returning a compressed transparent WebP/PNG data URL.
 */
export async function removePortraitBackground(sourceDataUrl: string): Promise<string> {
  const [segmenter, img] = await Promise.all([
    getSelfieSegmenter(),
    loadHtmlImage(sourceDataUrl),
  ]);

  const width = img.naturalWidth;
  const height = img.naturalHeight;
  if (!width || !height) {
    throw new Error('Invalid image dimensions');
  }

  const segResult = withFilteredTfliteLogs(() => segmenter.segment(img));
  try {
    const masks = segResult?.confidenceMasks;
    if (!masks || masks.length === 0) {
      throw new Error('No segmentation mask returned');
    }

    // For 1-channel selfie_segmenter, index 0 is person foreground confidence [0..1].
    // For multi-class models, index 1 is foreground.
    const personMask = masks.length > 1 ? masks[1] : masks[0];
    const maskW = personMask.width;
    const maskH = personMask.height;
    const maskData: Float32Array = personMask.getAsFloat32Array();

    // Build feathered alpha mask canvas at mask resolution
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = maskW;
    maskCanvas.height = maskH;
    const maskCtx = maskCanvas.getContext('2d');
    if (!maskCtx) throw new Error('Mask canvas unavailable');

    const imgData = maskCtx.createImageData(maskW, maskH);
    const pixels = imgData.data;
    for (let i = 0; i < maskData.length; i++) {
      const conf = maskData[i];
      // Smooth ramp [0.30..0.72] softens edges cleanly around hair & clothing
      const t = Math.max(0, Math.min(1, (conf - 0.30) / (0.72 - 0.30)));
      const smooth = t * t * (3 - 2 * t);
      const alpha = Math.round(smooth * 255);
      const p = i * 4;
      pixels[p] = 255;
      pixels[p + 1] = 255;
      pixels[p + 2] = 255;
      pixels[p + 3] = alpha;
    }
    maskCtx.putImageData(imgData, 0, 0);

    // Composite feathered mask onto full-res output canvas
    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) throw new Error('Output canvas unavailable');

    outCtx.save();
    if ('filter' in outCtx) {
      outCtx.filter = 'blur(1.2px)';
    }
    outCtx.drawImage(maskCanvas, 0, 0, width, height);
    outCtx.restore();

    outCtx.globalCompositeOperation = 'source-in';
    outCtx.drawImage(img, 0, 0, width, height);
    outCtx.globalCompositeOperation = 'source-over';

    // WebP preserves alpha at ~5x smaller size than PNG for localStorage
    const webpUrl = outCanvas.toDataURL('image/webp', 0.88);
    if (webpUrl.startsWith('data:image/webp')) {
      return webpUrl;
    }
    return outCanvas.toDataURL('image/png');
  } finally {
    segResult?.close?.();
  }
}
