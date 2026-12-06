-- DropForeignKey
ALTER TABLE "PatternAttachment" DROP CONSTRAINT "PatternAttachment_patternId_fkey";

-- AlterTable
ALTER TABLE "Pattern" ADD COLUMN     "spreadingDate" TIMESTAMP(3),
ADD COLUMN     "spreadingLocation" TEXT,
ADD COLUMN     "stepDate" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PatternAttachment" ADD COLUMN     "note" TEXT;

-- AddForeignKey
ALTER TABLE "PatternAttachment" ADD CONSTRAINT "PatternAttachment_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "Pattern"("id") ON DELETE CASCADE ON UPDATE CASCADE;
