import "dotenv/config";
import argon2 from "argon2";
import {
  AssignmentType,
  BatchStatus,
  LiveSessionStatus,
  PrismaClient,
  Role,
  SquadRole,
  VivaStatus,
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

  const admin = await prisma.user.upsert({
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

  const curriculumWeeks = [
    // Month 1: AI-Based Web Development
    {
      monthNumber: 1,
      weekNumber: 1,
      title: "Engineering Foundations, Git & GitHub Workflow",
      description:
        "Core developer workflows, branching strategies, pull requests, and clean TypeScript project setup.",
      isPublished: true,
    },
    {
      monthNumber: 1,
      weekNumber: 2,
      title: "Modern React & TypeScript UI Architecture",
      description:
        "Component composition, hooks, state management, routing, and responsive Tailwind CSS interfaces.",
      isPublished: false,
    },
    {
      monthNumber: 1,
      weekNumber: 3,
      title: "Backend APIs with Node.js, Express & PostgreSQL",
      description:
        "REST API design, input validation, relational modeling with Prisma, and error handling.",
      isPublished: false,
    },
    {
      monthNumber: 1,
      weekNumber: 4,
      title: "LLM API Integration & Month 1 AI Web App Milestone",
      description:
        "Streaming responses, structured outputs, prompt workflows, and shipping the Month 1 capstone app.",
      isPublished: false,
    },
    // Month 2: Manual QA & Playwright Automation
    {
      monthNumber: 2,
      weekNumber: 5,
      title: "Manual QA Fundamentals, Test Cases & Bug Reporting",
      description:
        "Test plans, boundary testing, exploratory QA, and reproducible bug reports.",
      isPublished: false,
    },
    {
      monthNumber: 2,
      weekNumber: 6,
      title: "Playwright Setup, Locators & End-to-End Flows",
      description:
        "Writing reliable browser tests with user-facing locators, assertions, and trace viewer debugging.",
      isPublished: false,
    },
    {
      monthNumber: 2,
      weekNumber: 7,
      title: "API Testing, Mocking & Page Object Model",
      description:
        "Structuring scalable Playwright suites, API request contexts, and deterministic network fixtures.",
      isPublished: false,
    },
    {
      monthNumber: 2,
      weekNumber: 8,
      title: "CI/CD Test Pipelines with GitHub Actions",
      description:
        "Automated test execution on pull requests, artifact reports, and flaky test triage.",
      isPublished: false,
    },
    // Month 3: Performance Testing & Live Project
    {
      monthNumber: 3,
      weekNumber: 9,
      title: "Performance Engineering & Apache JMeter",
      description:
        "Latency percentiles, throughput modeling, thread groups, and JMeter test plans.",
      isPublished: false,
    },
    {
      monthNumber: 3,
      weekNumber: 10,
      title: "Scripted Load Testing & Bottleneck Analysis with k6",
      description:
        "Writing JavaScript load scripts in k6, threshold gates, and profiling database/API bottlenecks.",
      isPublished: false,
    },
    {
      monthNumber: 3,
      weekNumber: 11,
      title: "Live Platform Project Sprint & Cross-Functional QA",
      description:
        "Team sprint integrating full-stack features, Playwright regression suites, and load benchmarks.",
      isPublished: false,
    },
    {
      monthNumber: 3,
      weekNumber: 12,
      title: "Final Delivery, Technical Viva & Graduation",
      description:
        "Final demo presentation, architecture walkthrough, and internship graduation review.",
      isPublished: false,
    },
  ];

  let week1ModuleId = "";
  for (const w of curriculumWeeks) {
    const mod = await prisma.curriculumModule.upsert({
      where: {
        batchId_weekNumber: {
          batchId: batch.id,
          weekNumber: w.weekNumber,
        },
      },
      update: {
        monthNumber: w.monthNumber,
        title: w.title,
        description: w.description,
        sortOrder: w.weekNumber,
        isPublished: w.isPublished,
      },
      create: {
        batchId: batch.id,
        monthNumber: w.monthNumber,
        weekNumber: w.weekNumber,
        title: w.title,
        description: w.description,
        sortOrder: w.weekNumber,
        isPublished: w.isPublished,
      },
    });
    if (w.weekNumber === 1) {
      week1ModuleId = mod.id;
    }
  }

  const week1Lessons = [
    {
      id: "10000000-0000-4000-8000-000000000001",
      dayNumber: 1,
      sortOrder: 1,
      title: "Engineering Mindset & Git Internals",
      summary:
        "How commits, branches, and staging work under the hood, plus clean commit hygiene.",
      recordingUrl: "https://www.youtube.com/watch?v=USjZcfj8yxE",
      slidesUrl: "https://docs.google.com/presentation/d/1exampleSlidesDay1",
      starterRepoUrl: "https://github.com/snasquare/week1-git-foundations",
      resourceLinks: [
        {
          label: "Pro Git Book (Ch. 2)",
          url: "https://git-scm.com/book/en/v2/Git-Basics-Getting-a-Git-Repository",
        },
      ],
      isPublished: true,
    },
    {
      id: "10000000-0000-4000-8000-000000000002",
      dayNumber: 2,
      sortOrder: 2,
      title: "Feature Branching & Pull Request Reviews",
      summary:
        "Collaborating on shared repositories, resolving merge conflicts, and writing clear PR descriptions.",
      recordingUrl: "https://www.youtube.com/watch?v=8lGpZkjnkt4",
      slidesUrl: "https://docs.google.com/presentation/d/1exampleSlidesDay2",
      starterRepoUrl: "https://github.com/snasquare/week1-pr-workflow",
      resourceLinks: [
        {
          label: "GitHub Flow Guide",
          url: "https://docs.github.com/en/get-started/using-github/github-flow",
        },
      ],
      isPublished: true,
    },
    {
      id: "10000000-0000-4000-8000-000000000003",
      dayNumber: 3,
      sortOrder: 3,
      title: "TypeScript Essentials for Web Engineers",
      summary:
        "Strict typing, interfaces vs types, generics, union narrowing, and avoiding any.",
      recordingUrl: "https://www.youtube.com/watch?v=30LWjhZzg50",
      slidesUrl: "https://docs.google.com/presentation/d/1exampleSlidesDay3",
      starterRepoUrl: "https://github.com/snasquare/week1-typescript-lab",
      resourceLinks: [
        {
          label: "TypeScript Handbook",
          url: "https://www.typescriptlang.org/docs/handbook/intro.html",
        },
      ],
      isPublished: true,
    },
    {
      id: "10000000-0000-4000-8000-000000000004",
      dayNumber: 4,
      sortOrder: 4,
      title: "Clean Code, Debugging & Developer Tooling",
      summary:
        "Using VS Code breakpoints, ESLint rules, and modular helper functions to keep codebases maintainable.",
      recordingUrl: "https://www.youtube.com/watch?v=9YffrCViTVk",
      slidesUrl: "https://docs.google.com/presentation/d/1exampleSlidesDay4",
      starterRepoUrl: "https://github.com/snasquare/week1-debugging-lab",
      resourceLinks: [],
      isPublished: true,
    },
    {
      id: "10000000-0000-4000-8000-000000000005",
      dayNumber: 5,
      sortOrder: 5,
      title: "Week 1 Assessment Workshop (Draft)",
      summary: "Upcoming Friday hands-on code review session.",
      recordingUrl: null,
      slidesUrl: null,
      starterRepoUrl: null,
      resourceLinks: [],
      isPublished: false,
    },
  ];

  for (const lesson of week1Lessons) {
    await prisma.lesson.upsert({
      where: { id: lesson.id },
      update: {
        moduleId: week1ModuleId,
        dayNumber: lesson.dayNumber,
        sortOrder: lesson.sortOrder,
        title: lesson.title,
        summary: lesson.summary,
        recordingUrl: lesson.recordingUrl,
        slidesUrl: lesson.slidesUrl,
        starterRepoUrl: lesson.starterRepoUrl,
        resourceLinks: lesson.resourceLinks,
        isPublished: lesson.isPublished,
      },
      create: {
        id: lesson.id,
        moduleId: week1ModuleId,
        dayNumber: lesson.dayNumber,
        sortOrder: lesson.sortOrder,
        title: lesson.title,
        summary: lesson.summary,
        recordingUrl: lesson.recordingUrl,
        slidesUrl: lesson.slidesUrl,
        starterRepoUrl: lesson.starterRepoUrl,
        resourceLinks: lesson.resourceLinks,
        isPublished: lesson.isPublished,
      },
    });
  }

  // Seed 1 upcoming LiveSession scheduled for today in IST (Asia/Kolkata)
  const istDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const istHour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hour12: false,
    }).format(new Date())
  );
  const scheduledTimeIst = istHour >= 22 ? "23:45:00" : "22:00:00";
  const scheduledAtTodayIst = new Date(`${istDate}T${scheduledTimeIst}+05:30`);

  await prisma.liveSession.upsert({
    where: { id: "20000000-0000-4000-8000-000000000001" },
    update: {
      batchId: batch.id,
      lessonId: week1Lessons[0].id,
      mentorId: mentor.id,
      title: "Week 1 Kickoff: Engineering Foundations & Git Workflow",
      description:
        "Live walkthrough of repository branching, pull requests, and Week 1 lab setup.",
      scheduledAt: scheduledAtTodayIst,
      durationMinutes: 90,
      meetingUrl: "https://meet.google.com/sna-square-cohort",
      status: LiveSessionStatus.SCHEDULED,
    },
    create: {
      id: "20000000-0000-4000-8000-000000000001",
      batchId: batch.id,
      lessonId: week1Lessons[0].id,
      mentorId: mentor.id,
      title: "Week 1 Kickoff: Engineering Foundations & Git Workflow",
      description:
        "Live walkthrough of repository branching, pull requests, and Week 1 lab setup.",
      scheduledAt: scheduledAtTodayIst,
      durationMinutes: 90,
      meetingUrl: "https://meet.google.com/sna-square-cohort",
      status: LiveSessionStatus.SCHEDULED,
    },
  });

  const nowMs = Date.now();
  const seededAssignments = [
    {
      id: "30000000-0000-4000-8000-000000000001",
      title: "Week 1 Task: Git Branching & First Pull Request",
      description: [
        "### Objective",
        "Practice creating a feature branch, making clean atomic commits, and opening a Pull Request.",
        "",
        "### Requirements",
        "- Clone the starter repository from the GitHub Classroom link.",
        "- Create a branch named `feat/week1-profile`.",
        "- Add your developer bio JSON and open a Pull Request against `main`.",
        "- Paste your Pull Request link below to submit.",
      ].join("\n"),
      type: AssignmentType.WEEKLY_TASK,
      githubClassroomUrl: "https://classroom.github.com/a/sna-week1-git",
      requireLiveUrl: false,
      requireDemoVideo: false,
      maxMarks: 100,
      dueAt: new Date(nowMs + 3 * 24 * 60 * 60 * 1000),
      allowLateSubmission: true,
      isPublished: true,
    },
    {
      id: "30000000-0000-4000-8000-000000000002",
      title: "Month 1 Milestone: AI Web App Setup",
      description: [
        "### Objective",
        "Scaffold and deploy your initial AI Web Application with TypeScript, React, and a live preview URL.",
        "",
        "### Deliverables",
        "- Open a Pull Request containing your initial application setup.",
        "- Deploy the preview build and include the **Live Demo URL**.",
        "- Optionally attach a short walkthrough video.",
      ].join("\n"),
      type: AssignmentType.MILESTONE_PROJECT,
      githubClassroomUrl: "https://classroom.github.com/a/sna-month1-milestone",
      requireLiveUrl: true,
      requireDemoVideo: false,
      maxMarks: 100,
      dueAt: new Date(nowMs + 14 * 24 * 60 * 60 * 1000),
      allowLateSubmission: true,
      isPublished: true,
    },
    {
      id: "30000000-0000-4000-8000-000000000003",
      title: "Week 1 Bonus Challenge (Draft)",
      description: "Internal draft assignment for mentor review before publishing.",
      type: AssignmentType.WEEKLY_TASK,
      githubClassroomUrl: null,
      requireLiveUrl: false,
      requireDemoVideo: false,
      maxMarks: 50,
      dueAt: new Date(nowMs + 7 * 24 * 60 * 60 * 1000),
      allowLateSubmission: true,
      isPublished: false,
    },
  ];

  for (const a of seededAssignments) {
    await prisma.assignment.upsert({
      where: { id: a.id },
      update: {
        batchId: batch.id,
        moduleId: week1ModuleId,
        title: a.title,
        description: a.description,
        type: a.type,
        githubClassroomUrl: a.githubClassroomUrl,
        requireLiveUrl: a.requireLiveUrl,
        requireDemoVideo: a.requireDemoVideo,
        maxMarks: a.maxMarks,
        dueAt: a.dueAt,
        allowLateSubmission: a.allowLateSubmission,
        isPublished: a.isPublished,
      },
      create: {
        id: a.id,
        batchId: batch.id,
        moduleId: week1ModuleId,
        title: a.title,
        description: a.description,
        type: a.type,
        githubClassroomUrl: a.githubClassroomUrl,
        requireLiveUrl: a.requireLiveUrl,
        requireDemoVideo: a.requireDemoVideo,
        maxMarks: a.maxMarks,
        dueAt: a.dueAt,
        allowLateSubmission: a.allowLateSubmission,
        isPublished: a.isPublished,
        createdById: admin.id,
      },
    });
  }

  // Seed 1 published Week 1 Practical Test + sample score for seeded student
  const practicalTest = await prisma.practicalTest.upsert({
    where: { id: "40000000-0000-4000-8000-000000000001" },
    update: {
      batchId: batch.id,
      weekNumber: 1,
      title: "Week 1 Practical: Git Workflow & TypeScript Live Coding",
      maxMarks: 100,
      scheduledDate: istDate,
      isPublished: true,
    },
    create: {
      id: "40000000-0000-4000-8000-000000000001",
      batchId: batch.id,
      weekNumber: 1,
      title: "Week 1 Practical: Git Workflow & TypeScript Live Coding",
      maxMarks: 100,
      scheduledDate: istDate,
      isPublished: true,
      createdById: mentor.id,
    },
  });

  await prisma.practicalTestScore.upsert({
    where: {
      testId_studentId: {
        testId: practicalTest.id,
        studentId: student.id,
      },
    },
    update: {
      marksObtained: 88,
      remarks: "Clean Git branching and strong TypeScript type definitions.",
    },
    create: {
      testId: practicalTest.id,
      studentId: student.id,
      marksObtained: 88,
      remarks: "Clean Git branching and strong TypeScript type definitions.",
      gradedById: mentor.id,
    },
  });

  // Seed 2 open 15-minute Viva Slots for the seeded mentor
  const slot1Start = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const slot2Start = new Date(Date.now() + 24 * 60 * 60 * 1000 + 20 * 60 * 1000);

  const vivaSlotsSeed = [
    {
      id: "50000000-0000-4000-8000-000000000001",
      startsAt: slot1Start,
      meetingUrl: "https://meet.google.com/sna-viva-slot-1",
    },
    {
      id: "50000000-0000-4000-8000-000000000002",
      startsAt: slot2Start,
      meetingUrl: "https://meet.google.com/sna-viva-slot-2",
    },
  ];

  for (const slot of vivaSlotsSeed) {
    await prisma.vivaSlot.upsert({
      where: { id: slot.id },
      update: {
        batchId: batch.id,
        mentorId: mentor.id,
        startsAt: slot.startsAt,
        durationMinutes: 15,
        meetingUrl: slot.meetingUrl,
      },
      create: {
        id: slot.id,
        batchId: batch.id,
        mentorId: mentor.id,
        startsAt: slot.startsAt,
        durationMinutes: 15,
        meetingUrl: slot.meetingUrl,
        status: VivaStatus.OPEN,
      },
    });
  }

  // Seed 1 sample Month 3 Project Squad assigning the seeded student
  const squad = await prisma.projectSquad.upsert({
    where: { id: "60000000-0000-4000-8000-000000000001" },
    update: {
      batchId: batch.id,
      name: "Squad Alpha",
      projectTitle: "AI-Assisted Bug Triage & Regression Portal",
      githubRepoUrl: "https://github.com/snasquare/squad-alpha-capstone",
      sprintMilestones: [
        { id: "m1", title: "Architecture & Database Schema Setup", done: true },
        { id: "m2", title: "Core REST API & UI Integration", done: false },
        { id: "m3", title: "Playwright E2E Suite & k6 Load Benchmarks", done: false },
      ],
      mentorNotes: "Focus on clean API boundaries and automated test coverage.",
    },
    create: {
      id: "60000000-0000-4000-8000-000000000001",
      batchId: batch.id,
      name: "Squad Alpha",
      projectTitle: "AI-Assisted Bug Triage & Regression Portal",
      githubRepoUrl: "https://github.com/snasquare/squad-alpha-capstone",
      sprintMilestones: [
        { id: "m1", title: "Architecture & Database Schema Setup", done: true },
        { id: "m2", title: "Core REST API & UI Integration", done: false },
        { id: "m3", title: "Playwright E2E Suite & k6 Load Benchmarks", done: false },
      ],
      mentorNotes: "Focus on clean API boundaries and automated test coverage.",
    },
  });

  await prisma.projectSquadMember.upsert({
    where: {
      squadId_studentId: {
        squadId: squad.id,
        studentId: student.id,
      },
    },
    update: {
      squadRole: SquadRole.FULL_STACK,
    },
    create: {
      squadId: squad.id,
      studentId: student.id,
      squadRole: SquadRole.FULL_STACK,
    },
  });

  console.log("Seed completed successfully:", {
    batch: batch.code,
    adminEmail,
    mentorEmail,
    studentEmail,
    studentInternId: student.internId,
    defaultChecklistItems: DEFAULT_CHECKLIST_ITEMS.length,
    curriculumWeeks: curriculumWeeks.length,
    seededAssignments: seededAssignments.length,
    seededPracticalTest: practicalTest.title,
    seededVivaSlots: vivaSlotsSeed.length,
    seededSquad: squad.name,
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
