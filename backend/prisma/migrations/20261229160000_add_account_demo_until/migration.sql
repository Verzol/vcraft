-- Demo tool: the SUPER_ADMIN turned demo mode on until this time; NULL or past = off.
ALTER TABLE "accounts" ADD COLUMN "demo_until" TIMESTAMPTZ(6);
