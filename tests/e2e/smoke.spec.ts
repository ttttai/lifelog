import { expect, test } from "@playwright/test";
import { ensureGroup, logIn } from "./login";

const screens = [
  // ログインした人にだけ出るもので確かめる。
  { path: "/", role: "heading", name: "テストの家" },
  { path: "/settings/members", role: "heading", name: "メンバーと招待" },
  { path: "/todos", role: "heading", name: "ページが見つかりません" },
] as const;

for (const { path, role, name } of screens) {
  test(`${path} を直接開いて再読み込みしても画面が出る`, async ({ page }) => {
    await page.goto(path);
    await logIn(page);
    // 作成済みにしてから読み直す。
    await ensureGroup(page);
    await expect(page.getByRole(role, { name })).toBeVisible();
  });
}

// ファイルがなくてもindex.htmlが200で返るので、種類まで確かめる。
test("アプリのアイコンとmanifestを配信する", async ({ page, request }) => {
  await page.goto("/");
  const links = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((all) => all.map((link) => link.getAttribute("href") ?? ""));
  expect(links).toHaveLength(3);

  const manifestPath = await page
    .locator('link[rel="manifest"]')
    .getAttribute("href");
  const manifest = await request.get(manifestPath ?? "");
  expect(manifest.headers()["content-type"]).toContain(
    "application/manifest+json",
  );
  const { name, icons } = (await manifest.json()) as {
    name: string;
    icons: { src: string }[];
  };
  expect(name).toBe("LifeLog");
  expect(icons).toHaveLength(4);

  for (const path of [...links, ...icons.map(({ src }) => src)]) {
    const icon = await request.get(path);
    expect(icon.headers()["content-type"], path).toMatch(/^image\//);
  }
});
