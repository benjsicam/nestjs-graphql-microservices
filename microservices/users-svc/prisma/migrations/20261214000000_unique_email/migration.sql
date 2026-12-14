-- One account per email: a unique index replaces the plain one, so that two signups (or email changes) that race
-- each other cannot both take the same email. Fails if the table already holds duplicate emails: merge or remove
-- those accounts first.

-- DropIndex
DROP INDEX "users_email_idx";

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
