import type {
  AssetAccount,
  AssetBalance,
  AssetsResponse,
  Group,
} from "@lifelog/contract";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  apiError,
  json,
  offline,
  sampleAssets,
  sampleGroup,
  stubSession,
} from "../test-api";
import { App } from "./app";

beforeEach(() => {
  vi.useFakeTimers({
    now: new Date("2027-01-31T12:00:00+09:00"),
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const BASE = "/api/groups/g1";

// 口座と記録を覚えて返す、小さなサーバー。
function renderAt(
  path: string,
  initial: AssetsResponse = sampleAssets,
  group: Group = sampleGroup,
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", group);
  const { routes } = api;
  const server = { assets: initial };
  routes[`GET ${BASE}/assets`] = () => json(server.assets);
  routes[`POST ${BASE}/asset-accounts`] = (body) => {
    const account = { ...(body as AssetAccount), id: "new" };
    server.assets = {
      ...server.assets,
      accounts: [...server.assets.accounts, account],
    };
    return json(account, 201);
  };
  for (const month of ["2026-12", "2027-01"]) {
    routes[`PUT ${BASE}/asset-records/${month}`] = (body) => {
      const { balances } = body as { balances: AssetBalance[] };
      const record = { month, balances };
      server.assets = {
        ...server.assets,
        records: [
          ...server.assets.records.filter((each) => each.month !== month),
          record,
        ],
      };
      return json(record);
    };
    routes[`DELETE ${BASE}/asset-records/${month}`] = () => {
      server.assets = {
        ...server.assets,
        records: server.assets.records.filter((each) => each.month !== month),
      };
      return new Response(null, { status: 204 });
    };
  }
  routes[`PUT ${BASE}/asset-accounts/a`] = (body) => {
    const account = { ...(body as AssetAccount), id: "a" };
    server.assets = {
      ...server.assets,
      accounts: server.assets.accounts.map((each) =>
        each.id === "a" ? account : each,
      ),
    };
    return json(account);
  };
  routes[`DELETE ${BASE}/asset-accounts/a`] = () => {
    server.assets = {
      accounts: server.assets.accounts.filter(({ id }) => id !== "a"),
      records: server.assets.records,
    };
    return new Response(null, { status: 204 });
  };
  render(<App />);
  return {
    ...api,
    server,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    sent: (method: string) =>
      api.fetch.mock.calls
        .filter(([, init]) => init.method === method)
        .map(([, init]) => init.body && JSON.parse(init.body as string)),
  };
}

const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const amount = (name: string) =>
  screen.findByRole<HTMLInputElement>("textbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const link = (name: string | RegExp) => screen.findByRole("link", { name });
const total = () =>
  document.querySelector("output")?.parentElement?.textContent;

test("前の月の金額から変わった口座だけを直して保存すると、その月の資産を出す", async () => {
  // 別の月を見ていても、記録した月に変わる。
  const { user, sent } = renderAt("/assets?asOf=2026-09");
  await user.click(await link("1月末の資産を記録"));
  await heading("1月末の資産");
  screen.getByText(
    "12月末の金額を入れてあります。変わったところだけ直します。",
  );
  const bank = await amount("A銀行 たろう");
  expect(bank.value).toBe("500");
  expect((await amount("共同口座 ふたり")).value).toBe("100");
  expect(total()).toBe("￥1,00012月末より ￥0");

  await user.clear(bank);
  await user.type(bank, "1500");
  expect(bank.value).toBe("1,500");
  screen.getByText("＋￥1,000");
  expect(total()).toBe("￥2,00012月末より ＋￥1,000");
  await user.click(button("保存"));

  await heading("資産");
  await screen.findByRole("radio", {
    name: "2027年1月末 ￥2,000",
    checked: true,
  });
  expect(sent("PUT")).toEqual([
    {
      balances: [
        { accountId: "a", amount: 1500 },
        { accountId: "shared", amount: 100 },
        { accountId: "b", amount: 400 },
        { accountId: "cash", amount: 0 },
      ],
    },
  ]);
  expect(screen.queryByRole("link", { name: /末の資産を記録/ })).toBeNull();
});

test("空の金額は保存せずに、その欄に理由を出す", async () => {
  const { user, sent } = renderAt("/assets/records/2027-01");
  const bank = await amount("A銀行 たろう");
  await user.clear(bank);
  await user.click(button("保存"));
  await screen.findByText("金額を入力してください");
  expect(document.activeElement).toBe(bank);
  expect(sent("PUT")).toEqual([]);

  // 直すと消える。
  await user.type(bank, "1");
  expect(screen.queryByText("金額を入力してください")).toBeNull();
});

test("途中で口座を追加しても入力は残り、追加した口座の金額も一緒に保存する", async () => {
  const { user, sent } = renderAt("/assets/records/2027-01");
  const bank = await amount("A銀行 たろう");
  await user.clear(bank);
  await user.type(bank, "700");
  await user.click(button("＋ 口座を追加"));

  await heading("口座を追加");
  // 足りない項目の理由は、一度に出す。
  await user.click(button("保存"));
  await screen.findByText("口座の名前を入力してください");
  screen.getByText("金額を入力してください");
  await user.type(screen.getByLabelText("名前"), "E証券");
  await user.click(screen.getByRole("radio", { name: "証券" }));
  await user.click(screen.getByRole("radio", { name: "ふたり" }));
  await user.type(screen.getByLabelText("1月末の金額"), "3000");
  await user.click(button("保存"));

  await heading("1月末の資産");
  expect((await amount("A銀行 たろう")).value).toBe("700");
  expect((await amount("E証券 ふたり")).value).toBe("3,000");
  await waitFor(() =>
    expect(document.activeElement).toBe(button("＋ 口座を追加")),
  );
  expect(sent("POST")).toEqual([
    { name: "E証券", kind: "securities", memberId: null },
  ]);

  await user.click(button("保存"));
  await heading("資産");
  expect(sent("PUT")[0].balances).toContainEqual({
    accountId: "new",
    amount: 3000,
  });
});

test("口座の追加をブラウザの「戻る」でやめても、入力は残る", async () => {
  const { user } = renderAt("/assets/records/2027-01");
  const bank = await amount("A銀行 たろう");
  await user.clear(bank);
  await user.type(bank, "700");
  await user.click(button("＋ 口座を追加"));
  await heading("口座を追加");
  act(() => window.history.back());
  await heading("1月末の資産");
  expect((await amount("A銀行 たろう")).value).toBe("700");
});

test("口座が1つもなければ、追加から始める", async () => {
  const [me] = sampleGroup.members;
  const { user } = renderAt(
    "/assets",
    { accounts: [], records: [] },
    { ...sampleGroup, members: me ? [me] : [] },
  );
  await user.click(await link("1月末の資産を記録"));
  await heading("1月末の資産");
  await user.click(
    await screen.findByRole("button", { name: "＋ 口座を追加" }),
  );
  await heading("口座を追加");
  // 一人のグループでは、自分の口座になる。
  expect(screen.queryByText("誰の口座")).toBeNull();
  await user.type(screen.getByLabelText("名前"), "A銀行");
  await user.type(screen.getByLabelText("1月末の金額"), "3000");
  await user.click(button("保存"));
  // 追加の画面の「保存」と取り違えないように、戻るのを待つ。
  await heading("1月末の資産");
  await user.click(await screen.findByRole("button", { name: "保存" }));
  await screen.findByRole("radio", { name: "2027年1月末 ￥3,000" });
});

test("記録のない口座も、資産の画面から直せる", async () => {
  const { user } = renderAt("/assets", { ...sampleAssets, records: [] });
  await user.click(await link("A銀行 たろう"));
  await heading("口座を編集");
});

test("保存できなければ、入力を残して理由を出す", async () => {
  const { user, routes } = renderAt("/assets/records/2027-01");
  const key = `PUT ${BASE}/asset-records/2027-01`;
  const bank = await amount("A銀行 たろう");
  await user.clear(bank);
  await user.type(bank, "700");
  routes[key] = offline;
  await user.click(button("保存"));
  await screen.findByText("保存できませんでした。もう一度お試しください");
  routes[key] = () => apiError("version_conflict", 409);
  await user.click(button("保存"));
  await screen.findByText(/口座が変わっています/);
  expect(bank.value).toBe("700");
});

test("保存の答えを待つ間は、口座の追加を始められない", async () => {
  const { user, routes } = renderAt("/assets/records/2027-01");
  routes[`PUT ${BASE}/asset-records/2027-01`] = () => new Promise(() => {});
  await amount("A銀行 たろう");
  const add = button("＋ 口座を追加") as HTMLButtonElement;
  expect(add.disabled).toBe(false);
  await user.click(button("保存"));
  await waitFor(() => expect(add.disabled).toBe(true));
});

test("保存の答えを待つ間は、その月の記録を消せない", async () => {
  const { user, routes } = renderAt("/assets/records/2026-12");
  routes[`PUT ${BASE}/asset-records/2026-12`] = () => new Promise(() => {});
  await amount("A銀行 たろう");
  const remove = button("この月の記録を削除") as HTMLButtonElement;
  expect(remove.disabled).toBe(false);
  await user.click(button("保存"));
  await waitFor(() => expect(remove.disabled).toBe(true));
});

test("記録を直す画面から、その月の記録を消せる", async () => {
  const { user, server } = renderAt("/assets");
  await user.click(await link("記録を直す"));
  await heading("12月末の資産");
  // 今の金額なので、前の月の金額を入れてあるとは書かない。
  await amount("A銀行 たろう");
  expect(screen.queryByText(/入れてあります/)).toBeNull();
  await user.click(button("この月の記録を削除"));
  await user.click(await screen.findByRole("button", { name: "削除する" }));
  await screen.findByRole("radio", { name: "2026年11月末 ￥900" });
  expect(server.assets.records).toHaveLength(2);
});

test.each(["2027-02", "x"])("月「%s」は記録できない", async (month) => {
  renderAt(`/assets/records/${month}`);
  await heading("資産");
});

test("口座の名前と種類を直せる", async () => {
  const { user, sent } = renderAt("/assets/kinds/bank");
  await user.click(await link(/A銀行/));
  await heading("口座を編集");
  const name = await screen.findByLabelText<HTMLInputElement>("名前");
  expect(name.value).toBe("A銀行");
  expect(screen.queryByLabelText(/の金額/)).toBeNull();
  await user.clear(name);
  await user.type(name, "Z銀行");
  await user.click(button("保存"));
  await heading("銀行口座");
  await link(/Z銀行/);
  expect(sent("PUT")).toEqual([
    { name: "Z銀行", kind: "bank", memberId: "m1" },
  ]);
});

test("口座を消すと、過去の金額も消える", async () => {
  const { user } = renderAt("/assets/kinds/bank");
  await user.click(await link(/A銀行/));
  await user.click(await screen.findByRole("button", { name: "口座を削除" }));
  await screen.findByText(/過去の月の金額もすべて消えます/);
  await user.click(button("削除する"));
  await heading("銀行口座");
  await screen.findByRole("radio", { name: "2026年12月末 ￥100" });
  expect(screen.queryByText("A銀行")).toBeNull();
});

test("相手が消した口座は、削除されていると伝える", async () => {
  renderAt("/assets/accounts/missing");
  await screen.findByText("この口座は削除されています");
});
