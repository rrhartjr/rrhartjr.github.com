// Generates self-contained sample puzzle entries with illustrated canvas jigsaw artwork

import { compressCanvas } from './media.js';

function drawJigsawOverlay(ctx, w, h, cols, rows) {
  ctx.save();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.lineWidth = 1.4;
  const cw = w / cols;
  const ch = h / rows;

  // Deterministic pseudo-random tab directions
  const tabDir = (a, b) => (((a * 31 + b * 17) % 2) === 0 ? 1 : -1);

  // Horizontal seams
  for (let r = 1; r < rows; r++) {
    const y = r * ch;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const mid = x0 + cw * 0.5;
      const dir = tabDir(r, c);
      const tabR = Math.min(cw, ch) * 0.16;
      ctx.lineTo(mid - tabR * 0.7, y);
      ctx.bezierCurveTo(
        mid - tabR * 1.15, y + dir * tabR * 1.45,
        mid + tabR * 1.15, y + dir * tabR * 1.45,
        mid + tabR * 0.7, y
      );
      ctx.lineTo(x0 + cw, y);
    }
    ctx.stroke();
  }

  // Vertical seams
  for (let c = 1; c < cols; c++) {
    const x = c * cw;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let r = 0; r < rows; r++) {
      const y0 = r * ch;
      const mid = y0 + ch * 0.5;
      const dir = tabDir(c + 7, r + 3);
      const tabR = Math.min(cw, ch) * 0.16;
      ctx.lineTo(x, mid - tabR * 0.7);
      ctx.bezierCurveTo(
        x + dir * tabR * 1.45, mid - tabR * 1.15,
        x + dir * tabR * 1.45, mid + tabR * 1.15,
        x, mid + tabR * 0.7
      );
      ctx.lineTo(x, y0 + ch);
    }
    ctx.stroke();
  }

  // Subtle paper sheen highlight
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(1, 'rgba(15, 23, 42, 0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function renderArtworkCanvas(theme) {
  const w = 800;
  const h = 600;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (theme === 'kyoto') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#f59e0b');
    sky.addColorStop(0.45, '#fb7185');
    sky.addColorStop(0.75, '#7c2d12');
    sky.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Sun
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(540, 210, 74, 0, Math.PI * 2);
    ctx.fill();

    // Distant hills
    ctx.fillStyle = '#581c28';
    ctx.beginPath();
    ctx.moveTo(0, 410);
    ctx.quadraticCurveTo(210, 310, 420, 375);
    ctx.quadraticCurveTo(640, 300, 800, 385);
    ctx.lineTo(800, 600);
    ctx.lineTo(0, 600);
    ctx.closePath();
    ctx.fill();

    // Pagoda silhouette
    ctx.fillStyle = '#1c1917';
    const px = 270;
    for (let tier = 0; tier < 4; tier++) {
      const ty = 370 - tier * 52;
      const tw = 140 - tier * 20;
      ctx.fillRect(px - tw * 0.28, ty, tw * 0.56, 46);
      ctx.beginPath();
      ctx.moveTo(px - tw * 0.65, ty + 8);
      ctx.quadraticCurveTo(px, ty - 16, px + tw * 0.65, ty + 8);
      ctx.lineTo(px + tw * 0.45, ty + 18);
      ctx.lineTo(px - tw * 0.45, ty + 18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(px - 3, 128, 6, 48);

    // Autumn maple canopy
    const leaves = ['#dc2626', '#ea580c', '#f59e0b', '#b91c1c'];
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = leaves[i % leaves.length];
      const lx = (i * 59) % 820;
      const ly = i % 2 === 0 ? 455 + ((i * 23) % 130) : 28 + ((i * 19) % 95);
      ctx.beginPath();
      ctx.arc(lx, ly, 26 + (i % 24), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme === 'lighthouse') {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, '#0284c7');
    sky.addColorStop(0.65, '#7dd3fc');
    sky.addColorStop(1, '#fef9c3');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Ocean
    const sea = ctx.createLinearGradient(0, 355, 0, h);
    sea.addColorStop(0, '#0369a1');
    sea.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 355, w, h - 355);

    // Wave highlights
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const wy = 380 + i * 16;
      const wx = (i * 113) % 620;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 55, wy - 7, wx + 115, wy);
      ctx.stroke();
    }

    // Cliff
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(0, 440);
    ctx.lineTo(190, 340);
    ctx.lineTo(350, 365);
    ctx.lineTo(430, 520);
    ctx.lineTo(0, 600);
    ctx.closePath();
    ctx.fill();

    // Lighthouse tower
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(222, 350);
    ctx.lineTo(240, 155);
    ctx.lineTo(292, 155);
    ctx.lineTo(310, 350);
    ctx.closePath();
    ctx.fill();

    // Red stripes
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(236, 200, 60, 34);
    ctx.fillRect(229, 275, 74, 36);

    // Lantern room
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(244, 120, 44, 35);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(234, 122);
    ctx.lineTo(266, 88);
    ctx.lineTo(298, 122);
    ctx.closePath();
    ctx.fill();

    // Sailboat
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(585, 395);
    ctx.lineTo(585, 290);
    ctx.lineTo(648, 395);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(555, 400);
    ctx.lineTo(665, 400);
    ctx.lineTo(648, 420);
    ctx.lineTo(570, 420);
    ctx.closePath();
    ctx.fill();
  } else if (theme === 'botanical') {
    ctx.fillStyle = '#f4efe6';
    ctx.fillRect(0, 0, w, h);

    // Greenhouse glass arches
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(100 + i * 200, 190, 95, Math.PI, 0);
      ctx.lineTo(195 + i * 200, 560);
      ctx.moveTo(5 + i * 200, 190);
      ctx.lineTo(5 + i * 200, 560);
      ctx.stroke();
    }

    // Terracotta pots & lush botanicals
    const greens = ['#14532d', '#15803d', '#047857', '#65a30d', '#0d9488'];
    for (let i = 0; i < 34; i++) {
      ctx.fillStyle = greens[i % greens.length];
      ctx.save();
      const cx = 70 + ((i * 83) % 680);
      const cy = 120 + ((i * 61) % 340);
      ctx.translate(cx, cy);
      ctx.rotate(((i * 37) % 360) * (Math.PI / 180));
      ctx.beginPath();
      ctx.ellipse(0, 0, 54, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Blooms
    const blooms = ['#f43f5e', '#f59e0b', '#ec4899', '#fb7185', '#eab308'];
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = blooms[i % blooms.length];
      const bx = 95 + ((i * 109) % 630);
      const by = 110 + ((i * 73) % 320);
      ctx.beginPath();
      ctx.arc(bx, by, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(bx, by, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shelves & pots
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(0, 495, w, 105);
    const potX = [110, 270, 430, 590, 710];
    for (const px of potX) {
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.moveTo(px - 36, 440);
      ctx.lineTo(px + 36, 440);
      ctx.lineTo(px + 26, 515);
      ctx.lineTo(px - 26, 515);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(px - 42, 430, 84, 16);
    }
  } else {
    // Cozy Bookshop
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);

    // Warm window glow
    const glow = ctx.createRadialGradient(400, 290, 30, 400, 290, 360);
    glow.addColorStop(0, '#fef08a');
    glow.addColorStop(0.55, '#d97706');
    glow.addColorStop(1, '#312e81');
    ctx.fillStyle = glow;
    ctx.fillRect(60, 50, 680, 500);

    // Bookshelves & colorful book spines
    const spineColors = ['#991b1b', '#1d4ed8', '#047857', '#b45309', '#4338ca', '#0f766e', '#be123c', '#334155'];
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = 155 + shelf * 105;
      let bx = 80;
      let idx = shelf * 9;
      while (bx < 710) {
        const bw = 20 + ((idx * 13) % 24);
        const bh = 68 + ((idx * 17) % 24);
        ctx.fillStyle = spineColors[idx % spineColors.length];
        ctx.fillRect(bx, sy - bh, bw - 2, bh);
        ctx.fillStyle = 'rgba(254, 243, 199, 0.55)';
        ctx.fillRect(bx + 3, sy - bh + 12, bw - 8, 4);
        bx += bw;
        idx++;
      }
      ctx.fillStyle = '#451a03';
      ctx.fillRect(60, sy, 680, 14);
    }

    // Hanging lamp
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(400, 0);
    ctx.lineTo(400, 95);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(400, 108, 28, Math.PI, 0, true);
    ctx.fill();
  }

  drawJigsawOverlay(ctx, w, h, 8, 6);
  return canvas;
}

export function buildSamplePuzzles() {
  const specs = [
    {
      id: 'puz_sample_kyoto',
      barcode: '9781646520183',
      barcodeFormat: 'ISBN-13',
      title: 'Autumn Pagoda in Kyoto',
      brand: 'Ravensburger',
      pieces: 1000,
      completedDate: '2026-12-19',
      rating: 5,
      missingPieces: 0,
      notes: 'Crisp matte finish and vivid maple leaves. Great rainy weekend build.',
      theme: 'kyoto',
    },
    {
      id: 'puz_sample_lighthouse',
      barcode: '9780593135204',
      barcodeFormat: 'ISBN-13',
      title: 'Cape Harbor Lighthouse',
      brand: 'Cobble Hill',
      pieces: 500,
      completedDate: '2026-11-28',
      rating: 4,
      missingPieces: 0,
      notes: 'Random-cut pieces made the ocean waves fun instead of tedious.',
      theme: 'lighthouse',
    },
    {
      id: 'puz_sample_botanical',
      barcode: '9780735365445',
      barcodeFormat: 'ISBN-13',
      title: 'Glasshouse Botanicals',
      brand: 'Galison',
      pieces: 1000,
      completedDate: '2026-10-14',
      rating: 5,
      missingPieces: 0,
      notes: 'Finished with family after dinner. Terracotta pots were the easiest start.',
      theme: 'botanical',
    },
    {
      id: 'puz_sample_bookshop',
      barcode: '9781984826107',
      barcodeFormat: 'ISBN-13',
      title: 'Midnight Bookshop',
      brand: 'eeBoo',
      pieces: 1500,
      completedDate: '2026-09-03',
      rating: 4,
      missingPieces: 1,
      notes: 'Picked up at a neighborhood puzzle swap — missing one edge piece near the bottom shelf.',
      theme: 'bookshop',
    },
  ];

  const now = new Date().toISOString();
  return specs.map((spec) => {
    const canvas = renderArtworkCanvas(spec.theme);
    const compressed = compressCanvas(canvas);
    return {
      id: spec.id,
      barcode: spec.barcode,
      barcodeFormat: spec.barcodeFormat,
      title: spec.title,
      brand: spec.brand,
      pieces: spec.pieces,
      completedDate: spec.completedDate,
      rating: spec.rating,
      missingPieces: spec.missingPieces,
      notes: spec.notes,
      photoDataUrl: compressed.photoDataUrl,
      thumbDataUrl: compressed.thumbDataUrl,
      createdAt: now,
      updatedAt: now,
    };
  });
}
