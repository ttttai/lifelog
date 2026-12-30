import type { Category, CategoryUsage } from "@lifelog/contract";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  apiError,
  json,
  offline,
  sampleCategory,
  sampleGroup,
  stubSession,
} from "../test-api";
import { App } from "./app";

const LIST = "/settings/categories";
const CATEGORIES = "/api/groups/g1/categories";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const medical = sampleCategory({
  id: "medical",
  kind: "expense",
  name: "医療",
});
const old = sampleCategory({
  id: "old",
  kind: "expense",
  name: "医療費",
  hidden: true,
});
const closed = sampleCategory({
  id: "closed",
  kind: "expense",
  name: "旧",
  hidden: true,
});
const trip = sampleCategory({ id: "trip", name: "旅行" });
const work = sampleCategory({ id: "work", name: "仕事" });

function renderAt(
  { id, kind }: Category,
  usage: CategoryUsage,
  categories = [medical, old, closed, trip, work],
) {
  window.history.pushState(null, "", `${LIST}?kind=${kind}`);
  window.history.pushState(null, "", `${LIST}/${id}?kind=${kind}`);
  const api = stubSession("user1@example.com", sampleGroup);
  const server = { categories, usage };
  const deleted: string[] = [];
  api.routes[`GET ${CATEGORIES}`] = (_, url) =>
    json({
      categories: server.categories.filter(
        (each) => each.kind === url.searchParams.get("kind"),
      ),
    });
  api.routes[`GET ${CATEGORIES}/${id}/usage`] = () => json(server.usage);
  api.routes[`DELETE ${CATEGORIES}/${id}`] = (_, url) => {
    deleted.push(url.search);
    server.categories = server.categories.filter((each) => each.id !== id);
    return new Response(null, { status: 204 });
  };
  render(<App />);
  return {
    ...api,
    server,
    deleted,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
  };
}

const button = (name: string) => screen.getByRole("button", { name });
const deleteButton = () =>
  screen.findByRole("button", { name: "カテゴリを削除" });
const moveSheet = () =>
  screen.findByRole("dialog", { name: "移す先のカテゴリ" });
const confirmation = (name: string) =>
  screen.findByRole("alertdialog", { name: `「${name}」を削除しますか？` });
const choices = (sheet: HTMLElement) =>
  within(sheet)
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent);
const listed = async () => {
  await screen.findByRole("heading", { level: 1, name: "カテゴリ" });
  return screen
    .getAllByRole("link")
    .map(({ textContent }) => textContent)
    .join("、");
};

// 行を選んだ直後の、同じ場所のタップは届かないので、キーボードで押す。
const confirmMove = (user: ReturnType<typeof renderAt>["user"]) => {
  act(() => button("移して削除").focus());
  return user.keyboard("{Enter}");
};

test("使っていないカテゴリは、確認だけで削除して一覧に戻る", async () => {
  const { user, deleted } = renderAt(old, { records: 0, fixedCosts: 0 });
  await user.click(await deleteButton());
  expect(await confirmation("医療費")).toHaveAccessibleDescription(
    "このカテゴリを使っている記録はありません。\n削除すると、元に戻せません。",
  );
  await user.click(button("キャンセル"));
  expect(await deleteButton()).toHaveFocus();
  expect(deleted).toEqual([]);

  await user.click(await deleteButton());
  await confirmation("医療費");
  // 続けて押しても、1回だけ送る。
  act(() => {
    button("削除する").click();
    button("削除する").click();
  });
  expect(await listed()).not.toContain("医療費");
  expect(deleted).toEqual([""]);
});

test("使っているカテゴリは、表示中のほかのカテゴリに移してから削除する", async () => {
  const { user, deleted } = renderAt(old, { records: 12, fixedCosts: 1 });
  await user.click(await deleteButton());
  const sheet = await moveSheet();
  expect(sheet).toHaveTextContent("「医療費」の記録12件と固定費1件を移します");
  expect(choices(sheet)).toEqual(["医療"]);
  await user.click(within(sheet).getByRole("button", { name: "医療" }));

  expect(await confirmation("医療費")).toHaveAccessibleDescription(
    "記録12件と固定費1件を「医療」に移してから削除します。金額や日付、月の合計は変わりません。\n削除すると、元に戻せません。",
  );
  expect(
    screen.queryByRole("dialog", { name: "移す先のカテゴリ" }),
  ).not.toBeInTheDocument();
  await confirmMove(user);
  expect(await listed()).not.toContain("医療費");
  expect(deleted).toEqual(["?moveTo=medical"]);
});

test("予定のカテゴリは「なし」にも移せる", async () => {
  const { user, deleted } = renderAt(trip, { records: 2, fixedCosts: 0 });
  await user.click(await deleteButton());
  const sheet = await moveSheet();
  expect(choices(sheet)).toEqual(["なし", "仕事"]);
  await user.click(within(sheet).getByRole("button", { name: "なし" }));
  expect(await confirmation("旅行")).toHaveAccessibleDescription(
    "予定2件のカテゴリを「なし」にしてから削除します。\n削除すると、元に戻せません。",
  );
  await confirmMove(user);
  expect(await listed()).not.toContain("旅行");
  expect(deleted).toEqual(["?moveTo=none"]);
});

test("ブラウザの「戻る」で移す先を選ぶ画面だけを閉じ、削除のボタンに戻る", async () => {
  const { user, deleted } = renderAt(old, { records: 1, fixedCosts: 0 });
  await user.click(await deleteButton());
  await moveSheet();
  act(() => window.history.back());
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await waitFor(async () => expect(await deleteButton()).toHaveFocus());
  expect(screen.getByLabelText("名前")).toHaveValue("医療費");
  expect(deleted).toEqual([]);
});

test("移せるカテゴリがなければ、何をすればよいかを伝える", async () => {
  const { user } = renderAt(old, { records: 1, fixedCosts: 0 }, [old, closed]);
  await user.click(await deleteButton());
  expect(await moveSheet()).toHaveTextContent(
    "移せるカテゴリがありません。先に、ほかのカテゴリを追加するか、表示してください",
  );
});

test("件数を確かめられなければ理由を出し、もう一度試せる", async () => {
  const { user, routes } = renderAt(old, { records: 0, fixedCosts: 0 });
  const key = `GET ${CATEGORIES}/old/usage`;
  const count = routes[key] ?? offline;
  routes[key] = offline;
  await user.click(await deleteButton());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "使っている記録を確かめられませんでした。もう一度お試しください",
  );
  routes[key] = count;
  await user.click(await deleteButton());
  await confirmation("医療費");
});

test("確かめた後に記録が増えていたら、やり直すと移す先を選べる", async () => {
  const { user, routes, server } = renderAt(old, { records: 0, fixedCosts: 0 });
  routes[`DELETE ${CATEGORIES}/old`] = () => apiError("version_conflict", 409);
  await user.click(await deleteButton());
  await confirmation("医療費");
  await user.click(button("削除する"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "使っている記録か移す先が変わったため、削除できませんでした",
  );
  server.usage = { records: 1, fixedCosts: 0 };
  await user.click(button("キャンセル"));
  await user.click(await deleteButton());
  expect(await moveSheet()).toHaveTextContent("記録1件を移します");
});

test.each(["数えるとき", "削除するとき"])(
  "%sに、相手が先に削除していたら、そう伝える",
  async (when) => {
    const { user, routes } = renderAt(old, { records: 0, fixedCosts: 0 });
    const key =
      when === "数えるとき"
        ? `GET ${CATEGORIES}/old/usage`
        : `DELETE ${CATEGORIES}/old`;
    routes[key] = () => apiError("not_found", 404);
    await user.click(await deleteButton());
    if (when === "削除するとき") {
      await confirmation("医療費");
      await user.click(button("削除する"));
    }
    await screen.findByText("このカテゴリは見つかりません");
  },
);
