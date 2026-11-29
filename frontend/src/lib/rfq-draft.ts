/**
 * Hand-off of a quote request started on the home page (UC-18) to /rfqs/new.
 * The buyer may not be signed in yet, and signing in can reload the page, so the draft is kept in the
 * browser: text fields in sessionStorage, photos in IndexedDB (sessionStorage only holds a few MB of text).
 * Photos can be a company logo, so they are dropped once read, and ignored after a day.
 * TODO(UC-18): /rfqs/new calls takeRfqDraft() to prefill the form.
 */
export interface RfqDraft {
  categoryId: string;
  description: string;
  quantity: number;
  /** ISO date, optional (UC-18: Ngày cần hàng). */
  neededBy?: string;
  photos: File[];
}

/** UC-18: Ảnh mẫu — 0 to 5 photos, JPG / PNG / WebP, each ≤ 10 MB. */
export const RFQ_PHOTO_MAX = 5;
export const RFQ_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const RFQ_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';

/** Example request per category, shown as the description placeholder (also on the home page starter). */
export const RFQ_EXAMPLES: Record<string, string> = {
  'cat-lamp': 'VD: Chao đèn thả đan mắt cáo, đường kính 45 cm, cao 34 cm, mây hun mật ong, treo trên bàn ăn.',
  'cat-tray': 'VD: Khay trà chữ nhật 40 × 28 cm, viền cuốn, tre tự nhiên, có quai cầm.',
  'cat-basket': 'VD: Giỏ đựng chăn có nắp, đường kính 45 cm, cao 50 cm, đan nong mốt.',
  'cat-furniture': 'VD: Ghế bành mây cho quán cà phê, tựa cao 80 cm, đệm vải màu be.',
  'cat-gift': 'VD: Hộp quà đan tay 20 × 20 cm, khắc logo công ty trên nắp.',
};

const TEXT_KEY = 'vcraft.rfqDraft.v1';
const DB_NAME = 'vcraft';
const STORE = 'rfqDraftPhotos';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function saveRfqDraft({ photos, ...fields }: RfqDraft): Promise<void> {
  const savedAt = Date.now();
  sessionStorage.setItem(TEXT_KEY, JSON.stringify({ ...fields, savedAt }));
  await withStore('readwrite', (s) => s.put({ savedAt, photos }, 'current'));
}

/**
 * Reads the draft once and clears it. Returns null when there is none or it is older than a day.
 * Calls made while a read is in flight share it: React StrictMode mounts effects twice in development,
 * and a second, separate read would find the draft already cleared.
 */
let inflight: Promise<RfqDraft | null> | null = null;

export function takeRfqDraft(): Promise<RfqDraft | null> {
  inflight ??= readAndClearDraft().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function readAndClearDraft(): Promise<RfqDraft | null> {
  const raw = sessionStorage.getItem(TEXT_KEY);
  sessionStorage.removeItem(TEXT_KEY);
  const stored = await withStore<{ savedAt: number; photos: File[] } | undefined>('readonly', (s) => s.get('current'));
  await withStore('readwrite', (s) => s.delete('current'));
  if (!raw) return null;
  const fields = JSON.parse(raw) as Omit<RfqDraft, 'photos'> & { savedAt: number };
  if (Date.now() - fields.savedAt > MAX_AGE_MS) return null;
  const photos = stored && stored.savedAt === fields.savedAt ? stored.photos : [];
  return { categoryId: fields.categoryId, description: fields.description, quantity: fields.quantity, neededBy: fields.neededBy, photos };
}
