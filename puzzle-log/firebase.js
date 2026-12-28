// Firebase Auth (Google Sign-In) + Firestore Enterprise sync client (zero build step ESM)

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  where,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

// Matches ../firebase-applet-config.json (public Firebase Web App routing identifiers)
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyB-YHO_Au8VUFR2xdJELFv12vDe6mRPQgk',
  appId: '1:349375045882:web:4d3cd7a4a2f3e38421e943',
  authDomain: 'sturdy-facet-mtpdm.firebaseapp.com',
  messagingSenderId: '349375045882',
  projectId: 'sturdy-facet-mtpdm',
  projectNumber: '349375045882',
  storageBucket: 'sturdy-facet-mtpdm.firebasestorage.app',
  version: '2',
  firestoreDatabaseId: 'puzzle-log-db',
};

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
let db = null;
try {
  db = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    FIREBASE_CONFIG.firestoreDatabaseId
  );
} catch {
  db = getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId);
}

const photoCache = new Map();

export function createPuzzleId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `puz_${crypto.randomUUID()}`;
  }
  return `puz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function todayLocalIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getStandaloneUrl() {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url;
}

export function isEmbeddedWebview() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function handleFirestoreError(error, operationType, path) {
  const u = auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
      providerInfo: u?.providerData?.map((p) => ({
        providerId: p.providerId,
        email: p.email,
      })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  const wrapped = new Error(JSON.stringify(errInfo));
  wrapped.code = error?.code || 'firestore-error';
  wrapped.firestoreInfo = errInfo;
  throw wrapped;
}

export function initFirebase() {
  return Promise.resolve({ app, auth, db, config: FIREBASE_CONFIG });
}

export function getCurrentUser() {
  return auth.currentUser || null;
}

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

/**
 * Invokes signInWithPopup synchronously inside the user's tap/click call stack
 * (no preceding await) so iOS Safari preserves user-gesture popup permission.
 */
export function signInWithGoogle() {
  const standaloneUrl = getStandaloneUrl();
  if (window.location.hostname === '127.0.0.1') {
    window.location.replace(standaloneUrl.toString());
    return Promise.resolve(null);
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provider).then((cred) => cred.user);
}

export async function signOutUser() {
  photoCache.clear();
  await signOut(auth);
}

function toTimestamp(value) {
  if (value instanceof Timestamp) return value;
  if (value && typeof value.toDate === 'function') {
    return Timestamp.fromDate(value.toDate());
  }
  if (typeof value === 'string' && value) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) {
      return Timestamp.fromMillis(parsed);
    }
  }
  return Timestamp.now();
}

function timestampToIso(value) {
  if (value && typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value) return value;
  return new Date().toISOString();
}

export function normalizePuzzleDoc(id, data) {
  const piecesNum = Number.parseInt(data.pieces, 10);
  const ratingNum = Number.parseInt(data.rating, 10);
  const missingNum = Number.parseInt(data.missingPieces, 10);
  const thumbDataUrl = typeof data.thumbDataUrl === 'string' && data.thumbDataUrl.startsWith('data:image/jpeg;base64,')
    ? data.thumbDataUrl
    : '';

  return {
    id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    barcode: typeof data.barcode === 'string' ? data.barcode.trim().slice(0, 48) : '',
    barcodeFormat: typeof data.barcodeFormat === 'string' ? data.barcodeFormat.trim().slice(0, 24) : '',
    title: typeof data.title === 'string' ? data.title.trim().slice(0, 120) : '',
    brand: typeof data.brand === 'string' ? data.brand.trim().slice(0, 80) : '',
    pieces: Number.isFinite(piecesNum) && piecesNum > 0 ? Math.min(100000, piecesNum) : null,
    completedDate: typeof data.completedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.completedDate)
      ? data.completedDate
      : todayLocalIso(),
    rating: Number.isFinite(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? ratingNum : 0,
    missingPieces: Number.isFinite(missingNum) && missingNum > 0 ? Math.min(999, missingNum) : 0,
    notes: typeof data.notes === 'string' ? data.notes.trim().slice(0, 600) : '',
    thumbDataUrl,
    hasPhoto: Boolean(data.hasPhoto && thumbDataUrl),
    photoDataUrl: photoCache.get(id) || '',
    createdAtTs: toTimestamp(data.createdAt),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function buildFirestorePuzzlePayload(user, record, { existingCreatedAtTs = null } = {}) {
  const piecesInt = Number.isFinite(Number.parseInt(record.pieces, 10)) && Number.parseInt(record.pieces, 10) > 0
    ? Math.min(100000, Number.parseInt(record.pieces, 10))
    : 0;
  const ratingInt = Number.isFinite(Number.parseInt(record.rating, 10))
    ? Math.max(0, Math.min(5, Number.parseInt(record.rating, 10)))
    : 0;
  const missingInt = Number.isFinite(Number.parseInt(record.missingPieces, 10))
    ? Math.max(0, Math.min(999, Number.parseInt(record.missingPieces, 10)))
    : 0;

  const thumb = typeof record.thumbDataUrl === 'string' && record.thumbDataUrl.startsWith('data:image/jpeg;base64,')
    ? record.thumbDataUrl.slice(0, 120000)
    : '';
  const hasPhoto = Boolean(record.photoDataUrl || record.hasPhoto) && Boolean(thumb);

  return {
    ownerId: user.uid,
    barcode: String(record.barcode || '').trim().slice(0, 48),
    barcodeFormat: String(record.barcodeFormat || '').trim().slice(0, 24),
    title: String(record.title || '').trim().slice(0, 120),
    brand: String(record.brand || '').trim().slice(0, 80),
    pieces: piecesInt,
    completedDate: /^\d{4}-\d{2}-\d{2}$/.test(record.completedDate || '') ? record.completedDate : todayLocalIso(),
    rating: ratingInt,
    missingPieces: missingInt,
    notes: String(record.notes || '').trim().slice(0, 600),
    thumbDataUrl: thumb,
    hasPhoto,
    createdAt: existingCreatedAtTs ? toTimestamp(existingCreatedAtTs) : toTimestamp(record.createdAt),
    updatedAt: Timestamp.now(),
  };
}

/**
 * Subscribe to the signed-in user's puzzles in real time.
 * Always call inside onAuthStateChanged and unsubscribe on sign-out.
 */
export function subscribeUserPuzzles(user, { onData, onError }) {
  if (!db || !user) return () => {};
  const q = query(collection(db, 'puzzles'), where('ownerId', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = [];
      snapshot.forEach((docSnap) => {
        items.push(normalizePuzzleDoc(docSnap.id, docSnap.data()));
      });
      onData(items, snapshot.metadata);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'puzzles');
      } catch (wrapped) {
        onError?.(wrapped, err);
      }
    }
  );
}

/**
 * Lazy-load a full compressed puzzle photo from puzzle_photos/{puzzleId}.
 */
export async function fetchPuzzlePhoto(puzzleId) {
  if (!db || !puzzleId) return '';
  if (photoCache.has(puzzleId)) {
    return photoCache.get(puzzleId);
  }
  const path = `puzzle_photos/${puzzleId}`;
  try {
    const snap = await getDoc(doc(db, 'puzzle_photos', puzzleId));
    if (!snap.exists()) return '';
    const dataUrl = snap.data()?.photoDataUrl || '';
    if (dataUrl) photoCache.set(puzzleId, dataUrl);
    return dataUrl;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

/**
 * Create or update a puzzle entry + its full photo document atomically.
 */
export async function saveCloudPuzzle(
  user,
  record,
  { isUpdate = false, existingCreatedAtTs = null, existingHasPhoto = false, photoChanged = false } = {}
) {
  const puzzleId = record.id || createPuzzleId();
  const puzzlePayload = buildFirestorePuzzlePayload(user, record, { existingCreatedAtTs });
  const batch = writeBatch(db);
  const puzzleRef = doc(db, 'puzzles', puzzleId);
  const photoRef = doc(db, 'puzzle_photos', puzzleId);

  batch.set(puzzleRef, puzzlePayload);

  if (photoChanged) {
    if (record.photoDataUrl && record.photoDataUrl.startsWith('data:image/jpeg;base64,') && record.photoDataUrl.length > 23) {
      if (record.photoDataUrl.length > 750000) {
        throw new Error('Compressed photo is still too large for Firestore. Please choose a smaller image.');
      }
      batch.set(photoRef, {
        ownerId: user.uid,
        puzzleId,
        photoDataUrl: record.photoDataUrl,
        updatedAt: Timestamp.now(),
      });
      photoCache.set(puzzleId, record.photoDataUrl);
    } else if (isUpdate && existingHasPhoto) {
      batch.delete(photoRef);
      photoCache.delete(puzzleId);
    }
  }

  try {
    await batch.commit();
    return puzzleId;
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `puzzles/${puzzleId}`);
  }
}

/**
 * Batch-save multiple puzzles (used for sample loading & JSON backup import).
 * Preserves existing createdAtTs for any matching puzzle IDs so updates satisfy immutability rules.
 */
export async function saveManyCloudPuzzles(user, records, existingPuzzles = []) {
  if (!records || records.length === 0) return;

  const existingById = new Map(existingPuzzles.map((p) => [p.id, p]));

  // Firestore batch max is 500 ops; each puzzle takes up to 2 ops (doc + photo)
  const chunkSize = 150;
  for (let i = 0; i < records.length; i += chunkSize) {
    const slice = records.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const raw of slice) {
      const id = raw.id || createPuzzleId();
      const existing = existingById.get(id);
      const payload = buildFirestorePuzzlePayload(user, raw, {
        existingCreatedAtTs: existing?.createdAtTs || null,
      });
      batch.set(doc(db, 'puzzles', id), payload);
      if (
        raw.photoDataUrl
        && raw.photoDataUrl.startsWith('data:image/jpeg;base64,')
        && raw.photoDataUrl.length > 23
        && raw.photoDataUrl.length <= 750000
      ) {
        batch.set(doc(db, 'puzzle_photos', id), {
          ownerId: user.uid,
          puzzleId: id,
          photoDataUrl: raw.photoDataUrl,
          updatedAt: Timestamp.now(),
        });
        photoCache.set(id, raw.photoDataUrl);
      }
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'puzzles');
    }
  }
}

export async function deleteCloudPuzzle(puzzleId, { hasPhoto = true } = {}) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'puzzles', puzzleId));
  if (hasPhoto) {
    batch.delete(doc(db, 'puzzle_photos', puzzleId));
  }
  photoCache.delete(puzzleId);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `puzzles/${puzzleId}`);
  }
}

export async function clearAllCloudPuzzles(puzzles) {
  if (!puzzles || puzzles.length === 0) return;
  const chunkSize = 150;
  for (let i = 0; i < puzzles.length; i += chunkSize) {
    const slice = puzzles.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const p of slice) {
      batch.delete(doc(db, 'puzzles', p.id));
      if (p.hasPhoto) {
        batch.delete(doc(db, 'puzzle_photos', p.id));
      }
      photoCache.delete(p.id);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'puzzles');
    }
  }
}

export function estimateCloudBytes(puzzles) {
  let bytes = 0;
  for (const p of puzzles) {
    bytes += 420;
    if (p.thumbDataUrl) bytes += Math.ceil((p.thumbDataUrl.length * 3) / 4);
    if (p.hasPhoto) bytes += 160 * 1024; // typical compressed full photo
  }
  return bytes;
}
