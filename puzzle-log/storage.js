// Client-side persistence using IndexedDB (with localStorage fallback)

const DB_NAME = 'puzzle_log_db';
const DB_VERSION = 1;
const STORE_NAME = 'puzzles';
const FALLBACK_KEY = 'puzzle_log_entries_v1';

let dbPromise = null;
let usingFallback = false;

function openDb() {
  if (usingFallback) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      usingFallback = true;
      resolve(null);
      return;
    }

    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('completedDate', 'completedDate', { unique: false });
          store.createIndex('barcode', 'barcode', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        usingFallback = true;
        resolve(null);
      };
    } catch {
      usingFallback = true;
      resolve(null);
    }
  });

  return dbPromise;
}

function readFallback() {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallback(items) {
  localStorage.setItem(FALLBACK_KEY, JSON.stringify(items));
}

export function createPuzzleId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `puz_${crypto.randomUUID()}`;
  }
  return `puz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizePuzzleRecord(raw) {
  const nowIso = new Date().toISOString();
  const piecesNum = Number.parseInt(raw.pieces, 10);
  const ratingNum = Number.parseInt(raw.rating, 10);
  const missingNum = Number.parseInt(raw.missingPieces, 10);

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : createPuzzleId(),
    barcode: typeof raw.barcode === 'string' ? raw.barcode.trim() : '',
    barcodeFormat: typeof raw.barcodeFormat === 'string' ? raw.barcodeFormat.trim() : '',
    title: typeof raw.title === 'string' ? raw.title.trim() : '',
    brand: typeof raw.brand === 'string' ? raw.brand.trim() : '',
    pieces: Number.isFinite(piecesNum) && piecesNum > 0 ? piecesNum : null,
    completedDate: typeof raw.completedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.completedDate)
      ? raw.completedDate
      : todayLocalIso(),
    rating: Number.isFinite(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? ratingNum : 0,
    missingPieces: Number.isFinite(missingNum) && missingNum > 0 ? missingNum : 0,
    notes: typeof raw.notes === 'string' ? raw.notes.trim() : '',
    photoDataUrl: typeof raw.photoDataUrl === 'string' && raw.photoDataUrl.startsWith('data:image/') ? raw.photoDataUrl : '',
    thumbDataUrl: typeof raw.thumbDataUrl === 'string' && raw.thumbDataUrl.startsWith('data:image/') ? raw.thumbDataUrl : '',
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : nowIso,
  };
}

export function todayLocalIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function loadPuzzles() {
  const db = await openDb();
  if (!db) {
    return readFallback().map(normalizePuzzleRecord);
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? req.result : [];
      resolve(rows.map(normalizePuzzleRecord));
    };
    req.onerror = () => reject(req.error || new Error('Failed to read puzzles from IndexedDB'));
  });
}

export async function savePuzzle(puzzle) {
  const clean = normalizePuzzleRecord(puzzle);
  const db = await openDb();
  if (!db) {
    const items = readFallback().map(normalizePuzzleRecord);
    const idx = items.findIndex((p) => p.id === clean.id);
    if (idx >= 0) items[idx] = clean;
    else items.push(clean);
    writeFallback(items);
    return clean;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(clean);
    tx.oncomplete = () => resolve(clean);
    tx.onerror = () => reject(tx.error || new Error('Failed to save puzzle'));
  });
}

export async function saveManyPuzzles(puzzles) {
  const cleaned = puzzles.map(normalizePuzzleRecord);
  const db = await openDb();
  if (!db) {
    const existing = readFallback().map(normalizePuzzleRecord);
    const map = new Map(existing.map((item) => [item.id, item]));
    for (const p of cleaned) map.set(p.id, p);
    writeFallback(Array.from(map.values()));
    return cleaned;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const p of cleaned) {
      store.put(p);
    }
    tx.oncomplete = () => resolve(cleaned);
    tx.onerror = () => reject(tx.error || new Error('Failed to save puzzles'));
  });
}

export async function deletePuzzle(id) {
  const db = await openDb();
  if (!db) {
    const items = readFallback().filter((p) => p.id !== id);
    writeFallback(items);
    return;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete puzzle'));
  });
}

export async function clearAllPuzzles() {
  const db = await openDb();
  if (!db) {
    localStorage.removeItem(FALLBACK_KEY);
    return;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to clear puzzles'));
  });
}

export function estimateStorageBytes(puzzles) {
  let bytes = 0;
  for (const p of puzzles) {
    bytes += 320; // JSON metadata overhead
    if (p.photoDataUrl) bytes += Math.ceil((p.photoDataUrl.length * 3) / 4);
    if (p.thumbDataUrl) bytes += Math.ceil((p.thumbDataUrl.length * 3) / 4);
  }
  return bytes;
}
