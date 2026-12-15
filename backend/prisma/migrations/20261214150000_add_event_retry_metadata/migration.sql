ALTER TABLE "events"
ADD COLUMN "next_retry_at" TIMESTAMPTZ(6),
ADD COLUMN "last_error" VARCHAR(500);
