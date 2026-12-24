-- Prisma Postgres rejects text[] writes ("malformed array literal").
-- Store blocked emails and phones as JSON arrays instead.
ALTER TABLE "CustomerBlacklist" ALTER COLUMN "emails" DROP DEFAULT;
ALTER TABLE "CustomerBlacklist" ALTER COLUMN "phones" DROP DEFAULT;

ALTER TABLE "CustomerBlacklist"
  ALTER COLUMN "emails" TYPE JSONB USING COALESCE(to_jsonb("emails"), '[]'::jsonb),
  ALTER COLUMN "phones" TYPE JSONB USING COALESCE(to_jsonb("phones"), '[]'::jsonb);

ALTER TABLE "CustomerBlacklist"
  ALTER COLUMN "emails" SET DEFAULT '[]'::jsonb,
  ALTER COLUMN "phones" SET DEFAULT '[]'::jsonb,
  ALTER COLUMN "emails" SET NOT NULL,
  ALTER COLUMN "phones" SET NOT NULL;
