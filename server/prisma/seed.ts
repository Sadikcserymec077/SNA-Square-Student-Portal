import "dotenv/config";
import argon2 from "argon2";
import {
  BatchStatus,
  PrismaClient,
  Role,
} from "@prisma/client";

const prisma = new PrismaClient();

function requireEnv(key: string): string {
  const val = process.env[key]?.trim();
  if (!val) {
    throw new Error(`Missing required seed environment variable: ${key}`);
  }
  return val;
}

function assertPasswordPolicy(password: string, label: string): void {
  const valid =
    password.length >= 10 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password);
  if (!valid) {
    throw new Error(
      `${label} does not satisfy password policy (min 10 chars, upper, lower, number, symbol)`
    );
  }
}

async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

const DEFAULT_CHECKLIST_ITEMS = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    sortOrder: 1,
    title: "Install Git and configure your name and email",
    description:
      "Install Git and run git config --global user.name and user.email using your GitHub email address.",
    helpUrl: "https://git-scm.com/book/en/v2/Getting-Started-First-Time-Git-Setup",
    isRequired: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    sortOrder: 2,
    title: "Install Node.js LTS (v20+)",
    description:
      "Install Node.js LTS (v20 or newer) and verify node -v and npm -v work in your terminal.",
    helpUrl: "https://nodejs.org/en/download",
    isRequired: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    sortOrder: 3,
    title: "Install VS Code",
    description:
      "Install Visual Studio Code along with ESLint, Prettier, and Tailwind CSS extensions.",
    helpUrl: "https://code.visualstudio.com/",
    isRequired: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    sortOrder: 4,
    title: "Create or verify your GitHub account",
    description:
      "Make sure your GitHub account is active with a professional username and verified email address.",
    helpUrl: "https://docs.github.com/en/get-started",
    isRequired: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000005",
    sortOrder: 5,
    title: "Accept the SNA Square GitHub Organization invite",
    description:
      "Check your email or GitHub notifications to accept the SNA Square GitHub Organization invite.",
    helpUrl: "https://github.com/",
    isRequired: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000006",
    sortOrder: 6,
    title: "Join the internship Discord/Slack group",
    description:
      "Join the team workspace using your cohort invite link and say hello in the introductions channel.",
    helpUrl: null,
    isRequired: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000007",
    sortOrder: 7,
    title: "Test your microphone, camera, and screen sharing",
    description:
      "Verify your webcam, microphone, and screen-sharing permissions work smoothly ahead of Day 1.",
    helpUrl: null,
    isRequired: true,
  },
] as const;

async function main(): Promise<void> {
  const adminEmail = requireEnv("SEED_ADMIN_EMAIL").toLowerCase();
  const adminPassword = requireEnv("SEED_ADMIN_PASSWORD");
  const adminName = process.env.SEED_ADMIN_NAME?.trim() || "Portal Administrator";

  const mentorEmail = requireEnv("SEED_MENTOR_EMAIL").toLowerCase();
  const mentorPassword = requireEnv("SEED_MENTOR_PASSWORD");
  const mentorName = process.env.SEED_MENTOR_NAME?.trim() || "Lead Engineering Mentor";

  const studentEmail = requireEnv("SEED_STUDENT_EMAIL").toLowerCase();
  const studentPassword = requireEnv("SEED_STUDENT_PASSWORD");
  const studentName = process.env.SEED_STUDENT_NAME?.trim() || "Sample Intern";

  const batchCode = process.env.SEED_BATCH_CODE?.trim() || "BATCH-2026-01";
  const batchName =
    process.env.SEED_BATCH_NAME?.trim() || "Summer Engineering Cohort 2026";

  assertPasswordPolicy(adminPassword, "SEED_ADMIN_PASSWORD");
  assertPasswordPolicy(mentorPassword, "SEED_MENTOR_PASSWORD");
  assertPasswordPolicy(studentPassword, "SEED_STUDENT_PASSWORD");

  const startDate = new Date("2026-06-01T00:00:00.000Z");
  const endDate = new Date("2026-08-31T23:59:59.000Z");

  const batch = await prisma.batch.upsert({
    where: { code: batchCode },
    update: {
      name: batchName,
      status: BatchStatus.ACTIVE,
    },
    create: {
      code: batchCode,
      name: batchName,
      startDate,
      endDate,
      status: BatchStatus.ACTIVE,
    },
  });

  const [adminHash, mentorHash, studentHash] = await Promise.all([
    hashPassword(adminPassword),
    hashPassword(mentorPassword),
    hashPassword(studentPassword),
  ]);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      fullName: adminName,
      role: Role.ADMIN,
      isActive: true,
    },
    create: {
      fullName: adminName,
      email: adminEmail,
      passwordHash: adminHash,
      role: Role.ADMIN,
      isActive: true,
      mustChangePassword: false,
    },
  });

  const mentor = await prisma.user.upsert({
    where: { email: mentorEmail },
    update: {
      fullName: mentorName,
      role: Role.MENTOR,
      isActive: true,
    },
    create: {
      fullName: mentorName,
      email: mentorEmail,
      passwordHash: mentorHash,
      role: Role.MENTOR,
      isActive: true,
      mustChangePassword: false,
    },
  });

  await prisma.batchMentor.upsert({
    where: {
      batchId_mentorId: {
        batchId: batch.id,
        mentorId: mentor.id,
      },
    },
    update: {},
    create: {
      batchId: batch.id,
      mentorId: mentor.id,
    },
  });

  const existingStudent = await prisma.user.findUnique({
    where: { email: studentEmail },
    select: { id: true, internId: true },
  });

  let internId = existingStudent?.internId ?? null;
  if (!internId) {
    const yearSuffix = new Date().getFullYear().toString().slice(-2);
    const prefix = `SNA-${yearSuffix}-`;
    const matching = await prisma.user.findMany({
      where: { internId: { startsWith: prefix } },
      select: { internId: true },
    });
    let maxNum = 0;
    for (const row of matching) {
      if (!row.internId) continue;
      const n = parseInt(row.internId.slice(prefix.length), 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
    internId = `${prefix}${String(maxNum + 1).padStart(3, "0")}`;
  }

  const student = await prisma.user.upsert({
    where: { email: studentEmail },
    update: {
      fullName: studentName,
      role: Role.STUDENT,
      batchId: batch.id,
      isActive: true,
    },
    create: {
      internId,
      fullName: studentName,
      email: studentEmail,
      passwordHash: studentHash,
      role: Role.STUDENT,
      batchId: batch.id,
      isActive: true,
      mustChangePassword: false,
    },
  });

  await prisma.studentProfile.upsert({
    where: { userId: student.id },
    update: {},
    create: {
      userId: student.id,
      onboardingCompleted: false,
    },
  });

  for (const item of DEFAULT_CHECKLIST_ITEMS) {
    await prisma.checklistItem.upsert({
      where: { id: item.id },
      update: {
        title: item.title,
        description: item.description,
        helpUrl: item.helpUrl,
        sortOrder: item.sortOrder,
        isRequired: item.isRequired,
      },
      create: {
        id: item.id,
        batchId: null,
        title: item.title,
        description: item.description,
        helpUrl: item.helpUrl,
        sortOrder: item.sortOrder,
        isRequired: item.isRequired,
      },
    });
  }

  console.log("Seed completed successfully:", {
    batch: batch.code,
    adminEmail,
    mentorEmail,
    studentEmail,
    studentInternId: student.internId,
    defaultChecklistItems: DEFAULT_CHECKLIST_ITEMS.length,
  });
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
