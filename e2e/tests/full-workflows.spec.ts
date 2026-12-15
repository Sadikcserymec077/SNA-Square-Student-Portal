import { BrowserContext, expect, Page, test } from "@playwright/test";

const RUN_ID = Date.now().toString().slice(-6);
const BATCH_CODE = `QA-E2E-${RUN_ID}`;
const BATCH_NAME = `QA Automation Cohort ${RUN_ID}`;
const STUDENT_NAME = "QA Test Intern";
const STUDENT_EMAIL = `qa.e2e.${RUN_ID}@snasquare.local`;
const CSV_STUDENT_EMAIL = `qa.e2e.csv.${RUN_ID}@snasquare.local`;
const NEW_STUDENT_PASS = "QaStudent@2026!";

const VALID_PDF = Buffer.from(
    "JVBERi0xLjMKJf////8KNyAwIG9iago8PAovVHlwZSAvUGFnZQovUGFyZW50IDEgMCBSCi9NZWRpYUJveCBbMCAwIDIwMCAxMDBdCi9Db250ZW50cyA1IDAgUgovUmVzb3VyY2VzIDYgMCBSCj4+CmVuZG9iago2IDAgb2JqCjw8Ci9Qcm9jU2V0IFsvUERGIC9UZXh0IC9JbWFnZUIgL0ltYWdlQyAvSW1hZ2VJXQovQ29sb3JTcGFjZSA8PAo+Pgo+PgplbmRvYmoKNSAwIG9iago8PAovTGVuZ3RoIDI2Ci9GaWx0ZXIgL0ZsYXRlRGVjb2RlCj4+CnN0cmVhbQp4nDNUMFAwUNA1VDBQMDQwUEjO5QIAHN8DSwplbmRzdHJlYW0KZW5kb2JqCjEwIDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9QYXJlbnQgMSAwIFIKL01lZGlhQm94IFswIDAgMjAwIDEwMF0KL0NvbnRlbnRzIDggMCBSCi9SZXNvdXJjZXMgOSAwIFIKPj4KZW5kb2JqCjkgMCBvYmoKPDwKL1Byb2NTZXQgWy9QREYgL1RleHQgL0ltYWdlQiAvSW1hZ2VDIC9JbWFnZUldCi9Gb250IDw8Ci9GMSAxMSAwIFIKPj4KL0NvbG9yU3BhY2UgPDwKPj4KPj4KZW5kb2JqCjggMCBvYmoKPDwKL0xlbmd0aCA3OQovRmlsdGVyIC9GbGF0ZURlY29kZQo+PgpzdHJlYW0KeJwzVDBQMFDQNVQwUDA0MFBIzuUq5DLEEHMKgQoaKpgbKRha6hlbmCiE5HLpuxkqGBophKRxRduYGpoY2ikYxCqEeHG5hnAFcgEAE3URvQplbmRzdHJlYW0KZW5kb2JqCjEzIDAgb2JqCihQREZLaXQpCmVuZG9iagoxNCAwIG9iagooUERGS2l0KQplbmRvYmoKMTUgMCBvYmoKKEQ6MjAyNjEyMTQwNTE2MzZaKQplbmRvYmoKMTIgMCBvYmoKPDwKL1Byb2R1Y2VyIDEzIDAgUgovQ3JlYXRvciAxNCAwIFIKL0NyZWF0aW9uRGF0ZSAxNSAwIFIKPj4KZW5kb2JqCjExIDAgb2JqCjw8Ci9UeXBlIC9Gb250Ci9CYXNlRm9udCAvSGVsdmV0aWNhCi9TdWJ0eXBlIC9UeXBlMQovRW5jb2RpbmcgL1dpbkFuc2lFbmNvZGluZwo+PgplbmRvYmoKNCAwIG9iago8PAo+PgplbmRvYmoKMyAwIG9iago8PAovVHlwZSAvQ2F0YWxvZwovUGFnZXMgMSAwIFIKL05hbWVzIDIgMCBSCj4+CmVuZG9iagoxIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgMgovS2lkcyBbNyAwIFIgMTAgMCBSXQo+PgplbmRvYmoKMiAwIG9iago8PAovRGVzdHMgPDwKICAvTmFtZXMgWwpdCj4+Cj4+CmVuZG9iagp4cmVmCjAgMTYKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAxMDA3IDAwMDAwIG4gCjAwMDAwMDEwNzEgMDAwMDAgbiAKMDAwMDAwMDk0NSAwMDAwMCBuIAowMDAwMDAwOTI0IDAwMDAwIG4gCjAwMDAwMDAyMDQgMDAwMDAgbiAKMDAwMDAwMDExOSAwMDAwMCBuIAowMDAwMDAwMDE1IDAwMDAwIG4gCjAwMDAwMDA1MTQgMDAwMDAgbiAKMDAwMDAwMDQwNiAwMDAwMCBuIAowMDAwMDAwMzAxIDAwMDAwIG4gCjAwMDAwMDA4MjYgMDAwMDAgbiAKMDAwMDAwMDc1MCAwMDAwMCBuIAowMDAwMDAwNjY0IDAwMDAwIG4gCjAwMDAwMDA2ODkgMDAwMDAgbiAKMDAwMDAwMDcxNCAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDE2Ci9Sb290IDMgMCBSCi9JbmZvIDEyIDAgUgovSUQgWzwwNGM4NDM3M2NmZWRjMWQzMzcwYjFlMDRlNWVmYzAxNT4gPDA0Yzg0MzczY2ZlZGMxZDMzNzBiMWUwNGU1ZWZjMDE1Pl0KPj4Kc3RhcnR4cmVmCjExMTgKJSVFT0YK",
    "base64"
);
const FAKE_PDF = Buffer.from("<script>alert(1)</script>", "utf-8");
const VALID_PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
);

async function signIn(page: Page, email: string, password: string): Promise<void> {
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign In" }).click();
}

async function selectBatchByCode(page: Page, batchCode: string): Promise<void> {
    const select = page.locator("select").first();
    const option = select.locator("option", { hasText: batchCode }).first();
    await expect(option).toBeAttached();
    const value = await option.getAttribute("value");
    if (!value) throw new Error(`Batch option not found for ${batchCode}`);
    await select.selectOption(value);
}

test.describe.serial("Full End-to-End Workflows (TC-10 to TC-18)", () => {
    let adminCtx: BrowserContext;
    let mentorCtx: BrowserContext;
    let studentCtx: BrowserContext;
    let adminPage: Page;
    let mentorPage: Page;
    let studentPage: Page;

    let tempPassword = "";
    let issuedCredentialId = "";

    test.beforeAll(async ({ browser, request }) => {
        // Wake Render + Neon before starting the stateful workflow suite
        await Promise.allSettled([
            request.get("/api/health"),
            request.get("/api/verify/WARMUP-PING"),
        ]);
        adminCtx = await browser.newContext();
        mentorCtx = await browser.newContext();
        studentCtx = await browser.newContext();
        adminPage = await adminCtx.newPage();
        mentorPage = await mentorCtx.newPage();
        studentPage = await studentCtx.newPage();
    });

    test.afterAll(async () => {
        await adminCtx?.close();
        await mentorCtx?.close();
        await studentCtx?.close();
    });

    test("TC-10: Create batch, add single student, verify welcome email queued & temporary password copy", async () => {
        test.setTimeout(120_000);
        await signIn(adminPage, "admin@snasquare.local", "Admin@Portal2026!");
        await expect(adminPage).toHaveURL(/\/admin\/batches/);

        // Create isolated QA batch
        await adminPage.getByPlaceholder("BATCH-2026-02").fill(BATCH_CODE);
        await adminPage
            .getByPlaceholder("Fall Full-Stack Cohort 2026")
            .fill(BATCH_NAME);
        const dates = adminPage.locator('input[type="date"]');
        await dates.nth(0).fill("2026-06-01");
        await dates.nth(1).fill("2026-08-31");
        await adminPage.locator("form select").selectOption("ACTIVE");
        await adminPage.getByRole("button", { name: "Create Batch" }).click();

        const batchRow = adminPage.locator("tr", { hasText: BATCH_CODE });
        await expect(batchRow).toBeVisible({ timeout: 50_000 });
        await batchRow.getByRole("link", { name: "Open Batch" }).click();

        // Assign Lead Engineering Mentor to the batch
        await adminPage.getByRole("button", { name: /Assigned Mentors/i }).click();
        await adminPage.getByRole("button", { name: "Add Mentor" }).click();
        await expect(adminPage.getByText("mentor@snasquare.local")).toBeVisible();

        // Enroll single student from Batch Details -> Add Student
        await adminPage.getByRole("link", { name: "Add Student" }).click();
        await expect(adminPage).toHaveURL(/\/admin\/bulk-import\?batchId=/);

        await adminPage.getByPlaceholder("Aarav Sharma").fill(STUDENT_NAME);
        await adminPage
            .getByPlaceholder("aarav.sharma@example.com")
            .fill(STUDENT_EMAIL);
        await adminPage.getByRole("button", { name: "Create & Send Invite" }).click();

        await expect(adminPage.getByText(/1 created, 0 skipped/i)).toBeVisible();
        await expect(adminPage.getByText(/Welcome email (queued|logged)/i)).toBeVisible();

        const createdRow = adminPage.locator("tr", { hasText: STUDENT_EMAIL });
        tempPassword = (await createdRow.locator("td").nth(3).innerText()).trim();
        expect(tempPassword.length).toBeGreaterThanOrEqual(10);

        await createdRow.getByRole("button", { name: "Copy" }).click();
    });

    test("TC-11: Upload CSV file with valid + duplicate rows and verify created vs skipped summary", async () => {
        test.setTimeout(60_000);
        const csvBlock = [
            "fullName,email",
            `QA CSV Intern,${CSV_STUDENT_EMAIL}`,
            `Duplicate QA Student,${STUDENT_EMAIL}`,
        ].join("\n");

        await adminPage.getByPlaceholder(/fullName,email,batchId/).fill(csvBlock);
        await adminPage
            .getByRole("button", { name: /Import 2 Student/i })
            .click();

        await expect(adminPage.getByText(/1 created, 1 skipped/i)).toBeVisible();
        await expect(
            adminPage.getByText(/Email already exists in system/i)
        ).toBeVisible();
    });

    test("TC-12: Complete 3-step onboarding with PDF Resume & College ID upload and reject fake PDF", async () => {
        test.setTimeout(90_000);
        await signIn(studentPage, STUDENT_EMAIL, tempPassword);

        // Forced password change on first login
        await expect(studentPage).toHaveURL(/\/change-password/);
        await studentPage
            .getByLabel("Current / Temporary Password")
            .fill(tempPassword);
        await studentPage
            .getByLabel("New Password", { exact: true })
            .fill(NEW_STUDENT_PASS);
        await studentPage
            .getByLabel("Confirm New Password", { exact: true })
            .fill(NEW_STUDENT_PASS);
        await studentPage.getByRole("button", { name: "Update Password" }).click();

        await expect(studentPage).toHaveURL(/\/onboarding/);

        // Step 1: About You
        await studentPage.getByPlaceholder("10 to 15 digits").fill("9876543210");
        await studentPage.getByPlaceholder("Your city").fill("Bengaluru");
        await studentPage
            .getByPlaceholder("Your college or university")
            .fill("VTU Bengaluru");
        await studentPage
            .getByPlaceholder("e.g. B.Tech Computer Science")
            .fill("B.E. Computer Science");
        await studentPage.getByRole("button", { name: "Next Step" }).click();

        // Step 2: Developer Profile & Documents + Fake PDF rejection
        await studentPage
            .getByPlaceholder("Your GitHub username")
            .fill("qa-intern-test");
        await studentPage
            .getByPlaceholder("https://www.linkedin.com/in/your-profile")
            .fill("https://www.linkedin.com/in/qa-intern-test");

    const fileInputs = studentPage.locator('input[type="file"]');
    await Promise.all([
      studentPage.waitForResponse(
        (res) => res.url().includes("/api/files/upload") && res.status() === 400
      ),
      fileInputs.nth(0).setInputFiles({
        name: "fake.pdf",
        mimeType: "application/pdf",
        buffer: FAKE_PDF,
      }),
    ]);
    await expect(studentPage.getByRole("alert")).toContainText(/valid PDF/i);

    await Promise.all([
      studentPage.waitForResponse(
        (res) => res.url().includes("/api/files/upload") && res.status() === 201
      ),
      fileInputs.nth(0).setInputFiles({
        name: "resume.pdf",
        mimeType: "application/pdf",
        buffer: VALID_PDF,
      }),
    ]);
    await Promise.all([
      studentPage.waitForResponse(
        (res) => res.url().includes("/api/files/upload") && res.status() === 201
      ),
      fileInputs.nth(1).setInputFiles({
        name: "college-id.png",
        mimeType: "image/png",
        buffer: VALID_PNG,
      }),
    ]);
    await expect(studentPage.getByText("Uploaded", { exact: true })).toHaveCount(2);

        await studentPage.getByRole("button", { name: "Next Step" }).click();

        // Step 3: Guidelines
        await studentPage.getByText("I agree to the internship guidelines").click();
        await studentPage.getByRole("button", { name: "Complete Setup" }).click();
        await expect(studentPage).toHaveURL(/\/student\/setup/);
    });

    test("TC-13: Student toggles Done / Need Help note; Mentor sees Need Help badge in Readiness", async () => {
        test.setTimeout(60_000);
        await studentPage.getByRole("button", { name: "Done" }).first().click();
        await studentPage.getByRole("button", { name: "Need Help" }).nth(1).click();
        const helpNoteInput = studentPage.getByPlaceholder(
            "Describe what happened so your mentor can help"
        );
        await helpNoteInput.fill("QA setup blocker note");
        await Promise.all([
            studentPage.waitForResponse(
                (res) => res.url().includes("/api/student/checklist/") && res.status() === 200
            ),
            studentPage.getByRole("button", { name: "Send Note" }).click(),
        ]);
        await expect(helpNoteInput).toHaveValue("QA setup blocker note");

        await signIn(mentorPage, "mentor@snasquare.local", "Mentor@Portal2026!");
        await expect(mentorPage).toHaveURL(/\/mentor$/);
        await mentorPage
            .getByRole("link", { name: "Readiness", exact: true })
            .click();
        await selectBatchByCode(mentorPage, BATCH_CODE);
        await expect(mentorPage.getByText("QA setup blocker note")).toBeVisible();
    });

    test("TC-14: Mentor publishes Week module & lessons; Student toggles completion; drafts stay hidden", async () => {
        test.setTimeout(90_000);
        await mentorPage
            .getByRole("link", { name: "Curriculum", exact: true })
            .click();
        await selectBatchByCode(mentorPage, BATCH_CODE);
        await mentorPage.getByRole("button", { name: /Syllabus & Lessons/i }).click();

        // Add published Week 1
        await mentorPage.getByRole("button", { name: "Add Week" }).first().click();
        await mentorPage.locator("form input[type='text']").fill("QA Foundations");
        await mentorPage.getByText("Published (visible to students)").click();
        await mentorPage.getByRole("button", { name: "Save Week" }).click();
        await expect(mentorPage.getByText("QA Foundations")).toBeVisible();

        // Add 1 published lesson and 1 draft lesson
        await mentorPage.getByRole("button", { name: "Add Lesson" }).first().click();
        await mentorPage.locator("form input[type='text']").first().fill("Published Lesson 1");
        await mentorPage.getByText("Published (visible to students)").click();
        await mentorPage.getByRole("button", { name: "Save Lesson" }).click();

        await mentorPage.getByRole("button", { name: "Add Lesson" }).first().click();
        await mentorPage.locator("form input[type='text']").first().fill("Hidden Draft Lesson");
        await mentorPage.getByRole("button", { name: "Save Lesson" }).click();

        // Student verifies only published lesson is visible and marks complete
        await studentPage
            .getByRole("link", { name: "Curriculum", exact: true })
            .click();
        await expect(studentPage.getByText("Published Lesson 1").first()).toBeVisible();
        await expect(studentPage.getByText("Hidden Draft Lesson")).toHaveCount(0);

        await studentPage.getByText("Published Lesson 1").first().click();
        await studentPage.getByRole("button", { name: "Mark as Completed" }).click();
        await expect(
            studentPage.getByRole("button", { name: "Completed ✓" })
        ).toBeVisible();
    });

    test("TC-15: Mentor creates assignment; Student submits valid GitHub PR URL & checks revision history", async () => {
        test.setTimeout(90_000);
        await mentorPage
            .getByRole("link", { name: "Assignments", exact: true })
            .click();
        await selectBatchByCode(mentorPage, BATCH_CODE);
        await mentorPage.getByRole("button", { name: "New Assignment" }).click();

        await mentorPage
            .getByPlaceholder("e.g. Week 2 Task: Responsive Product Dashboard")
            .fill("QA Week 1 PR Task");
        await mentorPage
            .getByPlaceholder(/Write clear instructions/)
            .fill("Submit your QA pull request URL.");
        await mentorPage.locator('input[type="datetime-local"]').fill("2026-12-31T23:59");
        await mentorPage.getByRole("button", { name: "Create Assignment" }).click();
        await expect(mentorPage.getByText("QA Week 1 PR Task")).toBeVisible();

        await studentPage
            .getByRole("link", { name: "Assignments", exact: true })
            .click();
        await studentPage.getByText("QA Week 1 PR Task").click();
        await studentPage
            .getByPlaceholder(/https:\/\/github\.com\//)
            .fill("https://github.com/snasquare/qa-demo/pull/1");
        await studentPage.getByRole("button", { name: "Submit Assignment" }).click();
        await expect(
            studentPage.getByText("Your submission has been saved!")
        ).toBeVisible();
        await expect(studentPage.getByText("Submission History")).toBeVisible();
    });

    test("TC-16: Mentor grades submission with 4-part rubric; Student sees marks & feedback in Gradebook", async () => {
        test.setTimeout(60_000);
        await mentorPage
            .getByRole("button", { name: "View Submissions" })
            .first()
            .click();
        await mentorPage
            .getByRole("button", { name: /Grade \/ Review/i })
            .first()
            .click();

        const sliders = mentorPage.locator('input[type="range"]');
        await sliders.nth(0).fill("35");
        await sliders.nth(1).fill("22");
        await sliders.nth(2).fill("13");
        await sliders.nth(3).fill("20");
        await mentorPage
            .getByPlaceholder(/Share strengths, code review notes/)
            .fill("Solid PR structure and clean code.");
        await mentorPage.getByRole("button", { name: "Publish Grade" }).click();
        await expect(mentorPage.getByText("90/100")).toBeVisible();

        await studentPage
            .getByRole("link", { name: "Gradebook", exact: true })
            .click();
        await expect(studentPage.getByText("QA Week 1 PR Task")).toBeVisible();
        await expect(studentPage.getByText("90").first()).toBeVisible();
    });

    test("TC-17: Student applies leave & doubt with screenshot; Mentor approves leave & publishes anonymous FAQ", async () => {
        test.setTimeout(90_000);
        // Mentor marks today's attendance (defaults to Present -> 100%)
        await mentorPage
            .getByRole("link", { name: "Attendance", exact: true })
            .click();
        await selectBatchByCode(mentorPage, BATCH_CODE);
        await mentorPage.getByRole("button", { name: "Save Attendance" }).click();
        await expect(mentorPage.getByText(/Attendance saved/i)).toBeVisible();

        // Student applies for leave
        await studentPage
            .getByRole("link", { name: "Attendance", exact: true })
            .click();
        const leaveDates = studentPage.locator('input[type="date"]');
        await leaveDates.nth(0).fill("2026-12-20");
        await leaveDates.nth(1).fill("2026-12-20");
        await studentPage
            .getByPlaceholder(/Briefly explain your leave request/)
            .fill("University semester exam scheduled");
        await studentPage
            .getByRole("button", { name: "Submit Leave Request" })
            .click();
        await expect(
            studentPage.getByText("University semester exam scheduled")
        ).toBeVisible();

        // Mentor approves leave
        await mentorPage.getByRole("button", { name: /Leave Requests/i }).click();
        await mentorPage.getByRole("button", { name: "Approve" }).first().click();
        await expect(mentorPage.getByText("APPROVED", { exact: true }).first()).toBeVisible();

        // Student submits doubt with screenshot
        await studentPage
            .getByRole("link", { name: "Doubt Desk", exact: true })
            .click();
        await studentPage
            .getByPlaceholder(/TypeScript error in useEffect cleanup/)
            .fill("QA Hook Question");
        await studentPage
            .getByPlaceholder(/Describe what you tried/)
            .fill("Need help checking dependency array cleanup.");
        await studentPage.locator('input[type="file"]').setInputFiles({
            name: "error.png",
            mimeType: "image/png",
            buffer: VALID_PNG,
        });
        await expect(studentPage.getByText(/Attached: error\.png/)).toBeVisible();
        await studentPage.getByRole("button", { name: "Submit Doubt" }).click();
        await expect(studentPage.getByText("QA Hook Question")).toBeVisible();

        // Mentor replies and publishes to FAQ
        await mentorPage
            .getByRole("link", { name: "Doubts & News", exact: true })
            .click();
        await selectBatchByCode(mentorPage, BATCH_CODE);
        await mentorPage
            .getByPlaceholder("Write your reply for the student...")
            .first()
            .fill("Return a cleanup callback from useEffect.");
        await mentorPage
            .getByRole("button", { name: "Reply & Resolve" })
            .first()
            .click();
        await mentorPage
            .getByRole("button", { name: "Publish to FAQ" })
            .first()
            .click();

        await studentPage.getByRole("button", { name: /Batch FAQ/i }).click();
        await expect(studentPage.getByText("QA Hook Question").first()).toBeVisible();
    });

    test("TC-18: Admin issues eligible certificate; Student downloads PDF; Public verifies credential ID", async ({
        page,
    }) => {
        test.setTimeout(90_000);
        // Mentor records Practical Test score (90) and Viva score (90)
        await mentorPage
            .getByRole("link", { name: "Capstone & Vivas", exact: true })
            .click();
        await selectBatchByCode(mentorPage, BATCH_CODE);

        await mentorPage
            .getByPlaceholder("e.g. Week 2 Live React Debugging")
            .fill("QA Week 1 Practical");
        await mentorPage.locator('input[type="date"]').fill("2026-12-14");
        await mentorPage.getByRole("button", { name: "Create Test" }).click();
        await mentorPage.getByRole("button", { name: "Enter / Edit Marks" }).first().click();
        await mentorPage.getByPlaceholder("Marks").first().fill("90");
        await mentorPage.getByRole("button", { name: "Save Scores" }).click();

        // Viva slot creation, student booking, and mentor evaluation
        await mentorPage.getByRole("button", { name: /Viva Scheduler/i }).click();
        await mentorPage.locator('input[type="datetime-local"]').fill("2026-12-25T11:00");
        await mentorPage
            .getByPlaceholder("https://meet.google.com/...")
            .fill("https://meet.google.com/qa-viva-demo");
        await mentorPage.getByRole("button", { name: "Add Slot" }).click();

        await studentPage
            .getByRole("link", { name: "Viva & Squad", exact: true })
            .click();
        await studentPage.getByRole("button", { name: "Book Slot" }).first().click();
        await expect(studentPage.getByText("BOOKED")).toBeVisible();

        await mentorPage.reload();
        await selectBatchByCode(mentorPage, BATCH_CODE);
        await mentorPage.getByRole("button", { name: /Viva Scheduler/i }).click();
        await mentorPage.getByRole("button", { name: "Score Viva" }).first().click();
        await mentorPage.locator('form input[type="number"]').fill("90");
        await mentorPage.locator("form textarea").fill("Excellent technical viva.");
        await mentorPage.getByRole("button", { name: "Save Evaluation" }).click();

        // Admin issues eligible certificate
        await adminPage
            .getByRole("link", { name: "Analytics", exact: true })
            .click();
        await selectBatchByCode(adminPage, BATCH_CODE);
        await adminPage
            .getByRole("button", { name: /Graduation & Certificates/i })
            .click();
        await adminPage
            .getByRole("button", { name: "Issue Eligible Certificates" })
            .click();

        const certLink = adminPage.locator('a[href^="/verify/SNA-CERT-"]').first();
        await expect(certLink).toBeVisible();
        issuedCredentialId = (await certLink.innerText()).trim();

        // Student sees download button
        await studentPage
            .getByRole("link", { name: "Certificate", exact: true })
            .click();
        await expect(
            studentPage.getByRole("link", {
                name: /Download Certificate & Transcript/i,
            })
        ).toBeVisible();

        // Unauthenticated public verification
        await page.goto(`/verify/${encodeURIComponent(issuedCredentialId)}`);
        await expect(page.getByText("Verified Credential")).toBeVisible();
        await expect(page.getByText(STUDENT_NAME)).toBeVisible();
    });
});