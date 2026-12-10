-- AlterEnum
ALTER TYPE "MaterialKind" ADD VALUE 'ACCESSORY_ASSEMBLY';

-- AlterTable
ALTER TABLE "Material" ADD COLUMN     "components" JSONB;
