-- CreateEnum
CREATE TYPE "WorkshopTransferPool" AS ENUM ('AVAILABLE', 'READY');

-- AlterTable
ALTER TABLE "WorkshopTransfer" ADD COLUMN     "fromPool" "WorkshopTransferPool" NOT NULL DEFAULT 'READY';
