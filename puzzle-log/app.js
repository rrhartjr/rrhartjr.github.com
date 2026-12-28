import {
  clearAllPuzzles,
  createPuzzleId,
  deletePuzzle,
  estimateStorageBytes,
  loadPuzzles,
  normalizePuzzleRecord,
  saveManyPuzzles,
  savePuzzle,
  todayLocalIso,
} from './storage.js';
import {
  compressImageFile,
  compressVideoFrame,
  formatBytes,
  stopMediaStream,
} from './media.js';
import {
  decodeBarcodeFromFile,
  inferBarcodeFormat,
  normalizeBarcode,
  startBarcodeDetection,
} from './scanner.js';
import { buildSamplePuzzles } from './samples.js';

const POPULAR_BRANDS = [
  'Ravensburger',
  'Buffalo Games',
  'Cobble Hill',
  'Galison',
  'eeBoo',
  'White Mountain',
  'New York Puzzle Company',
  'Cavallini Papers & Co.',
  'Magic Puzzle Company',
  'Springbok',
  'Eurographics',
  'Clementoni',
  'Pomegranate',
  'Cloudberries',
  'Mudpuppy',
  'MasterPieces',
  'Heye',
  'Ceaco',
];

const VIEW_PREF_KEY = 'puzzle_log_view_pref';

// Application State
const state = {
  puzzles: [],
  search: '',
  year: 'all',
  pieces: 'all',
  sort: 'date-desc',
  view: localStorage.getItem(VIEW_PREF_KEY) === 'list' ? 'list' : 'grid',
  activeDetailId: null,
  draftPhoto: null, // { photoDataUrl, thumbDataUrl, approxBytes, width, height }
  draftRating: 0,
  scannerMode: 'form', // 'form' | 'check'
  scannerStream: null,
  scannerStopFn: null,
  scannerFacing: 'environment',
  scannerTorchOn: false,
  cameraStream: null,
  cameraFacing: 'environment',
  cameraPendingPhoto: null,
  toastTimer: null,
};

// DOM References
const el = {
  // Header & Data menu
  checkBarcodeBtn: document.getElementById('check-barcode-btn'),
  logPuzzleBtn: document.getElementById('log-puzzle-btn'),
  dataMenuBtn: document.getElementById('data-menu-btn'),
  dataMenu: document.getElementById('data-menu'),
  loadSampleBtn: document.getElementById('load-sample-btn'),
  exportJsonBtn: document.getElementById('export-json-btn'),
  exportCsvBtn: document.getElementById('export-csv-btn'),
  importJsonBtn: document.getElementById('import-json-btn'),
  importFileInput: document.getElementById('import-file-input'),
  clearDataBtn: document.getElementById('clear-data-btn'),

  // Stats
  statsStrip: document.getElementById('stats-strip'),
  statTotalPuzzles: document.getElementById('stat-total-puzzles'),
  statTotalSub: document.getElementById('stat-total-sub'),
  statTotalPieces: document.getElementById('stat-total-pieces'),
  statAvgPieces: document.getElementById('stat-avg-pieces'),
  statYearLabel: document.getElementById('stat-year-label'),
  statYearCount: document.getElementById('stat-year-count'),
  statYearPieces: document.getElementById('stat-year-pieces'),
  statUniqueBarcodes: document.getElementById('stat-unique-barcodes'),
  statPhotoCount: document.getElementById('stat-photo-count'),
  storageUsageLabel: document.getElementById('storage-usage-label'),

  // Toolbar
  toolbar: document.getElementById('toolbar'),
  searchInput: document.getElementById('search-input'),
  searchClearBtn: document.getElementById('search-clear-btn'),
  filterYear: document.getElementById('filter-year'),
  filterPieces: document.getElementById('filter-pieces'),
  sortSelect: document.getElementById('sort-select'),
  viewGridBtn: document.getElementById('view-grid-btn'),
  viewListBtn: document.getElementById('view-list-btn'),
  resultsMeta: document.getElementById('results-meta'),
  resultsCount: document.getElementById('results-count'),
  resetFiltersBtn: document.getElementById('reset-filters-btn'),

  // Empty & Collection
  emptyState: document.getElementById('empty-state'),
  emptyScanLogBtn: document.getElementById('empty-scan-log-btn'),
  emptyManualLogBtn: document.getElementById('empty-manual-log-btn'),
  emptySampleBtn: document.getElementById('empty-sample-btn'),
  noMatchesState: document.getElementById('no-matches-state'),
  noMatchesClearBtn: document.getElementById('no-matches-clear-btn'),
  collection: document.getElementById('puzzle-collection'),

  // Puzzle Form Dialog
  puzzleDialog: document.getElementById('puzzle-dialog'),
  puzzleDialogTitle: document.getElementById('puzzle-dialog-title'),
  puzzleDialogClose: document.getElementById('puzzle-dialog-close'),
  puzzleForm: document.getElementById('puzzle-form'),
  puzzleIdInput: document.getElementById('puzzle-id-input'),
  puzzleBarcodeFormatInput: document.getElementById('puzzle-barcode-format-input'),
  puzzleBarcodeInput: document.getElementById('puzzle-barcode-input'),
  barcodeFormatBadge: document.getElementById('barcode-format-badge'),
  barcodeWebSearchLink: document.getElementById('barcode-web-search-link'),
  formScanBarcodeBtn: document.getElementById('form-scan-barcode-btn'),
  barcodeMatchBanner: document.getElementById('barcode-match-banner'),
  barcodeMatchText: document.getElementById('barcode-match-text'),
  photoDropzone: document.getElementById('photo-dropzone'),
  photoZoneEmpty: document.getElementById('photo-zone-empty'),
  takePhotoBtn: document.getElementById('take-photo-btn'),
  uploadPhotoBtn: document.getElementById('upload-photo-btn'),
  photoPreviewWrap: document.getElementById('photo-preview-wrap'),
  photoPreviewImg: document.getElementById('photo-preview-img'),
  photoMetaHint: document.getElementById('photo-meta-hint'),
  retakePhotoBtn: document.getElementById('retake-photo-btn'),
  removePhotoBtn: document.getElementById('remove-photo-btn'),
  photoFileInput: document.getElementById('photo-file-input'),
  photoCaptureInput: document.getElementById('photo-capture-input'),
  puzzleDateInput: document.getElementById('puzzle-date-input'),
  puzzlePiecesInput: document.getElementById('puzzle-pieces-input'),
  pieceChips: document.getElementById('piece-chips'),
  puzzleTitleInput: document.getElementById('puzzle-title-input'),
  puzzleBrandInput: document.getElementById('puzzle-brand-input'),
  brandsDatalist: document.getElementById('puzzle-brands-datalist'),
  starPicker: document.getElementById('star-picker'),
  starClearBtn: document.getElementById('star-clear-btn'),
  puzzleMissingInput: document.getElementById('puzzle-missing-input'),
  puzzleNotesInput: document.getElementById('puzzle-notes-input'),
  puzzleFormError: document.getElementById('puzzle-form-error'),
  deletePuzzleBtn: document.getElementById('delete-puzzle-btn'),
  deleteConfirmInline: document.getElementById('delete-confirm-inline'),
  confirmDeletePuzzleBtn: document.getElementById('confirm-delete-puzzle-btn'),
  cancelDeletePuzzleBtn: document.getElementById('cancel-delete-puzzle-btn'),
  puzzleCancelBtn: document.getElementById('puzzle-cancel-btn'),
  puzzleSaveBtn: document.getElementById('puzzle-save-btn'),

  // Scanner Dialog
  scannerDialog: document.getElementById('scanner-dialog'),
  scannerDialogTitle: document.getElementById('scanner-dialog-title'),
  scannerDialogClose: document.getElementById('scanner-dialog-close'),
  scannerVideo: document.getElementById('scanner-video'),
  scannerPlaceholder: document.getElementById('scanner-placeholder'),
  scannerPlaceholderText: document.getElementById('scanner-placeholder-text'),
  scannerReticle: document.getElementById('scanner-reticle'),
  scannerBox: document.getElementById('scanner-box'),
  scannerTorchBtn: document.getElementById('scanner-torch-btn'),
  scannerFlipBtn: document.getElementById('scanner-flip-btn'),
  scannerStatus: document.getElementById('scanner-status'),
  lookupResultArea: document.getElementById('lookup-result-area'),
  scanFromImageBtn: document.getElementById('scan-from-image-btn'),
  scanImageInput: document.getElementById('scan-image-input'),
  manualLookupForm: document.getElementById('manual-lookup-form'),
  manualLookupInput: document.getElementById('manual-lookup-input'),

  // Camera Dialog
  cameraDialog: document.getElementById('camera-dialog'),
  cameraDialogClose: document.getElementById('camera-dialog-close'),
  cameraVideo: document.getElementById('camera-video'),
  cameraSnapshotImg: document.getElementById('camera-snapshot-img'),
  cameraPlaceholder: document.getElementById('camera-placeholder'),
  cameraPlaceholderText: document.getElementById('camera-placeholder-text'),
  cameraFlipBtn: document.getElementById('camera-flip-btn'),
  cameraLiveControls: document.getElementById('camera-live-controls'),
  cameraNativeFallbackBtn: document.getElementById('camera-native-fallback-btn'),
  cameraShutterBtn: document.getElementById('camera-shutter-btn'),
  cameraCancelBtn: document.getElementById('camera-cancel-btn'),
  cameraConfirmControls: document.getElementById('camera-confirm-controls'),
  cameraRetakeBtn: document.getElementById('camera-retake-btn'),
  cameraUsePhotoBtn: document.getElementById('camera-use-photo-btn'),

  // Detail Dialog
  detailDialog: document.getElementById('detail-dialog'),
  detailDialogTitle: document.getElementById('detail-dialog-title'),
  detailDialogBrand: document.getElementById('detail-dialog-brand'),
  detailDialogClose: document.getElementById('detail-dialog-close'),
  detailDialogBody: document.getElementById('detail-dialog-body'),
  detailDownloadPhotoBtn: document.getElementById('detail-download-photo-btn'),
  detailLogAgainBtn: document.getElementById('detail-log-again-btn'),
  detailEditBtn: document.getElementById('detail-edit-btn'),

  // Toast
  toast: document.getElementById('toast'),
};

// Utilities
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNumber(n) {
  return new Intl.NumberFormat().format(n);
}

function formatDisplayDate(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || 'Unknown date';
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatMonthYear(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Unknown date';
  const [y, m] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function displayTitle(puzzle) {
  if (puzzle.title) return puzzle.title;
  if (puzzle.brand && puzzle.pieces) return `${puzzle.brand} ${formatNumber(puzzle.pieces)}-pc Puzzle`;
  if (puzzle.barcode) return `Puzzle #${puzzle.barcode}`;
  return 'Untitled Puzzle';
}

function buildBarcodeSearchUrl(code) {
  return `https://www.google.com/search?q=${encodeURIComponent(`${code} jigsaw puzzle`)}`;
}

function showToast(message) {
  if (state.toastTimer) clearTimeout(state.toastTimer);
  el.toast.textContent = message;
  el.toast.hidden = false;
  state.toastTimer = window.setTimeout(() => {
    el.toast.hidden = true;
  }, 3000);
}

function closeDialogOnBackdropClick(dialog, onClose) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      if (onClose) onClose();
      else dialog.close();
    }
  });
}

function getBarcodeCounts() {
  const counts = new Map();
  for (const p of state.puzzles) {
    if (!p.barcode) continue;
    counts.set(p.barcode, (counts.get(p.barcode) || 0) + 1);
  }
  return counts;
}

function findPuzzlesByBarcode(barcode, excludeId = null) {
  const clean = normalizeBarcode(barcode);
  if (!clean) return [];
  return state.puzzles
    .filter((p) => p.barcode === clean && p.id !== excludeId)
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate));
}

function renderStarsHtml(rating) {
  if (!rating) return '';
  let html = `<span class="star-display" aria-label="${rating} out of 5 stars">`;
  for (let i = 1; i <= 5; i++) {
    html += `<span class="${i <= rating ? '' : 'star-empty'}" aria-hidden="true">★</span>`;
  }
  html += '</span>';
  return html;
}

// Rendering
function updateBrandDatalist() {
  const set = new Set(POPULAR_BRANDS);
  for (const p of state.puzzles) {
    if (p.brand) set.add(p.brand);
  }
  const sorted = Array.from(set).sort((a, b) => a.localeCompare(b));
  el.brandsDatalist.innerHTML = sorted.map((b) => `<option value="${escapeHtml(b)}"></option>`).join('');
}

function updateYearFilterOptions() {
  const years = new Set();
  for (const p of state.puzzles) {
    if (p.completedDate && p.completedDate.length >= 4) {
      years.add(p.completedDate.slice(0, 4));
    }
  }
  const sorted = Array.from(years).sort((a, b) => b.localeCompare(a));
  const current = state.year;
  el.filterYear.innerHTML = `<option value="all">All years</option>` +
    sorted.map((y) => `<option value="${y}">${y}</option>`).join('');
  if (current !== 'all' && years.has(current)) {
    el.filterYear.value = current;
  } else {
    state.year = 'all';
    el.filterYear.value = 'all';
  }
}

function renderStats() {
  const total = state.puzzles.length;
  el.statsStrip.hidden = total === 0;
  el.toolbar.hidden = total === 0;

  const storageBytes = estimateStorageBytes(state.puzzles);
  el.storageUsageLabel.textContent = total > 0 ? `Local storage: ~${formatBytes(storageBytes)}` : '';

  if (total === 0) return;

  const piecesEntries = state.puzzles.filter((p) => p.pieces && p.pieces > 0);
  const totalPieces = piecesEntries.reduce((sum, p) => sum + p.pieces, 0);
  const avgPieces = piecesEntries.length > 0 ? Math.round(totalPieces / piecesEntries.length) : 0;

  const currentYear = String(new Date().getFullYear());
  const thisYearPuzzles = state.puzzles.filter((p) => p.completedDate?.startsWith(currentYear));
  const thisYearPieces = thisYearPuzzles.reduce((sum, p) => sum + (p.pieces || 0), 0);

  const uniqueBarcodes = new Set(state.puzzles.map((p) => p.barcode).filter(Boolean)).size;
  const photoCount = state.puzzles.filter((p) => Boolean(p.photoDataUrl || p.thumbDataUrl)).length;

  el.statTotalPuzzles.textContent = formatNumber(total);
  el.statTotalSub.textContent = total === 1 ? 'puzzle logged' : 'puzzles logged';

  el.statTotalPieces.textContent = formatNumber(totalPieces);
  el.statAvgPieces.textContent = avgPieces > 0 ? `avg ${formatNumber(avgPieces)} / puzzle` : 'add piece counts to track';

  el.statYearLabel.textContent = `In ${currentYear}`;
  el.statYearCount.textContent = formatNumber(thisYearPuzzles.length);
  el.statYearPieces.textContent = `${formatNumber(thisYearPieces)} pieces`;

  el.statUniqueBarcodes.textContent = formatNumber(uniqueBarcodes);
  el.statPhotoCount.textContent = `${formatNumber(photoCount)} with ${photoCount === 1 ? 'photo' : 'photos'}`;
}

function getFilteredPuzzles() {
  const q = state.search.trim().toLowerCase();
  const filtered = state.puzzles.filter((p) => {
    if (state.year !== 'all' && !p.completedDate.startsWith(state.year)) return false;

    if (state.pieces !== 'all') {
      const count = p.pieces || 0;
      if (state.pieces === 'small' && !(count > 0 && count < 500)) return false;
      if (state.pieces === '500' && !(count >= 500 && count < 1000)) return false;
      if (state.pieces === '1000' && count !== 1000) return false;
      if (state.pieces === 'large' && count < 1500) return false;
    }

    if (q) {
      const haystack = `${p.title} ${p.brand} ${p.barcode} ${p.notes} ${p.completedDate}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    switch (state.sort) {
      case 'date-asc':
        return a.completedDate.localeCompare(b.completedDate) || a.createdAt.localeCompare(b.createdAt);
      case 'pieces-desc':
        return (b.pieces || 0) - (a.pieces || 0) || b.completedDate.localeCompare(a.completedDate);
      case 'pieces-asc':
        return (a.pieces || Number.MAX_SAFE_INTEGER) - (b.pieces || Number.MAX_SAFE_INTEGER) || b.completedDate.localeCompare(a.completedDate);
      case 'rating-desc':
        return (b.rating || 0) - (a.rating || 0) || b.completedDate.localeCompare(a.completedDate);
      case 'title-asc':
        return displayTitle(a).localeCompare(displayTitle(b));
      case 'date-desc':
      default:
        return b.completedDate.localeCompare(a.completedDate) || b.createdAt.localeCompare(a.createdAt);
    }
  });

  return filtered;
}

function hasActiveFilters() {
  return Boolean(state.search.trim() || state.year !== 'all' || state.pieces !== 'all');
}

function renderGalleryView(items, barcodeCounts) {
  const cardsHtml = items.map((p) => {
    const title = displayTitle(p);
    const imgSrc = p.thumbDataUrl || p.photoDataUrl;
    const repeatCount = p.barcode ? (barcodeCounts.get(p.barcode) || 0) : 0;

    return `
      <article class="puzzle-card" data-puzzle-id="${escapeHtml(p.id)}" tabindex="0" role="button" aria-label="View ${escapeHtml(title)}">
        <div class="puzzle-card-media">
          ${imgSrc
            ? `<img class="puzzle-card-img" src="${imgSrc}" alt="${escapeHtml(title)}" loading="lazy">`
            : `<div class="puzzle-card-placeholder" aria-hidden="true">
                <svg width="34" height="34" viewBox="0 0 28 28" fill="none">
                  <path d="M6 9a2.5 2.5 0 0 1 2.5-2.5h3a2.6 2.6 0 1 1 5 0h3A2.5 2.5 0 0 1 22 9v3a2.6 2.6 0 1 1 0 5v3a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 6 20v-3a2.6 2.6 0 1 0 0-5V9z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
                </svg>
                <span>No photo yet</span>
              </div>`
          }
          <span class="card-date-badge">${escapeHtml(formatDisplayDate(p.completedDate))}</span>
          ${repeatCount > 1 ? `<span class="card-repeat-badge" title="Completed ${repeatCount} times">${repeatCount}× done</span>` : ''}
        </div>
        <div class="puzzle-card-body">
          <div class="puzzle-card-header">
            <div style="min-width:0;">
              <h3 class="puzzle-card-title">${escapeHtml(title)}</h3>
              ${p.brand ? `<div class="puzzle-card-brand">${escapeHtml(p.brand)}</div>` : ''}
            </div>
          </div>

          <div class="puzzle-card-meta">
            ${p.pieces ? `<span class="pill pill-mono">${formatNumber(p.pieces)} pcs</span>` : ''}
            ${p.barcode ? `<span class="pill pill-mono" title="${escapeHtml(p.barcodeFormat || 'Barcode')}">${escapeHtml(p.barcode)}</span>` : ''}
            ${p.missingPieces > 0 ? `<span class="pill pill-warn">${p.missingPieces} missing</span>` : ''}
          </div>

          ${p.notes ? `<p class="card-notes-preview">${escapeHtml(p.notes)}</p>` : ''}

          ${p.rating ? `<div class="puzzle-card-footer">${renderStarsHtml(p.rating)}</div>` : ''}
        </div>
      </article>
    `;
  }).join('');

  return `<div class="puzzle-grid">${cardsHtml}</div>`;
}

function renderListView(items, barcodeCounts) {
  // Group by YYYY-MM when sorted by date, otherwise single flat list
  const groupByMonth = state.sort === 'date-desc' || state.sort === 'date-asc';

  const renderRow = (p) => {
    const title = displayTitle(p);
    const imgSrc = p.thumbDataUrl || p.photoDataUrl;
    const repeatCount = p.barcode ? (barcodeCounts.get(p.barcode) || 0) : 0;

    return `
      <div class="timeline-row" data-puzzle-id="${escapeHtml(p.id)}" tabindex="0" role="button" aria-label="View ${escapeHtml(title)}">
        <div class="timeline-thumb">
          ${imgSrc
            ? `<img src="${imgSrc}" alt="${escapeHtml(title)}" loading="lazy">`
            : `<svg width="20" height="20" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M6 9a2.5 2.5 0 0 1 2.5-2.5h3a2.6 2.6 0 1 1 5 0h3A2.5 2.5 0 0 1 22 9v3a2.6 2.6 0 1 1 0 5v3a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 6 20v-3a2.6 2.6 0 1 0 0-5V9z" stroke="currentColor" stroke-width="1.8"/>
              </svg>`
          }
        </div>
        <div class="timeline-main">
          <h3 class="timeline-title">${escapeHtml(title)}</h3>
          <div class="timeline-sub">
            ${p.brand ? `<span>${escapeHtml(p.brand)}</span>` : ''}
            ${p.pieces ? `<span class="pill pill-mono">${formatNumber(p.pieces)} pcs</span>` : ''}
            ${p.barcode ? `<span class="pill pill-mono">${escapeHtml(p.barcode)}</span>` : ''}
            ${repeatCount > 1 ? `<span class="pill pill-success">${repeatCount}×</span>` : ''}
            ${p.missingPieces > 0 ? `<span class="pill pill-warn">${p.missingPieces} missing</span>` : ''}
          </div>
        </div>
        <div class="timeline-right">
          <span class="timeline-date">${escapeHtml(formatDisplayDate(p.completedDate))}</span>
          ${renderStarsHtml(p.rating)}
        </div>
      </div>
    `;
  };

  if (!groupByMonth) {
    return `<div class="timeline-list">${items.map(renderRow).join('')}</div>`;
  }

  const groups = new Map();
  for (const p of items) {
    const key = p.completedDate?.slice(0, 7) || 'unknown';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }

  let html = '<div class="timeline-groups">';
  for (const [, groupItems] of groups) {
    const label = formatMonthYear(groupItems[0].completedDate);
    const groupPieces = groupItems.reduce((sum, item) => sum + (item.pieces || 0), 0);
    const rightSummary = groupPieces > 0
      ? `${groupItems.length} ${groupItems.length === 1 ? 'puzzle' : 'puzzles'} · ${formatNumber(groupPieces)} pcs`
      : `${groupItems.length} ${groupItems.length === 1 ? 'puzzle' : 'puzzles'}`;

    html += `
      <div>
        <h2 class="timeline-month-heading">
          <span>${escapeHtml(label)}</span>
          <span style="font-weight:500;">${escapeHtml(rightSummary)}</span>
        </h2>
        <div class="timeline-list">${groupItems.map(renderRow).join('')}</div>
      </div>
    `;
  }
  html += '</div>';
  return html;
}

function renderCollection() {
  const total = state.puzzles.length;
  el.emptyState.hidden = total > 0;

  if (total === 0) {
    el.noMatchesState.hidden = true;
    el.resultsMeta.hidden = true;
    el.collection.innerHTML = '';
    return;
  }

  const filtered = getFilteredPuzzles();
  const filtering = hasActiveFilters();

  el.searchClearBtn.hidden = !state.search.trim();
  el.resultsMeta.hidden = false;
  el.resultsCount.textContent = filtering
    ? `Showing ${filtered.length} of ${total} ${total === 1 ? 'puzzle' : 'puzzles'}`
    : `${total} ${total === 1 ? 'puzzle' : 'puzzles'}`;
  el.resetFiltersBtn.hidden = !filtering;

  if (filtered.length === 0) {
    el.noMatchesState.hidden = false;
    el.collection.innerHTML = '';
    return;
  }

  el.noMatchesState.hidden = true;
  const barcodeCounts = getBarcodeCounts();
  el.collection.innerHTML = state.view === 'list'
    ? renderListView(filtered, barcodeCounts)
    : renderGalleryView(filtered, barcodeCounts);
}

function syncViewButtons() {
  const isGrid = state.view === 'grid';
  el.viewGridBtn.classList.toggle('is-active', isGrid);
  el.viewGridBtn.setAttribute('aria-pressed', String(isGrid));
  el.viewListBtn.classList.toggle('is-active', !isGrid);
  el.viewListBtn.setAttribute('aria-pressed', String(!isGrid));
}

function renderAll() {
  updateBrandDatalist();
  updateYearFilterOptions();
  renderStats();
  syncViewButtons();
  renderCollection();
}

// Puzzle Add / Edit Form Logic
function setDraftPhoto(photoObj) {
  state.draftPhoto = photoObj || null;
  if (state.draftPhoto && state.draftPhoto.photoDataUrl) {
    el.photoPreviewImg.src = state.draftPhoto.photoDataUrl;
    const sizeText = state.draftPhoto.approxBytes
      ? `Compressed (${formatBytes(state.draftPhoto.approxBytes)})`
      : 'Photo attached';
    const dimText = state.draftPhoto.width && state.draftPhoto.height
      ? `${state.draftPhoto.width}×${state.draftPhoto.height} · `
      : '';
    el.photoMetaHint.textContent = `${dimText}${sizeText}`;
    el.photoZoneEmpty.hidden = true;
    el.photoPreviewWrap.hidden = false;
  } else {
    el.photoPreviewImg.removeAttribute('src');
    el.photoMetaHint.textContent = '';
    el.photoZoneEmpty.hidden = false;
    el.photoPreviewWrap.hidden = true;
  }
}

function setDraftRating(rating) {
  state.draftRating = rating;
  const buttons = el.starPicker.querySelectorAll('.star-btn');
  buttons.forEach((btn) => {
    const val = Number(btn.dataset.star);
    const filled = val <= rating;
    btn.classList.toggle('is-filled', filled);
    btn.setAttribute('aria-pressed', String(val === rating));
  });
  el.starClearBtn.hidden = rating === 0;
}

function syncPieceChips() {
  const current = el.puzzlePiecesInput.value.trim();
  el.pieceChips.querySelectorAll('.chip-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.pieces === current);
  });
}

function updateBarcodeUi({ autoPrefill = false } = {}) {
  const code = normalizeBarcode(el.puzzleBarcodeInput.value);
  const currentId = el.puzzleIdInput.value || null;

  if (!code) {
    el.barcodeFormatBadge.hidden = true;
    el.barcodeWebSearchLink.hidden = true;
    el.barcodeMatchBanner.hidden = true;
    el.puzzleBarcodeFormatInput.value = '';
    return;
  }

  const fmt = el.puzzleBarcodeFormatInput.value || inferBarcodeFormat(code);
  el.barcodeFormatBadge.textContent = fmt;
  el.barcodeFormatBadge.hidden = !fmt;
  el.barcodeWebSearchLink.href = buildBarcodeSearchUrl(code);
  el.barcodeWebSearchLink.hidden = false;

  const matches = findPuzzlesByBarcode(code, currentId);
  if (matches.length > 0) {
    const latest = matches[0];
    const countLabel = matches.length === 1 ? '1 time' : `${matches.length} times`;
    const prefilled = [];

    if (autoPrefill) {
      if (!el.puzzleTitleInput.value.trim() && latest.title) {
        el.puzzleTitleInput.value = latest.title;
        prefilled.push('title');
      }
      if (!el.puzzleBrandInput.value.trim() && latest.brand) {
        el.puzzleBrandInput.value = latest.brand;
        prefilled.push('brand');
      }
      if (!el.puzzlePiecesInput.value.trim() && latest.pieces) {
        el.puzzlePiecesInput.value = String(latest.pieces);
        syncPieceChips();
        prefilled.push('piece count');
      }
    }

    const prefillNote = prefilled.length > 0 ? ' Details pre-filled below.' : '';
    el.barcodeMatchText.innerHTML =
      `<strong>Already in your log!</strong> You completed <strong>${escapeHtml(displayTitle(latest))}</strong> ${countLabel} before (last on ${escapeHtml(formatDisplayDate(latest.completedDate))}).${escapeHtml(prefillNote)}`;
    el.barcodeMatchBanner.hidden = false;
  } else {
    el.barcodeMatchBanner.hidden = true;
  }
}

function openPuzzleDialog({ puzzle = null, prefill = null, launchScanner = false } = {}) {
  el.puzzleFormError.hidden = true;
  el.deleteConfirmInline.hidden = true;

  if (puzzle) {
    el.puzzleDialogTitle.textContent = 'Edit puzzle entry';
    el.puzzleSaveBtn.textContent = 'Update puzzle';
    el.puzzleIdInput.value = puzzle.id;
    el.puzzleBarcodeInput.value = puzzle.barcode || '';
    el.puzzleBarcodeFormatInput.value = puzzle.barcodeFormat || '';
    el.puzzleDateInput.value = puzzle.completedDate || todayLocalIso();
    el.puzzlePiecesInput.value = puzzle.pieces ? String(puzzle.pieces) : '';
    el.puzzleTitleInput.value = puzzle.title || '';
    el.puzzleBrandInput.value = puzzle.brand || '';
    el.puzzleMissingInput.value = String(puzzle.missingPieces || 0);
    el.puzzleNotesInput.value = puzzle.notes || '';
    setDraftRating(puzzle.rating || 0);
    setDraftPhoto(puzzle.photoDataUrl ? {
      photoDataUrl: puzzle.photoDataUrl,
      thumbDataUrl: puzzle.thumbDataUrl || puzzle.photoDataUrl,
      approxBytes: Math.ceil((puzzle.photoDataUrl.length * 3) / 4),
    } : null);
    el.deletePuzzleBtn.hidden = false;
  } else {
    el.puzzleDialogTitle.textContent = 'Log completed puzzle';
    el.puzzleSaveBtn.textContent = 'Save puzzle';
    el.puzzleIdInput.value = '';
    el.puzzleBarcodeInput.value = prefill?.barcode || '';
    el.puzzleBarcodeFormatInput.value = prefill?.barcodeFormat || '';
    el.puzzleDateInput.value = prefill?.completedDate || todayLocalIso();
    el.puzzlePiecesInput.value = prefill?.pieces ? String(prefill.pieces) : '';
    el.puzzleTitleInput.value = prefill?.title || '';
    el.puzzleBrandInput.value = prefill?.brand || '';
    el.puzzleMissingInput.value = '0';
    el.puzzleNotesInput.value = '';
    setDraftRating(0);
    setDraftPhoto(null);
    el.deletePuzzleBtn.hidden = true;
  }

  syncPieceChips();
  updateBarcodeUi({ autoPrefill: Boolean(prefill?.barcode && !prefill?.title) });

  if (!el.puzzleDialog.open) {
    el.puzzleDialog.showModal();
  }

  if (launchScanner) {
    openScannerDialog('form');
  }
}

async function handlePhotoFileSelection(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showToast('Please select an image file.');
    return;
  }
  try {
    const compressed = await compressImageFile(file);
    setDraftPhoto(compressed);
    showToast(`Photo ready (${formatBytes(compressed.approxBytes)})`);
  } catch (err) {
    showToast(err.message || 'Could not process image.');
  }
}

async function handlePuzzleFormSubmit(event) {
  event.preventDefault();
  el.puzzleFormError.hidden = true;

  const id = el.puzzleIdInput.value.trim();
  const barcode = normalizeBarcode(el.puzzleBarcodeInput.value);
  const barcodeFormat = barcode ? (el.puzzleBarcodeFormatInput.value.trim() || inferBarcodeFormat(barcode)) : '';
  const completedDate = el.puzzleDateInput.value.trim();
  const title = el.puzzleTitleInput.value.trim();
  const brand = el.puzzleBrandInput.value.trim();
  const piecesRaw = el.puzzlePiecesInput.value.trim();
  const pieces = piecesRaw ? Number.parseInt(piecesRaw, 10) : null;
  const missingRaw = el.puzzleMissingInput.value.trim();
  const missingPieces = missingRaw ? Math.max(0, Number.parseInt(missingRaw, 10) || 0) : 0;
  const notes = el.puzzleNotesInput.value.trim();

  if (!completedDate || !/^\d{4}-\d{2}-\d{2}$/.test(completedDate)) {
    el.puzzleFormError.textContent = 'Please select the date you completed this puzzle.';
    el.puzzleFormError.hidden = false;
    el.puzzleDateInput.focus();
    return;
  }

  if (piecesRaw && (!Number.isFinite(pieces) || pieces < 1)) {
    el.puzzleFormError.textContent = 'Piece count must be a positive whole number.';
    el.puzzleFormError.hidden = false;
    el.puzzlePiecesInput.focus();
    return;
  }

  if (!title && !barcode && !state.draftPhoto) {
    el.puzzleFormError.textContent = 'Add at least a barcode, a photo, or a puzzle title before saving.';
    el.puzzleFormError.hidden = false;
    return;
  }

  const existing = id ? state.puzzles.find((p) => p.id === id) : null;
  const nowIso = new Date().toISOString();

  const record = normalizePuzzleRecord({
    id: id || createPuzzleId(),
    barcode,
    barcodeFormat,
    title,
    brand,
    pieces,
    completedDate,
    rating: state.draftRating,
    missingPieces,
    notes,
    photoDataUrl: state.draftPhoto?.photoDataUrl || '',
    thumbDataUrl: state.draftPhoto?.thumbDataUrl || '',
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  });

  try {
    el.puzzleSaveBtn.disabled = true;
    await savePuzzle(record);
    const idx = state.puzzles.findIndex((p) => p.id === record.id);
    if (idx >= 0) state.puzzles[idx] = record;
    else state.puzzles.push(record);

    el.puzzleDialog.close();
    renderAll();
    showToast(existing ? 'Puzzle entry updated' : 'Puzzle logged!');
  } catch (err) {
    el.puzzleFormError.textContent = err.message || 'Could not save puzzle in browser storage.';
    el.puzzleFormError.hidden = false;
  } finally {
    el.puzzleSaveBtn.disabled = false;
  }
}

async function handleDeletePuzzle() {
  const id = el.puzzleIdInput.value.trim();
  if (!id) return;
  try {
    await deletePuzzle(id);
    state.puzzles = state.puzzles.filter((p) => p.id !== id);
    el.puzzleDialog.close();
    if (el.detailDialog.open && state.activeDetailId === id) {
      el.detailDialog.close();
    }
    renderAll();
    showToast('Puzzle entry deleted');
  } catch {
    showToast('Could not delete puzzle entry.');
  }
}

// Barcode Scanner Dialog Logic
function stopScannerCamera() {
  if (state.scannerStopFn) {
    state.scannerStopFn();
    state.scannerStopFn = null;
  }
  stopMediaStream(state.scannerStream);
  state.scannerStream = null;
  state.scannerTorchOn = false;
  el.scannerVideo.srcObject = null;
  el.scannerVideo.hidden = true;
  el.scannerReticle.hidden = true;
  el.scannerBox.classList.remove('is-detected');
  el.scannerTorchBtn.hidden = true;
  el.scannerTorchBtn.classList.remove('is-active');
  el.scannerFlipBtn.hidden = true;
}

function closeScannerDialog() {
  stopScannerCamera();
  if (el.scannerDialog.open) el.scannerDialog.close();
}

function renderLookupResult(code, format) {
  const clean = normalizeBarcode(code);
  const matches = findPuzzlesByBarcode(clean);
  const fmt = format || inferBarcodeFormat(clean);

  el.lookupResultArea.hidden = false;

  if (matches.length > 0) {
    const latest = matches[0];
    const thumb = latest.thumbDataUrl || latest.photoDataUrl;
    const datesList = matches.map((m) => formatDisplayDate(m.completedDate)).join(', ');

    el.lookupResultArea.innerHTML = `
      <div class="lookup-result-card is-found">
        <div class="lookup-result-header">
          <span class="pill pill-success">Already in your log (${matches.length}×)</span>
          <span class="pill pill-mono">${escapeHtml(clean)}</span>
        </div>
        <div class="lookup-match-item">
          ${thumb ? `<div class="lookup-match-thumb"><img src="${thumb}" alt="${escapeHtml(displayTitle(latest))}"></div>` : ''}
          <div style="min-width:0;flex:1;">
            <div style="font-size:14px;font-weight:600;color:var(--ink-primary);">${escapeHtml(displayTitle(latest))}</div>
            <div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">
              ${latest.brand ? `${escapeHtml(latest.brand)} · ` : ''}${latest.pieces ? `${formatNumber(latest.pieces)} pcs · ` : ''}Completed ${escapeHtml(datesList)}
            </div>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" id="lookup-view-entry-btn" class="btn btn-secondary btn-sm">View entry</button>
          <button type="button" id="lookup-log-again-btn" class="btn btn-primary btn-sm">Log again today</button>
          <button type="button" id="lookup-scan-another-btn" class="btn btn-secondary btn-sm">Scan another</button>
        </div>
      </div>
    `;

    document.getElementById('lookup-view-entry-btn')?.addEventListener('click', () => {
      closeScannerDialog();
      openDetailDialog(latest.id);
    });
    document.getElementById('lookup-log-again-btn')?.addEventListener('click', () => {
      closeScannerDialog();
      openPuzzleDialog({
        prefill: {
          barcode: clean,
          barcodeFormat: fmt,
          title: latest.title,
          brand: latest.brand,
          pieces: latest.pieces,
        },
      });
    });
    document.getElementById('lookup-scan-another-btn')?.addEventListener('click', () => {
      el.lookupResultArea.hidden = true;
      startScannerCamera();
    });
  } else {
    el.lookupResultArea.innerHTML = `
      <div class="lookup-result-card">
        <div class="lookup-result-header">
          <span class="pill">New puzzle — not in your log yet</span>
          <span class="pill pill-mono">${escapeHtml(clean)}</span>
        </div>
        <p style="margin:0;font-size:13px;color:var(--ink-secondary);">
          No previous completions found for this ${escapeHtml(fmt || 'barcode')}.
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <button type="button" id="lookup-log-new-btn" class="btn btn-primary btn-sm">Log this puzzle</button>
          <a href="${escapeHtml(buildBarcodeSearchUrl(clean))}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Search online ↗</a>
          <button type="button" id="lookup-scan-another-btn" class="btn btn-secondary btn-sm">Scan another</button>
        </div>
      </div>
    `;

    document.getElementById('lookup-log-new-btn')?.addEventListener('click', () => {
      closeScannerDialog();
      openPuzzleDialog({
        prefill: { barcode: clean, barcodeFormat: fmt },
      });
    });
    document.getElementById('lookup-scan-another-btn')?.addEventListener('click', () => {
      el.lookupResultArea.hidden = true;
      startScannerCamera();
    });
  }
}

function handleBarcodeDetected({ code, format }) {
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(40);
  }
  el.scannerBox.classList.add('is-detected');

  if (state.scannerMode === 'check') {
    stopScannerCamera();
    el.scannerPlaceholder.hidden = false;
    el.scannerPlaceholderText.textContent = `Scanned ${code}`;
    el.scannerStatus.textContent = `Detected ${format || 'barcode'}: ${code}`;
    renderLookupResult(code, format);
    return;
  }

  // Form mode
  el.scannerStatus.textContent = `Detected ${format || 'ISBN'}: ${code}`;
  window.setTimeout(() => {
    closeScannerDialog();
    el.puzzleBarcodeInput.value = code;
    el.puzzleBarcodeFormatInput.value = format || inferBarcodeFormat(code);
    updateBarcodeUi({ autoPrefill: true });
    showToast(`ISBN scanned: ${code}`);
  }, 220);
}

async function startScannerCamera() {
  stopScannerCamera();
  el.scannerPlaceholder.hidden = false;
  el.scannerPlaceholderText.textContent = 'Requesting camera access…';
  el.scannerStatus.textContent = 'Align the 978/979 ISBN barcode on the puzzle box inside the frame.';

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    el.scannerPlaceholderText.textContent = 'Live camera is not available in this browser. Use "Scan from photo" below or enter the ISBN manually.';
    el.scannerStatus.textContent = 'Camera unavailable — try scanning from a photo instead.';
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: state.scannerFacing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });

    if (!el.scannerDialog.open) {
      stopMediaStream(stream);
      return;
    }

    state.scannerStream = stream;
    el.scannerVideo.srcObject = stream;
    await el.scannerVideo.play();

    el.scannerPlaceholder.hidden = true;
    el.scannerVideo.hidden = false;
    el.scannerReticle.hidden = false;
    el.scannerFlipBtn.hidden = false;

    // Check torch capability
    const track = stream.getVideoTracks()[0];
    if (track && typeof track.getCapabilities === 'function') {
      const caps = track.getCapabilities();
      if (caps && caps.torch) {
        el.scannerTorchBtn.hidden = false;
      }
    }

    el.scannerStatus.textContent = 'Loading ISBN scanner…';
    state.scannerStopFn = await startBarcodeDetection(el.scannerVideo, {
      onEngineReady: (engine) => {
        el.scannerStatus.textContent = engine === 'native'
          ? 'Point camera at the ISBN barcode (starts with 978 or 979). Other barcodes are ignored.'
          : 'Point camera at the ISBN barcode (978/979). Cross-browser scanner active.';
      },
      onIgnoredNonIsbn: () => {
        el.scannerStatus.textContent = 'Skipped non-ISBN barcode — aim at the 978/979 ISBN barcode.';
      },
      onDetect: handleBarcodeDetected,
      onError: (err) => {
        el.scannerStatus.textContent = err?.message || 'Scanner engine could not load. Use "Scan from photo" or type the ISBN manually.';
      },
    });
  } catch (err) {
    const denied = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
    el.scannerPlaceholder.hidden = false;
    el.scannerPlaceholderText.textContent = denied
      ? 'Camera permission was denied. Allow camera access or use "Scan from photo" below.'
      : 'No camera detected. Use "Scan from photo" below or enter the ISBN manually.';
    el.scannerStatus.textContent = 'Ready to scan an ISBN from an image or enter it manually.';
  }
}

function openScannerDialog(mode = 'form') {
  state.scannerMode = mode;
  el.lookupResultArea.hidden = true;
  el.lookupResultArea.innerHTML = '';
  el.manualLookupInput.value = '';
  el.manualLookupForm.hidden = mode !== 'check';
  el.scannerDialogTitle.textContent = mode === 'check'
    ? 'Scan ISBN to check log'
    : 'Scan ISBN barcode';

  if (!el.scannerDialog.open) {
    el.scannerDialog.showModal();
  }
  startScannerCamera();
}

async function toggleScannerTorch() {
  const track = state.scannerStream?.getVideoTracks?.()[0];
  if (!track || typeof track.applyConstraints !== 'function') return;
  try {
    state.scannerTorchOn = !state.scannerTorchOn;
    await track.applyConstraints({ advanced: [{ torch: state.scannerTorchOn }] });
    el.scannerTorchBtn.classList.toggle('is-active', state.scannerTorchOn);
    el.scannerTorchBtn.textContent = state.scannerTorchOn ? 'Flash on' : 'Flash';
  } catch {
    state.scannerTorchOn = false;
    el.scannerTorchBtn.classList.remove('is-active');
    showToast('Flashlight is not supported on this camera.');
  }
}

async function handleScanFromImageFile(file) {
  if (!file) return;
  el.scannerStatus.textContent = 'Reading ISBN barcode from photo…';
  try {
    const result = await decodeBarcodeFromFile(file);
    handleBarcodeDetected(result);
  } catch (err) {
    el.scannerStatus.textContent = err.message || 'No ISBN barcode found in that image.';
    showToast('No ISBN barcode detected in image.');
  }
}

// Live Photo Camera Dialog Logic
function stopPhotoCamera() {
  stopMediaStream(state.cameraStream);
  state.cameraStream = null;
  el.cameraVideo.srcObject = null;
  el.cameraVideo.hidden = true;
  el.cameraSnapshotImg.hidden = true;
  el.cameraFlipBtn.hidden = true;
  el.cameraShutterBtn.disabled = true;
}

function closeCameraDialog() {
  stopPhotoCamera();
  state.cameraPendingPhoto = null;
  if (el.cameraDialog.open) el.cameraDialog.close();
}

async function startPhotoCamera() {
  stopPhotoCamera();
  state.cameraPendingPhoto = null;
  el.cameraLiveControls.hidden = false;
  el.cameraConfirmControls.hidden = true;
  el.cameraPlaceholder.hidden = false;
  el.cameraPlaceholderText.textContent = 'Opening camera…';

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    closeCameraDialog();
    el.photoCaptureInput.click();
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: state.cameraFacing },
        width: { ideal: 1600 },
        height: { ideal: 1200 },
      },
      audio: false,
    });

    if (!el.cameraDialog.open) {
      stopMediaStream(stream);
      return;
    }

    state.cameraStream = stream;
    el.cameraVideo.srcObject = stream;
    await el.cameraVideo.play();

    el.cameraPlaceholder.hidden = true;
    el.cameraVideo.hidden = false;
    el.cameraFlipBtn.hidden = false;
    el.cameraShutterBtn.disabled = false;
  } catch {
    el.cameraPlaceholder.hidden = false;
    el.cameraPlaceholderText.textContent = 'Live camera unavailable. Tap "Use device camera" below to take or choose a photo.';
    el.cameraShutterBtn.disabled = true;
  }
}

function openCameraDialog() {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    el.photoCaptureInput.click();
    return;
  }
  if (!el.cameraDialog.open) {
    el.cameraDialog.showModal();
  }
  startPhotoCamera();
}

function capturePhotoFromVideo() {
  try {
    const compressed = compressVideoFrame(el.cameraVideo);
    state.cameraPendingPhoto = compressed;
    stopMediaStream(state.cameraStream);
    state.cameraStream = null;
    el.cameraVideo.srcObject = null;
    el.cameraVideo.hidden = true;
    el.cameraFlipBtn.hidden = true;
    el.cameraSnapshotImg.src = compressed.photoDataUrl;
    el.cameraSnapshotImg.hidden = false;
    el.cameraLiveControls.hidden = true;
    el.cameraConfirmControls.hidden = false;
  } catch (err) {
    showToast(err.message || 'Could not capture frame.');
  }
}

// Detail / Lightbox Dialog
function openDetailDialog(puzzleId) {
  const puzzle = state.puzzles.find((p) => p.id === puzzleId);
  if (!puzzle) return;
  state.activeDetailId = puzzle.id;

  el.detailDialogTitle.textContent = displayTitle(puzzle);
  el.detailDialogBrand.textContent = puzzle.brand || '';
  el.detailDialogBrand.hidden = !puzzle.brand;

  const sameBarcode = puzzle.barcode
    ? state.puzzles
      .filter((p) => p.barcode === puzzle.barcode)
      .sort((a, b) => b.completedDate.localeCompare(a.completedDate))
    : [];

  let bodyHtml = '';

  if (puzzle.photoDataUrl) {
    bodyHtml += `
      <div class="detail-photo-stage">
        <img src="${puzzle.photoDataUrl}" alt="${escapeHtml(displayTitle(puzzle))}">
      </div>
    `;
  }

  bodyHtml += `
    <div class="detail-meta-grid">
      <div class="detail-meta-box">
        <div class="detail-meta-label">Completed</div>
        <div class="detail-meta-val">${escapeHtml(formatDisplayDate(puzzle.completedDate))}</div>
      </div>
      <div class="detail-meta-box">
        <div class="detail-meta-label">Pieces</div>
        <div class="detail-meta-val" style="font-family:var(--font-mono);">${puzzle.pieces ? formatNumber(puzzle.pieces) : '—'}</div>
      </div>
      <div class="detail-meta-box">
        <div class="detail-meta-label">${escapeHtml(puzzle.barcodeFormat || 'Barcode')}</div>
        <div class="detail-meta-val" style="font-family:var(--font-mono);font-size:12px;">
          ${puzzle.barcode
            ? `${escapeHtml(puzzle.barcode)} <a href="${escapeHtml(buildBarcodeSearchUrl(puzzle.barcode))}" target="_blank" rel="noopener noreferrer" class="link-btn" style="font-family:var(--font-sans);font-size:11px;margin-left:4px;">↗</a>`
            : '—'}
        </div>
      </div>
      <div class="detail-meta-box">
        <div class="detail-meta-label">Rating &amp; Status</div>
        <div class="detail-meta-val">
          ${puzzle.rating ? renderStarsHtml(puzzle.rating) : '<span style="color:var(--ink-muted);font-weight:500;">Unrated</span>'}
          ${puzzle.missingPieces > 0
            ? `<div style="margin-top:3px;"><span class="pill pill-warn">${puzzle.missingPieces} missing</span></div>`
            : '<div style="margin-top:3px;"><span class="pill pill-success">Complete</span></div>'}
        </div>
      </div>
    </div>
  `;

  if (puzzle.notes) {
    bodyHtml += `<div class="detail-notes-box">${escapeHtml(puzzle.notes)}</div>`;
  }

  if (sameBarcode.length > 1) {
    const otherDates = sameBarcode
      .map((entry) => entry.id === puzzle.id
        ? `<strong>${escapeHtml(formatDisplayDate(entry.completedDate))}</strong>`
        : escapeHtml(formatDisplayDate(entry.completedDate)))
      .join(' · ');
    bodyHtml += `
      <div class="detail-history-strip">
        <strong>Completed ${sameBarcode.length} times:</strong> ${otherDates}
      </div>
    `;
  }

  el.detailDialogBody.innerHTML = bodyHtml;
  el.detailDownloadPhotoBtn.hidden = !puzzle.photoDataUrl;

  if (!el.detailDialog.open) {
    el.detailDialog.showModal();
  }
}

function downloadDetailPhoto() {
  const puzzle = state.puzzles.find((p) => p.id === state.activeDetailId);
  if (!puzzle || !puzzle.photoDataUrl) return;
  const slug = (puzzle.title || puzzle.barcode || 'puzzle')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const a = document.createElement('a');
  a.href = puzzle.photoDataUrl;
  a.download = `${slug || 'puzzle'}-${puzzle.completedDate}.jpg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Export / Import / Samples
function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportJsonBackup() {
  if (state.puzzles.length === 0) {
    showToast('No puzzles to export yet.');
    return;
  }
  const payload = {
    app: 'puzzle-log',
    version: 1,
    exportedAt: new Date().toISOString(),
    puzzles: state.puzzles,
  };
  downloadFile(
    `puzzle-log-backup-${todayLocalIso()}.json`,
    JSON.stringify(payload, null, 2),
    'application/json'
  );
  showToast(`Exported ${state.puzzles.length} puzzles (with photos)`);
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function exportCsvLog() {
  if (state.puzzles.length === 0) {
    showToast('No puzzles to export yet.');
    return;
  }
  const headers = [
    'Date Completed',
    'Title',
    'Brand',
    'Pieces',
    'Barcode',
    'Barcode Format',
    'Rating',
    'Missing Pieces',
    'Notes',
    'Has Photo',
  ];
  const sorted = [...state.puzzles].sort((a, b) => b.completedDate.localeCompare(a.completedDate));
  const rows = sorted.map((p) => [
    p.completedDate,
    p.title,
    p.brand,
    p.pieces ?? '',
    p.barcode,
    p.barcodeFormat,
    p.rating || '',
    p.missingPieces || 0,
    p.notes,
    p.photoDataUrl ? 'Yes' : 'No',
  ].map(csvEscape).join(','));

  const csv = [headers.join(','), ...rows].join('\n');
  downloadFile(`puzzle-log-${todayLocalIso()}.csv`, csv, 'text/csv;charset=utf-8');
  showToast(`Exported ${sorted.length} rows to CSV`);
}

async function importJsonBackup(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.puzzles) ? parsed.puzzles : null);
    if (!list) {
      throw new Error('Invalid backup format. Expected a Puzzle Log JSON file.');
    }

    const normalized = list.map(normalizePuzzleRecord);
    if (normalized.length === 0) {
      showToast('Backup file contained no puzzle entries.');
      return;
    }

    await saveManyPuzzles(normalized);
    const map = new Map(state.puzzles.map((p) => [p.id, p]));
    for (const item of normalized) {
      map.set(item.id, item);
    }
    state.puzzles = Array.from(map.values());
    renderAll();
    showToast(`Imported ${normalized.length} ${normalized.length === 1 ? 'puzzle' : 'puzzles'}`);
  } catch (err) {
    showToast(err.message || 'Could not import backup file.');
  }
}

async function loadSamples() {
  try {
    const samples = buildSamplePuzzles();
    await saveManyPuzzles(samples);
    const map = new Map(state.puzzles.map((p) => [p.id, p]));
    for (const s of samples) {
      map.set(s.id, s);
    }
    state.puzzles = Array.from(map.values());
    renderAll();
    showToast('Loaded 4 sample puzzles');
  } catch {
    showToast('Could not load sample puzzles.');
  }
}

async function resetAllData() {
  if (state.puzzles.length === 0) {
    showToast('Puzzle log is already empty.');
    return;
  }
  const ok = window.confirm(`Delete all ${state.puzzles.length} puzzles and photos from this browser? Export a JSON backup first if you want to keep a copy.`);
  if (!ok) return;

  try {
    await clearAllPuzzles();
    state.puzzles = [];
    resetFilters();
    renderAll();
    showToast('All puzzle log data cleared');
  } catch {
    showToast('Could not clear data.');
  }
}

function resetFilters() {
  state.search = '';
  state.year = 'all';
  state.pieces = 'all';
  el.searchInput.value = '';
  el.filterYear.value = 'all';
  el.filterPieces.value = 'all';
  renderCollection();
}

// Data Menu helpers
function setDataMenuOpen(open) {
  el.dataMenu.hidden = !open;
  el.dataMenuBtn.setAttribute('aria-expanded', String(open));
}

// Event Wiring
function bindEvents() {
  // Header & Empty Actions
  el.logPuzzleBtn.addEventListener('click', () => openPuzzleDialog());
  el.checkBarcodeBtn.addEventListener('click', () => openScannerDialog('check'));
  el.emptyScanLogBtn.addEventListener('click', () => openPuzzleDialog({ launchScanner: true }));
  el.emptyManualLogBtn.addEventListener('click', () => openPuzzleDialog());
  el.emptySampleBtn.addEventListener('click', loadSamples);

  // Data Menu
  el.dataMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setDataMenuOpen(el.dataMenu.hidden);
  });
  document.addEventListener('click', (e) => {
    if (!el.dataMenu.hidden && !el.dataMenu.contains(e.target) && e.target !== el.dataMenuBtn) {
      setDataMenuOpen(false);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.dataMenu.hidden) {
      setDataMenuOpen(false);
    }
  });

  el.loadSampleBtn.addEventListener('click', () => { setDataMenuOpen(false); loadSamples(); });
  el.exportJsonBtn.addEventListener('click', () => { setDataMenuOpen(false); exportJsonBackup(); });
  el.exportCsvBtn.addEventListener('click', () => { setDataMenuOpen(false); exportCsvLog(); });
  el.importJsonBtn.addEventListener('click', () => { setDataMenuOpen(false); el.importFileInput.click(); });
  el.importFileInput.addEventListener('change', () => {
    const file = el.importFileInput.files?.[0];
    el.importFileInput.value = '';
    importJsonBackup(file);
  });
  el.clearDataBtn.addEventListener('click', () => { setDataMenuOpen(false); resetAllData(); });

  // Toolbar Filters & View
  el.searchInput.addEventListener('input', () => {
    state.search = el.searchInput.value;
    renderCollection();
  });
  el.searchClearBtn.addEventListener('click', () => {
    state.search = '';
    el.searchInput.value = '';
    el.searchInput.focus();
    renderCollection();
  });
  el.filterYear.addEventListener('change', () => {
    state.year = el.filterYear.value;
    renderCollection();
  });
  el.filterPieces.addEventListener('change', () => {
    state.pieces = el.filterPieces.value;
    renderCollection();
  });
  el.sortSelect.addEventListener('change', () => {
    state.sort = el.sortSelect.value;
    renderCollection();
  });

  el.viewGridBtn.addEventListener('click', () => {
    state.view = 'grid';
    localStorage.setItem(VIEW_PREF_KEY, 'grid');
    syncViewButtons();
    renderCollection();
  });
  el.viewListBtn.addEventListener('click', () => {
    state.view = 'list';
    localStorage.setItem(VIEW_PREF_KEY, 'list');
    syncViewButtons();
    renderCollection();
  });

  el.resetFiltersBtn.addEventListener('click', resetFilters);
  el.noMatchesClearBtn.addEventListener('click', resetFilters);

  // Collection Click / Keyboard Delegation
  el.collection.addEventListener('click', (e) => {
    const target = e.target.closest('[data-puzzle-id]');
    if (target) openDetailDialog(target.dataset.puzzleId);
  });
  el.collection.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target.closest('[data-puzzle-id]');
    if (target) {
      e.preventDefault();
      openDetailDialog(target.dataset.puzzleId);
    }
  });

  // Puzzle Form Dialog
  el.puzzleForm.addEventListener('submit', handlePuzzleFormSubmit);
  el.puzzleDialogClose.addEventListener('click', () => el.puzzleDialog.close());
  el.puzzleCancelBtn.addEventListener('click', () => el.puzzleDialog.close());
  closeDialogOnBackdropClick(el.puzzleDialog);

  el.puzzleBarcodeInput.addEventListener('input', () => {
    el.puzzleBarcodeFormatInput.value = '';
    updateBarcodeUi({ autoPrefill: true });
  });
  el.formScanBarcodeBtn.addEventListener('click', () => openScannerDialog('form'));

  // Photo Inputs & Dropzone
  el.takePhotoBtn.addEventListener('click', openCameraDialog);
  el.uploadPhotoBtn.addEventListener('click', () => el.photoFileInput.click());
  el.retakePhotoBtn.addEventListener('click', () => el.photoFileInput.click());
  el.removePhotoBtn.addEventListener('click', () => setDraftPhoto(null));

  el.photoFileInput.addEventListener('change', () => {
    const file = el.photoFileInput.files?.[0];
    el.photoFileInput.value = '';
    handlePhotoFileSelection(file);
  });
  el.photoCaptureInput.addEventListener('change', () => {
    const file = el.photoCaptureInput.files?.[0];
    el.photoCaptureInput.value = '';
    handlePhotoFileSelection(file);
  });

  el.photoDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.photoDropzone.classList.add('is-dragover');
  });
  el.photoDropzone.addEventListener('dragleave', () => {
    el.photoDropzone.classList.remove('is-dragover');
  });
  el.photoDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    el.photoDropzone.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handlePhotoFileSelection(file);
  });

  // Piece Count Chips
  el.puzzlePiecesInput.addEventListener('input', syncPieceChips);
  el.pieceChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-btn');
    if (!btn) return;
    el.puzzlePiecesInput.value = btn.dataset.pieces;
    syncPieceChips();
  });

  // Star Rating
  el.starPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('.star-btn');
    if (!btn) return;
    const val = Number(btn.dataset.star);
    setDraftRating(val === state.draftRating ? 0 : val);
  });
  el.starClearBtn.addEventListener('click', () => setDraftRating(0));

  // Delete Entry Confirmation
  el.deletePuzzleBtn.addEventListener('click', () => {
    el.deletePuzzleBtn.hidden = true;
    el.deleteConfirmInline.hidden = false;
  });
  el.cancelDeletePuzzleBtn.addEventListener('click', () => {
    el.deleteConfirmInline.hidden = true;
    el.deletePuzzleBtn.hidden = false;
  });
  el.confirmDeletePuzzleBtn.addEventListener('click', handleDeletePuzzle);

  // Scanner Dialog
  el.scannerDialogClose.addEventListener('click', closeScannerDialog);
  el.scannerDialog.addEventListener('cancel', () => stopScannerCamera());
  closeDialogOnBackdropClick(el.scannerDialog, closeScannerDialog);
  el.scannerTorchBtn.addEventListener('click', toggleScannerTorch);
  el.scannerFlipBtn.addEventListener('click', () => {
    state.scannerFacing = state.scannerFacing === 'environment' ? 'user' : 'environment';
    startScannerCamera();
  });
  el.scanFromImageBtn.addEventListener('click', () => el.scanImageInput.click());
  el.scanImageInput.addEventListener('change', () => {
    const file = el.scanImageInput.files?.[0];
    el.scanImageInput.value = '';
    handleScanFromImageFile(file);
  });
  el.manualLookupForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = normalizeBarcode(el.manualLookupInput.value);
    if (!code) return;
    handleBarcodeDetected({ code, format: inferBarcodeFormat(code) });
  });

  // Camera Dialog
  el.cameraDialogClose.addEventListener('click', closeCameraDialog);
  el.cameraCancelBtn.addEventListener('click', closeCameraDialog);
  el.cameraDialog.addEventListener('cancel', () => stopPhotoCamera());
  closeDialogOnBackdropClick(el.cameraDialog, closeCameraDialog);
  el.cameraFlipBtn.addEventListener('click', () => {
    state.cameraFacing = state.cameraFacing === 'environment' ? 'user' : 'environment';
    startPhotoCamera();
  });
  el.cameraNativeFallbackBtn.addEventListener('click', () => {
    closeCameraDialog();
    el.photoCaptureInput.click();
  });
  el.cameraShutterBtn.addEventListener('click', capturePhotoFromVideo);
  el.cameraRetakeBtn.addEventListener('click', startPhotoCamera);
  el.cameraUsePhotoBtn.addEventListener('click', () => {
    if (state.cameraPendingPhoto) {
      setDraftPhoto(state.cameraPendingPhoto);
      showToast(`Photo captured (${formatBytes(state.cameraPendingPhoto.approxBytes)})`);
    }
    closeCameraDialog();
  });

  // Detail Dialog
  el.detailDialogClose.addEventListener('click', () => el.detailDialog.close());
  closeDialogOnBackdropClick(el.detailDialog);
  el.detailDownloadPhotoBtn.addEventListener('click', downloadDetailPhoto);
  el.detailEditBtn.addEventListener('click', () => {
    const puzzle = state.puzzles.find((p) => p.id === state.activeDetailId);
    el.detailDialog.close();
    if (puzzle) openPuzzleDialog({ puzzle });
  });
  el.detailLogAgainBtn.addEventListener('click', () => {
    const puzzle = state.puzzles.find((p) => p.id === state.activeDetailId);
    el.detailDialog.close();
    if (puzzle) {
      openPuzzleDialog({
        prefill: {
          barcode: puzzle.barcode,
          barcodeFormat: puzzle.barcodeFormat,
          title: puzzle.title,
          brand: puzzle.brand,
          pieces: puzzle.pieces,
        },
      });
    }
  });
}

// Init
async function init() {
  bindEvents();
  try {
    state.puzzles = await loadPuzzles();
  } catch {
    state.puzzles = [];
    showToast('Could not read local storage.');
  }
  renderAll();
}

init();
