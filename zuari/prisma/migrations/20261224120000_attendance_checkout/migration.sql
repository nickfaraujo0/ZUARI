-- Morning check-in + evening check-out.
ALTER TABLE "Attendance"
  ADD COLUMN "fullStatus" "AttendanceStatus",
  ADD COLUMN "outAt" TIMESTAMP(3),
  ADD COLUMN "outReceivedAt" TIMESTAMP(3),
  ADD COLUMN "outClientId" TEXT,
  ADD COLUMN "outLat" DOUBLE PRECISION,
  ADD COLUMN "outLng" DOUBLE PRECISION,
  ADD COLUMN "outGpsAccuracyM" DOUBLE PRECISION,
  ADD COLUMN "outDistanceM" DOUBLE PRECISION,
  ADD COLUMN "outMarkedById" TEXT,
  ADD COLUMN "confirmedById" TEXT;

CREATE UNIQUE INDEX "Attendance_companyId_outClientId_key" ON "Attendance"("companyId", "outClientId");
