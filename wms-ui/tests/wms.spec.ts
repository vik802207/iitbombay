import { expect, test, type Page } from "@playwright/test";

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const CREDS = {
  admin: {
    username: () => requireEnv("EVAL_ADMIN_USERNAME"),
    password: () => requireEnv("EVAL_ADMIN_PASSWORD"),
  },
  auditor: {
    username: () => requireEnv("EVAL_AUDITOR_USERNAME"),
    password: () => requireEnv("EVAL_AUDITOR_PASSWORD"),
  },
  technician: {
    username: () => requireEnv("EVAL_TECHNICIAN_USERNAME"),
    password: () => requireEnv("EVAL_TECHNICIAN_PASSWORD"),
  },
};

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Warehouse Floor Map (5×5)" })).toBeVisible();
}

async function findFirstFreeCellCode(page: Page): Promise<string> {
  const freeCell = page
    .locator('button[data-testid^="cell-"]')
    .filter({ hasText: "FREE" })
    .first();
  await expect(freeCell).toBeVisible();
  const testId = await freeCell.getAttribute("data-testid");
  if (!testId) {
    throw new Error("Could not find any free storage cell.");
  }
  return testId.replace("cell-", "");
}

test.describe("ShuttleWMS End-to-End Workflows", () => {
  test("Technician can load a pallet via A1, persist across reload, inspect details, and unload", async ({
    page,
  }) => {
    await signIn(page, CREDS.technician.username(), CREDS.technician.password());

    await expect(page.getByTestId("cell-A1")).toContainText("TRANSFER");
    const targetCode = await findFirstFreeCellCode(page);
    const uniqueSuffix = Date.now().toString().slice(-6);
    const palletNumber = `PLT-E2E-${uniqueSuffix}`;

    await page.getByTestId(`cell-${targetCode}`).click();
    await page.getByRole("button", { name: `Load Pallet into ${targetCode}` }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Pallet number").fill(palletNumber);
    await dialog.getByLabel("Barcode").fill(`BC-E2E-${uniqueSuffix}`);
    await dialog.getByLabel("Item / product name").fill("E2E Test Actuator");
    await dialog.getByLabel("Quantity").fill("18");
    await dialog.getByRole("button", { name: "Confirm Load" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByTestId(`cell-${targetCode}`)).toContainText("OCCUPIED");
    await expect(page.getByTestId(`cell-${targetCode}`)).toContainText(palletNumber);

    // Verify persistence across full page reload
    await page.reload();
    await page.getByTestId(`cell-${targetCode}`).click();
    await expect(page.getByText(palletNumber).first()).toBeVisible();
    await expect(page.getByText("E2E Test Actuator")).toBeVisible();

    // Unload back to A1 and restore clean state
    await page.getByRole("button", { name: "Unload Pallet" }).click();
    const confirmDialog = page.getByRole("dialog");
    await expect(confirmDialog).toContainText(palletNumber);
    await confirmDialog.getByRole("button", { name: "Confirm Unload" }).click();

    await expect(page.getByTestId(`cell-${targetCode}`)).toContainText("FREE");
  });

  test("Changes in one session propagate to another active session within 5 seconds", async ({
    browser,
  }) => {
    const techContext = await browser.newContext();
    const auditorContext = await browser.newContext();
    const techPage = await techContext.newPage();
    const auditorPage = await auditorContext.newPage();

    try {
      await signIn(techPage, CREDS.technician.username(), CREDS.technician.password());
      await signIn(auditorPage, CREDS.auditor.username(), CREDS.auditor.password());

      const targetCode = await findFirstFreeCellCode(techPage);
      const uniqueSuffix = Date.now().toString().slice(-6);
      const palletNumber = `PLT-SYNC-${uniqueSuffix}`;

      await techPage.getByTestId(`cell-${targetCode}`).click();
      await techPage.getByRole("button", { name: `Load Pallet into ${targetCode}` }).click();
      const dialog = techPage.getByRole("dialog");
      await dialog.getByLabel("Pallet number").fill(palletNumber);
      await dialog.getByLabel("Barcode").fill(`BC-SYNC-${uniqueSuffix}`);
      await dialog.getByLabel("Item / product name").fill("Live Sync Servo");
      await dialog.getByLabel("Quantity").fill("7");
      await dialog.getByRole("button", { name: "Confirm Load" }).click();

      // Auditor session must observe update within 5s without manual refresh
      await expect(auditorPage.getByTestId(`cell-${targetCode}`)).toContainText(
        palletNumber,
        { timeout: 5000 }
      );

      // Clean up by unloading in technician session and verifying sync
      await techPage.getByTestId(`cell-${targetCode}`).click();
      await techPage.getByRole("button", { name: "Unload Pallet" }).click();
      await techPage.getByRole("button", { name: "Confirm Unload" }).click();

      await expect(auditorPage.getByTestId(`cell-${targetCode}`)).toContainText(
        "FREE",
        { timeout: 5000 }
      );
    } finally {
      await techContext.close();
      await auditorContext.close();
    }
  });

  test("Auditor is read-only and can inspect Shuttle Status and 7-day Dashboard", async ({
    page,
  }) => {
    await signIn(page, CREDS.auditor.username(), CREDS.auditor.password());

    await expect(page.getByRole("button", { name: "Load Pallet" })).toHaveCount(0);
    await expect(page.getByText("Read-only Auditor View")).toBeVisible();

    const occupiedCell = page
      .locator('button[data-testid^="cell-"]')
      .filter({ hasText: "OCCUPIED" })
      .first();
    if ((await occupiedCell.count()) > 0) {
      await occupiedCell.click();
      await expect(page.getByRole("button", { name: "Unload Pallet" })).toHaveCount(0);
    }

    await page.getByRole("link", { name: "Shuttle Status" }).click();
    await expect(page.getByRole("heading", { name: "Shuttle Status" })).toBeVisible();
    await expect(page.getByText("SH-01")).toBeVisible();
    await expect(page.getByText(/%/)).toBeVisible();

    await page.getByRole("link", { name: "Auditor Dashboard" }).click();
    await expect(page.getByRole("heading", { name: "Auditor Dashboard" })).toBeVisible();
    await expect(
      page.getByRole("img", { name: "7-day warehouse occupancy and free capacity chart" })
    ).toBeVisible();
    await expect(page.getByText(/Past 6 calendar days/)).toBeVisible();
  });

  test("Technician cannot access Auditor Dashboard or User Administration", async ({
    page,
  }) => {
    await signIn(page, CREDS.technician.username(), CREDS.technician.password());

    await expect(page.getByRole("link", { name: "Auditor Dashboard" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "User Admin" })).toHaveCount(0);

    await page.goto("/auditor");
    await expect(page.getByText(/Access denied/)).toBeVisible();

    await page.goto("/admin/users");
    await expect(page.getByText(/Access denied/)).toBeVisible();
  });

  test("Admin can create a user, reset password, verify login, and delete user", async ({
    page,
  }) => {
    await signIn(page, CREDS.admin.username(), CREDS.admin.password());

    await page.getByRole("link", { name: "User Admin" }).click();
    await expect(page.getByRole("heading", { name: "User Administration" })).toBeVisible();

    const tempUsername = `e2e_user_${Date.now().toString().slice(-6)}`;
    const initialPass = "TempInitPass123!";
    const updatedPass = "TempResetPass456!";

    await page.getByRole("button", { name: "Create User" }).click();
    const createDialog = page.getByRole("dialog");
    await createDialog.getByLabel("Username").fill(tempUsername);
    await createDialog.getByLabel("Password").fill(initialPass);
    await createDialog.getByRole("button", { name: "Create" }).click();
    await expect(createDialog).toBeHidden();

    const userRow = page.locator("tr", { hasText: tempUsername });
    await expect(userRow).toBeVisible();

    // Reset password
    await userRow.getByRole("button", { name: "Reset Password" }).click();
    const resetDialog = page.getByRole("dialog");
    await resetDialog.getByLabel("New password").fill(updatedPass);
    await resetDialog.getByRole("button", { name: "Update Password" }).click();
    await expect(resetDialog).toBeHidden();

    // Verify new password works
    await page.getByRole("button", { name: "Sign out" }).click();
    await signIn(page, tempUsername, updatedPass);

    // Clean up temporary user as admin
    await page.getByRole("button", { name: "Sign out" }).click();
    await signIn(page, CREDS.admin.username(), CREDS.admin.password());
    await page.getByRole("link", { name: "User Admin" }).click();
    const rowToDelete = page.locator("tr", { hasText: tempUsername });
    await rowToDelete.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete User" }).click();
    await expect(page.locator("tr", { hasText: tempUsername })).toHaveCount(0);
  });

  test("Mobile viewport renders 5x5 warehouse floor cleanly without horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, CREDS.technician.username(), CREDS.technician.password());

    await expect(page.getByRole("button", { name: "Open navigation menu" })).toBeVisible();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);
  });
});
