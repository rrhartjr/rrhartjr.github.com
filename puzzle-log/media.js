// Client-side image compression, thumbnail generation, and camera capture helpers

const MAX_FULL_EDGE = 1400;
const FULL_QUALITY = 0.82;
const MAX_THUMB_EDGE = 480;
const THUMB_QUALITY = 0.78;

function drawScaled(source, srcWidth, srcHeight, maxEdge, quality) {
  const scale = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight));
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

  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    width,
    height,
  };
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
    const full = drawScaled(source, width, height, MAX_FULL_EDGE, FULL_QUALITY);
    const thumb = drawScaled(source, width, height, MAX_THUMB_EDGE, THUMB_QUALITY);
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
  const full = drawScaled(videoEl, width, height, MAX_FULL_EDGE, FULL_QUALITY);
  const thumb = drawScaled(videoEl, width, height, MAX_THUMB_EDGE, THUMB_QUALITY);
  return {
    photoDataUrl: full.dataUrl,
    thumbDataUrl: thumb.dataUrl,
    width: full.width,
    height: full.height,
    approxBytes: Math.ceil((full.dataUrl.length * 3) / 4),
  };
}

export function compressCanvas(canvas) {
  const full = drawScaled(canvas, canvas.width, canvas.height, MAX_FULL_EDGE, FULL_QUALITY);
  const thumb = drawScaled(canvas, canvas.width, canvas.height, MAX_THUMB_EDGE, THUMB_QUALITY);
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
