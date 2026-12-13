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

  let studentAId: string | null = null;
  let studentBId: string | null = null;
  let testId: string | null = null;
  let slotId: string | null = null;
  let squadAId: string | null = null;
  let squadBId: string | null = null;

  try {
    const adminEmail = process.env.SEED_ADMIN_EMAIL!;
    const adminPassword = process.env.SEED_ADMIN_PASSWORD!;
    const mentorEmail = process.env.SEED_MENTOR_EMAIL!;
    const mentorPassword = process.env.SEED_MENTOR_PASSWORD!;

    const batch = await prisma.batch.findFirstOrThrow({
      where: { code: process.env.SEED_BATCH_CODE || "BATCH-2026-01" },
      select: { id: true },
    });

    const pw = "VerifyWave3#2026!";
    const pwHash = await hashPassword(pw);
    const ts = Date.now();
    const emailA = `wave3-a-${ts}@snasquare.local`;
    const emailB = `wave3-b-${ts}@snasquare.local`;

    const [stA, stB] = await Promise.all([
      prisma.user.create({
        data: {
          internId: `SNA-26-V${String(ts).slice(-4)}1`,
          fullName: "Wave3 Student Alpha",
          email: emailA,
          passwordHash: pwHash,
          role: Role.STUDENT,
          isActive: true,
          mustChangePassword: false,
          batchId: batch.id,
          studentProfile: {
            create: {
              phone: "9876543210",
              onboardingCompleted: true,
              ndaAcceptedAt: new Date(),
              ndaVersion: "v1.0",
            },
          },
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          internId: `SNA-26-V${String(ts).slice(-4)}2`,
          fullName: "Wave3 Student Beta",
          email: emailB,
          passwordHash: pwHash,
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
      }),
    ]);
    studentAId = stA.id;
    studentBId = stB.id;

    const login = async (email: string, password: string) => {
      const jar = new CookieJar();
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      assert.equal(res.status, 200);
      jar.updateFromResponse(res);
      return jar;
    };

    const [adminJar, mentorJar, jarA, jarB] = await Promise.all([
      login(adminEmail, adminPassword),
      login(mentorEmail, mentorPassword),
      login(emailA, pw),
      login(emailB, pw),
    ]);

    // 1. Practical test scoring
    const createTestRes = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/practical-tests`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          weekNumber: 1,
          title: "Wave3 Live Practical Check",
          maxMarks: 100,
          scheduledDate: "2026-12-13",
          isPublished: true,
        }),
      }
    );
    assert.equal(createTestRes.status, 201);
    testId = ((await createTestRes.json()) as { test: { id: string } }).test.id;

    const scoreRes = await fetch(
      `${baseUrl}/staff/practical-tests/${testId}/scores`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          scores: [
            {
              studentId: studentAId,
              marksObtained: 92,
              remarks: "Excellent live coding",
            },
          ],
        }),
      }
    );
    assert.equal(scoreRes.status, 200);

    const stTestsRes = await fetch(`${baseUrl}/student/practical-tests`, {
      headers: { Cookie: jarA.toHeader() },
    });
    assert.equal(stTestsRes.status, 200);
    const stTestsJson = (await stTestsRes.json()) as {
      tests: Array<{ id: string; marksObtained: number | null }>;
    };
    const matchedTest = stTestsJson.tests.find((t) => t.id === testId);
    assert.equal(matchedTest?.marksObtained, 92);
    console.log("PASS 1: Practical test scoring persists and is scoped per student");

    // 2. Atomic viva slot booking (blocks double-booking)
    const createSlotRes = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/viva-slots`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          startsAt: new Date(Date.now() + 7200_000).toISOString(),
          durationMinutes: 15,
          meetingUrl: "https://meet.google.com/viva-verify",
        }),
      }
    );
    assert.equal(createSlotRes.status, 201);
    slotId = ((await createSlotRes.json()) as { slot: { id: string } }).slot.id;

    const [bookA, bookB] = await Promise.all([
      fetch(`${baseUrl}/student/viva-slots/${slotId}/book`, {
        method: "POST",
        headers: { Cookie: jarA.toHeader() },
      }),
      fetch(`${baseUrl}/student/viva-slots/${slotId}/book`, {
        method: "POST",
        headers: { Cookie: jarB.toHeader() },
      }),
    ]);

    const statuses = [bookA.status, bookB.status].sort((x, y) => x - y);
    assert.deepEqual(
      statuses,
      [200, 409],
      "Concurrent viva booking must succeed once (200) and reject duplicate (409)"
    );

    const winnerJar = bookA.status === 200 ? jarA : jarB;
    const winnerId = bookA.status === 200 ? studentAId : studentBId;
    const loserJar = bookA.status === 200 ? jarB : jarA;

    const evalRes = await fetch(
      `${baseUrl}/staff/viva-slots/${slotId}/evaluate`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          score: 95,
          feedback: "Clear system design explanation",
          status: "COMPLETED",
        }),
      }
    );
    assert.equal(evalRes.status, 200);
    console.log("PASS 2: Atomic viva slot booking prevents double-booking race conditions");

    // 3. Squad isolation
    const sqARes = await fetch(`${baseUrl}/staff/batches/${batch.id}/squads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: mentorJar.toHeader(),
      },
      body: JSON.stringify({
        name: "Verify Squad One",
        projectTitle: "Project One",
        members: [{ studentId: studentAId, squadRole: "WEB_DEV" }],
      }),
    });
    assert.equal(sqARes.status, 201);
    squadAId = ((await sqARes.json()) as { squad: { id: string } }).squad.id;

    const sqBRes = await fetch(`${baseUrl}/staff/batches/${batch.id}/squads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: mentorJar.toHeader(),
      },
      body: JSON.stringify({
        name: "Verify Squad Two",
        projectTitle: "Project Two",
        members: [{ studentId: studentBId, squadRole: "QA_AUTOMATION" }],
      }),
    });
    assert.equal(sqBRes.status, 201);
    squadBId = ((await sqBRes.json()) as { squad: { id: string } }).squad.id;

    const mySqARes = await fetch(`${baseUrl}/student/squad`, {
      headers: { Cookie: jarA.toHeader() },
    });
    assert.equal(mySqARes.status, 200);
    const mySqA = (await mySqARes.json()) as {
      squad: { id: string; name: string };
    };
    assert.equal(mySqA.squad.id, squadAId);
    assert.notEqual(mySqA.squad.id, squadBId);
    console.log("PASS 3: Squad isolation ensures students only see their own squad");

    // 4. Weighted score calculation, certificate issuance, PDF %PDF- check, and public verify zero PII
    // Ensure winner student has >= 80% attendance and high assignment score
    const attRes = await fetch(
      `${baseUrl}/staff/batches/${batch.id}/attendance`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          sessionDate: "2026-12-13",
          records: [{ studentId: winnerId, status: "PRESENT" }],
        }),
      }
    );
    assert.equal(attRes.status, 200);

    // Ensure winner has scored assignment marks if needed for >= 70% weighted score
    // Weight: 0.20*100 (20) + 0.30*assignment + 0.20*practical + 0.30*95 (28.5)
    // Make sure winnerId is studentAId (who has 92 practical) -> 20 + 28.5 + 18.4 = 66.9 + assignment!
    // Let's also grade all published assignments for winnerId cleanly so weighted score >= 70
    const pubAssigns = await prisma.assignment.findMany({
      where: { batchId: batch.id, isPublished: true },
      select: { id: true, maxMarks: true },
    });
    for (const a of pubAssigns) {
      await prisma.submission.upsert({
        where: { assignmentId_studentId: { assignmentId: a.id, studentId: winnerId } },
        update: { status: "GRADED", marksObtained: a.maxMarks },
        create: {
          assignmentId: a.id,
          studentId: winnerId,
          prUrl: "https://github.com/snasquare/repo/pull/1",
          status: "GRADED",
          marksObtained: a.maxMarks,
        },
      });
    }

    // Also score practical tests for winnerId if winner was studentB
    if (winnerId !== studentAId) {
      await fetch(`${baseUrl}/staff/practical-tests/${testId}/scores`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: mentorJar.toHeader(),
        },
        body: JSON.stringify({
          scores: [{ studentId: winnerId, marksObtained: 90 }],
        }),
      });
    }

    // Student cannot call admin graduation or issue certificates (403)
    const unauthCertRes = await fetch(
      `${baseUrl}/admin/batches/${batch.id}/certificates/issue`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: loserJar.toHeader(),
        },
        body: JSON.stringify({ studentIds: [winnerId] }),
      }
    );
    assert.equal(unauthCertRes.status, 403);

    const issueRes = await fetch(
      `${baseUrl}/admin/batches/${batch.id}/certificates/issue`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: adminJar.toHeader(),
        },
        body: JSON.stringify({ studentIds: [winnerId] }),
      }
    );
    assert.equal(issueRes.status, 201);
    const issueJson = (await issueRes.json()) as {
      certificates: Array<{ credentialId: string; finalWeightedScore: number }>;
    };
    assert.equal(issueJson.certificates.length, 1);
    const credentialId = issueJson.certificates[0].credentialId;
    assert.ok(issueJson.certificates[0].finalWeightedScore >= 70);

    // PDF download starts with %PDF-
    const pdfRes = await fetch(`${baseUrl}/student/certificate/download`, {
      headers: { Cookie: winnerJar.toHeader() },
    });
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(
      pdfBuf.subarray(0, 5).toString("ascii"),
      "%PDF-",
      "Certificate download must return a valid %PDF- binary"
    );

    // Public verification endpoint returns zero PII
    const pubVerifyRes = await fetch(
      `${baseUrl}/public/verify/${credentialId}`
    );
    assert.equal(pubVerifyRes.status, 200);
    const pubText = await pubVerifyRes.text();
    assert.ok(!pubText.includes(emailA), "Public verify must not expose email");
    assert.ok(!pubText.includes(emailB), "Public verify must not expose email");
    assert.ok(!pubText.includes("9876543210"), "Public verify must not expose phone");
    const pubJson = JSON.parse(pubText) as {
      credential: { credentialId: string; isValid: boolean };
    };
    assert.equal(pubJson.credential.credentialId, credentialId);
    assert.equal(pubJson.credential.isValid, true);
    console.log(
      "PASS 4: Weighted score engine, PDF certificate (%PDF-), and zero-PII public verification passed"
    );

    console.log("ALL WAVE 3 VERIFICATION CHECKS PASSED");
  } finally {
    if (squadAId) {
      await prisma.projectSquad
        .delete({ where: { id: squadAId } })
        .catch(() => {});
    }
    if (squadBId) {
      await prisma.projectSquad
        .delete({ where: { id: squadBId } })
        .catch(() => {});
    }
    if (slotId) {
      await prisma.vivaSlot.delete({ where: { id: slotId } }).catch(() => {});
    }
    if (testId) {
      await prisma.practicalTest
        .delete({ where: { id: testId } })
        .catch(() => {});
    }
    if (studentAId) {
      await prisma.user.delete({ where: { id: studentAId } }).catch(() => {});
    }
    if (studentBId) {
      await prisma.user.delete({ where: { id: studentBId } }).catch(() => {});
    }
    await prisma.$disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

run().catch((err) => {
  console.error("Wave 3 verification failed:", err);
  process.exit(1);
});
