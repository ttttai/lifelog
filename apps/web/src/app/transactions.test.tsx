import type {
  Category,
  CategoryDraft,
  Group,
  Transaction,
  TransactionDraft,
} from "@lifelog/contract";
import { QueryClient } from "@tanstack/react-query";
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  apiError,
  json,
  offline,
  sampleCategory,
  sampleEntry,
  sampleExpense,
  sampleGroup,
  sampleIncome,
  stubSession,
} from "../test-api";
import { contrast, rgbOf } from "../test-colors";
import { findHome } from "../test-home";
import { stubTouch } from "../test-touch";
import { App } from "./app";

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

const TRANSACTIONS = "/api/groups/g1/transactions";
const CATEGORIES = "/api/groups/g1/categories";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    shouldAdvanceTime: true,
    advanceTimeDelta: 20,
  });
  vi.setSystemTime(new Date("2027-01-14T02:00:00Z"));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const food = sampleCategory({ id: "food", kind: "expense", name: "食費" });
const dining = sampleCategory({ id: "dining", kind: "expense", name: "外食" });
const hidden = sampleCategory({
  id: "old",
  kind: "expense",
  name: "昔の分類",
  hidden: true,
});
const salary = sampleCategory({ id: "salary", kind: "income", name: "給与" });
const alone: Group = {
  ...sampleGroup,
  members: sampleGroup.members.filter(({ id }) => id === "m1"),
};

const rejected = (path: string, message: string) =>
  json(
    { error: { code: "validation_failed", fields: [{ path, message }] } },
    400,
  );

// 保存した内容を覚えて返す、小さなサーバー。負担額は、送られたものから決めない。
function renderAt(
  path: string,
  {
    initial = [],
    group = sampleGroup,
  }: { initial?: Transaction[]; group?: Group } = {},
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", group);
  const { routes } = api;
  const server = {
    categories: [food, dining, hidden, salary] as Category[],
    transactions: new Map(initial.map((each) => [each.id, each])),
  };
  const save = (id: string, draft: TransactionDraft, status = 200) => {
    const category = server.categories.find(
      (each) => each.id === draft.categoryId,
    );
    const saved = {
      ...draft,
      id,
      version: (server.transactions.get(id)?.version ?? 0) + 1,
      category: { name: category?.name ?? "", color: category?.color ?? "red" },
      shares: [],
    } as Transaction;
    server.transactions.set(id, saved);
    addRoutes(id);
    return json(saved, status);
  };
  const addRoutes = (id: string) => {
    const current = () => server.transactions.get(id);
    routes[`GET ${TRANSACTIONS}/${id}`] = () =>
      current() ? json(current()) : apiError("not_found", 404);
    routes[`PUT ${TRANSACTIONS}/${id}`] = (body) => {
      const { version, ...draft } = body as TransactionDraft & {
        version: number;
      };
      if (!current()) return apiError("not_found", 404);
      if (current()?.version !== version) {
        return apiError("version_conflict", 409);
      }
      return save(id, draft as TransactionDraft);
    };
    routes[`DELETE ${TRANSACTIONS}/${id}`] = () =>
      server.transactions.delete(id)
        ? new Response(null, { status: 204 })
        : apiError("not_found", 404);
  };
  for (const { id } of initial) addRoutes(id);
  routes[`POST ${TRANSACTIONS}`] = (body) =>
    save("new", body as TransactionDraft, 201);
  routes[`GET ${CATEGORIES}`] = (_, url) =>
    json({
      categories: server.categories.filter(
        ({ kind }) => kind === url.searchParams.get("kind"),
      ),
    });
  // 選び方はAPIで決まるので、ここでは表示中のものを順に返す。
  routes[`GET ${CATEGORIES}/frequent`] = (_, url) =>
    json({
      categories: server.categories
        .filter(
          ({ kind, hidden }) =>
            kind === url.searchParams.get("kind") && !hidden,
        )
        .slice(0, 7),
    });
  routes[`POST ${CATEGORIES}`] = (body) => {
    const created = sampleCategory({ ...(body as CategoryDraft), id: "added" });
    server.categories = [...server.categories, created];
    return json(created, 201);
  };
  render(<App />);
  return {
    ...api,
    server,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    sent: (method: string) =>
      api.fetch.mock.calls
        .filter(
          ([url, init]) =>
            init.method === method && url.startsWith(TRANSACTIONS),
        )
        .map(([, init]) => JSON.parse((init.body as string) ?? "null")),
  };
}
type User = ReturnType<typeof renderAt>["user"];

const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });
const field = (name: string) => screen.getByLabelText(name);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const save = () => button("保存");
const group = (name: string) => screen.getByRole("group", { name });
const pick = (user: User, name: string, option: string) =>
  user.click(within(group(name)).getByRole("radio", { name: option }));
const checked = (name: string) =>
  within(group(name))
    .getAllByRole("radio")
    .find((radio) => (radio as HTMLInputElement).checked)
    ?.closest("label")?.textContent;
const change = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
/** 「一人」と「割り勘」の負担額。 */
const shares = () =>
  screen
    .getAllByRole("term")
    .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
const closed = async () => {
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  // 閉じた直後の操作が、ダブルタップとして扱われないようにする。
  await act(() => vi.advanceTimersByTimeAsync(450));
};
const chooseCategory = async (user: User, name: string) =>
  user.click(await screen.findByRole("radio", { name }));
/** 「すべて」の一覧を開いて選ぶ。 */
const chooseFromAll = async (user: User, name: string) => {
  await user.click(button("すべてのカテゴリ"));
  await user.click(await screen.findByRole("button", { name }));
  await closed();
};
const tiles = () =>
  within(group("カテゴリ"))
    .getAllByRole("radio")
    .map((radio) => radio.closest("label")?.textContent);
const tilesShown = (...names: string[]) =>
  waitFor(() => expect(tiles()).toEqual(names));
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));

const NEW = "/transactions/new";
const dinner = sampleExpense({
  id: "dinner",
  amount: 5000,
  categoryId: "dining",
  category: { name: "外食", color: "green" },
  note: "記念日",
});
const pay = sampleIncome({
  id: "pay",
  amount: 260_000,
  categoryId: "salary",
  category: { name: "給与", color: "green" },
});

test("支出は、今日、自分が全額を負担するところから始まる", async () => {
  renderAt(`${NEW}?member=m2`);
  await heading("追加");

  expect(checked("追加するもの")).toBe("支出");
  expect(field("金額")).toHaveValue("");
  expect(field("金額")).toHaveAttribute("inputmode", "numeric");
  expect(field("日付")).toHaveValue("2027-01-14");
  await tilesShown("食費", "外食");
  expect(checked("カテゴリ")).toBeUndefined();
  expect(checked("負担の分け方")).toBe("一人");
  // 選ぶのは、追加するものとカテゴリと分け方だけ。払った人も負担する人も選ばない。
  expect(screen.getAllByRole("group")).toHaveLength(3);
  expect(shares()).toEqual([
    ["たろうの負担", "–"],
    ["はなこの負担", "–"],
  ]);
  expect(field("メモ")).toHaveValue("");
});

test("金額とカテゴリだけで、今日の自分の支出を保存できる", async () => {
  const { user, sent } = renderAt(NEW);
  await heading("追加");
  await user.type(field("金額"), "850");
  expect(shares()).toEqual([
    ["たろうの負担", "￥850"],
    ["はなこの負担", "￥0"],
  ]);
  await chooseCategory(user, "外食");
  await user.click(save());

  await findHome();
  expect(sent("POST")).toEqual([
    {
      id: expect.any(String),
      kind: "expense",
      amount: 850,
      date: "2027-01-14",
      categoryId: "dining",
      note: null,
      split: { method: "single", memberId: "m1" },
    },
  ]);
});

test("収入には、受け取った人だけがあり、分け方はない", async () => {
  const { user, sent } = renderAt(`${NEW}?kind=income&day=2027-01-25`);
  await heading("追加");
  expect(checked("追加するもの")).toBe("収入");
  expect(checked("受け取った人")).toBe("たろう");
  expect(screen.queryByRole("group", { name: "負担の分け方" })).toBeNull();

  await user.type(field("金額"), "260000");
  await chooseCategory(user, "給与");
  await pick(user, "受け取った人", "はなこ");
  await user.type(field("メモ"), " 1月分 ");
  await user.click(save());

  await findHome();
  expect(sent("POST")).toEqual([
    {
      id: expect.any(String),
      kind: "income",
      amount: 260_000,
      date: "2027-01-25",
      categoryId: "salary",
      memberId: "m2",
      note: "1月分",
    },
  ]);
});

test("支出を保存すると開く前の画面に戻り、直接開いていれば日付の月の家計簿に移る", async () => {
  const { user, sent } = renderAt(NEW);
  await heading("追加");
  const length = window.history.length;
  await user.type(field("金額"), "5000");
  expect(field("金額")).toHaveValue("5,000");
  change("日付", "2027-03-31");
  await chooseCategory(user, "外食");
  await user.click(save());

  expect(await findHome()).toHaveTextContent("2027年3月");
  expect(Object.fromEntries(new URLSearchParams(location.search))).toEqual({
    month: "2027-03",
    view: "account-book",
  });
  expect(window.history.length).toBe(length);
  expect(sent("POST")).toEqual([
    {
      id: expect.any(String),
      kind: "expense",
      amount: 5000,
      date: "2027-03-31",
      categoryId: "dining",
      note: null,
      split: { method: "single", memberId: "m1" },
    },
  ]);
});

test("カレンダーから開いてキャンセルすると、何も送らずに戻る", async () => {
  const { user, sent } = renderAt("/?month=2027-02");
  await findHome();
  await user.click(
    (await screen.findAllByRole("link", { name: "追加" }))[0] as HTMLElement,
  );
  await heading("追加");
  await pick(user, "追加するもの", "支出");
  await screen.findByLabelText("金額");
  await user.click(button("キャンセル"));

  expect(await findHome()).toHaveTextContent("2027年2月");
  expect(window.location.search).toBe("?month=2027-02");
  expect(sent("POST")).toEqual([]);
});

test("負担額は、分け方と金額を変えるたびに計算し直す", async () => {
  const { user } = renderAt(NEW);
  await heading("追加");
  await user.type(field("金額"), "5000");
  await pick(user, "負担の分け方", "割り勘");
  expect(shares()).toEqual([
    ["たろうの負担", "￥2,500"],
    ["はなこの負担", "￥2,500"],
  ]);

  await pick(user, "負担の分け方", "一人");
  change("金額", "6000");
  expect(shares()).toEqual([
    ["たろうの負担", "￥6,000"],
    ["はなこの負担", "￥0"],
  ]);
});

test.each([
  ["m1", ["たろうの負担", "￥2,501"], ["はなこの負担", "￥2,500"]],
  ["m2", ["はなこの負担", "￥2,500"], ["たろうの負担", "￥2,501"]],
])(
  "割り勘で余る1円は、誰が入力しても先に参加した人の負担になる: %s",
  async (myMemberId, ...expected) => {
    const { user } = renderAt(NEW, { group: { ...sampleGroup, myMemberId } });
    await heading("追加");
    await user.type(field("金額"), "5001");
    await pick(user, "負担の分け方", "割り勘");
    expect(shares()).toEqual(expected);
  },
);

test("カスタムは、片方を入れると残りがもう片方に入り、最後に入れた方が残る", async () => {
  const { user, sent } = renderAt(NEW);
  await heading("追加");
  await user.type(field("金額"), "5000");
  await pick(user, "負担の分け方", "カスタム");
  const mine = () => field("たろうの負担");
  const partners = () => field("はなこの負担");
  expect(mine()).toHaveValue("");
  expect(partners()).toHaveValue("");

  await user.type(mine(), "3000");
  expect(mine()).toHaveValue("3,000");
  expect(partners()).toHaveValue("2,000");
  await user.clear(partners());
  // 空にした欄は、まだ入れていないものとして扱う。
  expect(mine()).toHaveValue("");
  await user.type(partners(), "1500");
  expect(mine()).toHaveValue("3,500");

  change("金額", "6000");
  expect(partners()).toHaveValue("1,500");
  expect(mine()).toHaveValue("4,500");

  // 分け方を行き来しても残る。
  await pick(user, "負担の分け方", "一人");
  await pick(user, "負担の分け方", "カスタム");
  expect(partners()).toHaveValue("1,500");

  await chooseCategory(user, "食費");
  await user.click(save());
  await findHome();
  expect(sent("POST")).toMatchObject([
    {
      amount: 6000,
      split: {
        method: "custom",
        shares: [
          { memberId: "m1", amount: 4500 },
          { memberId: "m2", amount: 1500 },
        ],
      },
    },
  ]);
});

test("負担額が支出の金額を超えていれば、入れた欄に理由を出して保存しない", async () => {
  const { user, sent } = renderAt(NEW);
  await heading("追加");
  await user.type(field("金額"), "5000");
  await chooseCategory(user, "食費");
  await pick(user, "負担の分け方", "カスタム");
  await user.type(field("はなこの負担"), "6000");
  expect(field("たろうの負担")).toHaveValue("");
  await user.click(save());

  expect(field("はなこの負担")).toHaveFocus();
  expect(field("はなこの負担")).toHaveAccessibleDescription(
    "負担額の合計を支出の金額と同じにしてください",
  );
  expect(field("たろうの負担")).toBeValid();
  expect(sent("POST")).toEqual([]);

  // 金額を直すと、理由も消える。
  change("金額", "7000");
  expect(field("はなこの負担")).toBeValid();
  expect(field("たろうの負担")).toHaveValue("1,000");
});

test.each([
  ["", "負担額は0円以上の整数で入力してください"],
  ["1.5", "負担額は0円以上の整数で入力してください"],
])("カスタムの負担額が「%s」なら理由を出す", async (text, reason) => {
  const { user, sent } = renderAt(NEW);
  await heading("追加");
  await user.type(field("金額"), "5000");
  await chooseCategory(user, "食費");
  await pick(user, "負担の分け方", "カスタム");
  change("たろうの負担", text);
  await user.click(save());

  expect(field("たろうの負担")).toHaveFocus();
  expect(field("たろうの負担")).toHaveValue(text);
  expect(field("たろうの負担")).toHaveAccessibleDescription(reason);
  expect(sent("POST")).toEqual([]);
});

test.each([
  ["", "金額を入力してください"],
  ["　", "金額を入力してください"],
  ["0", "金額は1円以上で入力してください"],
  ["100000000", "金額は99,999,999円以下で入力してください"],
  ["-500", "金額を整数で入力してください"],
  ["12.5", "金額を整数で入力してください"],
  ["千円", "金額を整数で入力してください"],
])(
  "金額が「%s」なら理由を出し、ほかの項目の理由も一緒に出す",
  async (text, reason) => {
    const { user, sent } = renderAt(NEW);
    await heading("追加");
    change("金額", text);
    change("日付", "");
    await user.click(save());

    expect(field("金額")).toHaveFocus();
    expect(field("金額")).toHaveAccessibleDescription(reason);
    expect(group("カテゴリ")).toHaveAccessibleDescription(
      "カテゴリを選んでください",
    );
    expect(sent("POST")).toEqual([]);
  },
);

test("貼り付けた全角の金額も読み、変換の途中の文字は確定するまで変えない", async () => {
  const { user } = renderAt(NEW);
  await heading("追加");
  const amount = field("金額") as HTMLInputElement;
  await user.click(amount);
  await user.paste("￥１，２３４円");
  expect(amount).toHaveValue("1,234");

  await user.clear(amount);
  fireEvent.compositionStart(amount);
  fireEvent.change(amount, { target: { value: "５０００" } });
  expect(amount).toHaveValue("５０００");
  expect(shares()[0]).toEqual(["たろうの負担", "￥5,000"]);
  fireEvent.compositionEnd(amount);
  expect(amount).toHaveValue("5,000");
});

test("途中を直しても、カーソルは打った数字の後に残る", async () => {
  const { user } = renderAt(NEW);
  await heading("追加");
  const amount = field("金額") as HTMLInputElement;
  await user.type(amount, "1234567");
  expect(amount).toHaveValue("1,234,567");

  const edit = (value: string, caret: number, inputType: string) => {
    const event = createEvent.input(amount, { inputType });
    // Reactが変わったことに気付くように、元のsetterで入れる。
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(amount, value);
    amount.setSelectionRange(caret, caret);
    fireEvent(amount, event);
  };
  edit("1,2934,567", 4, "insertText");
  expect(amount).toHaveValue("12,934,567");
  expect(amount.selectionStart).toBe(4);
  // カンマを消しても数字は変わらず、続けて消せる位置に進む。
  edit("12934,567", 2, "deleteContentBackward");
  expect(amount).toHaveValue("12,934,567");
  expect(amount.selectionStart).toBe(2);
  edit("12934,567", 2, "deleteContentForward");
  expect(amount.selectionStart).toBe(3);
});

test("4つの種類を行き来しても、それぞれの入力が残る", async () => {
  const { user } = renderAt("/events/new?day=2027-01-20&member=m2");
  await heading("追加");
  await user.type(field("予定名"), "ランチ");
  await pick(user, "追加するもの", "支出");
  await screen.findByLabelText("金額");
  await waitFor(() =>
    expect(screen.getByRole("radio", { name: "支出" })).toHaveFocus(),
  );
  // 予定の人は引き継がない。
  expect(shares()[0]).toEqual(["たろうの負担", "–"]);
  expect(field("日付")).toHaveValue("2027-01-20");
  await user.type(field("金額"), "1200");
  change("日付", "2027-01-21");
  await user.type(field("メモ"), "駅前");
  await pick(user, "負担の分け方", "割り勘");
  await chooseCategory(user, "外食");

  await pick(user, "追加するもの", "収入");
  await screen.findByRole("group", { name: "受け取った人" });
  expect(screen.getByRole("radio", { name: "収入" })).toHaveFocus();
  expect(field("金額")).toHaveValue("1,200");
  expect(field("日付")).toHaveValue("2027-01-21");
  expect(field("メモ")).toHaveValue("駅前");
  expect(checked("受け取った人")).toBe("たろう");
  await tilesShown("給与");
  expect(checked("カテゴリ")).toBeUndefined();
  await chooseCategory(user, "給与");

  await pick(user, "追加するもの", "Todo");
  expect(await screen.findByLabelText("タイトル")).toHaveValue("ランチ");
  await pick(user, "追加するもの", "支出");
  await screen.findByRole("group", { name: "負担の分け方" });
  await waitFor(() => expect(checked("カテゴリ")).toBe("外食"));
  expect(field("金額")).toHaveValue("1,200");
  expect(checked("負担の分け方")).toBe("割り勘");
  await pick(user, "追加するもの", "予定");
  expect(await screen.findByLabelText("予定名")).toHaveValue("ランチ");
  expect(checked("誰の予定")).toBe("はなこ");
});

test("カテゴリは種類ごとに出し、「なし」はなく、その場で足せる", async () => {
  const { user, server } = renderAt(NEW);
  await heading("追加");
  await user.click(button("すべてのカテゴリ"));
  await screen.findByRole("button", { name: "食費" });
  expect(
    screen.getAllByRole("listitem").map(({ textContent }) => textContent),
  ).toEqual(["食費", "外食"]);

  await user.click(button("＋ カテゴリを追加"));
  await user.type(await screen.findByLabelText("名前"), "書籍");
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "保存" }),
  );
  await closed();

  expect(checked("カテゴリ")).toBe("書籍");
  expect(button("すべてのカテゴリ")).toHaveFocus();
  expect(server.categories.at(-1)).toMatchObject({
    name: "書籍",
    kind: "expense",
  });
});

const named = (...names: string[]) =>
  names.map((name) => sampleCategory({ id: name, kind: "expense", name }));

test("入力欄は、金額、カテゴリ、日付、分け方か受け取った人、メモの順に並ぶ", async () => {
  const { user } = renderAt(NEW);
  await heading("追加");
  const inOrder = (...elements: HTMLElement[]) =>
    elements.every(
      (element, index) =>
        index === 0 ||
        elements[index - 1]?.compareDocumentPosition(element) ===
          Node.DOCUMENT_POSITION_FOLLOWING,
    );
  const order = (last: string) =>
    inOrder(
      field("金額"),
      group("カテゴリ"),
      field("日付"),
      group(last),
      field("メモ"),
    );
  expect(order("負担の分け方")).toBe(true);

  await pick(user, "追加するもの", "収入");
  await screen.findByRole("group", { name: "受け取った人" });
  expect(order("受け取った人")).toBe(true);
});

test("並んでいないカテゴリを一覧で選ぶと、7つ目に入り、選び直すと元に戻る", async () => {
  const { user, server, sent } = renderAt(NEW);
  server.categories = named("1", "2", "3", "4", "5", "6", "7", "8", "9");
  await heading("追加");
  await tilesShown("1", "2", "3", "4", "5", "6", "7");
  await chooseFromAll(user, "9");
  expect(tiles()).toEqual(["1", "2", "3", "4", "5", "6", "9"]);
  expect(checked("カテゴリ")).toBe("9");

  await chooseCategory(user, "2");
  expect(tiles()).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
  await chooseFromAll(user, "8");
  await user.type(field("金額"), "300");
  await user.click(save());
  await findHome();
  expect(sent("POST")).toMatchObject([{ categoryId: "8" }]);
});

test("選んだカテゴリは淡い青になり、文字と枠を背景から見分けられる", async () => {
  const { user } = renderAt(NEW);
  await heading("追加");
  await chooseCategory(user, "外食");
  const look = (name: string) =>
    screen.getByRole("radio", { name }).nextElementSibling?.className ?? "";
  const selected = look("外食");
  expect(selected).toContain("bg-selected");
  expect(look("食費")).not.toContain("bg-selected");
  const background = rgbOf(selected, "bg");
  expect(contrast(rgbOf(selected, "text"), background)).toBeGreaterThanOrEqual(
    4.5,
  );
  // 枠のような、文字でないものに要る比。
  expect(contrast(rgbOf("bg-link", "bg"), background)).toBeGreaterThanOrEqual(
    3,
  );
});

test("非表示のカテゴリが付いた支出を編集すると、最後の枠に選んだ状態で出る", async () => {
  renderAt("/transactions/dinner/edit", {
    initial: [
      sampleExpense({
        id: "dinner",
        categoryId: "old",
        category: { name: "昔の分類", color: "green" },
      }),
    ],
  });
  await heading("支出を編集");
  await tilesShown("食費", "外食", "昔の分類");
  expect(checked("カテゴリ")).toBe("昔の分類");
});

test("並びを読み込めなくても、「すべて」から選べる", async () => {
  const { user, routes } = renderAt(NEW);
  routes[`GET ${CATEGORIES}/frequent`] = offline;
  await heading("追加");
  await skipRetries();
  await user.type(field("金額"), "300");
  await user.click(save());
  // 選べるものがなければ、一覧を開くボタンに移る。
  expect(button("すべてのカテゴリ")).toHaveFocus();
  await chooseFromAll(user, "外食");
  expect(tiles()).toEqual(["外食"]);
  expect(checked("カテゴリ")).toBe("外食");
});

test("1人のグループでは分け方を出さず、自分の負担にする", async () => {
  const { user, sent } = renderAt(NEW, { group: alone });
  await heading("追加");
  expect(screen.queryByRole("group", { name: "負担の分け方" })).toBeNull();
  expect(screen.queryByText("たろうの負担")).toBeNull();
  await user.type(field("金額"), "300");
  await chooseCategory(user, "食費");
  await user.click(save());
  await findHome();
  expect(sent("POST")).toMatchObject([
    { split: { method: "single", memberId: "m1" } },
  ]);
});

test("分け方をサーバーが断ったら、分け方に理由を出す", async () => {
  const { user, routes } = renderAt(NEW);
  const reason = "この分け方は使えません。選び直してください";
  routes[`POST ${TRANSACTIONS}`] = () => rejected("split", reason);
  await heading("追加");
  await user.type(field("金額"), "5000");
  await chooseCategory(user, "食費");
  await pick(user, "負担の分け方", "割り勘");
  await user.click(save());

  await waitFor(() =>
    expect(group("負担の分け方")).toHaveAccessibleDescription(reason),
  );
  expect(screen.getByRole("radio", { name: "割り勘" })).toHaveFocus();
  expect(field("金額")).toHaveValue("5,000");

  await pick(user, "負担の分け方", "カスタム");
  expect(screen.queryByText(reason)).toBeNull();
  await user.type(field("たろうの負担"), "1");
  await user.click(save());
  await waitFor(() =>
    expect(field("たろうの負担")).toHaveAccessibleDescription(reason),
  );
});

test("通信に失敗したら入力を残し、もう一度保存できる", async () => {
  const { user, routes, sent } = renderAt(NEW);
  const works = routes[`POST ${TRANSACTIONS}`] ?? offline;
  routes[`POST ${TRANSACTIONS}`] = offline;
  await heading("追加");
  await user.type(field("金額"), "5000");
  await chooseCategory(user, "食費");
  await user.click(save());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "保存できませんでした",
  );
  expect(field("金額")).toHaveValue("5,000");

  routes[`POST ${TRANSACTIONS}`] = works;
  await user.dblClick(save());
  await findHome();
  expect(sent("POST")).toHaveLength(2);
});

test("支出を編集すると、versionと一緒に送って元の画面に戻る", async () => {
  const { user, sent } = renderAt("/transactions/dinner/edit", {
    initial: [
      {
        ...dinner,
        kind: "expense",
        split: {
          method: "custom",
          shares: [
            { memberId: "m2", amount: 2000 },
            { memberId: "m1", amount: 3000 },
          ],
        },
      },
    ],
  });
  await heading("支出を編集");
  expect(screen.queryByRole("group", { name: "追加するもの" })).toBeNull();
  expect(await screen.findByLabelText("金額")).toHaveValue("5,000");
  expect(field("日付")).toHaveValue(dinner.date);
  expect(checked("カテゴリ")).toBe("外食");
  expect(checked("負担の分け方")).toBe("カスタム");
  expect(field("たろうの負担")).toHaveValue("3,000");
  expect(field("はなこの負担")).toHaveValue("2,000");
  expect(field("メモ")).toHaveValue("記念日");

  await user.clear(field("メモ"));
  await user.click(save());
  await findHome();
  expect(sent("PUT")).toEqual([
    {
      kind: "expense",
      amount: 5000,
      date: dinner.date,
      categoryId: "dining",
      note: null,
      split: {
        method: "custom",
        shares: [
          { memberId: "m1", amount: 3000 },
          { memberId: "m2", amount: 2000 },
        ],
      },
      version: 1,
    },
  ]);
  expect(window.location.search).toContain("view=account-book");
});

test("相手が参加する前の支出は「一人」で開き、そのまま保存しても変わらない", async () => {
  const { user, sent } = renderAt("/transactions/dinner/edit", {
    initial: [dinner],
  });
  await heading("支出を編集");
  expect(checked("負担の分け方")).toBe("一人");
  expect(shares()).toEqual([
    ["たろうの負担", "￥5,000"],
    ["はなこの負担", "￥0"],
  ]);
  await user.click(save());
  await findHome();
  expect(sent("PUT")).toMatchObject([
    { amount: 5000, split: { method: "single", memberId: "m1" } },
  ]);
});

test("相手が「一人」で記録した支出は、開いて金額を直しても、相手の負担のまま変わらない", async () => {
  const { user, sent } = renderAt("/transactions/present/edit", {
    initial: [
      sampleExpense({
        id: "present",
        amount: 3000,
        split: { method: "single", memberId: "m2" },
      }),
    ],
  });
  await heading("支出を編集");
  await screen.findByLabelText("金額");
  expect(checked("負担の分け方")).toBe("一人");
  change("金額", "3500");
  await pick(user, "負担の分け方", "割り勘");
  await pick(user, "負担の分け方", "一人");
  expect(shares()).toEqual([
    ["たろうの負担", "￥0"],
    ["はなこの負担", "￥3,500"],
  ]);
  await user.click(save());

  await findHome();
  expect(sent("PUT")).toMatchObject([
    { amount: 3500, split: { method: "single", memberId: "m2" } },
  ]);
});

test("収入を編集し、削除できる", async () => {
  const { user, sent, server } = renderAt("/transactions/pay/edit", {
    initial: [pay],
  });
  await heading("収入を編集");
  expect(checked("受け取った人")).toBe("たろう");
  expect(screen.queryByRole("group", { name: "負担の分け方" })).toBeNull();

  await user.click(button("収入を削除"));
  const dialog = screen.getByRole("alertdialog", {
    name: "「給与 ￥260,000」を削除しますか？",
  });
  await user.click(within(dialog).getByRole("button", { name: "キャンセル" }));
  expect(sent("DELETE")).toEqual([]);
  await user.click(button("収入を削除"));
  await user.click(button("削除する"));
  await findHome();
  expect(sent("DELETE")).toHaveLength(1);
  expect(server.transactions.size).toBe(0);
});

test("ほかの人が先に変えていたら上書きせず、最新を読み込める", async () => {
  const { user, server, sent } = renderAt("/transactions/dinner/edit", {
    initial: [dinner],
  });
  await heading("支出を編集");
  server.transactions.set("dinner", { ...dinner, amount: 8000, version: 2 });
  change("金額", "7000");
  await user.click(save());

  const dialog = await screen.findByRole("alertdialog", {
    name: "この記録は、先に変更されています",
  });
  await user.click(within(dialog).getByRole("button", { name: "編集に戻る" }));
  expect(field("金額")).toHaveValue("7,000");
  await user.click(save());
  await user.click(
    await screen.findByRole("button", { name: "最新を読み込む" }),
  );
  await waitFor(() => expect(field("金額")).toHaveValue("8,000"));
  await user.click(save());
  await findHome();
  expect(sent("PUT").at(-1)).toMatchObject({ amount: 8000, version: 2 });
});

test.each(["保存", "削除"])(
  "相手が先に消していたら、%sのときに知らせる",
  async (action) => {
    const { user, server } = renderAt("/transactions/dinner/edit", {
      initial: [dinner],
    });
    await heading("支出を編集");
    server.transactions.clear();
    if (action === "保存") {
      await user.click(save());
    } else {
      await user.click(button("支出を削除"));
      await user.click(button("削除する"));
    }

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "この記録は削除されています",
    );
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "カレンダーへ戻る" }));
    await findHome();
    expect(window.location.search).toBe("?view=account-book");
  },
);

test.each([
  ["資産管理へ戻る", "/account-book?month=2026-12&tab=entries"],
  ["カレンダーへ戻る", "/?month=2026-12&day=2026-12-27"],
])(
  "開いた記録が削除されていたら、「%s」で開く前の画面に戻る",
  async (name, path) => {
    const { user, routes, server } = renderAt(path, { initial: [dinner] });
    routes["GET /api/groups/g1/account-book"] = () =>
      json({
        entries: [
          sampleEntry({
            source: { type: "transaction", id: "dinner" },
            date: "2026-12-27",
            note: "記念日",
          }),
        ],
      });
    server.transactions.clear();
    await user.click(await screen.findByRole("link", { name: /記念日/ }));
    await user.click(await screen.findByRole("button", { name }));
    await screen.findByRole("link", { name: /記念日/ });
    expect(window.location.pathname + window.location.search).toBe(path);
  },
);

test("読み込めなければ、もう一度試せる", async () => {
  const { user, routes } = renderAt("/transactions/dinner/edit", {
    initial: [dinner],
  });
  const works = routes[`GET ${TRANSACTIONS}/dinner`] ?? offline;
  routes[`GET ${TRANSACTIONS}/dinner`] = offline;
  await heading("編集");
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "読み込めませんでした",
  );
  routes[`GET ${TRANSACTIONS}/dinner`] = works;
  await user.click(button("もう一度試す"));
  expect(await screen.findByLabelText("金額")).toHaveValue("5,000");
});

// 画面を開くたびに、自分の情報も読み直す。それをやめると、分け方が出ず、保存もできなくなる。
test("参加したばかりの相手の負担があれば、グループを読み直して分け方を出す", async () => {
  const halved = sampleExpense({
    ...dinner,
    kind: "expense",
    split: { method: "half" },
    shares: [
      { memberId: "m1", amount: 2500 },
      { memberId: "m2", amount: 2500 },
    ],
  });
  const { session, routes } = renderAt("/transactions/dinner/edit", {
    group: alone,
    initial: [halved],
  });
  // グループを読み込んだ後に、相手が参加する。
  routes[`GET ${TRANSACTIONS}/dinner`] = () => {
    session.group = sampleGroup;
    return json(halved);
  };
  await heading("支出を編集");
  await screen.findByRole("group", { name: "負担の分け方" });
  expect(checked("負担の分け方")).toBe("割り勘");
});

test("種類を切り替えると、前の種類で出した理由は消える", async () => {
  const { user } = renderAt(NEW);
  await heading("追加");
  await user.click(save());
  expect(group("カテゴリ")).toHaveAccessibleDescription(
    "カテゴリを選んでください",
  );
  await pick(user, "追加するもの", "収入");
  await screen.findByRole("group", { name: "受け取った人" });
  expect(group("カテゴリ")).not.toHaveAccessibleDescription();
});

// 画面を開き直しても読み直すので、カテゴリの変更で頼んだことを直接確かめる。
test("支出のカテゴリを変えると、読み込み済みの家計簿を読み直す", async () => {
  const { user, routes } = renderAt("/settings/categories/dining?kind=expense");
  routes[`PUT ${CATEGORIES}/dining`] = (body) =>
    json({ ...dining, ...(body as CategoryDraft) });
  const invalidate = vi.spyOn(QueryClient.prototype, "invalidateQueries");
  await screen.findByLabelText("名前");
  change("名前", "レストラン");
  await user.click(save());
  await heading("カテゴリ");

  expect(invalidate).toHaveBeenCalledWith({
    queryKey: ["account-book", "g1"],
  });
  expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ["events", "g1"] });
});

const keypad = () => screen.queryByRole("group", { name: "金額のキーパッド" });
const press = async (user: User, ...names: string[]) => {
  const pad = within(screen.getByRole("group", { name: "金額のキーパッド" }));
  for (const name of names) await user.click(pad.getByRole("button", { name }));
};
const caret = (input: HTMLElement) =>
  (input as HTMLInputElement).selectionStart;

test("PCでは、追加の画面を開くとそのまま金額を打て、キーパッドは出ない", async () => {
  const { user } = renderAt("/account-book");
  // jsdomでは、スマホとPCの「追加」が両方見える。
  const [add] = await screen.findAllByRole("link", { name: "追加" });
  await user.click(add as HTMLElement);
  await heading("追加");

  await waitFor(() => expect(field("金額")).toHaveFocus());
  await user.keyboard("1200");
  expect(field("金額")).toHaveValue("1,200");
  expect(field("金額")).toHaveAttribute("inputmode", "numeric");
  expect(keypad()).not.toBeInTheDocument();
});

test("スマホでは、最初から出ているキーパッドで打って保存できる", async () => {
  stubTouch();
  const { user, sent } = renderAt(NEW);
  await heading("追加");
  expect(field("金額")).toHaveFocus();
  // 端末のキーボードを出さない。
  expect(field("金額")).toHaveAttribute("inputmode", "none");

  await press(user, "1", "2", "00", "5", "1文字消す", "0");
  expect(field("金額")).toHaveValue("12,000");
  expect(screen.getByText("12,000円")).toHaveAttribute("role", "status");
  // カテゴリを選んでも閉じず、続けて打てる。
  await chooseCategory(user, "外食");
  await press(user, "0");
  expect(field("金額")).toHaveValue("120,000");
  expect(field("金額")).toHaveFocus();
  await press(user, "保存");

  await findHome();
  expect(sent("POST")).toEqual([
    expect.objectContaining({ amount: 120_000, categoryId: "dining" }),
  ]);
});

test("キーパッドは、カーソルの場所に打ち、選んだ文字を消す", async () => {
  stubTouch();
  const { user } = renderAt(NEW);
  await heading("追加");
  const amount = field("金額") as HTMLInputElement;
  // 何もなければ、消しても変わらない。
  await press(user, "1文字消す", "1", "2", "3", "4", "5");
  amount.setSelectionRange(1, 1);
  await press(user, "9");
  expect(amount).toHaveValue("192,345");
  expect(caret(amount)).toBe(2);
  await press(user, "1文字消す");
  expect(amount).toHaveValue("12,345");
  expect(caret(amount)).toBe(1);
  amount.setSelectionRange(0, 4);
  await press(user, "1文字消す");
  expect(amount).toHaveValue("45");
  amount.select();
  await press(user, "7");
  expect(amount).toHaveValue("7");
});

test("キーパッドは、閉じるキーかほかの欄で閉じ、金額を押すとまた出る", async () => {
  stubTouch();
  const { user } = renderAt(NEW);
  await heading("追加");
  await press(user, "キーパッドを閉じる");
  expect(keypad()).not.toBeInTheDocument();
  await closed();
  await user.click(field("金額"));
  expect(keypad()).toBeInTheDocument();

  for (const press of [
    () => user.click(field("日付")),
    () => user.click(field("メモ")),
    () => pick(user, "負担の分け方", "割り勘"),
  ]) {
    await press();
    expect(keypad()).not.toBeInTheDocument();
    await user.click(field("金額"));
    expect(keypad()).toBeInTheDocument();
  }
  expect(field("メモ")).not.toHaveAttribute("inputmode");

  // 一覧から選んで戻っても閉じない。
  await tilesShown("食費", "外食");
  await chooseFromAll(user, "食費");
  expect(keypad()).toBeInTheDocument();
});

test("「カスタム」の負担額も、キーパッドで打てる", async () => {
  stubTouch();
  const { user } = renderAt(NEW);
  await heading("追加");
  await press(user, "5", "00", "0");
  await pick(user, "負担の分け方", "カスタム");
  expect(field("はなこの負担")).toHaveAttribute("inputmode", "none");
  // 名前を押しても、入力欄を押したことになる。
  await user.click(screen.getByText("はなこの負担"));
  await press(user, "2", "00", "0");
  expect(field("はなこの負担")).toHaveValue("2,000");
  expect(field("たろうの負担")).toHaveValue("3,000");
  expect(field("金額")).toHaveValue("5,000");
});

test("種類を切り替えて開いた収入の画面でも、キーパッドで打てる", async () => {
  stubTouch();
  const { user } = renderAt(NEW);
  await heading("追加");
  await pick(user, "追加するもの", "収入");
  await waitFor(() => expect(checked("追加するもの")).toBe("収入"));
  await waitFor(() => expect(field("金額")).toHaveFocus());
  await press(user, "3");
  expect(field("金額")).toHaveValue("3");
  await user.click(screen.getByRole("radio", { name: "はなこ" }));
  expect(keypad()).not.toBeInTheDocument();
});

test("編集の画面では、金額を押すまでキーパッドを出さない", async () => {
  stubTouch();
  const { user, sent } = renderAt("/transactions/dinner/edit", {
    initial: [dinner],
  });
  await heading("支出を編集");
  expect(keypad()).not.toBeInTheDocument();
  await user.click(field("金額"));
  await press(user, "0", "保存");
  await findHome();
  expect(sent("PUT")).toEqual([expect.objectContaining({ amount: 50_000 })]);
});

test("保存している間は、キーパッドで打てない", async () => {
  stubTouch();
  const { user, routes } = renderAt(NEW);
  await heading("追加");
  await press(user, "8");
  await chooseCategory(user, "食費");
  routes[`POST ${TRANSACTIONS}`] = () => new Promise<Response>(() => {});
  await press(user, "保存", "5", "1文字消す");
  expect(field("金額")).toHaveValue("8");
});
