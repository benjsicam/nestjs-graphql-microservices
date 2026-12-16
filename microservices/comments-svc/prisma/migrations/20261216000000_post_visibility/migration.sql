-- The comments of a draft are its author's alone to read: each comment records whether its post is a draft, and who
-- wrote the post. Comments already here count as visible until their post is next published or unpublished.
ALTER TABLE "comments" ADD COLUMN "post_draft" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "post_author" UUID;

-- CreateIndex
CREATE INDEX "comments_post_author_idx" ON "comments"("post_author");
