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
  let tempPastNoLateId: string | null = null;
  let tempPastAllowLateId: string | null = null;
  let originalOrgName: string | null = null;
  let batchIdRef: string | null = null;

  try {
    const mentorEmail = process.env.SEED_MENTOR_EMAIL!;
    const mentorPassword = process.env.SEED_MENTOR_PASSWORD!;

    const batch = await prisma.batch.findFirstOrThrow({
      where: { code: process.env.SEED_BATCH_CODE || "BATCH-2026-01" },
      select: { id: true, githubOrgName: true },
    });
    batchIdRef = batch.id;
    originalOrgName = batch.githubOrgName;

    const tempEmail = `verify-phase4-${Date.now()}@snasquare.local`;
    const tempPassword = "VerifyPhase4#2026!";
    const passwordHash = await hashPassword(tempPassword);

    const tempStudent = await prisma.user.create({
      data: {
        internId: `SNA-26-A${String(Date.now()).slice(-4)}`,
        fullName: "Phase4 Verify Student",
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

    // 1. Draft assignments do not appear in GET /api/student/assignments and return 404 on submit
    const staffAssignRes = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/assignments`,
      { headers: { Cookie: mentorJar.toHeader() } }
    );
    assert.equal(staffAssignRes.status, 200);
    const staffAssignJson = (await staffAssignRes.json()) as {
      assignments: Array<{
        id: string;
        isPublished: boolean;
        requireLiveUrl: boolean;
      }>;
    };
    const draftAssignment = staffAssignJson.assignments.find(
      (a) => !a.isPublished
    );
    assert.ok(draftAssignment, "Seeded draft assignment must exist");
    const publishedAssignment = staffAssignJson.assignments.find(
      (a) => a.isPublished && !a.requireLiveUrl
    );
    assert.ok(publishedAssignment, "Seeded published assignment must exist");

    const studentAssignRes = await fetch(`${baseUrl}/student/assignments`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(studentAssignRes.status, 200);
    const studentAssignJson = (await studentAssignRes.json()) as {
      assignments: Array<{ id: string }>;
    };
    assert.ok(
      !studentAssignJson.assignments.some((a) => a.id === draftAssignment.id),
      "Draft assignments must not appear in GET /api/student/assignments"
    );

    const draftSubmitRes = await fetch(
      `${baseUrl}/student/assignments/${draftAssignment.id}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: JSON.stringify({
          prUrl: "https://github.com/SNA-Square-Interns/repo/pull/1",
        }),
      }
    );
    assert.equal(
      draftSubmitRes.status,
      404,
      "Submitting to a draft assignment must return 404"
    );
    console.log(
      "PASS 1: Draft assignments excluded from GET /api/student/assignments and return 404 on submit"
    );

    // 2. Non-PR GitHub links, javascript:alert(1), and wrong org PR links rejected with 400
    const orgSetRes = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/github-org`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({ githubOrgName: "SNA-Square-Interns-2026" }),
      }
    );
    assert.equal(orgSetRes.status, 200);

    const badUrls = [
      "https://github.com/user/repo",
      "javascript:alert(1)",
      "https://github.com/wrong-org/repo/pull/12",
    ];
    for (const badPr of badUrls) {
      const res = await fetch(
        `${baseUrl}/student/assignments/${publishedAssignment.id}/submit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: studentJar.toHeader(),
          },
          body: JSON.stringify({ prUrl: badPr }),
        }
      );
      assert.equal(
        res.status,
        400,
        `Invalid/wrong-org URL "${badPr}" must be rejected with 400`
      );
    }
    console.log(
      "PASS 2: Non-PR GitHub URLs, javascript: links, and wrong-org PRs rejected with 400"
    );

    // 3. Valid PR submission creates SubmissionRevision v1, resubmitting increments submissionCount to 2 and preserves v1
    const prV1 = "https://github.com/SNA-Square-Interns-2026/week1-lab/pull/4";
    const sub1Res = await fetch(
      `${baseUrl}/student/assignments/${publishedAssignment.id}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: JSON.stringify({
          prUrl: prV1,
          studentNotes: "First PR ready for review",
        }),
      }
    );
    assert.equal(sub1Res.status, 200);
    const sub1Json = (await sub1Res.json()) as {
      submission: { submissionCount: number };
      revision: { versionNumber: number };
    };
    assert.equal(sub1Json.submission.submissionCount, 1);
    assert.equal(sub1Json.revision.versionNumber, 1);

    const prV2 = "https://github.com/SNA-Square-Interns-2026/week1-lab/pull/5";
    const sub2Res = await fetch(
      `${baseUrl}/student/assignments/${publishedAssignment.id}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: JSON.stringify({
          prUrl: prV2,
          studentNotes: "Updated PR with fixes",
        }),
      }
    );
    assert.equal(sub2Res.status, 200);
    const sub2Json = (await sub2Res.json()) as {
      submission: { submissionCount: number };
      revision: { versionNumber: number };
    };
    assert.equal(sub2Json.submission.submissionCount, 2);
    assert.equal(sub2Json.revision.versionNumber, 2);

    const detailRes = await fetch(
      `${baseUrl}/student/assignments/${publishedAssignment.id}`,
      { headers: { Cookie: studentJar.toHeader() } }
    );
    assert.equal(detailRes.status, 200);
    const detailJson = (await detailRes.json()) as {
      revisions: Array<{ versionNumber: number; prUrl: string }>;
    };
    assert.equal(detailJson.revisions.length, 2);
    assert.ok(
      detailJson.revisions.some(
        (r) => r.versionNumber === 1 && r.prUrl === prV1
      ),
      "Revision v1 must remain intact in history"
    );
    console.log(
      "PASS 3: Valid PR submission creates v1 and resubmission increments submissionCount to 2 while keeping v1"
    );

    // 4. Extra fields like status: "GRADED" or marksObtained: 100 rejected with 400
    const massAssignRes = await fetch(
      `${baseUrl}/student/assignments/${publishedAssignment.id}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: JSON.stringify({
          prUrl: prV2,
          status: "GRADED",
          marksObtained: 100,
        }),
      }
    );
    assert.equal(
      massAssignRes.status,
      400,
      "Extra fields status/marksObtained must be rejected with 400"
    );
    console.log(
      "PASS 4: Mass-assignment fields (status, marksObtained) rejected with 400"
    );

    // 5. Past-due enforcement: allowLateSubmission: false -> 400; allowLateSubmission: true -> LATE
    const pastDueIso = new Date(Date.now() - 3600_000).toISOString();

    const noLateCreate = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/assignments`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          title: "Past Due Locked Task",
          description: "Test strict deadline",
          type: "WEEKLY_TASK",
          dueAt: pastDueIso,
          allowLateSubmission: false,
          isPublished: true,
        }),
      }
    );
    assert.equal(noLateCreate.status, 201);
    tempPastNoLateId = (
      (await noLateCreate.json()) as { assignment: { id: string } }
    ).assignment.id;

    const noLateSubmit = await fetch(
      `${baseUrl}/student/assignments/${tempPastNoLateId}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: JSON.stringify({ prUrl: prV2 }),
      }
    );
    assert.equal(
      noLateSubmit.status,
      400,
      "Submitting after dueAt with allowLateSubmission=false must return 400"
    );

    const allowLateCreate = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/assignments`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          title: "Past Due Late Allowed Task",
          description: "Test late marking",
          type: "WEEKLY_TASK",
          dueAt: pastDueIso,
          allowLateSubmission: true,
          isPublished: true,
        }),
      }
    );
    assert.equal(allowLateCreate.status, 201);
    tempPastAllowLateId = (
      (await allowLateCreate.json()) as { assignment: { id: string } }
    ).assignment.id;

    const lateSubmit = await fetch(
      `${baseUrl}/student/assignments/${tempPastAllowLateId}/submit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: JSON.stringify({ prUrl: prV2 }),
      }
    );
    assert.equal(lateSubmit.status, 200);
    const lateSubmitJson = (await lateSubmit.json()) as {
      submission: { status: string };
    };
    assert.equal(lateSubmitJson.submission.status, "LATE");
    console.log(
      "PASS 5: Past-due submission blocked when allowLateSubmission=false and marked LATE when true"
    );

    // 6. Student receives 403 on all /api/staff/* assignment and submission roster endpoints
    const staffEndpoints = [
      {
        method: "PATCH",
        url: `${baseUrl}/staff/batches/${batch.id}/github-org`,
        body: { githubOrgName: "hack" },
      },
      {
        method: "GET",
        url: `${baseUrl}/staff/batches/${batch.id}/assignments`,
      },
      {
        method: "POST",
        url: `${baseUrl}/staff/batches/${batch.id}/assignments`,
        body: {},
      },
      {
        method: "GET",
        url: `${baseUrl}/staff/assignments/${publishedAssignment.id}/submissions`,
      },
    ];
    for (const ep of staffEndpoints) {
      const res = await fetch(ep.url, {
        method: ep.method,
        headers: {
          "Content-Type": "application/json",
          Cookie: studentJar.toHeader(),
        },
        body: ep.body ? JSON.stringify(ep.body) : undefined,
      });
      assert.equal(
        res.status,
        403,
        `Student must receive 403 on ${ep.method} ${ep.url}`
      );
    }
    console.log(
      "PASS 6: Student receives 403 on all /api/staff/* assignment and roster endpoints"
    );

    console.log("ALL PHASE 4 VERIFICATION CHECKS PASSED");
  } finally {
    if (batchIdRef) {
      await prisma.batch
        .update({
          where: { id: batchIdRef },
          data: { githubOrgName: originalOrgName },
        })
        .catch(() => {});
    }
    if (tempPastNoLateId) {
      await prisma.assignment
        .delete({ where: { id: tempPastNoLateId } })
        .catch(() => {});
    }
    if (tempPastAllowLateId) {
      await prisma.assignment
        .delete({ where: { id: tempPastAllowLateId } })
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
  console.error("Phase 4 verification failed:", err);
  process.exit(1);
});
