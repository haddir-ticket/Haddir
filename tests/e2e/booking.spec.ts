import { expect, test } from "@playwright/test";

/**
 * The booking flow, end to end.
 *
 * This one needs more than a running server, and it says so instead of
 * pretending:
 *   E2E_BASE_URL        a server whose database holds the two events below
 *   E2E_FREE_EVENT_ID   an event with one tier priced 0
 *   E2E_FREE_TIER_ID    that tier's id
 *   E2E_PAID_EVENT_ID   an event with one tier above 0
 *   E2E_PAID_TIER_ID    that tier's id
 *   E2E_STORAGE_STATE   a Playwright storage state file holding a signed-in
 *                       session for a test account, so the app sees a real
 *                       person without going through Google in CI
 *
 * The pay screen reads the event from the database on the server, so it cannot
 * be stubbed from the browser. Without those values the tests skip.
 */
const base = process.env.E2E_BASE_URL;
const free = { event: process.env.E2E_FREE_EVENT_ID, tier: process.env.E2E_FREE_TIER_ID };
const paid = { event: process.env.E2E_PAID_EVENT_ID, tier: process.env.E2E_PAID_TIER_ID };
const storageState = process.env.E2E_STORAGE_STATE;

test.use(storageState ? { storageState } : {});

test("a free booking skips payment and lands on a ticket", async ({ page }) => {
  test.skip(!base || !free.event || !free.tier || !storageState, "needs a seeded free event and a signed-in storage state");

  await page.goto(`/events/${free.event}/pay?tierId=${free.tier}&count=1`);

  await expect(page.getByText("الدخول مجاني")).toBeVisible();
  await expect(page.getByText("طريقة الدفع")).toHaveCount(0);
  await expect(page.getByText("الإيصال")).toHaveCount(0);
  await expect(page.getByText("مجانًا")).toBeVisible();

  await page.getByPlaceholder("9 أرقام").fill("123456789");
  await page.getByRole("button", { name: /تأكيد الحجز/ }).click();

  await expect(page.getByText("تم إكمال الحجز")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("HDR-20261211-0001")).toBeVisible();
});

test("a paid booking stops at the payment step", async ({ page }) => {
  test.skip(!base || !paid.event || !paid.tier || !storageState, "needs a seeded paid event and a signed-in storage state");

  await page.goto(`/events/${paid.event}/pay?tierId=${paid.tier}&count=1`);

  await expect(page.getByText("الدخول مجاني")).toHaveCount(0);
  // Wait for the DOM to settle before asserting: the payment step is a client
  // component under useSession(), and a strict-mode locator that fires mid-hydration
  // can see the server-rendered node and the hydrating one at the same time, which
  // threw "resolved to 2 elements" on CI. toHaveCount retries until it settles and
  // still fails if the page really renders the label twice.
  const paymentLabel = page.getByText("طريقة الدفع", { exact: true });
  await expect(paymentLabel).toHaveCount(1);
  await expect(paymentLabel.first()).toBeVisible();

  const confirm = page.getByRole("button", { name: /تأكيد الحجز/ });
  await page.getByPlaceholder("9 أرقام").fill("123456789");
  await expect(confirm).toBeDisabled();
});
