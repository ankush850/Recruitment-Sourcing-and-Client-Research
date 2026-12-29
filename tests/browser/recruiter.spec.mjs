import { expect, test } from "@playwright/test";

test("sets up a workspace and saves a job and a résumé from the UI", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Full name", { exact: true }).fill("Browser Recruiter");
  await page.getByLabel("Email", { exact: true }).fill("browser-recruiter@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Browser-only-passphrase");
  await page.getByLabel("Confirm password").fill("Browser-only-passphrase");
  await page.getByLabel("Registration token").fill("browser-test-only-registration-token");
  await page.getByRole("button", { name: "Create workspace account" }).click();

  await page.getByRole("button", { name: "Jobs", exact: true }).click();
  await page.getByRole("button", { name: "New Job", exact: true }).click();
  const job = page.getByRole("dialog");
  await job.getByLabel("Job Title").fill("Browser test role");
  await job.getByRole("button", { name: "Create job", exact: true }).click();
  await expect(page.getByText("Browser test role", { exact: true }).filter({ visible: true })).toBeVisible();

  await page.getByRole("button", { name: "Candidates", exact: true }).click();
  await page.getByRole("button", { name: "Add Candidate", exact: true }).first().click();
  const candidate = page.getByRole("dialog");
  await candidate.locator('input[type="file"]').setInputFiles("scripts/test-resume.docx");
  await expect(candidate.getByLabel("Full Name")).toHaveValue("Priya Nair");
  await candidate.getByRole("button", { name: "Add candidate", exact: true }).click();
  await expect(page.getByText("Priya Nair", { exact: true }).filter({ visible: true })).toBeVisible();
});
