-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('BUYER', 'ARTISAN', 'ADMIN', 'SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "AdminStatus" AS ENUM ('ACTIVE', 'LOCKED');

-- CreateEnum
CREATE TYPE "PermissionGroup" AS ENUM ('MODERATION_CATALOG', 'NEWS', 'TRANSACTION_MONITORING');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('DRAFT', 'PENDING', 'NEEDS_REVISION', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ShopStatus" AS ENUM ('PREPARING', 'ACTIVE', 'PAUSED');

-- CreateEnum
CREATE TYPE "ShopChangeStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CertificateVerification" AS ENUM ('SELF_PROVIDED', 'VERIFIED');

-- CreateEnum
CREATE TYPE "DeliveryMethod" AS ENUM ('PICKUP', 'SHOP_DELIVERY', 'GHN');

-- CreateEnum
CREATE TYPE "CategoryStatus" AS ENUM ('PUBLISHED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "ProductKind" AS ENUM ('READY', 'CUSTOM_ONLY');

-- CreateEnum
CREATE TYPE "ProductVisibility" AS ENUM ('DRAFT', 'PUBLISHED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "VisitMode" AS ENUM ('OFF', 'ALWAYS_ON', 'SCHEDULED');

-- CreateEnum
CREATE TYPE "LotState" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'SHIPPED');

-- CreateEnum
CREATE TYPE "RfqSource" AS ENUM ('FROM_PRODUCT', 'DIRECT_SHOP', 'BROADCAST_CATEGORY');

-- CreateEnum
CREATE TYPE "RfqStatus" AS ENUM ('DRAFT', 'SENT', 'RECEIVING_QUOTES', 'ACCEPTED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RfqExpiredReason" AS ENUM ('RESPONSE_TIMEOUT', 'SHOP_DECLINED', 'ALL_SHOPS_DECLINED', 'DEADLINE_PASSED', 'ALL_QUOTES_EXPIRED');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'QUOTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "DeclineReason" AS ENUM ('CANNOT_MAKE_DESIGN', 'INSUFFICIENT_CAPACITY', 'TIGHT_DEADLINE', 'OTHER');

-- CreateEnum
CREATE TYPE "UpdateRequestStatus" AS ENUM ('PENDING', 'FULFILLED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "QuoteStatus" AS ENUM ('VALID', 'EXPIRED', 'CLOSED', 'ACCEPTED');

-- CreateEnum
CREATE TYPE "OrderKind" AS ENUM ('READY', 'CUSTOM');

-- CreateEnum
CREATE TYPE "ReadyOrderState" AS ENUM ('PENDING_PAYMENT', 'PENDING_CONFIRM', 'PREPARING', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CustomOrderState" AS ENUM ('PENDING_PRODUCTION', 'IN_PRODUCTION', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('COD', 'ZALOPAY', 'VNPAY');

-- CreateEnum
CREATE TYPE "PaymentState" AS ENUM ('UNPAID', 'DEPOSIT_PAID', 'PAID', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('FULL_ORDER', 'DEPOSIT');

-- CreateEnum
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('INITIATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RefundState" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "CancelRequestState" AS ENUM ('PENDING_SHOP', 'SHOP_APPROVED', 'SHOP_REJECTED', 'WITHDRAWN', 'AUTO_CLOSED');

-- CreateEnum
CREATE TYPE "DepositHandling" AS ENUM ('KEEP', 'REFUND');

-- CreateEnum
CREATE TYPE "ArticleCategory" AS ENUM ('MARKET_MATERIAL', 'INFRASTRUCTURE_OPS', 'POLICY_REGULATION', 'VILLAGE_EVENT', 'GENERAL_NOTICE');

-- CreateEnum
CREATE TYPE "ArticleAudience" AS ENUM ('PUBLIC', 'INTERNAL');

-- CreateEnum
CREATE TYPE "ArticleState" AS ENUM ('DRAFT', 'PUBLISHED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "EventDispatchStatus" AS ENUM ('PENDING', 'DISPATCHED', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationArea" AS ENUM ('BUYER', 'SELLER', 'ADMIN');

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "password_hash" VARCHAR(255),
    "full_name" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(10),
    "account_type" "AccountType" NOT NULL DEFAULT 'BUYER',
    "admin_status" "AdminStatus",
    "failed_login_attempts" SMALLINT NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_grants" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "permission_group" "PermissionGroup" NOT NULL,

    CONSTRAINT "admin_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "last_active_at" TIMESTAMPTZ(6) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'DRAFT',
    "shop_name" VARCHAR(150),
    "proposed_address" VARCHAR(200),
    "private_phone" VARCHAR(10),
    "started_year" SMALLINT,
    "intro" VARCHAR(500),
    "decision_reason" VARCHAR(500),
    "reviewer_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_at" TIMESTAMPTZ(6),
    "decided_at" TIMESTAMPTZ(6),

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shops" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(180) NOT NULL,
    "address" VARCHAR(200) NOT NULL,
    "started_year" SMALLINT,
    "story" VARCHAR(2000),
    "public_phones" JSONB NOT NULL DEFAULT '[]',
    "status" "ShopStatus" NOT NULL DEFAULT 'PREPARING',
    "accepts_requests" BOOLEAN NOT NULL DEFAULT true,
    "visit_mode" "VisitMode" NOT NULL DEFAULT 'OFF',
    "visit_note" VARCHAR(300),
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "first_opened_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shop_changes" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "proposed_name" VARCHAR(150),
    "proposed_address" VARCHAR(200),
    "proposed_latitude" DECIMAL(9,6),
    "proposed_longitude" DECIMAL(9,6),
    "status" "ShopChangeStatus" NOT NULL DEFAULT 'PENDING',
    "reviewer_id" UUID,
    "reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(6),

    CONSTRAINT "shop_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certificates" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "verification" "CertificateVerification" NOT NULL DEFAULT 'SELF_PROVIDED',
    "verified_by" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_options" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "method" "DeliveryMethod" NOT NULL,
    "fee" BIGINT NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "delivery_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "status" "CategoryStatus" NOT NULL DEFAULT 'PUBLISHED',
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "category_id" UUID,
    "name" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(180) NOT NULL,
    "description" VARCHAR(2000),
    "kind" "ProductKind" NOT NULL,
    "price" BIGINT,
    "available_qty" INTEGER NOT NULL DEFAULT 0,
    "visibility" "ProductVisibility" NOT NULL DEFAULT 'DRAFT',
    "ever_published" BOOLEAN NOT NULL DEFAULT false,
    "weight_gram" INTEGER,
    "length_cm" INTEGER,
    "width_cm" INTEGER,
    "height_cm" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_hours" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "weekday" SMALLINT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "opens" TIME(0) NOT NULL,
    "closes" TIME(0) NOT NULL,

    CONSTRAINT "weekly_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "closures" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "whole_day" BOOLEAN NOT NULL DEFAULT true,
    "start_time" TIME(0),
    "end_time" TIME(0),
    "private_reason" VARCHAR(100),

    CONSTRAINT "closures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lots" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "product_id" UUID,
    "order_id" UUID,
    "category_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "qr_token" VARCHAR(64) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(1000),
    "start_date" DATE NOT NULL,
    "quantity" INTEGER NOT NULL,
    "state" "LotState" NOT NULL DEFAULT 'IN_PROGRESS',
    "ever_completed" BOOLEAN NOT NULL DEFAULT false,
    "reopened_at" TIMESTAMPTZ(6),
    "list_on_product" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lot_steps" (
    "id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "step_date" DATE NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_edited" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lot_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corrections" (
    "id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "step_id" UUID,
    "body" VARCHAR(1000) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfqs" (
    "id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "source" "RfqSource" NOT NULL,
    "target_shop_id" UUID,
    "sample_product_id" UUID,
    "sample_product_snapshot" JSONB,
    "category_id" UUID,
    "code" VARCHAR(20) NOT NULL,
    "specifications" VARCHAR(2000) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "delivery_method" "DeliveryMethod" NOT NULL,
    "recipient_snapshot" JSONB,
    "desired_date" DATE,
    "first_sent_at" TIMESTAMPTZ(6),
    "deadline" TIMESTAMPTZ(6),
    "status" "RfqStatus" NOT NULL DEFAULT 'DRAFT',
    "extension_count" SMALLINT NOT NULL DEFAULT 0,
    "expired_reason" "RfqExpiredReason",
    "cancel_reason" VARCHAR(300),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rfqs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_events" (
    "id" UUID NOT NULL,
    "rfq_id" UUID NOT NULL,
    "actor_id" UUID,
    "action" VARCHAR(50) NOT NULL,
    "from_state" "RfqStatus",
    "to_state" "RfqStatus" NOT NULL,
    "reason" VARCHAR(500),
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rfq_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "rfq_id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "decline_reason" "DeclineReason",
    "decline_note" VARCHAR(300),
    "reminded_at" TIMESTAMPTZ(6),
    "update_request_status" "UpdateRequestStatus",
    "update_requested_at" TIMESTAMPTZ(6),
    "update_deadline" TIMESTAMPTZ(6),

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotes" (
    "id" UUID NOT NULL,
    "invitation_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "unit_price" BIGINT NOT NULL,
    "shipping_fee" BIGINT NOT NULL DEFAULT 0,
    "lead_time" SMALLINT NOT NULL,
    "deposit_percent" SMALLINT NOT NULL,
    "deposit_deadline_days" SMALLINT,
    "valid_until" TIMESTAMPTZ(6) NOT NULL,
    "status" "QuoteStatus" NOT NULL DEFAULT 'VALID',
    "terms" VARCHAR(500),
    "reminded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "kind" "OrderKind" NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "rfq_id" UUID,
    "quote_id" UUID,
    "state" VARCHAR(30) NOT NULL,
    "payment_method" "PaymentMethod",
    "payment_state" "PaymentState" NOT NULL DEFAULT 'UNPAID',
    "delivery_method" "DeliveryMethod" NOT NULL,
    "recipient_snapshot" JSONB NOT NULL,
    "delivery_snapshot" JSONB NOT NULL,
    "note" VARCHAR(500),
    "shipping_note" VARCHAR(200),
    "amount" BIGINT NOT NULL,
    "deposit_due" BIGINT NOT NULL DEFAULT 0,
    "payment_due_at" TIMESTAMPTZ(6),
    "deposit_due_at" TIMESTAMPTZ(6),
    "confirm_due_at" TIMESTAMPTZ(6),
    "balance_collected_at" TIMESTAMPTZ(6),
    "idempotency_key" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivered_at" TIMESTAMPTZ(6),

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_lines" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID,
    "product_snapshot" JSONB NOT NULL,
    "specification" VARCHAR(2000),
    "quantity" INTEGER NOT NULL,
    "unit_price" BIGINT NOT NULL,
    "restocked_qty" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_attempts" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "provider" VARCHAR(20) NOT NULL,
    "reference" VARCHAR(100) NOT NULL,
    "purpose" "PaymentPurpose" NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'INITIATED',
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "reason" VARCHAR(50) NOT NULL,
    "idempotency_key" VARCHAR(120) NOT NULL,
    "amount" BIGINT NOT NULL,
    "provider_ref" VARCHAR(100),
    "state" "RefundState" NOT NULL DEFAULT 'PENDING',
    "retry_count" SMALLINT NOT NULL DEFAULT 0,
    "next_retry_at" TIMESTAMPTZ(6),
    "last_error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cancel_requests" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "state" "CancelRequestState" NOT NULL DEFAULT 'PENDING_SHOP',
    "deposit_handling" "DepositHandling",
    "decision_reason" VARCHAR(500),
    "resolved_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "cancel_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_events" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "actor_id" UUID,
    "action" VARCHAR(50) NOT NULL,
    "from_state" VARCHAR(30),
    "to_state" VARCHAR(30) NOT NULL,
    "reason" VARCHAR(500),
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "articles" (
    "id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "published_by" UUID,
    "title" VARCHAR(150) NOT NULL,
    "category" "ArticleCategory",
    "rich_body" TEXT,
    "audience" "ArticleAudience" NOT NULL DEFAULT 'INTERNAL',
    "state" "ArticleState" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "first_published_at" TIMESTAMPTZ(6),
    "content_updated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assets" (
    "id" UUID NOT NULL,
    "object_key" VARCHAR(255) NOT NULL,
    "thumbnail_key" VARCHAR(255),
    "original_filename" VARCHAR(255) NOT NULL,
    "mime" VARCHAR(100) NOT NULL,
    "size" INTEGER NOT NULL,
    "owner_kind" VARCHAR(40) NOT NULL,
    "owner_id" UUID,
    "purpose" VARCHAR(40) NOT NULL,
    "position" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "kind" VARCHAR(60) NOT NULL,
    "subject_type" VARCHAR(40) NOT NULL,
    "subject_id" UUID NOT NULL,
    "operation_key" VARCHAR(150) NOT NULL,
    "actor_id" UUID,
    "before_state" VARCHAR(40),
    "after_state" VARCHAR(40),
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recipients_snapshot" JSONB NOT NULL,
    "dispatch_status" "EventDispatchStatus" NOT NULL DEFAULT 'PENDING',
    "dispatched_at" TIMESTAMPTZ(6),
    "retry_count" SMALLINT NOT NULL DEFAULT 0,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "template" VARCHAR(30) NOT NULL,
    "area" "NotificationArea" NOT NULL,
    "target_type" VARCHAR(40) NOT NULL,
    "target_id" UUID NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "body" VARCHAR(500) NOT NULL,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "accounts_email_key" ON "accounts"("email");

-- CreateIndex
CREATE UNIQUE INDEX "admin_grants_account_id_permission_group_key" ON "admin_grants"("account_id", "permission_group");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_account_id_revoked_at_idx" ON "sessions"("account_id", "revoked_at");

-- CreateIndex
CREATE INDEX "applications_status_submitted_at_idx" ON "applications"("status", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "applications_account_id_revision_key" ON "applications"("account_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "shops_owner_id_key" ON "shops"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "shops_slug_key" ON "shops"("slug");

-- CreateIndex
CREATE INDEX "shops_status_first_opened_at_idx" ON "shops"("status", "first_opened_at" DESC);

-- CreateIndex
CREATE INDEX "shop_changes_shop_id_status_idx" ON "shop_changes"("shop_id", "status");

-- CreateIndex
CREATE INDEX "certificates_shop_id_idx" ON "certificates"("shop_id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_options_shop_id_method_key" ON "delivery_options"("shop_id", "method");

-- CreateIndex
CREATE INDEX "categories_status_sort_order_idx" ON "categories"("status", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");

-- CreateIndex
CREATE INDEX "products_visibility_created_at_idx" ON "products"("visibility", "created_at" DESC);

-- CreateIndex
CREATE INDEX "products_shop_id_visibility_idx" ON "products"("shop_id", "visibility");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_hours_shop_id_weekday_key" ON "weekly_hours"("shop_id", "weekday");

-- CreateIndex
CREATE INDEX "closures_shop_id_start_date_end_date_idx" ON "closures"("shop_id", "start_date", "end_date");

-- CreateIndex
CREATE UNIQUE INDEX "lots_code_key" ON "lots"("code");

-- CreateIndex
CREATE UNIQUE INDEX "lots_qr_token_key" ON "lots"("qr_token");

-- CreateIndex
CREATE INDEX "lots_shop_id_state_idx" ON "lots"("shop_id", "state");

-- CreateIndex
CREATE INDEX "lots_product_id_list_on_product_idx" ON "lots"("product_id", "list_on_product");

-- CreateIndex
CREATE INDEX "lots_order_id_idx" ON "lots"("order_id");

-- CreateIndex
CREATE INDEX "lot_steps_lot_id_step_date_created_at_idx" ON "lot_steps"("lot_id", "step_date", "created_at");

-- CreateIndex
CREATE INDEX "corrections_lot_id_created_at_idx" ON "corrections"("lot_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "rfqs_code_key" ON "rfqs"("code");

-- CreateIndex
CREATE INDEX "rfqs_buyer_id_status_idx" ON "rfqs"("buyer_id", "status");

-- CreateIndex
CREATE INDEX "rfqs_status_deadline_idx" ON "rfqs"("status", "deadline");

-- CreateIndex
CREATE INDEX "rfq_events_rfq_id_occurred_at_idx" ON "rfq_events"("rfq_id", "occurred_at");

-- CreateIndex
CREATE INDEX "invitations_shop_id_status_idx" ON "invitations"("shop_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_rfq_id_shop_id_key" ON "invitations"("rfq_id", "shop_id");

-- CreateIndex
CREATE INDEX "quotes_status_valid_until_idx" ON "quotes"("status", "valid_until");

-- CreateIndex
CREATE UNIQUE INDEX "quotes_invitation_id_revision_key" ON "quotes"("invitation_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_account_id_product_id_key" ON "cart_items"("account_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_code_key" ON "orders"("code");

-- CreateIndex
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at");

-- CreateIndex
CREATE INDEX "orders_shop_id_state_idx" ON "orders"("shop_id", "state");

-- CreateIndex
CREATE INDEX "orders_buyer_id_created_at_idx" ON "orders"("buyer_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "order_lines_order_id_idx" ON "order_lines"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_reference_key" ON "payment_attempts"("reference");

-- CreateIndex
CREATE INDEX "payment_attempts_order_id_status_idx" ON "payment_attempts"("order_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_idempotency_key_key" ON "refunds"("idempotency_key");

-- CreateIndex
CREATE INDEX "refunds_state_next_retry_at_idx" ON "refunds"("state", "next_retry_at");

-- CreateIndex
CREATE INDEX "cancel_requests_order_id_state_idx" ON "cancel_requests"("order_id", "state");

-- CreateIndex
CREATE INDEX "order_events_order_id_occurred_at_idx" ON "order_events"("order_id", "occurred_at");

-- CreateIndex
CREATE INDEX "articles_audience_state_first_published_at_idx" ON "articles"("audience", "state", "first_published_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "assets_object_key_key" ON "assets"("object_key");

-- CreateIndex
CREATE INDEX "assets_owner_kind_owner_id_purpose_idx" ON "assets"("owner_kind", "owner_id", "purpose");

-- CreateIndex
CREATE INDEX "assets_created_at_idx" ON "assets"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "events_operation_key_key" ON "events"("operation_key");

-- CreateIndex
CREATE INDEX "events_dispatch_status_occurred_at_idx" ON "events"("dispatch_status", "occurred_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_event_id_user_id_key" ON "notifications"("event_id", "user_id");

-- AddForeignKey
ALTER TABLE "admin_grants" ADD CONSTRAINT "admin_grants_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shops" ADD CONSTRAINT "shops_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shops" ADD CONSTRAINT "shops_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_changes" ADD CONSTRAINT "shop_changes_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_changes" ADD CONSTRAINT "shop_changes_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_options" ADD CONSTRAINT "delivery_options_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_hours" ADD CONSTRAINT "weekly_hours_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "closures" ADD CONSTRAINT "closures_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lots" ADD CONSTRAINT "lots_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lots" ADD CONSTRAINT "lots_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lots" ADD CONSTRAINT "lots_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lots" ADD CONSTRAINT "lots_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lot_steps" ADD CONSTRAINT "lot_steps_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "lots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "lots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "lot_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_target_shop_id_fkey" FOREIGN KEY ("target_shop_id") REFERENCES "shops"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_sample_product_id_fkey" FOREIGN KEY ("sample_product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_events" ADD CONSTRAINT "rfq_events_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_events" ADD CONSTRAINT "rfq_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "rfqs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payment_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancel_requests" ADD CONSTRAINT "cancel_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancel_requests" ADD CONSTRAINT "cancel_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancel_requests" ADD CONSTRAINT "cancel_requests_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "articles" ADD CONSTRAINT "articles_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "articles" ADD CONSTRAINT "articles_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
