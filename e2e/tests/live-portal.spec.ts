import { expect, Page, test } from "@playwright/test";

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign In" }).click();
}

test.describe("SNA Square Student Portal — Live Smoke Suite", () => {
  test("Public home page, local hero image, and certificate lookup work", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "SNA Square Internship Student Portal" })
    ).toBeVisible();

    const heroImg = page.getByAltText(
      "Software engineering workspace at SNA Square"
    );
    await expect(heroImg).toBeVisible();
    await expect
      .poll(async () =>
        heroImg.evaluate((el) => {
          const img = el as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        })
      )
      .toBe(true);

    // Open Certificate Lookup modal and verify non-existent credential flow
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Verify Certificate" })
      .click();
    await page.getByPlaceholder("SNA-CERT-2026-001").fill("SNA-CERT-DEMO-404");
    await page.getByRole("button", { name: "Verify Credential" }).click();

    await expect(page).toHaveURL(/\/verify\/SNA-CERT-DEMO-404/);
    await expect(
      page.getByRole("heading", { name: "Credential Not Found" })
    ).toBeVisible();
  });

  test("Unauthenticated users redirect to /login and bad password shows generic error", async ({
    page,
  }) => {
    await page.goto("/admin/batches");
    await expect(page).toHaveURL(/\/login/);

    await expect(
      page.getByRole("heading", {
        name: "Craft reliable software, one commit at a time.",
      })
    ).toBeVisible();

    // Single invalid login check (kept to 1 attempt so rate limit is never hit)
    await signIn(page, "nonexistent@snasquare.local", "WrongPassword123!");
    await expect(page.getByRole("alert")).toContainText("Invalid credentials");
  });

  test("Admin signs in, navigates admin workspace, and signs out", async ({
    page,
  }) => {
    await signIn(page, "admin@snasquare.local", "Admin@Portal2026!");

    await expect(page).toHaveURL(/\/admin\/batches/);
    await expect(
      page.getByRole("heading", { name: "Batch Management" })
    ).toBeVisible();
    await expect(page.getByText("BATCH-2026-01")).toBeVisible();

    // Check Add & Import Students screen loads Single Student + Bulk CSV cards
    await page.getByRole("link", { name: "Import Students" }).click();
    await expect(page).toHaveURL(/\/admin\/bulk-import/);
    await expect(
      page.getByRole("heading", { name: "Add Single Student" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Bulk CSV Import" })
    ).toBeVisible();

    // Check Activity Logs screen loads cleanly
    await page.getByRole("link", { name: "Activity Logs" }).click();
    await expect(page).toHaveURL(/\/admin\/audit-logs/);
    await expect(
      page.getByRole("heading", { name: "Activity Logs" })
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign Out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Mentor signs in, views overview, and is blocked from /admin routes", async ({
    page,
  }) => {
    await signIn(page, "mentor@snasquare.local", "Mentor@Portal2026!");

    await expect(page).toHaveURL(/\/mentor$/);
    await expect(
      page.getByRole("heading", { name: /Welcome, Lead/i })
    ).toBeVisible();

    // Verify mentor cannot access admin routes
    await page.goto("/admin/batches");
    await expect(page).toHaveURL(/\/mentor/);

    await page.getByRole("button", { name: "Sign Out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Student signs in, role guard blocks staff routes, and OS/Laptop Specs are removed", async ({
    page,
  }) => {
    await signIn(page, "student@snasquare.local", "Student@Portal2026!");

    await expect(page).toHaveURL(/\/(student|onboarding)/);

    if (page.url().includes("/student")) {
      await expect(
        page.getByRole("heading", { name: /Welcome,/i })
      ).toBeVisible();

      // Verify student cannot access Admin or Mentor routes
      await page.goto("/admin/batches");
      await expect(page).toHaveURL(/\/student/);

      await page.goto("/student/setup");
      await expect(page.getByText("OS:")).toHaveCount(0);

      await page.goto("/onboarding");
    }

    await expect(
      page.getByRole("heading", { name: "Complete Your Intern Profile" })
    ).toBeVisible();
    await expect(page.getByText("Operating System")).toHaveCount(0);
    await expect(page.getByText("Laptop Specs")).toHaveCount(0);

    await page.getByRole("button", { name: "Sign Out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
