/**
 * System-wide error codes. Source of truth: docs/design/error-codes.md §2.
 * Use-case codes (ERR-UCxx-yy) are written inline where they are thrown; keep both in sync with the doc.
 */
export const SysError = {
  /** 400 — malformed JSON or missing a required header (e.g. Idempotency-Key). */
  BAD_REQUEST: 'ERR-SYS-01',
  /** 429 — rate limit exceeded. */
  RATE_LIMITED: 'ERR-SYS-02',
  /** 409 — same Idempotency-Key with a different payload. */
  IDEMPOTENCY_CONFLICT: 'ERR-SYS-03',
  /** 500 — unexpected server error. */
  INTERNAL: 'ERR-SYS-04',
  /** 403 — signed in but not allowed (no use-case specific code applies). */
  FORBIDDEN: 'ERR-SYS-05',
  /** 404 — not found or outside the caller's scope. */
  NOT_FOUND: 'ERR-SYS-06',
  /** 422 — body, query or route parameter failed validation (details.errors lists each field). */
  VALIDATION: 'ERR-SYS-07',
  /** 422 — uploaded file has an unsupported type, mismatched content or is too large. */
  INVALID_FILE: 'ERR-SYS-08',
  /** 409 — unique constraint or concurrent update conflict (no use-case specific code applies). */
  CONFLICT: 'ERR-SYS-09',
} as const;

/** Use-case codes shared by cross-cutting guards. */
export const AuthError = {
  /** 401 — not signed in or session expired. */
  SESSION_EXPIRED: 'ERR-UC04-05',
  /** 403 — account has no seller permission yet. */
  NOT_A_SELLER: 'ERR-UC04-03',
  /** 403 — seller application sent but not approved (pending, needs revision or rejected). */
  APPLICATION_NOT_APPROVED: 'ERR-UC04-04',
  /** 403 — not an admin, or admin lacking the group needed to open the page. */
  NOT_AN_ADMIN: 'ERR-UC04-06',
  /** 403 — admin account is locked. */
  ADMIN_LOCKED: 'ERR-UC04-07',
  /** 403 — admin lacks the permission group for this action. */
  ADMIN_PERMISSION_MISSING: 'ERR-UC34-04',
} as const;
