-- Live updates: one counter per company, bumped after each change.
CREATE TABLE "LiveStamp" (
    "companyId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiveStamp_pkey" PRIMARY KEY ("companyId")
);
