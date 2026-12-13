import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";

class CookieJar {
  private cookies = new Map<string, string>();

  updateFromResponse(res: Response): string[] {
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
        if (val) {
          this.cookies.set(name, val);
        } else {
          this.cookies.delete(name);
        }
      }
    }
    return rawCookies;
  }

  toHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  has(name: string): boolean {
    return this.cookies.has(name);
  }
}

async function run(): Promise<void> {
  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, "127.0.0.1", () => resolve(srv));
  });

  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;
  let createdStudentId: string | null = null;

  try {
    const adminEmail = process.env.SEED_ADMIN_EMAIL!;
    const adminPassword = process.env.SEED_ADMIN_PASSWORD!;
    const mentorEmail = process.env.SEED_MENTOR_EMAIL!;
    const mentorPassword = process.env.SEED_MENTOR_PASSWORD!;

    // 1. Login works and sets HttpOnly cookies
    const adminJar = new CookieJar();
    const adminLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    assert.equal(adminLoginRes.status, 200, "Admin login should succeed");
    const adminSetCookies = adminJar.updateFromResponse(adminLoginRes);
    assert.ok(
      adminSetCookies.some(
        (c) =>
          c.startsWith("access_token=") &&
          c.includes("HttpOnly") &&
          c.includes("SameSite=Strict")
      ),
      "access_token cookie must be HttpOnly and SameSite=Strict"
    );
    assert.ok(
      adminSetCookies.some(
        (c) =>
          c.startsWith("refresh_token=") &&
          c.includes("HttpOnly") &&
          c.includes("SameSite=Strict")
      ),
      "refresh_token cookie must be HttpOnly and SameSite=Strict"
    );
    console.log("PASS 1: Login works and sets HttpOnly SameSite=Strict cookies");

    // Get seeded batch ID
    const batchesRes = await fetch(`${baseUrl}/admin/batches`, {
      headers: { Cookie: adminJar.toHeader() },
    });
    assert.equal(batchesRes.status, 200);
    const batchesJson = (await batchesRes.json()) as {
      batches: Array<{ id: string }>;
    };
    assert.ok(batchesJson.batches.length > 0, "Seeded batch must exist");
    const batchId = batchesJson.batches[0].id;

    // Provision a temporary student with mustChangePassword=true
    const testEmail = `verify-phase2-${Date.now()}@snasquare.local`;
    const importRes = await fetch(`${baseUrl}/admin/students/bulk-import`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminJar.toHeader(),
      },
      body: JSON.stringify({
        students: [
          {
            fullName: "Verify Phase2 Student",
            email: testEmail,
            batchId,
          },
        ],
      }),
    });
    assert.equal(importRes.status, 201, "Bulk import must create student");
    const importJson = (await importRes.json()) as {
      created: Array<{ id: string; temporaryPassword: string }>;
    };
    createdStudentId = importJson.created[0].id;
    const tempPassword = importJson.created[0].temporaryPassword;

    // 2. Forced password change blocks /api/student/onboarding with 403 until changed
    const studentJar = new CookieJar();
    const studentLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, password: tempPassword }),
    });
    assert.equal(studentLoginRes.status, 200);
    studentJar.updateFromResponse(studentLoginRes);

    const blockedOnboardingRes = await fetch(`${baseUrl}/student/onboarding`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(
      blockedOnboardingRes.status,
      403,
      "Onboarding must return 403 while mustChangePassword is true"
    );
    const blockedBody = (await blockedOnboardingRes.json()) as { code: string };
    assert.equal(blockedBody.code, "PASSWORD_CHANGE_REQUIRED");

    const newPassword = "VerifiedStrong#2026!";
    const changePwRes = await fetch(`${baseUrl}/auth/change-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: studentJar.toHeader(),
      },
      body: JSON.stringify({
        currentPassword: tempPassword,
        newPassword,
      }),
    });
    assert.equal(changePwRes.status, 200, "Password change must succeed");
    studentJar.updateFromResponse(changePwRes);

    const unlockedOnboardingRes = await fetch(`${baseUrl}/student/onboarding`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(
      unlockedOnboardingRes.status,
      200,
      "Onboarding must succeed after password change"
    );
    console.log(
      "PASS 2: Forced password change blocks /api/student/onboarding with 403 until changed"
    );

    // 3. Magic-byte check rejects fake .pdf containing <script>alert(1)</script> with 400
    const fakeForm = new FormData();
    fakeForm.append("docType", "resume");
    fakeForm.append(
      "file",
      new Blob(["<script>alert(1)</script>"], { type: "application/pdf" }),
      "malicious.pdf"
    );
    const fakeUploadRes = await fetch(`${baseUrl}/files/upload`, {
      method: "POST",
      headers: { Cookie: studentJar.toHeader() },
      body: fakeForm,
    });
    assert.equal(
      fakeUploadRes.status,
      400,
      "Fake PDF script payload must be rejected with 400"
    );
    const fakeBody = (await fakeUploadRes.json()) as { code: string };
    assert.equal(fakeBody.code, "INVALID_FILE_SIGNATURE");
    console.log(
      "PASS 3: Magic-byte check rejects disguised script PDF with 400"
    );

    // 4. Valid PDF upload succeeds and stores outside public webroot
    const validPdfBytes = Buffer.from(
      "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\n%%EOF\n",
      "utf-8"
    );
    const validForm = new FormData();
    validForm.append("docType", "resume");
    validForm.append(
      "file",
      new Blob([validPdfBytes], { type: "application/pdf" }),
      "resume.pdf"
    );
    const validUploadRes = await fetch(`${baseUrl}/files/upload`, {
      method: "POST",
      headers: { Cookie: studentJar.toHeader() },
      body: validForm,
    });
    assert.equal(validUploadRes.status, 201, "Valid PDF upload must succeed");

    const profileRow = await prisma.studentProfile.findUnique({
      where: { userId: createdStudentId },
      select: { resumeObjectKey: true },
    });
    assert.ok(
      profileRow?.resumeObjectKey?.startsWith(
        `private/students/${createdStudentId}/resume-`
      )
    );
    const storedPath = path.resolve(
      __dirname,
      "../private_uploads",
      profileRow.resumeObjectKey
    );
    const stat = await fs.stat(storedPath);
    assert.ok(stat.isFile(), "Uploaded file must exist inside private_uploads");

    const accessSelfRes = await fetch(
      `${baseUrl}/files/access?docType=resume`,
      { headers: { Cookie: studentJar.toHeader() } }
    );
    assert.equal(accessSelfRes.status, 200);
    const accessSelfJson = (await accessSelfRes.json()) as {
      url: string;
      expiresInSeconds: number;
    };
    assert.equal(accessSelfJson.expiresInSeconds, 60);

    const downloadRes = await fetch(
      `http://127.0.0.1:${addr.port}${accessSelfJson.url}`,
      { headers: { Cookie: studentJar.toHeader() } }
    );
    assert.equal(downloadRes.status, 200);
    assert.equal(downloadRes.headers.get("x-content-type-options"), "nosniff");
    console.log(
      "PASS 4: Valid PDF upload stores outside public webroot and serves via 60s signed URL"
    );

    // Also upload a valid PNG collegeId for student so mentor RBAC test tests permission, not 404
    const validPngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const idForm = new FormData();
    idForm.append("docType", "collegeId");
    idForm.append(
      "file",
      new Blob([validPngBytes], { type: "image/png" }),
      "id.png"
    );
    const idUploadRes = await fetch(`${baseUrl}/files/upload`, {
      method: "POST",
      headers: { Cookie: studentJar.toHeader() },
      body: idForm,
    });
    assert.equal(idUploadRes.status, 201);

    // 5. Student receives 403 on /api/admin/batches and /api/staff/readiness/:batchId
    const studentAdminRes = await fetch(`${baseUrl}/admin/batches`, {
      headers: { Cookie: studentJar.toHeader() },
    });
    assert.equal(
      studentAdminRes.status,
      403,
      "Student must receive 403 on /api/admin/batches"
    );

    const studentStaffRes = await fetch(
      `${baseUrl}/staff/readiness/${batchId}`,
      { headers: { Cookie: studentJar.toHeader() } }
    );
    assert.equal(
      studentStaffRes.status,
      403,
      "Student must receive 403 on /api/staff/readiness/:batchId"
    );
    console.log(
      "PASS 5: Student receives 403 on /api/admin/batches and /api/staff/readiness/:batchId"
    );

    // 6. Mentor receives 403 when requesting a student's collegeId file (but 200 for resume)
    const mentorJar = new CookieJar();
    const mentorLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: mentorEmail, password: mentorPassword }),
    });
    assert.equal(mentorLoginRes.status, 200, "Mentor login must succeed");
    mentorJar.updateFromResponse(mentorLoginRes);

    const mentorCollegeIdRes = await fetch(
      `${baseUrl}/files/access?docType=collegeId&studentId=${createdStudentId}`,
      { headers: { Cookie: mentorJar.toHeader() } }
    );
    assert.equal(
      mentorCollegeIdRes.status,
      403,
      "Mentor must receive 403 when requesting student collegeId"
    );

    const mentorResumeRes = await fetch(
      `${baseUrl}/files/access?docType=resume&studentId=${createdStudentId}`,
      { headers: { Cookie: mentorJar.toHeader() } }
    );
    assert.equal(
      mentorResumeRes.status,
      200,
      "Assigned mentor must be able to access student resume"
    );
    console.log(
      "PASS 6: Mentor receives 403 on student collegeId and 200 on assigned student resume"
    );

    console.log("ALL PHASE 2 SECURITY CHECKS PASSED");
  } finally {
    if (createdStudentId) {
      await prisma.user.delete({ where: { id: createdStudentId } }).catch(() => {});
      await fs
        .rm(
          path.resolve(
            __dirname,
            "../private_uploads/private/students",
            createdStudentId
          ),
          { recursive: true, force: true }
        )
        .catch(() => {});
    }
    await prisma.$disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

run().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
