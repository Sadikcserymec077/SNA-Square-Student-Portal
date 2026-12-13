import "dotenv/config";
import assert from "node:assert/strict";
import { AddressInfo } from "node:net";
import { Role } from "@prisma/client";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { hashPassword } from "../src/utils/crypto";

class CookieJar {
  private cookies = new Map<string, string>();

  updateFromResponse(res: Response): void {
    const getSetCookie = (
      res.headers as unknown as { getSetCookie?: () => string[] }
    ).getSetCookie;
    const rawCookies = getSetCookie ? getSetCookie.call(res.headers) : [];

    for (const header of rawCookies) {
      const [pair] = header.split(";");
      const eqIdx = pair.indexOf("=");
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        if (val) this.cookies.set(name, val);
        else this.cookies.delete(name);
      }
    }
  }

  toHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
}

async function run(): Promise<void> {
  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, "127.0.0.1", () => resolve(srv));
  });

  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;

  let tempStudentId: string | null = null;
  let tempLiveSessionId: string | null = null;
  let unpublishedWeek2Id: string | null = null;
  let tempWeek2LessonId: string | null = null;

  try {
    const mentorEmail = process.env.SEED_MENTOR_EMAIL!;
    const mentorPassword = process.env.SEED_MENTOR_PASSWORD!;

    const batch = await prisma.batch.findFirstOrThrow({
      where: { code: process.env.SEED_BATCH_CODE || "BATCH-2026-01" },
      select: { id: true },
    });

    // Create temporary onboarded student in seeded batch
    const tempEmail = `verify-phase3-${Date.now()}@snasquare.local`;
    const tempPassword = "VerifyPhase3#2026!";
    const passwordHash = await hashPassword(tempPassword);

    const tempStudent = await prisma.user.create({
      data: {
        internId: `SNA-26-T${String(Date.now()).slice(-4)}`,
        fullName: "Phase3 Verify Student",
        email: tempEmail,
        passwordHash,
        role: Role.STUDENT,
        isActive: true,
        mustChangePassword: false,
        batchId: batch.id,
        studentProfile: {
          create: {
            onboardingCompleted: true,
            ndaAcceptedAt: new Date(),
            ndaVersion: "v1.0",
          },
        },
      },
      select: { id: true },
    });
    tempStudentId = tempStudent.id;

    // Login student & mentor
    const studentJar = new CookieJar();
    const sLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: tempEmail, password: tempPassword }),
    });
    assert.equal(sLoginRes.status, 200);
    studentJar.updateFromResponse(sLoginRes);

    const mentorJar = new CookieJar();
    const mLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: mentorEmail, password: mentorPassword }),
    });
    assert.equal(mLoginRes.status, 200);
    mentorJar.updateFromResponse(mLoginRes);

    // 1. Draft modules & draft lessons are NEVER returned in GET /api/student/curriculum
    const staffCurrRes = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/curriculum`,
      { headers: { Cookie: mentorJar.toHeader() } }
    );
    assert.equal(staffCurrRes.status, 200);
    const staffCurr = (await staffCurrRes.json()) as {
      modules: Array<{
        id: string;
        weekNumber: number;
        isPublished: boolean;
        lessons: Array<{ id: string; isPublished: boolean }>;
      }>;
    };

    const draftModule = staffCurr.modules.find((m) => !m.isPublished);
    assert.ok(draftModule, "Seeded curriculum must contain draft modules");
    const week1Mod = staffCurr.modules.find((m) => m.weekNumber === 1);
    assert.ok(week1Mod, "Week 1 module must exist");
    const draftLesson = week1Mod.lessons.find((l) => !l.isPublished);
    assert.ok(draftLesson, "Week 1 must contain a draft lesson");

    const studentCurrRes = await fetch(`${baseUrl}/student/curriculum`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(studentCurrRes.status, 200);
    const studentCurr = (await studentCurrRes.json()) as {
      modules: Array<{
        id: string;
        weekNumber: number;
        lessons: Array<{ id: string; title: string; recordingUrl: string | null }>;
      }>;
      summary: {
        totalPublishedLessons: number;
        completedLessons: number;
        progressPercent: number;
      };
    };

    assert.ok(
      !studentCurr.modules.some((m) => m.id === draftModule.id),
      "Draft modules must never appear in student curriculum"
    );
    assert.ok(
      studentCurr.modules.every(
        (m) => !m.lessons.some((l) => l.id === draftLesson.id)
      ),
      "Draft lessons must never appear in student curriculum"
    );
    console.log(
      "PASS 1: Draft modules and draft lessons are excluded from GET /api/student/curriculum"
    );

    // 2. Trying to toggle completion on a draft lesson returns 404
    const draftToggleRes = await fetch(
      `${baseUrl}/student/lessons/${draftLesson.id}/toggle-complete`,
      {
        method: "POST",
        headers: { Cookie: studentJar.toHeader() },
      }
    );
    assert.equal(
      draftToggleRes.status,
      404,
      "Toggling completion on a draft lesson must return 404"
    );
    console.log("PASS 2: Toggling completion on a draft lesson returns 404");

    // 3. Unsafe URLs like javascript:alert(1) or http://insecure.test are rejected with 400
    const badLessonRes = await fetch(
      `${baseUrl}/staff/modules/${week1Mod.id}/lessons`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          dayNumber: 6,
          title: "Unsafe Link Lesson",
          recordingUrl: "javascript:alert(1)",
        }),
      }
    );
    assert.equal(badLessonRes.status, 400);

    const badSessionRes = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/live-sessions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          title: "Unsafe Session",
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          durationMinutes: 60,
          meetingUrl: "http://insecure.test/meet",
        }),
      }
    );
    assert.equal(badSessionRes.status, 400);
    console.log(
      "PASS 3: Unsafe javascript: and http:// URLs are rejected with 400"
    );

    // 4. Student receives 403 on all /api/staff/* curriculum and live session endpoints
    const staffEndpoints = [
      {
        method: "GET",
        url: `${baseUrl}/staff/batches/${batch.id}/curriculum`,
      },
      {
        method: "POST",
        url: `${baseUrl}/staff/batches/${batch.id}/modules`,
      },
      {
        method: "GET",
        url: `${baseUrl}/staff/batches/${batch.id}/live-sessions`,
      },
      {
        method: "POST",
        url: `${baseUrl}/staff/batches/${batch.id}/live-sessions`,
      },
    ];
    for (const ep of staffEndpoints) {
      const res = await fetch(ep.url, {
        method: ep.method,
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: ep.method === "POST" ? JSON.stringify({}) : undefined,
      });
      assert.equal(
        res.status,
        403,
        `Student must receive 403 on ${ep.method} ${ep.url}`
      );
    }
    console.log(
      "PASS 4: Student receives 403 on /api/staff/* curriculum and live session endpoints"
    );

    // 5. Student toggling completion on a published lesson persists in PostgreSQL and updates progressPercent accurately
    const firstPublishedLesson = studentCurr.modules[0].lessons[0];
    assert.ok(firstPublishedLesson, "Week 1 must have published lessons");

    const toggleOnRes = await fetch(
      `${baseUrl}/student/lessons/${firstPublishedLesson.id}/toggle-complete`,
      {
        method: "POST",
        headers: { Cookie: studentJar.toHeader() },
      }
    );
    assert.equal(toggleOnRes.status, 200);
    const toggleOnJson = (await toggleOnRes.json()) as {
      isCompleted: boolean;
      completedLessons: number;
      totalPublishedLessons: number;
      progressPercent: number;
    };
    assert.equal(toggleOnJson.isCompleted, true);
    assert.equal(toggleOnJson.completedLessons, 1);
    const expectedPct = Math.round(
      (1 / toggleOnJson.totalPublishedLessons) * 100
    );
    assert.equal(toggleOnJson.progressPercent, expectedPct);

    const dbProgress = await prisma.lessonProgress.findUnique({
      where: {
        userId_lessonId: {
          userId: tempStudent.id,
          lessonId: firstPublishedLesson.id,
        },
      },
    });
    assert.ok(dbProgress, "LessonProgress must persist in PostgreSQL");
    console.log(
      "PASS 5: Toggling completion on published lesson persists and updates progressPercent accurately"
    );

    // 6. Mentor publishes Week 2 module, adds a published lesson, attaches recording URL to live session with syncToLesson: true, and student sees it
    const week2Mod = staffCurr.modules.find((m) => m.weekNumber === 2);
    assert.ok(week2Mod, "Week 2 module must exist");
    unpublishedWeek2Id = week2Mod.id;

    const publishWeek2Res = await fetch(
      `${baseUrl}/staff/modules/${week2Mod.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({ isPublished: true }),
      }
    );
    assert.equal(publishWeek2Res.status, 200);

    const createWeek2LessonRes = await fetch(
      `${baseUrl}/staff/modules/${week2Mod.id}/lessons`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          dayNumber: 1,
          title: "React Component Architecture",
          summary: "Composition and hooks",
          isPublished: true,
        }),
      }
    );
    assert.equal(createWeek2LessonRes.status, 201);
    const createdW2Lesson = (await createWeek2LessonRes.json()) as {
      lesson: { id: string };
    };
    tempWeek2LessonId = createdW2Lesson.lesson.id;

    const createSessionRes = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/live-sessions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          title: "Week 2 Live Workshop",
          scheduledAt: new Date(Date.now() + 600_000).toISOString(),
          durationMinutes: 90,
          meetingUrl: "https://meet.google.com/week2-workshop",
          lessonId: tempWeek2LessonId,
        }),
      }
    );
    assert.equal(createSessionRes.status, 201);
    const createdSession = (await createSessionRes.json()) as {
      session: { id: string };
    };
    tempLiveSessionId = createdSession.session.id;

    const syncedRecordingUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    const syncRecordingRes = await fetch(
      `${baseUrl}/staff/live-sessions/${tempLiveSessionId}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          status: "COMPLETED",
          recordingUrl: syncedRecordingUrl,
          syncToLesson: true,
        }),
      }
    );
    assert.equal(syncRecordingRes.status, 200);

    const studentCurrAfterRes = await fetch(`${baseUrl}/student/curriculum`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(studentCurrAfterRes.status, 200);
    const studentCurrAfter = (await studentCurrAfterRes.json()) as {
      modules: Array<{
        id: string;
        lessons: Array<{ id: string; recordingUrl: string | null }>;
      }>;
    };
    const publishedW2 = studentCurrAfter.modules.find(
      (m) => m.id === week2Mod.id
    );
    assert.ok(publishedW2, "Newly published Week 2 must appear for student");
    const syncedLesson = publishedW2.lessons.find(
      (l) => l.id === tempWeek2LessonId
    );
    assert.equal(
      syncedLesson?.recordingUrl,
      syncedRecordingUrl,
      "Synced recordingUrl must appear on the student's lesson"
    );
    console.log(
      "PASS 6: Mentor publishes module, syncs live session recording to lesson, and student receives it"
    );

    console.log("ALL PHASE 3 VERIFICATION CHECKS PASSED");
  } finally {
    if (tempLiveSessionId) {
      await prisma.liveSession
        .delete({ where: { id: tempLiveSessionId } })
        .catch(() => {});
    }
    if (tempWeek2LessonId) {
      await prisma.lesson
        .delete({ where: { id: tempWeek2LessonId } })
        .catch(() => {});
    }
    if (unpublishedWeek2Id) {
      await prisma.curriculumModule
        .update({
          where: { id: unpublishedWeek2Id },
          data: { isPublished: false },
        })
        .catch(() => {});
    }
    if (tempStudentId) {
      await prisma.user
        .delete({ where: { id: tempStudentId } })
        .catch(() => {});
    }
    await prisma.$disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

run().catch((err) => {
  console.error("Phase 3 verification failed:", err);
  process.exit(1);
});
