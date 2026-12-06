-- CreateEnum
CREATE TYPE "UploadKind" AS ENUM ('PRODUCT', 'CATEGORY', 'BRAND', 'NOTE');

-- CreateTable
CREATE TABLE "pending_images" (
    "id" TEXT NOT NULL,
    "kind" "UploadKind" NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "publicId" TEXT,
    "url" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pending_images_uploadedById_kind_idx" ON "pending_images"("uploadedById", "kind");

-- CreateIndex
CREATE INDEX "pending_images_createdAt_idx" ON "pending_images"("createdAt");

-- AddForeignKey
ALTER TABLE "pending_images" ADD CONSTRAINT "pending_images_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
