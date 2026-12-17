/**
 * Hand-off of a quote request started on the home page (UC-18) to /rfqs/new.
 * The buyer may not be signed in yet, and signing in can reload the page, so the draft is kept in the
 * browser: text fields in sessionStorage, photos in IndexedDB (sessionStorage only holds a few MB of text).
 * Photos can be a company logo, so they are dropped once read, and ignored after a day.
 * Session expiry also uses an account- and route-specific slot, never the anonymous home handoff.
 */
export interface RfqDeliveryInput {
  provinceCode: string;
  wardCode: string;
  addressDetail: string;
  phone: string;
}

export interface RfqDraft {
  deliveryMethod?: 'PICKUP' | 'SHOP_DELIVERY';
  recipient?: RfqDeliveryInput;
  categoryId: string;
  description: string;
  quantity: number;
  /** ISO date, optional (UC-18: Ngày cần hàng). */
  neededBy?: string;
  photos: File[];
  unit?: string;
  quantityText?: string;
  deadline?: string;
  broadcast?: boolean;
  retainedAssetIds?: string[];
}

/** UC-18: Ảnh mẫu — 0 to 5 photos, JPG / PNG / WebP, each ≤ 10 MB. */
export const RFQ_PHOTO_MAX = 5;
export const RFQ_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const RFQ_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';

/** Example request per category, shown as the description placeholder (also on the home page starter). */
export const RFQ_EXAMPLES: Record<string, string> = {
  'cat-lamp':
    'VD: Chao đèn thả đan mắt cáo, đường kính 45 cm, cao 34 cm, mây hun mật ong, treo trên bàn ăn.',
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

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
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

function textKey(slot: string) {
  return slot === 'current' ? TEXT_KEY : TEXT_KEY + '.' + slot;
}

export async function saveRfqDraft(
  { photos, ...fields }: RfqDraft,
  slot = 'current',
): Promise<void> {
  const savedAt = Date.now();
  sessionStorage.setItem(textKey(slot), JSON.stringify({ ...fields, savedAt }));
  await withStore('readwrite', (store) => store.put({ savedAt, photos }, slot));
}

// Share a read across Strict Mode remounts, but never across accounts.
const inflight = new Map<string, Promise<RfqDraft | null>>();

export function takeRfqDraft(slot = 'current'): Promise<RfqDraft | null> {
  const current = inflight.get(slot);
  if (current) return current;
  const read = readAndClearDraft(slot).finally(() => inflight.delete(slot));
  inflight.set(slot, read);
  return read;
}

async function readAndClearDraft(slot: string): Promise<RfqDraft | null> {
  const raw = sessionStorage.getItem(textKey(slot));
  if (!raw) return null;
  const { savedAt, ...fields } = JSON.parse(raw) as Omit<RfqDraft, 'photos'> & { savedAt: number };
  const stored = await withStore<{ savedAt: number; photos: File[] } | undefined>(
    'readonly',
    (store) => store.get(slot),
  );
  if (stored?.savedAt === savedAt) await withStore('readwrite', (store) => store.delete(slot));
  sessionStorage.removeItem(textKey(slot));
  if (Date.now() - savedAt > MAX_AGE_MS) return null;
  return { ...fields, photos: stored?.savedAt === savedAt ? stored.photos : [] };
}
