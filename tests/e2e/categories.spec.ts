import { expect, type Page, test } from "@playwright/test";
import { ensureGroup, logIn } from "./login";
import { fingerDrag } from "./touch";

const LIST = "/settings/categories";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const handle = (page: Page, name: string) =>
  button(page, `${name}を並び替える`);
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
// 並び替えの印があるのは、表示しているものだけ。
const shown = (page: Page) =>
  page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: /を並び替える$/ }) })
    .getByRole("link");
const dotColor = (page: Page, name: string) =>
  page
    .getByRole("link", { name, exact: true })
    .locator("span")
    .first()
    .evaluate((dot) => getComputedStyle(dot).backgroundColor);

const isPhone = () => test.info().project.name.startsWith("mobile");

/** 印を持って動かし、放す前の所で止める。放す関数を返す。 */
async function grab(page: Page, name: string, toY: number) {
  const box = await handle(page, name).boundingBox();
  if (!box) throw new Error("印がありません");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  if (!isPhone()) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, toY, { steps: 5 });
    return () => page.mouse.up();
  }
  const devtools = await page.context().newCDPSession(page);
  const touch = (type: string, points: { x: number; y: number }[]) =>
    devtools.send("Input.dispatchTouchEvent", {
      type: type as "touchStart",
      touchPoints: points,
    });
  await touch("touchStart", [{ x, y }]);
  for (let step = 1; step <= 5; step++) {
    await touch("touchMove", [{ x, y: y + ((toY - y) * step) / 5 }]);
  }
  return () => touch("touchEnd", []);
}

async function openList(page: Page, names: string[]) {
  await page.goto("/");
  await logIn(page);
  await ensureGroup(page);
  const { group } = await (await page.request.get("/api/me")).json();
  const path = `/api/groups/${group.id}/categories`;
  const { categories } = await (
    await page.request.get(`${path}?kind=event`)
  ).json();
  // 前のテストの分は、使っている予定があっても片付くように、非表示にする。
  for (const { id } of categories) {
    await page.request.put(`${path}/${id}/visibility`, {
      data: { hidden: true },
    });
  }
  for (const name of names) {
    const response = await page.request.post(path, {
      data: { kind: "event", name, color: "green" },
    });
    expect(response.status()).toBe(201);
  }
  await page.goto(LIST);
  await expect(heading(page, "カテゴリ")).toBeVisible();
  await expect(shown(page)).toHaveText(names);
}

const own = (name: string) => `${name}-${isPhone() ? "m" : "d"}`;

test("追加して色を変え、並び替え、非表示にすると、読み込み直しても残る", async ({
  page,
}) => {
  const [trip, work, clinic] = [own("旅行"), own("仕事"), own("通院")];
  await openList(page, [work, clinic]);
  await page.goto("/settings");
  await page.getByRole("link", { name: "カテゴリ" }).click();
  await page.getByRole("link", { name: "カテゴリを追加" }).click();
  await expect(heading(page, "カテゴリを追加")).toBeFocused();
  await page.getByLabel("名前").fill(trip);
  await page.getByRole("radio", { name: "赤", exact: true }).check();
  // 続けて押しても、1件だけ作る。
  await button(page, "保存").dblclick();
  await expect(shown(page)).toHaveText([work, clinic, trip]);
  expect(await dotColor(page, trip)).toBe("rgb(220, 38, 38)");

  await page.getByRole("link", { name: trip }).click();
  await expect(page.getByLabel("名前")).toHaveValue(trip);
  await page
    .getByRole("radio", { name: "赤", exact: true })
    .press("ArrowRight");
  await expect(page.getByRole("radio", { name: "オレンジ" })).toBeChecked();
  await button(page, "保存").click();
  await expect(shown(page)).toHaveText([work, clinic, trip]);
  expect(await dotColor(page, trip)).toBe("rgb(234, 88, 12)");

  // キーボードで上へ。
  await handle(page, trip).press("ArrowUp");
  await expect(
    page.getByText(`${trip}を3件中2番目に移しました`),
  ).toBeAttached();
  await expect(handle(page, trip)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(shown(page)).toHaveText([trip, work, clinic]);
  await expect(handle(page, trip)).toBeFocused();

  // 指やマウスで一番下へ。
  const target = await handle(page, clinic).boundingBox();
  const saved = page.waitForResponse(
    (response) => response.url().endsWith("/order") && response.ok(),
  );
  const release = await grab(page, work, (target?.y ?? 0) + 40);
  await release();
  await expect(shown(page)).toHaveText([trip, clinic, work]);
  await saved;
  const hidden = page.waitForResponse(/\/visibility$/);
  await button(page, `${clinic}を非表示にする`).click();
  await expect(shown(page)).toHaveText([trip, work]);
  await expect(button(page, `${clinic}を表示する`)).toBeFocused();
  await hidden;

  await page.reload();
  await expect(shown(page)).toHaveText([trip, work]);
  expect(await dotColor(page, trip)).toBe("rgb(234, 88, 12)");
  await expect(
    page.getByRole("region", { name: "非表示のカテゴリ" }),
  ).toContainText(clinic);
});

test("支出と収入は最初から入っていて、切り替えて足しても、ほかの種類と混ざらない", async ({
  page,
}) => {
  const [trip, eatingOut] = [own("旅行"), own("外食")];
  await openList(page, [trip]);
  const kind = (name: string) => page.getByRole("radio", { name, exact: true });
  const expenses = [
    "食費",
    "日用品",
    "住居",
    "水道光熱",
    "通信",
    "交通",
    "娯楽",
    "医療",
    "その他",
  ];
  await page.goto("/settings");
  await page.getByRole("link", { name: "カテゴリ" }).click();
  await expect(shown(page)).toHaveText([trip]);
  await kind("支出").check();
  await expect(shown(page)).toHaveText(expenses);
  expect(await dotColor(page, "食費")).toBe("rgb(22, 163, 74)");
  await kind("支出").press("ArrowRight");
  await expect(shown(page)).toHaveText(["給与", "その他"]);
  await expect(kind("収入")).toBeFocused();
  await kind("支出").check();

  await page.getByRole("link", { name: "カテゴリを追加" }).click();
  await page.getByLabel("名前").fill(eatingOut);
  const added = page.waitForResponse(
    (response) => response.request().method() === "POST" && response.ok(),
  );
  await button(page, "保存").click();
  await added;
  await expect(shown(page)).toHaveText([...expenses, eatingOut]);
  await page.reload();
  await expect(kind("支出")).toBeChecked();
  await expect(shown(page)).toHaveText([...expenses, eatingOut]);
  // 次の幅のために片付ける。
  await page.getByRole("link", { name: eatingOut }).click();
  await button(page, "カテゴリを削除").click();
  await page
    .getByRole("alertdialog", { name: `「${eatingOut}」を削除しますか？` })
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(shown(page)).toHaveText(expenses);

  await kind("予定").check();
  await expect(shown(page)).toHaveText([trip]);
  // 切り替えは履歴に残らず、設定に戻る。
  await page.goBack();
  await expect(heading(page, "設定")).toBeVisible();
});

test("使っているカテゴリを削除すると、選んだカテゴリに予定が移り、読み込み直しても残る", async ({
  page,
}) => {
  const [trip, outing] = [own("移す元"), own("移す先")];
  await openList(page, [trip, outing]);
  const { group } = await (await page.request.get("/api/me")).json();
  const api = `/api/groups/${group.id}`;
  const { categories } = await (
    await page.request.get(`${api}/categories?kind=event`)
  ).json();
  const created = await page.request.post(`${api}/events`, {
    data: {
      id: crypto.randomUUID(),
      title: "温泉",
      memberId: null,
      categoryId: categories.findLast(
        ({ name }: { name: string }) => name === trip,
      ).id,
      startDate: "2085-03-11",
      endDate: "2085-03-11",
      startTime: null,
      endTime: null,
      location: null,
      note: null,
      recurrence: "none",
      recurrenceUntil: null,
    },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();

  await page.getByRole("link", { name: trip }).click();
  await button(page, "カテゴリを削除").click();
  const sheet = page.getByRole("dialog", { name: "移す先のカテゴリ" });
  await expect(sheet).toContainText(`「${trip}」の予定1件を移します`);
  await expect(sheet.getByRole("listitem")).toHaveText(["なし", outing]);
  // ブラウザの「戻る」では、選ぶ画面だけが閉じる。
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(button(page, "カテゴリを削除")).toBeFocused();

  await button(page, "カテゴリを削除").click();
  await sheet.getByRole("button", { name: outing }).click();
  const confirmation = page.getByRole("alertdialog");
  await expect(confirmation).toContainText(
    `予定1件を「${outing}」に移してから削除します。`,
  );
  await expect(button(page, "キャンセル")).toBeFocused();
  await button(page, "移して削除").click();
  await expect(shown(page)).toHaveText([outing]);
  await page.reload();
  await expect(shown(page)).toHaveText([outing]);

  await page.goto(`/events/${id}`);
  await expect(page.getByText(outing)).toBeVisible();
  await page.request.delete(`${api}/events/${id}`);
});

test("動かしている間のEscapeで元に戻る", async ({ page }) => {
  const names = [own("い"), own("ろ"), own("は")];
  const [first = "", , last = ""] = names;
  await openList(page, names);
  const target = await handle(page, last).boundingBox();
  const release = await grab(page, first, (target?.y ?? 0) + 40);
  await expect
    .poll(async () => {
      const [moved, other] = [
        await handle(page, first).boundingBox(),
        await handle(page, last).boundingBox(),
      ];
      return moved && other && moved.y > other.y;
    })
    .toBe(true);

  await page.keyboard.press("Escape");
  await expect(page.getByText("並び替えをやめました")).toBeAttached();
  await release();

  await expect(shown(page)).toHaveText(names);
  await expect
    .poll(async () => (await handle(page, last).boundingBox())?.y)
    .toBe(target?.y);
});

test("長い一覧では、端に持っていくと画面が動き、印の外では普通に送れる", async ({
  page,
}) => {
  await page.setViewportSize({
    width: page.viewportSize()?.width ?? 375,
    height: 480,
  });
  const names = Array.from({ length: 12 }, (_, index) => own(`項目${index}`));
  const [first = ""] = names;
  await openList(page, names);
  const scrollY = () => page.evaluate(() => window.scrollY);

  // 端で止めたままにする。
  const release = await grab(page, first, 470);
  await expect.poll(scrollY).toBeGreaterThan(200);
  await expect(handle(page, first)).toBeInViewport();
  await expect
    .poll(async () => {
      const [moved, last] = [
        await handle(page, first).boundingBox(),
        await handle(page, names.at(-1) ?? "").boundingBox(),
      ];
      return moved && last && moved.y > last.y;
    })
    .toBe(true);
  await release();
  const moved = [...names.slice(1), first];
  await expect(shown(page)).toHaveText(moved);

  if (!isPhone()) return;
  const before = await scrollY();
  const devtools = await page.context().newCDPSession(page);
  await fingerDrag(devtools)([{ x: 150, y: 100 }], { x: 0, y: 200 });
  await expect.poll(scrollY).toBeLessThan(before - 50);
  await expect(shown(page)).toHaveText(moved);
});

test("矢印キーで画面の外まで動かしても、行が見える", async ({ page }) => {
  await page.setViewportSize({
    width: page.viewportSize()?.width ?? 375,
    height: 480,
  });
  const names = Array.from({ length: 12 }, (_, index) => own(`行${index}`));
  const [first = ""] = names;
  await openList(page, names);
  await handle(page, first).focus();
  for (let index = 1; index < names.length; index++) {
    await page.keyboard.press("ArrowDown");
    await expect(handle(page, first)).toBeInViewport({ ratio: 1 });
  }
  await expect(shown(page)).toHaveText([...names.slice(1), first]);
});

test("長い名前は折り返し、幅320pxでも横にはみ出さない", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const names = ["あ".repeat(20), "W".repeat(20)];
  await openList(page, names);
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
  for (const name of names) {
    await expect(button(page, `${name}を非表示にする`)).toBeInViewport({
      ratio: 1,
    });
    // 44px以上の範囲で持てる。
    const box = await handle(page, name).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  expect(await overflow()).toBeLessThanOrEqual(0);

  await shown(page).last().click();
  await expect(page.getByLabel("名前")).toHaveValue("W".repeat(20));
  // 色は6個ずつ4段に並び、重ならずに44px以上で押せる。
  const radios = await page.getByRole("radio").evaluateAll((elements) =>
    elements.map((element) => {
      const { top, left, width, height } = element.getBoundingClientRect();
      return { top, left, width, height };
    }),
  );
  expect(new Set(radios.map(({ top }) => top)).size).toBe(4);
  expect(new Set(radios.map(({ left }) => left)).size).toBe(6);
  for (const { width, height } of radios) {
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  }
  expect(await overflow()).toBeLessThanOrEqual(0);
});
