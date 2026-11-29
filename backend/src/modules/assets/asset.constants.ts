/** Allowed values mirror docs/design/data-dictionary.md → table `assets`. */
export const ASSET_OWNER_KINDS = [
  'APPLICATION',
  'SHOP',
  'CERTIFICATE',
  'PRODUCT',
  'RFQ',
  'LOT_STEP',
  'ARTICLE',
] as const;
export type AssetOwnerKind = (typeof ASSET_OWNER_KINDS)[number];

export const ASSET_PURPOSES = [
  'PROOF',
  'AVATAR',
  'GALLERY',
  'COVER',
  'INLINE',
  'ATTACHMENT',
  'SAMPLE',
] as const;
export type AssetPurpose = (typeof ASSET_PURPOSES)[number];

/**
 * Stored in the private bucket and only served through GET /assets/:id/content after an access check:
 * seller application proofs (UC-01/02), draft/hidden/internal article files (UC-27/28),
 * and RFQ sample images, which only the buyer and invited shops may see (UC-18/19).
 */
export const PRIVATE_OWNER_KINDS: ReadonlySet<string> = new Set<AssetOwnerKind>([
  'APPLICATION',
  'ARTICLE',
  'RFQ',
]);

export const MAX_ASSET_BYTES = 10 * 1024 * 1024; // 10 MB (data dictionary: 1..10_485_760)

export const IMAGE_MIMES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** File extension used in object keys, derived from the verified MIME type (never from the client's filename). */
export const EXTENSION_BY_MIME: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};
