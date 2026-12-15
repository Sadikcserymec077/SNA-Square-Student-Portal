import { expect, Page, test } from "@playwright/test";

async function signIn(page: Page, email: string, password: string): Promise<void> {
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign In" }).click();
}

test.describe("Role Workspaces & Navigation Checks", () => {
    test("TC-06: Admin opens Curriculum, Assignments, Capstone, Attendance, Doubts, and Analytics pages", async ({
        page,
    }) => {
        await signIn(page, "admin@snasquare.local", "Admin@Portal2026!");
        await expect(page).toHaveURL(/\/admin\/batches/);

        const checks: Array<[string, string]> = [
            ["Curriculum", "Curriculum & Live Classes"],
            ["Assignments", "Assignments & Submissions"],
            ["Capstone & Vivas", "Capstone & Evaluations"],
            ["Attendance", "Attendance & Leave Requests"],
            ["Doubts & News", "Doubts & Announcements"],
            ["Analytics", "Analytics & Graduation"],
        ];

        for (const [linkName, heading] of checks) {
            await page.getByRole("link", { name: linkName, exact: true }).click();
            await expect(page.getByRole("heading", { name: heading })).toBeVisible();
        }

        await page.getByRole("button", { name: "Sign Out" }).click();
    });

    test("TC-07: Mentor opens Readiness, Curriculum, Assignments, Capstone, Attendance, Doubts, and Analytics", async ({
        page,
    }) => {
        await signIn(page, "mentor@snasquare.local", "Mentor@Portal2026!");
        await expect(page).toHaveURL(/\/mentor$/);

        const checks: Array<[string, string]> = [
            ["Readiness", "Batch Readiness"],
            ["Curriculum", "Curriculum & Live Classes"],
            ["Assignments", "Assignments & Submissions"],
            ["Capstone & Vivas", "Capstone & Evaluations"],
            ["Attendance", "Attendance & Leave Requests"],
            ["Doubts & News", "Doubts & Announcements"],
            ["Analytics", "Analytics & Graduation"],
        ];

        for (const [linkName, heading] of checks) {
            await page.getByRole("link", { name: linkName, exact: true }).click();
            await expect(page.getByRole("heading", { name: heading })).toBeVisible();
        }

        await page.getByRole("button", { name: "Sign Out" }).click();
    });

    test("TC-08: Student opens Curriculum, Assignments, Gradebook, Viva & Squad, Attendance, Doubts, Certificate, and Checklist", async ({
        page,
    }) => {
        await signIn(page, "student@snasquare.local", "Student@Portal2026!");
        await expect(page).toHaveURL(/\/student$/);

        const checks: Array<[string, string]> = [
            ["Curriculum", "Curriculum"],
            ["Assignments", "Assignments"],
            ["Gradebook", "Gradebook"],
            ["Viva & Squad", "Viva & Project Squad"],
            ["Attendance", "Attendance & Leaves"],
            ["Doubt Desk", "Doubt Desk & Batch FAQ"],
            ["Certificate", "Certificate & Transcript"],
            ["Setup Checklist", "Getting Started Checklist"],
        ];

        for (const [linkName, heading] of checks) {
            await page.getByRole("link", { name: linkName, exact: true }).click();
            await expect(page.getByRole("heading", { name: heading })).toBeVisible();
        }

        await page.getByRole("button", { name: "Sign Out" }).click();
    });

    test("TC-09: Change Password page renders validation rules cleanly without errors", async ({
        page,
    }) => {
        await signIn(page, "student@snasquare.local", "Student@Portal2026!");
        await expect(page).toHaveURL(/\/student$/);

        await page.getByRole("link", { name: "Change Password" }).click();
        await expect(page).toHaveURL(/\/change-password/);
        await expect(
            page.getByRole("heading", { name: "Update Your Password" })
        ).toBeVisible();
        await expect(
            page.getByLabel("Current / Temporary Password")
        ).toBeVisible();
        await expect(page.getByText("Password Requirements")).toBeVisible();

        await page.getByRole("button", { name: "Back to Dashboard" }).click();
        await expect(page).toHaveURL(/\/student$/);
        await page.getByRole("button", { name: "Sign Out" }).click();
    });
});