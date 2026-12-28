// Client-side image compression, thumbnail generation, and camera capture helpers
// Sized to fit comfortably within Firestore document limits (full <= 700 KB, thumb <= 105 KB)

const MAX_FULL_EDGE = 1280;
const FULL_QUALITY = 0.8;
const MAX_FULL_DATA_URL_LEN = 700000;

const MAX_THUMB_EDGE = 440;
const THUMB_QUALITY = 0.75;
const MAX_THUMB_DATA_URL_LEN = 105000;

function encodeWithinLimit(source, srcWidth, srcHeight, maxEdge, initialQuality, maxLen) {
  let edge = maxEdge;
  let quality = initialQuality;

  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, edge / Math.max(srcWidth, srcHeight));
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= maxLen || attempt === 5) {
      return { dataUrl, width, height };
    }

    quality = Math.max(0.48, quality - 0.1);
    edge = Math.round(edge * 0.85);
  }
}

function loadImageElement(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

export async function compressImageFile(file) {
  if (!file || !(file instanceof Blob)) {
    throw new Error('No image selected.');
  }

  let source = null;
  let width = 0;
  let height = 0;
  let shouldCloseBitmap = false;

  if (typeof createImageBitmap === 'function') {
    try {
      source = await createImageBitmap(file, { imageOrientation: 'from-image' });
      width = source.width;
      height = source.height;
      shouldCloseBitmap = true;
    } catch {
      source = null;
    }
  }

  if (!source) {
    source = await loadImageElement(file);
    width = source.naturalWidth || source.width;
    height = source.naturalHeight || source.height;
  }

  try {
    const full = encodeWithinLimit(source, width, height, MAX_FULL_EDGE, FULL_QUALITY, MAX_FULL_DATA_URL_LEN);
    const thumb = encodeWithinLimit(source, width, height, MAX_THUMB_EDGE, THUMB_QUALITY, MAX_THUMB_DATA_URL_LEN);
    return {
      photoDataUrl: full.dataUrl,
      thumbDataUrl: thumb.dataUrl,
      width: full.width,
      height: full.height,
      approxBytes: Math.ceil((full.dataUrl.length * 3) / 4),
    };
  } finally {
    if (shouldCloseBitmap && source && typeof source.close === 'function') {
      source.close();
    }
  }
}

export function compressVideoFrame(videoEl) {
  const width = videoEl.videoWidth;
  const height = videoEl.videoHeight;
  if (!width || !height) {
    throw new Error('Camera feed is not ready yet.');
  }
  const full = encodeWithinLimit(videoEl, width, height, MAX_FULL_EDGE, FULL_QUALITY, MAX_FULL_DATA_URL_LEN);
  const thumb = encodeWithinLimit(videoEl, width, height, MAX_THUMB_EDGE, THUMB_QUALITY, MAX_THUMB_DATA_URL_LEN);
  return {
    photoDataUrl: full.dataUrl,
    thumbDataUrl: thumb.dataUrl,
    width: full.width,
    height: full.height,
    approxBytes: Math.ceil((full.dataUrl.length * 3) / 4),
  };
}

export function compressCanvas(canvas) {
  const full = encodeWithinLimit(canvas, canvas.width, canvas.height, MAX_FULL_EDGE, FULL_QUALITY, MAX_FULL_DATA_URL_LEN);
  const thumb = encodeWithinLimit(canvas, canvas.width, canvas.height, MAX_THUMB_EDGE, THUMB_QUALITY, MAX_THUMB_DATA_URL_LEN);
  return {
    photoDataUrl: full.dataUrl,
    thumbDataUrl: thumb.dataUrl,
    width: full.width,
    height: full.height,
    approxBytes: Math.ceil((full.dataUrl.length * 3) / 4),
  };
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function stopMediaStream(stream) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // ignore
    }
  }
}
