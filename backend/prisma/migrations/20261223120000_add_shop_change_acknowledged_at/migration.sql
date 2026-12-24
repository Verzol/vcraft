-- UC-07 Alt-08: the artisan dismissed the rejected name/address change banner.
ALTER TABLE "shop_changes" ADD COLUMN "acknowledged_at" TIMESTAMPTZ(6);
