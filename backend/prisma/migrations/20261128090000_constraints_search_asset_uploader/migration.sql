-- ============================================================================
-- Database rules that Prisma's schema language cannot express.
-- Everything is idempotent (IF NOT EXISTS / OR REPLACE) because some local DBs
-- already had parts of this applied by hand before it became a migration.
--
-- IMPORTANT for future migrations: Prisma does not model partial/expression
-- indexes or CHECK constraints. If a generated migration.sql contains
-- `DROP INDEX "uq_..."`, `DROP INDEX "idx_..._search"` or drops `chk_lots_single_source`,
-- delete those lines before committing.
-- ============================================================================

-- 1. Extensions (Cloud SQL runs no init scripts, so the migration owns them)
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. IMMUTABLE wrapper so unaccent() can be used in an index (unaccent itself is STABLE)
CREATE OR REPLACE FUNCTION f_unaccent(text)
  RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

-- 3. Case-insensitive unique email & a single SUPER_ADMIN
CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_email_lower
  ON accounts (LOWER(email));

CREATE UNIQUE INDEX IF NOT EXISTS uq_accounts_single_super_admin
  ON accounts (account_type)
  WHERE account_type = 'SUPER_ADMIN';

-- 4. At most one active application per account
CREATE UNIQUE INDEX IF NOT EXISTS uq_applications_active_per_account
  ON applications (account_id)
  WHERE status IN ('DRAFT', 'PENDING', 'NEEDS_REVISION');

-- 5. At most one PENDING shop change per shop
CREATE UNIQUE INDEX IF NOT EXISTS uq_shop_changes_pending_per_shop
  ON shop_changes (shop_id)
  WHERE status = 'PENDING';

-- 6. Case-insensitive unique category name
CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_name_lower
  ON categories (LOWER(name));

-- 7. Orders: one CUSTOM order per RFQ, idempotent checkout, one pending cancel request
CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_custom_rfq
  ON orders (rfq_id)
  WHERE kind = 'CUSTOM' AND rfq_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_buyer_idempotency
  ON orders (buyer_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cancel_requests_pending_per_order
  ON cancel_requests (order_id)
  WHERE state = 'PENDING_SHOP';

-- 8. A lot has exactly one source: a product XOR a custom order
ALTER TABLE lots DROP CONSTRAINT IF EXISTS chk_lots_single_source;
ALTER TABLE lots ADD CONSTRAINT chk_lots_single_source
  CHECK ((product_id IS NOT NULL)::int + (order_id IS NOT NULL)::int = 1);

-- 9. Unread notification count polling (UC-29)
CREATE INDEX IF NOT EXISTS idx_notifications_unread_by_user
  ON notifications (user_id)
  WHERE read_at IS NULL;

-- 10. Accent-insensitive Vietnamese search (UC-08, UC-10).
--     Query with: WHERE f_unaccent(lower(name)) % f_unaccent(lower($1))
--             or: WHERE f_unaccent(lower(name)) LIKE '%' || f_unaccent(lower($1)) || '%'
DROP INDEX IF EXISTS idx_products_name_trgm;
DROP INDEX IF EXISTS idx_shops_name_trgm;
CREATE INDEX IF NOT EXISTS idx_products_name_search
  ON products USING gin (f_unaccent(lower(name)) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_shops_name_search
  ON shops USING gin (f_unaccent(lower(name)) gin_trgm_ops);

-- 11. Who uploaded an asset (access control for files not yet attached to an owner)
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "uploaded_by" UUID;
ALTER TABLE "assets" DROP CONSTRAINT IF EXISTS "assets_uploaded_by_fkey";
ALTER TABLE "assets" ADD CONSTRAINT "assets_uploaded_by_fkey"
  FOREIGN KEY ("uploaded_by") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
