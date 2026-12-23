CREATE TABLE "GeneralNote" (
    "id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "GeneralNote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GeneralNote_deletedAt_createdAt_idx" ON "GeneralNote"("deletedAt", "createdAt");

ALTER TABLE "GeneralNote" ADD CONSTRAINT "GeneralNote_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
