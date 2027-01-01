/** UC-09 form rules, free of imports so `node --test` can load them (tests/seller-products.test.mjs). */
export type ProductKind = 'READY' | 'CUSTOM_ONLY';
export type ProductVisibility = 'DRAFT' | 'PUBLISHED' | 'HIDDEN';

/** UC-09 Data Fields. */
export const LIMITS = {
  name: 150,
  description: 2000,
  images: 10,
  imageBytes: 10 * 1024 * 1024,
  /** Largest value the API stores for quantity, weight and size. */
  int: 2_147_483_647,
} as const;

export interface ProductValues {
  kind: ProductKind;
  name: string;
  categoryId: string;
  description: string;
  price: number | null;
  qty: string;
  weightGram: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
}

/** What the form needs to know about the stored product; `null` while creating one. */
export interface SavedProduct {
  kind: ProductKind;
  availableQty: number;
}

export interface ProductInput {
  name?: string;
  kind?: ProductKind;
  categoryId?: string | null;
  description?: string | null;
  price?: number | null;
  availableQty?: number | null;
  expectedAvailableQty?: number;
  weightGram?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  imageAssetIds?: string[];
  visibility?: ProductVisibility;
}

/** Field key → inline message. Keys follow the API `details.fields` keys. */
export type FieldErrors = Record<string, string>;

const FIELD_COPY: Record<string, string> = {
  name: 'Nhập tên sản phẩm.',
  kind: 'Chọn loại sản phẩm.',
  categoryId: 'Phân loại này không còn dùng được. Chọn phân loại khác.',
  description: `Tối đa ${LIMITS.description} ký tự.`,
  price: 'Giá là số nguyên lớn hơn 0.',
  availableQty: 'Số lượng là số nguyên từ 0.',
  weightGram: 'Cân nặng là số nguyên lớn hơn 0.',
  lengthCm: 'Nhập số nguyên lớn hơn 0.',
  widthCm: 'Nhập số nguyên lớn hơn 0.',
  heightCm: 'Nhập số nguyên lớn hơn 0.',
};
const NAME_TOO_LONG = `Tối đa ${LIMITS.name} ký tự.`;

/** BR-6: `details.missing` of ERR-UC09-03 → the field to mark. */
const MISSING_COPY: Record<string, FieldErrors> = {
  category: { categoryId: 'Chọn phân loại.' },
  description: { description: 'Nhập mô tả sản phẩm.' },
  images: { imageAssetIds: 'Thêm ít nhất 1 ảnh.' },
  price: { price: 'Nhập giá.' },
  availableQty: { availableQty: 'Nhập số lượng còn bán.' },
  weightGram: { weightGram: 'Nhập cân nặng.' },
  dimensions: {
    lengthCm: 'Nhập đủ dài, rộng, cao.',
    widthCm: 'Nhập đủ dài, rộng, cao.',
    heightCm: 'Nhập đủ dài, rộng, cao.',
  },
};

const PACKAGE_FIELDS = ['weightGram', 'lengthCm', 'widthCm', 'heightCm'] as const;
const toNumber = (text: string) => (text.trim() ? Number(text) : null);

/** Alt-01, the same rules as SellerProductsService. Empty fields are fine for a draft. */
export function validateProduct(v: ProductValues): FieldErrors {
  const errors: FieldErrors = {};
  const name = v.name.trim();
  if (!name) errors.name = FIELD_COPY.name;
  else if (name.length > LIMITS.name) errors.name = NAME_TOO_LONG;
  if (v.description.trim().length > LIMITS.description) errors.description = FIELD_COPY.description;
  if (v.kind !== 'READY') return errors;

  if (v.price !== null && (!Number.isSafeInteger(v.price) || v.price < 1)) {
    errors.price = FIELD_COPY.price;
  }
  const qty = toNumber(v.qty);
  if (qty !== null && (!Number.isInteger(qty) || qty < 0 || qty > LIMITS.int)) {
    errors.availableQty = FIELD_COPY.availableQty;
  }
  for (const field of PACKAGE_FIELDS) {
    const value = toNumber(v[field]);
    if (value !== null && (!Number.isInteger(value) || value < 1 || value > LIMITS.int)) {
      errors[field] = FIELD_COPY[field];
    }
  }
  return errors;
}

/**
 * BR-13: the quantity is sent only when the artisan changed it, together with the number the form was
 * opened with, so a purchase made meanwhile is never overwritten.
 */
export function toInput(
  v: ProductValues,
  imageAssetIds: string[],
  saved: SavedProduct | null,
): ProductInput {
  const input: ProductInput = {
    name: v.name.trim(),
    kind: v.kind,
    categoryId: v.categoryId || null,
    description: v.description.trim() || null,
    imageAssetIds,
  };
  if (v.kind !== 'READY') return input;

  input.price = v.price;
  for (const field of PACKAGE_FIELDS) input[field] = toNumber(v[field]);
  const qty = toNumber(v.qty);
  if (saved?.kind !== 'READY') input.availableQty = qty;
  else if (qty !== saved.availableQty) {
    input.availableQty = qty;
    input.expectedAvailableQty = saved.availableQty;
  }
  return input;
}

/** Marks the fields named by ERR-UC09-01, 02 (`fields`) and 03 (`missing`). */
export function serverFieldErrors(details: Record<string, unknown> | undefined): FieldErrors {
  const errors: FieldErrors = {};
  const fields = (details?.fields ?? {}) as Record<string, string>;
  for (const [key, reason] of Object.entries(fields)) {
    if (key === 'name' && reason === 'tooLong') errors.name = NAME_TOO_LONG;
    else errors[key] = FIELD_COPY[key] ?? 'Giá trị không hợp lệ.';
  }
  const missing = Array.isArray(details?.missing) ? details.missing : [];
  for (const key of missing) Object.assign(errors, MISSING_COPY[String(key)]);
  return errors;
}
