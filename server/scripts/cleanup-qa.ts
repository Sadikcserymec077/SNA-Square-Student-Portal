import "dotenv/config";
import { prisma } from "../src/config/prisma";

async function cleanupQaData(): Promise<void> {
  const qaBatches = await prisma.batch.findMany({
    where: { code: { startsWith: "QA-E2E-" } },
    select: { id: true, code: true },
  });
  const qaBatchIds = qaBatches.map((b) => b.id);

  const qaUsers = await prisma.user.findMany({
    where: {
      email: { startsWith: "qa.e2e.", endsWith: "@snasquare.local" },
    },
    select: { id: true, email: true },
  });
  const qaUserIds = qaUsers.map((u) => u.id);

  if (qaBatchIds.length === 0 && qaUserIds.length === 0) {
    console.log("No QA E2E test records found in Neon.");
    return;
  }

  if (qaUserIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: {
        OR: [{ actorId: { in: qaUserIds } }, { targetId: { in: qaUserIds } }],
      },
    });
  }

  if (qaBatchIds.length > 0 || qaUserIds.length > 0) {
    await prisma.certificateRecord.deleteMany({
      where: {
        OR: [
          ...(qaBatchIds.length > 0 ? [{ batchId: { in: qaBatchIds } }] : []),
          ...(qaUserIds.length > 0 ? [{ studentId: { in: qaUserIds } }] : []),
        ],
      },
    });
  }

  if (qaUserIds.length > 0) {
    await prisma.practicalTestScore.deleteMany({
      where: { studentId: { in: qaUserIds } },
    });
    await prisma.submissionRevision.deleteMany({
      where: { submission: { studentId: { in: qaUserIds } } },
    });
    await prisma.submission.deleteMany({
      where: { studentId: { in: qaUserIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: qaUserIds } },
    });
  }

  if (qaBatchIds.length > 0) {
    await prisma.vivaSlot.deleteMany({
      where: { batchId: { in: qaBatchIds } },
    });
    await prisma.assignment.deleteMany({
      where: { batchId: { in: qaBatchIds } },
    });
    await prisma.curriculumModule.deleteMany({
      where: { batchId: { in: qaBatchIds } },
    });
    await prisma.batch.deleteMany({
      where: { id: { in: qaBatchIds } },
    });
  }

  console.log("QA E2E cleanup complete:", {
    deletedBatches: qaBatches.map((b) => b.code),
    deletedUsers: qaUsers.map((u) => u.email),
  });
}

cleanupQaData()
  .catch((err) => {
    console.error("QA cleanup failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
