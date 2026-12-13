-- CreateEnum
CREATE TYPE "VivaStatus" AS ENUM ('OPEN', 'BOOKED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SquadRole" AS ENUM ('WEB_DEV', 'QA_AUTOMATION', 'PERFORMANCE', 'FULL_STACK');

-- CreateTable
CREATE TABLE "PracticalTest" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "weekNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "maxMarks" INTEGER NOT NULL DEFAULT 100,
    "scheduledDate" TEXT NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PracticalTest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PracticalTestScore" (
    "id" UUID NOT NULL,
    "testId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "marksObtained" INTEGER NOT NULL,
    "remarks" TEXT,
    "gradedById" UUID NOT NULL,
    "gradedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PracticalTestScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VivaSlot" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "mentorId" UUID NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 15,
    "meetingUrl" TEXT NOT NULL,
    "studentId" UUID,
    "bookedAt" TIMESTAMP(3),
    "score" INTEGER,
    "feedback" TEXT,
    "status" "VivaStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VivaSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectSquad" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "projectTitle" TEXT NOT NULL,
    "githubRepoUrl" TEXT,
    "sprintMilestones" JSONB,
    "mentorNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectSquad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectSquadMember" (
    "id" UUID NOT NULL,
    "squadId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "squadRole" "SquadRole" NOT NULL DEFAULT 'FULL_STACK',

    CONSTRAINT "ProjectSquadMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CertificateRecord" (
    "id" UUID NOT NULL,
    "credentialId" TEXT NOT NULL,
    "batchId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "attendancePercent" DOUBLE PRECISION NOT NULL,
    "assignmentPercent" DOUBLE PRECISION NOT NULL,
    "practicalTestPercent" DOUBLE PRECISION NOT NULL,
    "vivaPercent" DOUBLE PRECISION NOT NULL,
    "finalWeightedScore" DOUBLE PRECISION NOT NULL,
    "gradeLabel" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issuedById" UUID NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "CertificateRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PracticalTest_batchId_weekNumber_idx" ON "PracticalTest"("batchId", "weekNumber");

-- CreateIndex
CREATE INDEX "PracticalTestScore_studentId_idx" ON "PracticalTestScore"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "PracticalTestScore_testId_studentId_key" ON "PracticalTestScore"("testId", "studentId");

-- CreateIndex
CREATE INDEX "VivaSlot_batchId_startsAt_idx" ON "VivaSlot"("batchId", "startsAt");

-- CreateIndex
CREATE INDEX "VivaSlot_studentId_idx" ON "VivaSlot"("studentId");

-- CreateIndex
CREATE INDEX "ProjectSquad_batchId_idx" ON "ProjectSquad"("batchId");

-- CreateIndex
CREATE INDEX "ProjectSquadMember_studentId_idx" ON "ProjectSquadMember"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectSquadMember_squadId_studentId_key" ON "ProjectSquadMember"("squadId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "CertificateRecord_credentialId_key" ON "CertificateRecord"("credentialId");

-- CreateIndex
CREATE UNIQUE INDEX "CertificateRecord_batchId_studentId_key" ON "CertificateRecord"("batchId", "studentId");

-- AddForeignKey
ALTER TABLE "PracticalTest" ADD CONSTRAINT "PracticalTest_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticalTest" ADD CONSTRAINT "PracticalTest_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticalTestScore" ADD CONSTRAINT "PracticalTestScore_testId_fkey" FOREIGN KEY ("testId") REFERENCES "PracticalTest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticalTestScore" ADD CONSTRAINT "PracticalTestScore_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticalTestScore" ADD CONSTRAINT "PracticalTestScore_gradedById_fkey" FOREIGN KEY ("gradedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VivaSlot" ADD CONSTRAINT "VivaSlot_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VivaSlot" ADD CONSTRAINT "VivaSlot_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VivaSlot" ADD CONSTRAINT "VivaSlot_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectSquad" ADD CONSTRAINT "ProjectSquad_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectSquadMember" ADD CONSTRAINT "ProjectSquadMember_squadId_fkey" FOREIGN KEY ("squadId") REFERENCES "ProjectSquad"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectSquadMember" ADD CONSTRAINT "ProjectSquadMember_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CertificateRecord" ADD CONSTRAINT "CertificateRecord_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CertificateRecord" ADD CONSTRAINT "CertificateRecord_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CertificateRecord" ADD CONSTRAINT "CertificateRecord_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
