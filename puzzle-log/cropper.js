// Interactive touch- and mouse-friendly image cropper & 90° rotator (zero dependencies)

import { compressCanvas } from './media.js';

function loadImageFromSrc(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for cropping.'));
    img.src = src;
  });
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

export class ImageCropper {
  constructor({ canvasEl, boxEl, dimsLabelEl }) {
    this.canvasEl = canvasEl;
    this.boxEl = boxEl;
    this.dimsLabelEl = dimsLabelEl;

    this.workingCanvas = null; // full-resolution rotated source
    this.aspectRatio = null; // null = freeform, or width/height number
    this.crop = { x: 0, y: 0, w: 1, h: 1 }; // normalized [0..1]
    this.dragState = null;

    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);

    this.boxEl.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
  }

  async loadFromDataUrl(dataUrl) {
    const img = await loadImageFromSrc(dataUrl);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    this.workingCanvas = canvas;
    this.aspectRatio = null;
    this.crop = { x: 0, y: 0, w: 1, h: 1 };
    this._drawPreview();
    this._renderCropBox();
  }

  rotate(degrees = 90) {
    if (!this.workingCanvas) return;
    const normalized = ((degrees % 360) + 360) % 360;
    if (normalized === 0) return;

    const src = this.workingCanvas;
    const swap = normalized === 90 || normalized === 270;
    const next = document.createElement('canvas');
    next.width = swap ? src.height : src.width;
    next.height = swap ? src.width : src.height;

    const ctx = next.getContext('2d');
    ctx.translate(next.width / 2, next.height / 2);
    ctx.rotate((normalized * Math.PI) / 180);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);

    this.workingCanvas = next;
    this.crop = { x: 0, y: 0, w: 1, h: 1 };
    if (this.aspectRatio) {
      this._fitCropToAspect(this.aspectRatio);
    }
    this._drawPreview();
    this._renderCropBox();
  }

  reset() {
    this.aspectRatio = null;
    this.crop = { x: 0, y: 0, w: 1, h: 1 };
    this._renderCropBox();
  }

  setAspectRatio(ratio) {
    this.aspectRatio = ratio || null;
    if (this.aspectRatio && this.workingCanvas) {
      this._fitCropToAspect(this.aspectRatio);
    }
    this._renderCropBox();
  }

  _fitCropToAspect(targetRatio) {
    const imgW = this.workingCanvas.width;
    const imgH = this.workingCanvas.height;
    const imgRatio = imgW / imgH;

    // Fit centered box inside current crop (or whole image if current is tiny)
    const cx = this.crop.x + this.crop.w / 2;
    const cy = this.crop.y + this.crop.h / 2;

    let normW = this.crop.w;
    let normH = (normW * imgRatio) / targetRatio;

    if (normH > 1) {
      normH = 1;
      normW = (normH * targetRatio) / imgRatio;
    }
    if (normW > 1) {
      normW = 1;
      normH = (normW * imgRatio) / targetRatio;
    }

    const x = clamp(cx - normW / 2, 0, 1 - normW);
    const y = clamp(cy - normH / 2, 0, 1 - normH);
    this.crop = { x, y, w: normW, h: normH };
  }

  _drawPreview() {
    if (!this.workingCanvas) return;
    const src = this.workingCanvas;
    this.canvasEl.width = src.width;
    this.canvasEl.height = src.height;
    const ctx = this.canvasEl.getContext('2d');
    ctx.clearRect(0, 0, src.width, src.height);
    ctx.drawImage(src, 0, 0);
  }

  _renderCropBox() {
    const { x, y, w, h } = this.crop;
    this.boxEl.style.left = `${x * 100}%`;
    this.boxEl.style.top = `${y * 100}%`;
    this.boxEl.style.width = `${w * 100}%`;
    this.boxEl.style.height = `${h * 100}%`;

    if (this.dimsLabelEl && this.workingCanvas) {
      const pxW = Math.max(1, Math.round(w * this.workingCanvas.width));
      const pxH = Math.max(1, Math.round(h * this.workingCanvas.height));
      this.dimsLabelEl.textContent = `${pxW} × ${pxH} px`;
    }
  }

  _handlePointerDown(e) {
    if (!this.workingCanvas) return;
    const handleEl = e.target.closest('[data-handle]');
    const mode = handleEl ? handleEl.dataset.handle : 'move';
    const rect = this.canvasEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    e.preventDefault();
    this.boxEl.setPointerCapture?.(e.pointerId);

    this.dragState = {
      pointerId: e.pointerId,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      startCrop: { ...this.crop },
    };
  }

  _handlePointerMove(e) {
    if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
    e.preventDefault();

    const { mode, startX, startY, rect, startCrop } = this.dragState;
    const dx = (e.clientX - startX) / rect.width;
    const dy = (e.clientY - startY) / rect.height;

    const minW = Math.min(0.4, Math.max(0.08, 44 / rect.width));
    const minH = Math.min(0.4, Math.max(0.08, 44 / rect.height));

    if (mode === 'move') {
      this.crop = {
        x: clamp(startCrop.x + dx, 0, 1 - startCrop.w),
        y: clamp(startCrop.y + dy, 0, 1 - startCrop.h),
        w: startCrop.w,
        h: startCrop.h,
      };
      this._renderCropBox();
      return;
    }

    let left = startCrop.x;
    let right = startCrop.x + startCrop.w;
    let top = startCrop.y;
    let bottom = startCrop.y + startCrop.h;

    if (mode.includes('w')) left = clamp(startCrop.x + dx, 0, right - minW);
    if (mode.includes('e')) right = clamp(startCrop.x + startCrop.w + dx, left + minW, 1);
    if (mode.includes('n')) top = clamp(startCrop.y + dy, 0, bottom - minH);
    if (mode.includes('s')) bottom = clamp(startCrop.y + startCrop.h + dy, top + minH, 1);

    let w = right - left;
    let h = bottom - top;

    if (this.aspectRatio && this.workingCanvas) {
      const imgRatio = this.workingCanvas.width / this.workingCanvas.height;
      const target = this.aspectRatio;
      const isVerticalEdge = mode === 'n' || mode === 's';

      if (isVerticalEdge) {
        w = (h * target) / imgRatio;
        const cx = startCrop.x + startCrop.w / 2;
        if (w > 1) {
          w = 1;
          h = (w * imgRatio) / target;
        }
        left = clamp(cx - w / 2, 0, 1 - w);
        right = left + w;
        if (mode === 'n') top = bottom - h;
        else bottom = top + h;
      } else {
        h = (w * imgRatio) / target;
        // Clamp height within bounds anchored to opposite side
        const maxH = mode.includes('n') ? bottom : (1 - top);
        if (h > maxH) {
          h = maxH;
          w = (h * target) / imgRatio;
        }
        if (mode.includes('w')) left = right - w;
        else right = left + w;

        if (mode.includes('n')) top = bottom - h;
        else if (mode.includes('s')) bottom = top + h;
        else {
          const cy = startCrop.y + startCrop.h / 2;
          top = clamp(cy - h / 2, 0, 1 - h);
          bottom = top + h;
        }
      }
    }

    this.crop = {
      x: clamp(left, 0, 1 - minW),
      y: clamp(top, 0, 1 - minH),
      w: clamp(right - left, minW, 1),
      h: clamp(bottom - top, minH, 1),
    };
    this._renderCropBox();
  }

  _handlePointerUp(e) {
    if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
    try {
      this.boxEl.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    this.dragState = null;
  }

  exportCropped() {
    if (!this.workingCanvas) {
      throw new Error('No image loaded to crop.');
    }
    const src = this.workingCanvas;
    const sx = Math.max(0, Math.round(this.crop.x * src.width));
    const sy = Math.max(0, Math.round(this.crop.y * src.height));
    const sw = Math.max(1, Math.min(src.width - sx, Math.round(this.crop.w * src.width)));
    const sh = Math.max(1, Math.min(src.height - sy, Math.round(this.crop.h * src.height)));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const ctx = out.getContext('2d');
    ctx.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);

    return compressCanvas(out);
  }
}
