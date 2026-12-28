// Cross-browser ISBN-13 barcode scanner: native BarcodeDetector + lazy-loaded ZXing fallback
// Strictly filters for valid Bookland EAN-13 ISBNs (978/979 prefix + valid check digit)
// and ignores UPC, EAN-8, Code 128, QR, and non-ISBN EAN-13 barcodes.

const ISBN_BARCODE_FORMATS = ['ean_13'];

const ZXING_CDN_URL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';

let zxingPromise = null;

export function normalizeBarcode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/[\s-]+/g, '').toUpperCase();
}

export function isValidIsbn13(raw) {
  const clean = normalizeBarcode(raw);
  if (!/^(978|979)\d{10}$/.test(clean)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(clean[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return Number(clean[12]) === check;
}

export function isValidIsbn10(raw) {
  const clean = normalizeBarcode(raw);
  if (!/^\d{9}[\dX]$/.test(clean)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const val = clean[i] === 'X' ? 10 : Number(clean[i]);
    sum += val * (10 - i);
  }
  return sum % 11 === 0;
}

/**
 * Extracts and validates an ISBN-13 from a raw scanned EAN-13 string.
 * Also handles EAN-13 barcodes that include a 2-digit or 5-digit price add-on suffix.
 * Returns { code, format: 'ISBN-13' } or null if not a valid ISBN-13.
 */
export function extractScannedIsbn(raw) {
  const clean = normalizeBarcode(raw);
  if (!clean) return null;

  // Standard 13-digit ISBN-13 or ISBN-13 with 2-digit / 5-digit EAN add-on
  if (/^(978|979)\d{10}(\d{2}|\d{5})?$/.test(clean)) {
    const isbn13 = clean.slice(0, 13);
    if (isValidIsbn13(isbn13)) {
      return { code: isbn13, format: 'ISBN-13' };
    }
  }

  return null;
}

export function inferBarcodeFormat(code) {
  const clean = normalizeBarcode(code);
  if (!clean) return '';
  if (isValidIsbn13(clean)) return 'ISBN-13';
  if (isValidIsbn10(clean)) return 'ISBN-10';
  return '';
}

async function createNativeDetector() {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
    return null;
  }
  try {
    const supported = typeof window.BarcodeDetector.getSupportedFormats === 'function'
      ? await window.BarcodeDetector.getSupportedFormats()
      : ISBN_BARCODE_FORMATS;
    const formats = ISBN_BARCODE_FORMATS.filter((fmt) => supported.includes(fmt));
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

function createZxingDecoders(ZXing) {
  const hints = new Map();
  hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13]);
  hints.set(ZXing.DecodeHintType.TRY_HARDER, true);

  const singleReader = new ZXing.MultiFormatReader();
  singleReader.setHints(hints);

  const multiReader = typeof ZXing.GenericMultipleBarcodeReader === 'function'
    ? new ZXing.GenericMultipleBarcodeReader(singleReader)
    : null;

  return { singleReader, multiReader, hints };
}

function decodeZxingCanvas(ZXing, decoders, canvas) {
  const luminanceSource = new ZXing.HTMLCanvasElementLuminanceSource(canvas);
  const binaryBitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(luminanceSource));

  const texts = [];
  if (decoders.multiReader) {
    try {
      const results = decoders.multiReader.decodeMultiple(binaryBitmap, decoders.hints);
      if (Array.isArray(results)) {
        for (const r of results) {
          const text = r?.getText?.();
          if (text) texts.push(text);
        }
      }
    } catch {
      // Fall through to single-barcode decode
    }
  }

  if (texts.length === 0) {
    try {
      const result = decoders.singleReader.decode(binaryBitmap, decoders.hints);
      const text = result?.getText?.();
      if (text) texts.push(text);
    } catch {
      // NotFoundException expected on frames without a readable EAN-13
    }
  }

  let sawNonIsbn = null;
  for (const raw of texts) {
    const isbn = extractScannedIsbn(raw);
    if (isbn) return { isbn, sawNonIsbn: null };
    if (!sawNonIsbn) sawNonIsbn = normalizeBarcode(raw);
  }

  return { isbn: null, sawNonIsbn };
}

/**
 * Starts live ISBN-13 barcode scanning from a <video> element using an active MediaStream.
 * Non-ISBN barcodes are ignored while scanning continues.
 * Returns a stop() function to halt decoding cleanly.
 */
export async function startBarcodeDetection(videoEl, { onDetect, onIgnoredNonIsbn, onEngineReady, onError }) {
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
              let ignoredCode = null;
              for (const item of results) {
                const isbn = extractScannedIsbn(item.rawValue || '');
                if (isbn) {
                  onDetect(isbn);
                  return;
                }
                if (!ignoredCode && item.rawValue) {
                  ignoredCode = normalizeBarcode(item.rawValue);
                }
              }
              if (ignoredCode) {
                onIgnoredNonIsbn?.(ignoredCode);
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

  const decoders = createZxingDecoders(ZXing);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const decodeFrame = () => {
    if (stopped) return;
    if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      const scale = Math.min(1, 960 / vw);
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

      const { isbn, sawNonIsbn } = decodeZxingCanvas(ZXing, decoders, canvas);
      if (isbn) {
        onDetect(isbn);
        return;
      }
      if (sawNonIsbn) {
        onIgnoredNonIsbn?.(sawNonIsbn);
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
      decoders.singleReader.reset();
    } catch {
      // ignore
    }
  };
}

function loadImageCanvasFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxEdge = 1600;
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read image file.'));
    };
    img.src = url;
  });
}

/**
 * Decodes an ISBN-13 barcode from an image File / Blob (ignores non-ISBN barcodes).
 */
export async function decodeBarcodeFromFile(file) {
  if (!file) throw new Error('No image selected.');

  let sawNonIsbn = false;

  // 1. Try native BarcodeDetector first
  const nativeDetector = await createNativeDetector();
  if (nativeDetector && typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    try {
      const results = await nativeDetector.detect(bitmap);
      if (Array.isArray(results) && results.length > 0) {
        for (const item of results) {
          const isbn = extractScannedIsbn(item.rawValue || '');
          if (isbn) return isbn;
          if (item.rawValue) sawNonIsbn = true;
        }
      }
    } finally {
      bitmap.close?.();
    }
  }

  // 2. Fallback to ZXing
  const ZXing = await loadZxingLibrary();
  const decoders = createZxingDecoders(ZXing);
  const canvas = await loadImageCanvasFromFile(file);
  try {
    const { isbn, sawNonIsbn: zxingNonIsbn } = decodeZxingCanvas(ZXing, decoders, canvas);
    if (isbn) return isbn;
    if (zxingNonIsbn) sawNonIsbn = true;
  } finally {
    try {
      decoders.singleReader.reset();
    } catch {
      // ignore
    }
  }

  if (sawNonIsbn) {
    throw new Error('Found a non-ISBN barcode, but no valid 978/979 ISBN barcode in that photo.');
  }
  throw new Error('No ISBN barcode detected in that image. Try a closer, well-lit photo of the 978/979 ISBN barcode.');
}
