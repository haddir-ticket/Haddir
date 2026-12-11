import { expect, test } from "@playwright/test";

/**
 * The ticket as a person sees it: open the list, tap a ticket, and read the
 * paper. The list and the session are stubbed at the network layer, because
 * this is a check of the screen, not of the database.
 *
 * What it catches: a ticket that goes dark with the theme, a QR that loses its
 * dark modules, and a gate code that stops being printed in three groups.
 */
const base = process.env.E2E_BASE_URL;

const ticket = {
  ticketNumber: "TKT-20261211-5488",
  status: "new",
  attendees: 2,
  qr: "HD2.0cf72304f37c40b2b6dc28e79a9c4124",
  code: "2641870353",
  event: { title: "حفل الفنان طه سليمان", date: "الخميس، 31 ديسمبر", time: "6:28 مساءً", place: "الخرطوم — إستاد الخرطوم" },
};

async function openTicket(page: import("@playwright/test").Page) {
  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ json: { user: { name: "test", email: "test@example.invalid" }, expires: "2099-01-01T00:00:00.000Z" } }),
  );
  await page.route("**/api/tickets", (route) => route.fulfill({ json: [ticket] }));
  await page.route("**/api/notifications", (route) => route.fulfill({ json: [] }));
  await page.goto("/tickets");
  await page.getByRole("button", { name: /تفاصيل تذكرة/ }).first().click();
}

for (const theme of ["light", "dark"] as const) {
  test(`the ticket is paper with a dark QR in ${theme} mode`, async ({ page }) => {
    test.skip(!base, "set E2E_BASE_URL to a running server");
    if (theme === "dark") await page.addInitScript(() => localStorage.setItem("haddir:theme", "dark"));

    await openTicket(page);
    if (theme === "dark") await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });

    const paper = page.locator("[class*=ticketDocument]").first();
    await expect(paper).toBeVisible();
    await expect(paper).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(paper).toHaveCSS("color", "rgb(37, 41, 67)");

    const rect = paper.locator("svg[class*=qr] rect");
    const modules = paper.locator("svg[class*=qr] path");
    await expect(rect).toHaveCSS("fill", "rgb(255, 255, 255)");
    await expect(modules).toHaveCSS("fill", "rgb(11, 11, 15)");

    await expect(paper.getByText("2641 870 353")).toBeVisible();
  });
}
