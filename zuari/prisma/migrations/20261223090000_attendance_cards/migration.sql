-- QR ID cards for workers, and photo/GPS evidence on attendance.
CREATE TYPE "AttendanceMethod" AS ENUM ('MANUAL', 'CARD');

ALTER TABLE "Worker" ADD COLUMN "cardCode" TEXT;
UPDATE "Worker" SET "cardCode" = 'c' || substr(md5(random()::text || "id" || clock_timestamp()::text), 1, 24) WHERE "cardCode" IS NULL;
ALTER TABLE "Worker" ALTER COLUMN "cardCode" SET NOT NULL;
CREATE UNIQUE INDEX "Worker_cardCode_key" ON "Worker"("cardCode");

ALTER TABLE "Attendance"
  ADD COLUMN "method" "AttendanceMethod" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "clientId" TEXT,
  ADD COLUMN "photoKey" TEXT,
  ADD COLUMN "photoMime" TEXT,
  ADD COLUMN "capturedAt" TIMESTAMP(3),
  ADD COLUMN "receivedAt" TIMESTAMP(3),
  ADD COLUMN "clockSkewS" INTEGER,
  ADD COLUMN "lat" DOUBLE PRECISION,
  ADD COLUMN "lng" DOUBLE PRECISION,
  ADD COLUMN "gpsAccuracyM" DOUBLE PRECISION,
  ADD COLUMN "distanceM" DOUBLE PRECISION,
  ADD COLUMN "cardInPhoto" BOOLEAN;
CREATE UNIQUE INDEX "Attendance_companyId_clientId_key" ON "Attendance"("companyId", "clientId");
