import { expect, type Page } from "@playwright/test";
import { clearGroups } from "./clear-groups";
import { logIn } from "./login";

// すべてのグループを消してから、2人でログインし、同じグループに入る。
export async function makeGroupOfTwo(
  page: Page,
  partner: Page,
  [self, other]: readonly [string, string],
) {
  clearGroups();
  await page.goto("/");
  await logIn(page, "user1@example.com");
  const created = await page.request.post("/api/groups", {
    data: { name: "ふたりの家", displayName: self },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const invited = await page.request.post(`/api/groups/${id}/invitations`, {
    data: {},
  });
  const { token } = await invited.json();

  await partner.goto("/");
  await logIn(partner, "user2@example.com");
  const accepted = await partner.request.post("/api/invitations/accept", {
    data: { token, displayName: other },
  });
  expect(accepted.status()).toBe(200);
}
