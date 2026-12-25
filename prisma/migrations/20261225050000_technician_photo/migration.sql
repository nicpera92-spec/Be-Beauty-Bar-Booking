-- AlterTable
ALTER TABLE "Technician" ADD COLUMN "photoBytes" BYTEA;
ALTER TABLE "Technician" ADD COLUMN "photoMimeType" TEXT;
ALTER TABLE "Technician" ADD COLUMN "photoUpdatedAt" TIMESTAMP(3);
