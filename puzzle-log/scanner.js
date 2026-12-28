// Cross-browser barcode scanner: native BarcodeDetector + lazy-loaded ZXing fallback

const RETAIL_FORMATS = [
  'ean_13',
  'upc_a',
  'upc_e',
  'ean_8',
  'code_128',
  'code_39',
  'itf',
  'qr_code',
];

const ZXING_CDN_URL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';

let zxingPromise = null;

export function normalizeBarcode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, '');
}

export function formatBarcodeLabel(format) {
  if (!format) return '';
  const map = {
    ean_13: 'EAN-13',
    ean_8: 'EAN-8',
    upc_a: 'UPC-A',
    upc_e: 'UPC-E',
    code_128: 'Code 128',
    code_39: 'Code 39',
    itf: 'ITF',
    qr_code: 'QR',
    EAN_13: 'EAN-13',
    EAN_8: 'EAN-8',
    UPC_A: 'UPC-A',
    UPC_E: 'UPC-E',
    CODE_128: 'Code 128',
    CODE_39: 'Code 39',
    ITF: 'ITF',
    QR_CODE: 'QR',
  };
  return map[format] || String(format).toUpperCase().replace(/_/g, '-');
}

export function inferBarcodeFormat(code) {
  const clean = normalizeBarcode(code);
  if (!clean) return '';
  if (/^\d{12}$/.test(clean)) return 'UPC-A';
  if (/^\d{13}$/.test(clean)) return 'EAN-13';
  if (/^\d{8}$/.test(clean)) return 'EAN-8';
  if (/^\d{6,7}$/.test(clean)) return 'UPC-E';
  if (/^\d{14}$/.test(clean)) return 'ITF-14';
  return 'Barcode';
}

async function createNativeDetector() {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
    return null;
  }
  try {
    const supported = typeof window.BarcodeDetector.getSupportedFormats === 'function'
      ? await window.BarcodeDetector.getSupportedFormats()
      : RETAIL_FORMATS;
    const formats = RETAIL_FORMATS.filter((fmt) => supported.includes(fmt));
    if (formats.length === 0) return null;
    return new window.BarcodeDetector({ formats });
  } catch {
    return null;
  }
}

function loadZxingLibrary() {
  if (typeof window !== 'undefined' && window.ZXing) {
    return Promise.resolve(window.ZXing);
  }
  if (zxingPromise) return zxingPromise;

  zxingPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = ZXING_CDN_URL;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => {
      if (window.ZXing) resolve(window.ZXing);
      else reject(new Error('ZXing failed to initialize.'));
    };
    script.onerror = () => {
      zxingPromise = null;
      reject(new Error('Could not load barcode scanner fallback (check your internet connection).'));
    };
    document.head.appendChild(script);
  });

  return zxingPromise;
}

function createZxingReader(ZXing) {
  const hints = new Map();
  const formats = [
    ZXing.BarcodeFormat.EAN_13,
    ZXing.BarcodeFormat.UPC_A,
    ZXing.BarcodeFormat.UPC_E,
    ZXing.BarcodeFormat.EAN_8,
    ZXing.BarcodeFormat.CODE_128,
    ZXing.BarcodeFormat.CODE_39,
    ZXing.BarcodeFormat.ITF,
    ZXing.BarcodeFormat.QR_CODE,
  ].filter((f) => f !== undefined);

  hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, formats);
  hints.set(ZXing.DecodeHintType.TRY_HARDER, true);

  return new ZXing.BrowserMultiFormatReader(hints, 180);
}

function zxingFormatName(ZXing, formatCode) {
  if (!ZXing?.BarcodeFormat) return '';
  const name = ZXing.BarcodeFormat[formatCode];
  return formatBarcodeLabel(name || '');
}

/**
 * Starts live barcode scanning from a <video> element using an active MediaStream.
 * Returns a stop() function to halt decoding cleanly.
 */
export async function startBarcodeDetection(videoEl, { onDetect, onEngineReady, onError }) {
  let stopped = false;
  let rafId = null;
  let timerId = null;

  const nativeDetector = await createNativeDetector();

  if (nativeDetector) {
    onEngineReady?.('native');

    let busy = false;
    const scanLoop = () => {
      if (stopped) return;
      timerId = window.setTimeout(async () => {
        if (stopped) return;
        if (!busy && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
          busy = true;
          try {
            const results = await nativeDetector.detect(videoEl);
            if (!stopped && Array.isArray(results) && results.length > 0) {
              const first = results[0];
              const code = normalizeBarcode(first.rawValue || '');
              if (code) {
                const format = formatBarcodeLabel(first.format) || inferBarcodeFormat(code);
                onDetect({ code, format });
                return;
              }
            }
          } catch {
            // Keep scanning on transient frame errors
          } finally {
            busy = false;
          }
        }
        if (!stopped) {
          rafId = requestAnimationFrame(scanLoop);
        }
      }, 140);
    };

    rafId = requestAnimationFrame(scanLoop);

    return () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
    };
  }

  // Fallback to ZXing for Safari/iOS/Firefox
  let ZXing;
  try {
    ZXing = await loadZxingLibrary();
  } catch (err) {
    onError?.(err);
    return () => { stopped = true; };
  }

  if (stopped) return () => {};
  onEngineReady?.('zxing');

  const reader = createZxingReader(ZXing);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const decodeFrame = () => {
    if (stopped) return;
    if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      // Crop a generous central band for faster, more accurate 1D barcode reads
      const scale = Math.min(1, 960 / vw);
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

      try {
        const luminanceSource = new ZXing.HTMLCanvasElementLuminanceSource(canvas);
        const binaryBitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(luminanceSource));
        const result = reader.reader.decode(binaryBitmap);
        if (result && result.getText()) {
          const code = normalizeBarcode(result.getText());
          if (code) {
            const format = zxingFormatName(ZXing, result.getBarcodeFormat()) || inferBarcodeFormat(code);
            onDetect({ code, format });
            return;
          }
        }
      } catch {
        // NotFoundException expected on frames without a readable barcode
      }
    }
    if (!stopped) {
      timerId = window.setTimeout(() => {
        rafId = requestAnimationFrame(decodeFrame);
      }, 220);
    }
  };

  rafId = requestAnimationFrame(decodeFrame);

  return () => {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (timerId) clearTimeout(timerId);
    try {
      reader.reset();
    } catch {
      // ignore
    }
  };
}

/**
 * Decodes a barcode from an image File / Blob (works even without live camera access).
 */
export async function decodeBarcodeFromFile(file) {
  if (!file) throw new Error('No image selected.');

  // 1. Try native BarcodeDetector first
  const nativeDetector = await createNativeDetector();
  if (nativeDetector && typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    try {
      const results = await nativeDetector.detect(bitmap);
      if (Array.isArray(results) && results.length > 0) {
        const first = results[0];
        const code = normalizeBarcode(first.rawValue || '');
        if (code) {
          return {
            code,
            format: formatBarcodeLabel(first.format) || inferBarcodeFormat(code),
          };
        }
      }
    } finally {
      bitmap.close?.();
    }
  }

  // 2. Fallback to ZXing
  const ZXing = await loadZxingLibrary();
  const reader = createZxingReader(ZXing);
  const url = URL.createObjectURL(file);
  try {
    const result = await reader.decodeFromImageUrl(url);
    const code = normalizeBarcode(result?.getText?.() || '');
    if (!code) {
      throw new Error('No barcode found in that photo.');
    }
    return {
      code,
      format: zxingFormatName(ZXing, result.getBarcodeFormat()) || inferBarcodeFormat(code),
    };
  } catch {
    throw new Error('No barcode detected in that image. Try a closer, well-lit photo of the barcode.');
  } finally {
    URL.revokeObjectURL(url);
    try {
      reader.reset();
    } catch {
      // ignore
    }
  }
}
