/** Lowercase ASCII slug from Vietnamese text: "Xưởng Mây Tre Đức" → "xuong-may-tre-duc". */
export function slugify(text: string, maxLength = 160): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}
