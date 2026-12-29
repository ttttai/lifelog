import {
  type Category,
  type CategoryDraft,
  type FixedCost,
  type FixedCostChange,
  type FixedCostContent,
  type FixedCostDraft,
  type FixedCostEnd,
  type Group,
  splitAmount,
} from "@lifelog/contract";
import { QueryClient } from "@tanstack/react-query";
import {
  act,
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
  sampleFixedCost,
  sampleGroup,
  sampleRevision,
  stubSession,
} from "../test-api";
import { App } from "./app";

vi.mock("../features/calendar/observe-lanes", () => ({
  observeLanes: (onChange: (lanes: number) => void) => () => onChange(3),
}));

const FIXED_COSTS = "/api/groups/g1/fixed-costs";
const CATEGORIES = "/api/groups/g1/categories";
const TAB = "/account-book?tab=fixed-costs";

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

const housing = sampleCategory({
  id: "housing",
  kind: "expense",
  name: "住居",
  color: "blue",
});
const telecom = sampleCategory({
  id: "telecom",
  kind: "expense",
  name: "通信",
});
const old = sampleCategory({
  id: "old",
  kind: "expense",
  name: "昔の分類",
  hidden: true,
});
const pickOf = ({ id, name, color }: Category) => ({ id, name, color });
const half = (amount: number) => ({
  amount,
  category: pickOf(housing),
  split: { method: "half" } as const,
  shares: [
    { memberId: "m1", amount: amount / 2 },
    { memberId: "m2", amount: amount / 2 },
  ],
});
const rent = sampleFixedCost({
  id: "rent",
  name: "家賃",
  revisions: [sampleRevision({ ...half(98_000), effectiveMonth: "2026-10" })],
});
const raised = sampleFixedCost({
  ...rent,
  revisions: [
    ...rent.revisions,
    sampleRevision({
      ...half(105_000),
      effectiveMonth: "2027-08",
      dayOfMonth: 5,
    }),
  ],
});
const phone = sampleFixedCost({
  id: "phone",
  name: "スマホ",
  revisions: [
    sampleRevision({
      amount: 3000,
      category: pickOf(telecom),
      effectiveMonth: "2027-04",
      dayOfMonth: 10,
    }),
  ],
});
const gym = sampleFixedCost({
  id: "gym",
  name: "ジム",
  endMonth: "2026-12",
  revisions: [
    sampleRevision({
      amount: 8000,
      category: pickOf(old),
      memberId: "m2",
      split: { method: "single", memberId: "m2" },
      shares: [
        { memberId: "m1", amount: 0 },
        { memberId: "m2", amount: 8000 },
      ],
      dayOfMonth: 31,
    }),
  ],
});

// 決まりどおりに保存して返す、小さなサーバー。
function renderAt(
  path: string,
  {
    initial = [],
    group = sampleGroup,
  }: { initial?: FixedCost[]; group?: Group } = {},
) {
  window.history.pushState(null, "", path);
  const api = stubSession("user1@example.com", group);
  const { routes } = api;
  const server = {
    categories: [housing, telecom, old] as Category[],
    costs: initial,
  };
  const revisionOf = (draft: FixedCostContent, effectiveMonth: string) => {
    const { name: _, categoryId, ...content } = draft;
    const category = server.categories.find(({ id }) => id === categoryId);
    return sampleRevision({
      ...content,
      effectiveMonth,
      category: category && pickOf(category),
      shares: splitAmount({
        amount: draft.amount,
        payerId: draft.memberId,
        memberIds: group.members.map(({ id }) => id),
        split: draft.split,
      }),
    });
  };
  const store = (cost: FixedCost, status = 200) => {
    server.costs = [...server.costs.filter(({ id }) => id !== cost.id), cost];
    addRoutes(cost.id);
    return json(cost, status);
  };
  const addRoutes = (id: string) => {
    const change =
      <Body extends object>(update: (cost: FixedCost, body: Body) => object) =>
      (body: unknown) => {
        const cost = server.costs.find((each) => each.id === id);
        if (!cost) return apiError("not_found", 404);
        if (cost.version !== (body as { version: number }).version) {
          return apiError("version_conflict", 409);
        }
        return store({
          ...cost,
          ...update(cost, body as Body),
          version: cost.version + 1,
        });
      };
    routes[`PUT ${FIXED_COSTS}/${id}`] = change<FixedCostChange>(
      ({ revisions }, { effectiveMonth, ...draft }) => ({
        name: draft.name,
        revisions: [
          ...revisions.filter((each) => each.effectiveMonth < effectiveMonth),
          revisionOf(draft, effectiveMonth),
        ],
      }),
    );
    routes[`PUT ${FIXED_COSTS}/${id}/end`] = change<FixedCostEnd>(
      (_, { endMonth }) => ({ endMonth }),
    );
    routes[`DELETE ${FIXED_COSTS}/${id}`] = () => {
      if (!server.costs.some((each) => each.id === id)) {
        return apiError("not_found", 404);
      }
      server.costs = server.costs.filter((each) => each.id !== id);
      return new Response(null, { status: 204 });
    };
  };
  for (const { id } of initial) addRoutes(id);
  routes[`GET ${FIXED_COSTS}`] = () => json({ fixedCosts: server.costs });
  routes[`POST ${FIXED_COSTS}`] = (body) => {
    const { startMonth, ...draft } = body as FixedCostDraft;
    return store(
      {
        id: "new",
        name: draft.name,
        endMonth: null,
        version: 1,
        revisions: [revisionOf(draft, startMonth)],
      },
      201,
    );
  };
  routes[`GET ${CATEGORIES}`] = (_, url) =>
    json({
      categories: server.categories.filter(
        ({ kind }) => kind === url.searchParams.get("kind"),
      ),
    });
  render(<App />);
  return {
    ...api,
    server,
    user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }),
    sent: (method: string) =>
      api.fetch.mock.calls
        .filter(
          ([url, init]) =>
            init.method === method && url.startsWith(FIXED_COSTS),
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
const checked = (name: string) =>
  within(group(name))
    .getAllByRole("radio")
    .find((radio) => (radio as HTMLInputElement).checked)
    ?.closest("label")?.textContent;
const change = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const monthOf = (name: string) =>
  within(group(name))
    .getAllByRole<HTMLSelectElement>("combobox")
    .map(({ selectedOptions }) => selectedOptions[0]?.textContent)
    .join("");
const pickMonth = (name: string, month: string) => {
  const [year = "", number = ""] = month.split("-");
  const selects = within(group(name));
  fireEvent.change(selects.getByLabelText("年"), { target: { value: year } });
  fireEvent.change(selects.getByLabelText("月"), { target: { value: number } });
};
const options = (name: string, part: string) =>
  [...within(group(name)).getByLabelText<HTMLSelectElement>(part).options].map(
    ({ textContent }) => textContent,
  );
const closed = async () => {
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  // 閉じた直後の操作が、ダブルタップとして扱われないようにする。
  await act(() => vi.advanceTimersByTimeAsync(450));
};
const chooseCategory = async (user: User, name: string) => {
  await user.click(button(/^カテゴリ: /));
  await user.click(await screen.findByRole("button", { name }));
  await closed();
};
const openEdit = async (
  initial: FixedCost,
  { from, group }: { from?: string; group?: Group } = {},
) => {
  const app = renderAt(
    `/fixed-costs/${initial.id}/edit${from ? `?from=${from}` : ""}`,
    { initial: [initial], group },
  );
  await heading("固定費を編集");
  await screen.findByLabelText("金額");
  return app;
};
const url = () => window.location.pathname + window.location.search;
const main = () => within(screen.getByRole("main"));
const sections = () =>
  main()
    .queryAllByRole("region")
    .map((region) => [
      within(region).getByRole("heading", { level: 2 }).textContent,
      ...within(region)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent),
    ]);
const skipRetries = () => act(() => vi.advanceTimersByTimeAsync(10_000));
const EFFECTIVE = "いつから変えるか";
const STAYS = /のまま変わりません/;
const LOST = /なくなります/;
const MOVED = /変える月を/;

test("固定費は、表示中の月に入るもの、これから始まるもの、終了したものに分けて出す", async () => {
  const { user } = renderAt("/account-book", {
    initial: [gym, phone, raised],
  });
  await heading("2027年1月");
  await user.click(screen.getByRole("radio", { name: "固定費" }));

  await waitFor(() =>
    expect(sections()).toEqual([
      [
        "毎月の固定費",
        "家賃住居・毎月27日・たろうが支払い・割り勘8月から￥105,000￥98,000",
      ],
      [
        "これから始まる固定費",
        "スマホ通信・毎月10日・たろうが支払い・一人2027年4月から￥3,000",
      ],
      [
        "終了した固定費",
        "ジム昔の分類・毎月31日・はなこが支払い・一人2026年12月まで￥8,000",
      ],
    ]),
  );
  expect(main().getByText("合計 ￥98,000")).toBeInTheDocument();
  expect(url()).toBe(TAB);

  await user.click(button("前の月"));
  await waitFor(() =>
    expect(main().getByText("合計 ￥106,000")).toBeInTheDocument(),
  );
  expect(sections().map(([name]) => name)).toEqual([
    "毎月の固定費",
    "これから始まる固定費",
  ]);
});

test("メンバーを選ぶと負担額になり、負担のない固定費は出さない", async () => {
  const { user } = renderAt(TAB, { initial: [raised, phone, gym] });
  await waitFor(() => expect(sections()).toHaveLength(3));
  await user.click(screen.getByRole("radio", { name: "はなこ" }));

  await waitFor(() =>
    expect(sections()).toEqual([
      ["毎月の固定費", expect.stringMatching(/8月から￥52,500￥49,000$/)],
      ["終了した固定費", expect.stringMatching(/^ジム/)],
    ]),
  );
});

test("固定費がなくても追加でき、下のメニューの追加は支出のままにする", async () => {
  renderAt(`${TAB}&month=2027-03`);
  await waitFor(() =>
    expect(main().getByRole("status")).toHaveTextContent(
      "この月の固定費はありません",
    ),
  );
  expect(main().getByRole("link", { name: "＋ 固定費を追加" })).toHaveAttribute(
    "href",
    "/fixed-costs/new?month=2027-03",
  );
  for (const link of within(screen.getByRole("navigation")).getAllByRole(
    "link",
    { name: "追加" },
  )) {
    expect(link.getAttribute("href")).toContain("kind=expense");
  }
});

test("固定費を読み込めなければ知らせ、もう一度試せる", async () => {
  const { user, routes } = renderAt(TAB, { initial: [rent] });
  const works = routes[`GET ${FIXED_COSTS}`] ?? offline;
  routes[`GET ${FIXED_COSTS}`] = offline;
  await heading("2027年1月");
  await skipRetries();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "サーバーにつながりません",
  );
  routes[`GET ${FIXED_COSTS}`] = works;
  await user.click(button("もう一度試す"));
  await waitFor(() => expect(sections()).toHaveLength(1));
});

test("固定費を追加すると、一覧に戻って出る", async () => {
  const { user, sent } = renderAt(TAB);
  await user.click(
    await screen.findByRole("link", { name: "＋ 固定費を追加" }),
  );
  await heading("固定費を追加");
  expect(monthOf("いつから")).toBe("2027年1月");
  expect(options("いつから", "年")).toHaveLength(100);
  expect(checked("払う人")).toBe("たろう");
  expect(checked("負担の分け方")).toBe("一人");
  expect(screen.queryByText(/月末/)).toBeNull();

  await user.type(field("名前"), " 家賃 ");
  await user.type(field("金額"), "98000");
  await chooseCategory(user, "住居");
  change("毎月の日付", "31");
  expect(field("毎月の日付")).toHaveAccessibleDescription(
    "31日がない月は、月末の日になります",
  );
  await user.click(
    within(group("負担の分け方")).getByRole("radio", { name: "割り勘" }),
  );
  pickMonth("いつから", "2026-10");
  await user.click(save());

  await waitFor(() => expect(sections()).toHaveLength(1));
  expect(url()).toBe(TAB);
  expect(sections()[0]?.[1]).toMatch(/^家賃住居・毎月31日/);
  expect(sent("POST")).toEqual([
    {
      id: expect.any(String),
      name: "家賃",
      amount: 98_000,
      categoryId: "housing",
      memberId: "m1",
      split: { method: "half" },
      dayOfMonth: 31,
      startMonth: "2026-10",
    },
  ]);
});

test("足りない項目の理由を一度に出し、最初の項目に移る", async () => {
  const { user, sent } = renderAt("/fixed-costs/new");
  await heading("固定費を追加");
  await user.click(save());
  expect(field("名前")).toHaveAccessibleDescription(
    "固定費の名前を入力してください",
  );
  expect(field("名前")).toHaveFocus();
  expect(field("金額")).toHaveAccessibleDescription("金額を入力してください");
  expect(button(/^カテゴリ: /)).toHaveAccessibleDescription(
    "カテゴリを選んでください",
  );
  expect(sent("POST")).toEqual([]);
});

test("直接開いた追加をやめると、固定費の一覧に移る", async () => {
  const { user } = renderAt("/fixed-costs/new");
  await heading("固定費を追加");
  await user.click(button("キャンセル"));
  await heading("2027年1月");
  expect(url()).toBe(TAB);
});

test("途中の月から金額を変えると、変わらない月となくなる変更を書き、その月から送る", async () => {
  const { user, sent } = await openEdit(raised);
  expect(field("名前")).toHaveValue("家賃");
  expect(field("金額")).toHaveValue("98,000");
  expect(field("毎月の日付")).toHaveValue("27");
  expect(checked("負担の分け方")).toBe("割り勘");
  expect(monthOf(EFFECTIVE)).toBe("2027年1月");
  // 始まる月より前は選べない。
  expect(options(EFFECTIVE, "年")[0]).toBe("2026年");
  expect(screen.queryByText(STAYS)).toBeNull();
  expect(screen.queryByText(LOST)).toBeNull();

  change("金額", "100000");
  pickMonth(EFFECTIVE, "2027-04");
  expect(field("金額")).toHaveValue("100,000");
  expect(screen.getByText(STAYS)).toHaveTextContent(
    "3月までの金額は￥98,000のまま変わりません",
  );
  expect(screen.getByText(LOST)).toHaveTextContent(
    "8月からの￥105,000への変更は、なくなります",
  );
  await user.click(save());
  await heading("2027年1月");
  expect(url()).toBe(TAB);
  expect(sent("PUT")).toEqual([
    {
      name: "家賃",
      amount: 100_000,
      categoryId: "housing",
      memberId: "m1",
      split: { method: "half" },
      dayOfMonth: 27,
      effectiveMonth: "2027-04",
      version: 1,
    },
  ]);
});

test("入力する前に月を変えると、その月の内容になる", async () => {
  await openEdit(raised);
  pickMonth(EFFECTIVE, "2027-09");
  expect(field("金額")).toHaveValue("105,000");
  expect(field("毎月の日付")).toHaveValue("5");
  pickMonth(EFFECTIVE, "2027-07");
  expect(field("金額")).toHaveValue("98,000");
});

test("名前だけを入れて月を変えると、名前は残り、ほかはその月の内容になる", async () => {
  const { user, sent } = await openEdit(raised);
  change("名前", "家賃と管理費");
  pickMonth(EFFECTIVE, "2027-08");
  expect(field("名前")).toHaveValue("家賃と管理費");
  expect(field("金額")).toHaveValue("105,000");
  expect(screen.queryByText(STAYS)).toBeNull();
  await user.click(save());
  await heading("2027年1月");
  expect(sent("PUT")).toMatchObject([
    { name: "家賃と管理費", amount: 105_000, dayOfMonth: 5 },
  ]);
});

test("ほかの月と同じ金額を入れても、入力は残る", async () => {
  await openEdit(raised);
  change("金額", "105000");
  pickMonth(EFFECTIVE, "2027-08");
  pickMonth(EFFECTIVE, "2027-06");
  expect(field("金額")).toHaveValue("105,000");
});

test("過去の月から変えると、過去の記録も変わることを書く", async () => {
  await openEdit(rent);
  pickMonth(EFFECTIVE, "2026-11");
  change("毎月の日付", "5");
  expect(
    screen.getByText("2026年11月から変えるので、過去の月の記録も変わります"),
  ).toHaveClass("text-danger");
});

test.each([
  ["まだ始まっていなければ始まる月", phone, undefined, "2027年4月"],
  ["終わっていれば最後の月", gym, undefined, "2026年12月"],
  ["先の月から開けばその月", rent, "2027-03", "2027年3月"],
  ["その月から変えられなければ、いつもの月", rent, "2026-09", "2027年1月"],
])("最初の月は、%sにする", async (_, cost, from, month) => {
  await openEdit(cost, { from });
  expect(monthOf(EFFECTIVE)).toBe(month);
});

test.each([
  ["先の月に入るもの", raised, "2027-09", "2027年9月", "105,000"],
  ["先の月でまだ始まっていないもの", phone, "2027-02", "2027年4月", "3,000"],
  [
    "先の月で終了したもの",
    { ...raised, endMonth: "2027-08" },
    "2027-10",
    "2027年8月",
    "105,000",
  ],
  ["今月のもの", raised, "2027-01", "2027年1月", "98,000"],
  ["過去の月のもの", raised, "2026-11", "2027年1月", "98,000"],
])(
  "一覧から開いた編集の最初の月: %s",
  async (_, cost, month, selected, amount) => {
    const { user } = renderAt(`${TAB}&month=${month}`, { initial: [cost] });
    const row = await screen.findByRole("link", {
      name: new RegExp(cost.name),
    });
    expect(row).toHaveTextContent(`￥${amount}`);
    await user.click(row);
    await heading("固定費を編集");
    expect(await screen.findByLabelText("金額")).toHaveValue(amount);
    expect(monthOf(EFFECTIVE)).toBe(selected);
  },
);

test("非表示のカテゴリは、選んだ月の内容にあるときだけ選べる", async () => {
  const moved = sampleFixedCost({
    ...rent,
    revisions: [
      ...rent.revisions,
      sampleRevision({
        ...half(98_000),
        category: pickOf(old),
        effectiveMonth: "2027-04",
      }),
    ],
  });
  const { user } = await openEdit(moved);
  change("金額", "97000");
  const names = async () => {
    await user.click(button(/^カテゴリ: /));
    const dialog = within(await screen.findByRole("dialog"));
    await dialog.findByRole("button", { name: "＋ カテゴリを追加" });
    return dialog
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent);
  };
  expect(await names()).toEqual(["住居", "通信"]);
  await user.keyboard("{Escape}");
  await closed();
  pickMonth(EFFECTIVE, "2027-04");
  expect(await names()).toEqual(["住居", "通信", "昔の分類"]);
  await user.click(button("昔の分類"));
  await closed();
  // 選んだままでも、その内容のない月では選べない。
  pickMonth(EFFECTIVE, "2027-02");
  expect(await names()).toEqual(["住居", "通信"]);
});

test("選んだカテゴリを相手が非表示にしていたら、そのそばに理由を出す", async () => {
  const { user, routes } = await openEdit(rent);
  await chooseCategory(user, "通信");
  const message = "このカテゴリは使えません。選び直してください";
  routes[`PUT ${FIXED_COSTS}/rent`] = () =>
    json(
      {
        error: {
          code: "validation_failed",
          fields: [{ path: "categoryId", message }],
        },
      },
      400,
    );
  await user.click(save());
  await waitFor(() =>
    expect(button("カテゴリ: 通信")).toHaveAccessibleDescription(message),
  );
  expect(button("カテゴリ: 通信")).toHaveFocus();
});

test("最後の月を選んで終了し、入力を残したまま、続けて保存できる", async () => {
  const { user, sent } = await openEdit(rent);
  change("金額", "100000");
  await user.click(button("この固定費を終了"));
  const dialog = screen.getByRole("alertdialog", {
    name: "「家賃」を終了しますか？",
  });
  expect(monthOf("最後の月")).toBe("2027年1月");
  expect(options("最後の月", "年")[0]).toBe("2026年");
  pickMonth("最後の月", "2027-03");
  await user.click(within(dialog).getByRole("button", { name: "終了する" }));

  expect(await screen.findByText("2027年3月で終了")).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await waitFor(() => expect(button("終了を取り消す")).toHaveFocus());
  expect(field("金額")).toHaveValue("100,000");
  expect(options(EFFECTIVE, "年").at(-1)).toBe("2027年");

  await user.click(save());
  await heading("2027年1月");
  expect(sent("PUT")).toMatchObject([
    { endMonth: "2027-03", version: 1 },
    { amount: 100_000, effectiveMonth: "2027-01", version: 2 },
  ]);
});

test("選んでいた月より前で終了すると、変える月は最後の月になる", async () => {
  const { user } = await openEdit(raised);
  pickMonth(EFFECTIVE, "2027-09");
  expect(screen.queryByText(MOVED)).toBeNull();
  await user.click(button("この固定費を終了"));
  pickMonth("最後の月", "2027-03");
  await user.click(button("終了する"));
  await screen.findByText("2027年3月で終了");
  expect(monthOf(EFFECTIVE)).toBe("2027年3月");
  expect(field("金額")).toHaveValue("98,000");
  const note = screen.getByText(MOVED);
  expect(note).toHaveTextContent("3月で終了するので、変える月を3月にしました");
  expect(note.closest("[aria-live=polite]")).not.toBeNull();

  // 選び直せば、もう書かない。
  pickMonth(EFFECTIVE, "2027-02");
  expect(screen.queryByText(MOVED)).toBeNull();
});

test("終了を取り消せ、入力は残る", async () => {
  const { user, sent } = await openEdit(gym);
  expect(screen.getByText("2026年12月で終了")).toBeInTheDocument();
  change("名前", "スポーツジム");
  await user.click(button("終了を取り消す"));
  await waitFor(() => expect(button("この固定費を終了")).toHaveFocus());
  expect(screen.queryByText(/で終了$/)).toBeNull();
  expect(field("名前")).toHaveValue("スポーツジム");
  expect(sent("PUT")).toEqual([{ endMonth: null, version: 1 }]);
});

test("終了できなければ知らせ、もう一度試せる", async () => {
  const { user, routes } = await openEdit(rent);
  const works = routes[`PUT ${FIXED_COSTS}/rent/end`] ?? offline;
  routes[`PUT ${FIXED_COSTS}/rent/end`] = offline;
  await user.click(button("この固定費を終了"));
  await user.click(button("終了する"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "終了できませんでした。もう一度お試しください",
  );
  routes[`PUT ${FIXED_COSTS}/rent/end`] = works;
  await user.click(button("終了する"));
  expect(await screen.findByText("2027年1月で終了")).toBeInTheDocument();

  routes[`PUT ${FIXED_COSTS}/rent/end`] = offline;
  await user.click(button("終了を取り消す"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "取り消せませんでした。もう一度お試しください",
  );
});

test("終了の取り消しを待つ間の保存は、自分とぶつからないように受け付けない", async () => {
  const { user, routes, sent } = await openEdit(gym);
  const works = routes[`PUT ${FIXED_COSTS}/gym/end`] ?? offline;
  let answer = () => {};
  routes[`PUT ${FIXED_COSTS}/gym/end`] = async (body, url) => {
    await new Promise<void>((resolve) => {
      answer = resolve;
    });
    return works(body, url);
  };
  change("金額", "9000");
  await user.click(button("終了を取り消す"));
  await user.click(save());
  expect(sent("PUT")).toHaveLength(1);
  await act(async () => answer());
  await screen.findByRole("button", { name: "この固定費を終了" });
  await user.click(save());
  await heading("2027年1月");
  expect(sent("PUT").at(-1)).toMatchObject({ amount: 9000, version: 2 });
});

test("削除は、過去の月からも消えることを確かめてから行う", async () => {
  const { user, sent, server } = await openEdit(rent);
  await user.click(button("固定費を削除"));
  const dialog = screen.getByRole("alertdialog", {
    name: "「家賃」を削除しますか？",
  });
  expect(dialog).toHaveAccessibleDescription(
    "過去の月の記録からも消えます。過去の記録を残すには「終了」を使ってください",
  );
  await user.click(within(dialog).getByRole("button", { name: "削除する" }));
  await heading("2027年1月");
  expect(url()).toBe(TAB);
  expect(sent("DELETE")).toHaveLength(1);
  expect(server.costs).toEqual([]);
});

test.each(["保存", "終了"])(
  "ほかの人が先に変えていたら、%sのときに止めて、最新を読み込める",
  async (action) => {
    const { user, server, sent } = await openEdit(rent);
    server.costs = [
      sampleFixedCost({
        ...rent,
        version: 2,
        revisions: [
          sampleRevision({ ...half(99_000), effectiveMonth: "2026-10" }),
        ],
      }),
    ];
    change("金額", "100000");
    if (action === "保存") {
      await user.click(save());
    } else {
      await user.click(button("この固定費を終了"));
      await user.click(button("終了する"));
    }
    const dialog = await screen.findByRole("alertdialog", {
      name: "この記録は、先に変更されています",
    });
    await user.click(
      within(dialog).getByRole("button", { name: "編集に戻る" }),
    );
    expect(field("金額")).toHaveValue("100,000");
    await user.click(save());
    await user.click(
      await screen.findByRole("button", { name: "最新を読み込む" }),
    );
    await waitFor(() => expect(field("金額")).toHaveValue("99,000"));
    await user.click(save());
    await heading("2027年1月");
    expect(sent("PUT").at(-1)).toMatchObject({ amount: 99_000, version: 2 });
  },
);

test.each(["保存", "終了", "削除"])(
  "相手が先に消していたら、%sのときに知らせる",
  async (action) => {
    const { user, server } = await openEdit(rent);
    server.costs = [];
    if (action === "保存") {
      await user.click(save());
    } else if (action === "終了") {
      await user.click(button("この固定費を終了"));
      await user.click(button("終了する"));
    } else {
      await user.click(button("固定費を削除"));
      await user.click(button("削除する"));
    }
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "この固定費は削除されています",
    );
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "家計簿へ戻る" }));
    await heading("2027年1月");
    expect(url()).toBe(TAB);
  },
);

test("1人のグループでは、分け方を出さない", async () => {
  const members = sampleGroup.members.filter(({ id }) => id === "m1");
  await openEdit(phone, { group: { ...sampleGroup, members } });
  expect(screen.queryByRole("group", { name: "負担の分け方" })).toBeNull();
});

const rentOn = (date: string) =>
  json({
    entries: [
      sampleEntry({
        source: { type: "fixedCost", id: "rent", name: "家賃" },
        date,
      }),
    ],
  });
const ENTRIES = "GET /api/groups/g1/account-book";

test.each([
  ["明細", "/account-book?month=2026-12&tab=entries", "2026-12-27", "1月"],
  ["明細", "/account-book?month=2027-03&tab=entries", "2027-03-27", "3月"],
  ["1日の詳細", "/?month=2027-03&day=2027-03-27", "2027-03-27", "3月"],
])(
  "%sから開くと、先の月ならその月、ほかは今月を選んだ編集に進み、元に戻る: %s",
  async (_, path, date, month) => {
    const { user, routes } = renderAt(path, { initial: [rent] });
    routes[ENTRIES] = () => rentOn(date);
    await user.click(await screen.findByRole("link", { name: /家賃/ }));
    await heading("固定費を編集");
    await screen.findByLabelText("金額");
    expect(monthOf(EFFECTIVE)).toBe(`2027年${month}`);
    await user.click(button("キャンセル"));
    await screen.findByRole("link", { name: /家賃/ });
    expect(url()).toBe(path);
  },
);

test.each([
  ["家計簿へ戻る", "/account-book?month=2026-12&tab=entries"],
  ["カレンダーへ戻る", "/?month=2026-12&day=2026-12-27"],
])(
  "開いた固定費が削除されていたら、「%s」で開く前の画面に戻る",
  async (name, path) => {
    const { user, routes } = renderAt(path);
    routes[ENTRIES] = () => rentOn("2026-12-27");
    await user.click(await screen.findByRole("link", { name: /家賃/ }));
    await user.click(await screen.findByRole("button", { name }));
    await screen.findByRole("link", { name: /家賃/ });
    expect(url()).toBe(path);
  },
);

test.each([
  ["2027-03", "2027年3月"],
  ["2026-12", "2027年1月"],
])("%sの家計簿から固定費を追加すると、%sから始める", async (month, start) => {
  const { user } = renderAt(`${TAB}&month=${month}`);
  await user.click(
    await screen.findByRole("link", { name: "＋ 固定費を追加" }),
  );
  await heading("固定費を追加");
  expect(monthOf("いつから")).toBe(start);
});

// 画面を開き直しても読み直すので、変更で頼んだことを直接確かめる。
test("固定費を変えるか、支出のカテゴリを変えると、固定費と家計簿を読み直す", async () => {
  const { user, routes } = await openEdit(rent);
  const invalidate = vi.spyOn(QueryClient.prototype, "invalidateQueries");
  const everything = { queryKey: ["account-book", "g1"] };
  await user.click(button("この固定費を終了"));
  await user.click(button("終了する"));
  await screen.findByText("2027年1月で終了");
  expect(invalidate).toHaveBeenCalledWith(everything);

  invalidate.mockClear();
  routes[`PUT ${CATEGORIES}/housing`] = (body) =>
    json({ ...housing, ...(body as CategoryDraft) });
  await user.click(button("キャンセル"));
  await heading("2027年1月");
  await user.click(screen.getByRole("link", { name: "設定" }));
  await heading("設定");
  await user.click(screen.getByRole("link", { name: /^カテゴリ/ }));
  await heading("カテゴリ");
  await user.click(screen.getByRole("radio", { name: "支出" }));
  await user.click(await screen.findByRole("link", { name: /住居/ }));
  await screen.findByLabelText("名前");
  change("名前", "住まい");
  await user.click(save());
  await heading("カテゴリ");
  expect(invalidate).toHaveBeenCalledWith(everything);
});
