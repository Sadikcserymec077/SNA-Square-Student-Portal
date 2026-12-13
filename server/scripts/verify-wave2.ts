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
  let tempDoubtId: string | null = null;
  let tempLeaveId: string | null = null;

  try {
    const mentorEmail = process.env.SEED_MENTOR_EMAIL!;
    const mentorPassword = process.env.SEED_MENTOR_PASSWORD!;

    const batch = await prisma.batch.findFirstOrThrow({
      where: { code: process.env.SEED_BATCH_CODE || "BATCH-2026-01" },
      select: { id: true },
    });

    const tempFullName = "Wave2 SecretStudentName";
    const tempInternId = `SNA-26-W${String(Date.now()).slice(-4)}`;
    const tempEmail = `verify-wave2-${Date.now()}@snasquare.local`;
    const tempPassword = "VerifyWave2#2026!";
    const passwordHash = await hashPassword(tempPassword);

    const tempStudent = await prisma.user.create({
      data: {
        internId: tempInternId,
        fullName: tempFullName,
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

    const studentJar = new CookieJar();
    const sLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: tempEmail, password: tempPassword }),
    });
    assert.equal(sLogin.status, 200);
    studentJar.updateFromResponse(sLogin);

    const mentorJar = new CookieJar();
    const mLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: mentorEmail, password: mentorPassword }),
    });
    assert.equal(mLogin.status, 200);
    mentorJar.updateFromResponse(mLogin);

    // 1. Rubric grading updates student gradebook
    const assignRes = await fetch(`${baseUrl}/student/assignments`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(assignRes.status, 200);
    const assignJson = (await assignRes.json()) as {
      assignments: Array<{
        id: string;
        requireLiveUrl: boolean;
        maxMarks: number;
      }>;
    };
    const targetAssignment = assignJson.assignments.find(
      (a) => !a.requireLiveUrl
    );
    assert.ok(targetAssignment, "Published assignment must exist");

    const submitRes = await fetch(
      `${baseUrl}/student/assignments/${targetAssignment.id}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: JSON.stringify({
          prUrl: "https://github.com/snasquare/week1-lab/pull/99",
        }),
      }
    );
    assert.equal(submitRes.status, 200);
    const submitJson = (await submitRes.json()) as {
      submission: { id: string };
    };

    const gradeRes = await fetch(
      `${baseUrl}/staff/submissions/${submitJson.submission.id}/grade`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          action: "GRADE",
          rubricScores: {
            functionality: 36,
            quality: 22,
            gitHygiene: 14,
            timeliness: 18,
          },
          mentorFeedback: "Clean modular code and well-structured PR.",
        }),
      }
    );
    assert.equal(gradeRes.status, 200);

    const gradebookRes = await fetch(`${baseUrl}/student/gradebook`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(gradebookRes.status, 200);
    const gradebookJson = (await gradebookRes.json()) as {
      items: Array<{
        assignmentId: string;
        submission: {
          status: string;
          marksObtained: number;
          rubricBreakdown: { rawTotal: number } | null;
        } | null;
      }>;
      summary: { gradedCount: number; averagePercent: number };
    };
    const gradedItem = gradebookJson.items.find(
      (i) => i.assignmentId === targetAssignment.id
    );
    assert.equal(gradedItem?.submission?.status, "GRADED");
    assert.equal(gradedItem?.submission?.marksObtained, 90);
    assert.equal(gradedItem?.submission?.rubricBreakdown?.rawTotal, 90);
    assert.equal(gradebookJson.summary.gradedCount, 1);
    assert.equal(gradebookJson.summary.averagePercent, 90);
    console.log("PASS 1: Rubric grading updates student gradebook accurately");

    // 2. Leave approval auto-marks EXCUSED attendance across [fromDate..toDate]
    const leaveRes = await fetch(`${baseUrl}/student/leaves`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: studentJar.toHeader(),
      },
      body: JSON.stringify({
        fromDate: "2026-12-20",
        toDate: "2026-12-21",
        reason: "University semester examination",
      }),
    });
    assert.equal(leaveRes.status, 201);
    const leaveJson = (await leaveRes.json()) as { leave: { id: string } };
    tempLeaveId = leaveJson.leave.id;

    const approveRes = await fetch(
      `${baseUrl}/staff/leaves/${tempLeaveId}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          status: "APPROVED",
          reviewNote: "Approved for exam",
        }),
      }
    );
    assert.equal(approveRes.status, 200);

    const studentAttRes = await fetch(`${baseUrl}/student/attendance`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(studentAttRes.status, 200);
    const studentAttJson = (await studentAttRes.json()) as {
      records: Array<{ sessionDate: string; status: string }>;
      summary: { excused: number };
    };
    assert.equal(studentAttJson.summary.excused, 2);
    assert.ok(
      studentAttJson.records.some(
        (r) => r.sessionDate === "2026-12-20" && r.status === "EXCUSED"
      )
    );
    assert.ok(
      studentAttJson.records.some(
        (r) => r.sessionDate === "2026-12-21" && r.status === "EXCUSED"
      )
    );
    console.log(
      "PASS 2: Leave approval auto-marks EXCUSED attendance across date range"
    );

    // 3. GET /api/student/faqs strips all student PII
    const doubtRes = await fetch(`${baseUrl}/student/doubts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: studentJar.toHeader(),
      },
      body: JSON.stringify({
        title: "How to resolve Prisma P1000 error?",
        description: "Seeing authentication failed on port 5432",
        codeSnippet: "DATABASE_URL=...",
      }),
    });
    assert.equal(doubtRes.status, 201);
    const doubtJson = (await doubtRes.json()) as { doubt: { id: string } };
    tempDoubtId = doubtJson.doubt.id;

    const faqPublishRes = await fetch(
      `${baseUrl}/staff/doubts/${tempDoubtId}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          status: "RESOLVED",
          mentorReply: "Use port 5434 matching docker-compose.yml.",
          isFaq: true,
        }),
      }
    );
    assert.equal(faqPublishRes.status, 200);

    const faqsRes = await fetch(`${baseUrl}/student/faqs`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(faqsRes.status, 200);
    const faqsText = await faqsRes.text();
    assert.ok(!faqsText.includes(tempStudentId), "FAQ must strip studentId");
    assert.ok(!faqsText.includes(tempFullName), "FAQ must strip student name");
    assert.ok(!faqsText.includes(tempInternId), "FAQ must strip internId");
    assert.ok(!faqsText.includes(tempEmail), "FAQ must strip email");
    const faqsJson = JSON.parse(faqsText) as {
      faqs: Array<{ id: string; title: string }>;
    };
    assert.ok(
      faqsJson.faqs.some((f) => f.id === tempDoubtId),
      "Published FAQ must appear in GET /api/student/faqs"
    );
    console.log("PASS 3: GET /api/student/faqs strips all student PII");

    // 4. Unauthorized role calls return 403
    const unauthorizedChecks = [
      {
        method: "PATCH",
        url: `${baseUrl}/staff/submissions/${submitJson.submission.id}/grade`,
        body: { action: "REQUEST_CHANGES", mentorFeedback: "test" },
      },
      {
        method: "POST",
        url: `${baseUrl}/staff/batches/${batch.id}/attendance`,
        body: {
          sessionDate: "2026-12-22",
          records: [{ studentId: tempStudentId, status: "PRESENT" }],
        },
      },
      {
        method: "PATCH",
        url: `${baseUrl}/staff/leaves/${tempLeaveId}`,
        body: { status: "APPROVED" },
      },
      {
        method: "PATCH",
        url: `${baseUrl}/staff/doubts/${tempDoubtId}`,
        body: { isFaq: false },
      },
      {
        method: "POST",
        url: `${baseUrl}/staff/batches/${batch.id}/announcements`,
        body: { title: "Unauthorized", body: "Should fail" },
      },
    ];
    for (const check of unauthorizedChecks) {
      const res = await fetch(check.url, {
        method: check.method,
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: JSON.stringify(check.body),
      });
      assert.equal(
        res.status,
        403,
        `Student must receive 403 on ${check.method} ${check.url}`
      );
    }

    // Also verify mentor cannot post global announcement (isGlobal: true)
    const mentorGlobalRes = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/announcements`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          title: "Global Attempt",
          body: "Mentors should not post global announcements",
          isGlobal: true,
        }),
      }
    );
    assert.equal(mentorGlobalRes.status, 403);
    console.log("PASS 4: Unauthorized role calls return 403");

    console.log("ALL WAVE 2 VERIFICATION CHECKS PASSED");
  } finally {
    if (tempDoubtId) {
      await prisma.doubtTicket
        .delete({ where: { id: tempDoubtId } })
        .catch(() => {});
    }
    if (tempLeaveId) {
      await prisma.leaveRequest
        .delete({ where: { id: tempLeaveId } })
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
  console.error("Wave 2 verification failed:", err);
  process.exit(1);
});
