/**
 * Deterministic default-avatar styling shared by Arc `Avatar` and `UserMenu`.
 * Uses 4 muted natural gradients from vCraft's Phú Vinh palette and 2-letter Vietnamese initials.
 */
export type AvatarTone = 'lotus' | 'bamboo' | 'rattan' | 'terracotta';

const TONES: readonly AvatarTone[] = ['lotus', 'bamboo', 'rattan', 'terracotta'];

/** Extracts up to 2 uppercase initials (first word + last word: "Nguyễn Văn Vinh" → "NV"). */
export function avatarInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0][0].toLocaleUpperCase('vi-VN');
  const first = words[0][0];
  const last = words[words.length - 1][0];
  return `${first}${last}`.toLocaleUpperCase('vi-VN');
}

/** Stable hash so the same person always keeps the same natural tone across reloads and surfaces. */
export function avatarToneFor(seed: string): AvatarTone {
  const key = seed.trim().toLocaleLowerCase('vi-VN');
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return TONES[(hash >>> 0) % TONES.length];
}
