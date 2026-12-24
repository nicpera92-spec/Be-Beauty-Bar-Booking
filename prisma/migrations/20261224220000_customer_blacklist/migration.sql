-- CreateTable
CREATE TABLE "CustomerBlacklist" (
    "id" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "emails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "phones" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerBlacklist_pkey" PRIMARY KEY ("id")
);
