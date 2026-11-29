/**
 * Verifies that a file's bytes match the MIME type the client declared ("magic number" check),
 * so a renamed executable or HTML page cannot be stored as an image or a PDF.
 */
type Family = 'jpeg' | 'png' | 'webp' | 'pdf' | 'ole' | 'zip';

const FAMILY_BY_MIME: Readonly<Record<string, Family>> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'application/msword': 'ole',
  'application/vnd.ms-excel': 'ole',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'zip',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'zip',
};

const startsWith = (buf: Buffer, bytes: number[], offset = 0) =>
  buf.length >= offset + bytes.length && bytes.every((b, i) => buf[offset + i] === b);

export function detectFamily(buf: Buffer): Family | null {
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'webp'; // "RIFF" .... "WEBP"
  }
  if (startsWith(buf, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf'; // "%PDF-"
  if (startsWith(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return 'ole'; // .doc / .xls
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04])) return 'zip'; // .docx / .xlsx
  return null;
}

/** True when the declared MIME type is supported and the content really is of that type. */
export function contentMatchesMime(buf: Buffer, declaredMime: string): boolean {
  const expected = FAMILY_BY_MIME[declaredMime];
  return expected !== undefined && detectFamily(buf) === expected;
}
