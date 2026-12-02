-- D-032: staff log in with a username; email and phone become optional contact details.
ALTER TABLE "users" ADD COLUMN "username" TEXT;
ALTER TABLE "users" ADD COLUMN "phone" TEXT;
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;

-- Backfill existing accounts from the email's local part ("owner@example.com" → "owner"),
-- suffixing duplicates ("-2", "-3"…) in creation order.
UPDATE "users" AS u
SET "username" = s.base || CASE WHEN s.rn > 1 THEN '-' || s.rn ELSE '' END
FROM (
  SELECT "id",
         COALESCE(NULLIF(lower(regexp_replace(split_part("email", '@', 1), '[^a-zA-Z0-9._-]', '', 'g')), ''), 'utilisateur') AS base,
         row_number() OVER (
           PARTITION BY COALESCE(NULLIF(lower(regexp_replace(split_part("email", '@', 1), '[^a-zA-Z0-9._-]', '', 'g')), ''), 'utilisateur')
           ORDER BY "createdAt"
         ) AS rn
  FROM "users"
) AS s
WHERE u."id" = s."id";

ALTER TABLE "users" ALTER COLUMN "username" SET NOT NULL;
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
