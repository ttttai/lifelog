import { type Browser, expect, type Page, test } from "@playwright/test";
import { chooseCategory } from "./choose-category";
import { clearGroups } from "./clear-groups";
import { makeGroupOfTwo } from "./group-of-two";
import { homeHeading } from "./home";
import { headingLayout, layout } from "./layout";
import { logIn } from "./login";
import { skipRetryWaits } from "./skip-retry-waits";

// 仕様書とissue #8の受け入れ条件を、条件の文をそのままテストの名前にして、上から順に確かめる。
// グループを作り直すので、ほかのテストの後に、1つずつ動かす。
test.use({ timezoneId: "Asia/Tokyo" });

const PHONE = { width: 375, height: 812 };
const PC = { width: 1280, height: 800 };

// 同じDBを使うほかのテストの月に出ないように、動かすブラウザごとに別の年を使う。
const year = () => {
  const { name } = test.info().project;
  if (name.startsWith("webkit")) return 2038;
  return name.startsWith("mobile") ? 2036 : 2037;
};
const inYear = (monthAndDay: string) => `${year()}-${monthAndDay}`;
const setClock = (page: Page) =>
  page.clock.setFixedTime(new Date(`${inYear("06-10")}T03:00:00Z`));

const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const choice = (page: Page, group: string, name: string) =>
  page
    .getByRole("group", { name: group, exact: true })
    .getByRole("radio", { name, exact: true });
const showMember = (page: Page, name: string) =>
  choice(page, "表示するメンバー", name).check();
const summary = (page: Page) => page.getByTestId("month-summary");
const cell = (page: Page, date: string) =>
  page
    .getByRole("button")
    .filter({ has: page.locator(`time[datetime="${date}"]`) });

async function pickCategory(page: Page, name: string) {
  await button(page, /^カテゴリ: /).click();
  await page.getByRole("dialog").getByRole("button", { name }).click();
  await expect(button(page, `カテゴリ: ${name}`)).toBeVisible();
}

/** 別のブラウザで開く。 */
async function openOther(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  await setClock(page);
  return page;
}

/** 「たろう」と「はなこ」の二人のグループで、別々のブラウザを開く。 */
async function openAsTwo(
  browser: Browser,
  page: Page,
  names: readonly [string, string] = ["たろう", "はなこ"],
) {
  await setClock(page);
  const partner = await openOther(browser);
  await makeGroupOfTwo(page, partner, names);
  return partner;
}

/** その人としてAPIを呼ぶ。 */
async function apiOf(page: Page) {
  const { group } = await (await page.request.get("/api/me")).json();
  const root = `/api/groups/${group.id}`;
  const send = async (
    method: "get" | "post" | "put" | "patch" | "delete",
    path: string,
    data?: object,
  ) => {
    const response = await page.request[method](root + path, { data });
    expect(response.ok(), `${method} ${path} ${response.status()}`).toBe(true);
    return response.status() === 204 ? undefined : response.json();
  };
  const me: string = group.myMemberId;
  const other: string | undefined = group.members.find(
    ({ id }: { id: string }) => id !== me,
  )?.id;
  const categoryId = async (kind: string, name: string): Promise<string> => {
    const { categories } = await send("get", `/categories?kind=${kind}`);
    return categories.find((each: { name: string }) => each.name === name).id;
  };
  return { root, me, other, send, categoryId };
}

const newEvent = (event: object) => ({
  id: crypto.randomUUID(),
  title: "予定",
  startDate: inYear("06-22"),
  endDate: inYear("06-22"),
  memberId: null,
  categoryId: null,
  startTime: null,
  endTime: null,
  location: null,
  note: null,
  recurrence: "none",
  recurrenceUntil: null,
  ...event,
});
const newTodo = (todo: object) => ({
  id: crypto.randomUUID(),
  title: "Todo",
  dueDate: inYear("06-22"),
  memberId: null,
  eventId: null,
  note: null,
  ...todo,
});
const newExpense = ({
  bearerId,
  ...expense
}: {
  bearerId: string;
  categoryId: string;
}) => ({
  id: crypto.randomUUID(),
  kind: "expense",
  date: inYear("06-22"),
  amount: 6000,
  note: "昼食",
  split: { method: "single", memberId: bearerId },
  ...expense,
});
const newFixedCost = ({
  bearerId,
  ...cost
}: {
  bearerId: string;
  categoryId: string;
}) => ({
  id: crypto.randomUUID(),
  name: "家賃",
  amount: 98_000,
  split: { method: "single", memberId: bearerId },
  dayOfMonth: 25,
  startMonth: inYear("06"),
  ...cost,
});

/** 画面から予定を追加する。 */
async function addEvent(page: Page, title: string, owner: string) {
  await page.goto(`/events/new?day=${inYear("06-22")}`);
  await field(page, "予定名").fill(title);
  await choice(page, "誰の予定", owner).check();
  await button(page, "保存").click();
  await expect(homeHeading(page)).toBeVisible();
}

/** 画面から、割り勘の支出を追加する。 */
async function addHalfExpense(page: Page, date: string, amount: string) {
  await page.goto(`/transactions/new?kind=expense&day=${date}`);
  await field(page, "金額").fill(amount);
  await choice(page, "負担の分け方", "割り勘").check();
  await chooseCategory(page, "食費");
  await button(page, "保存").click();
  await expect(homeHeading(page)).toBeVisible();
}

/** 家計簿のカレンダーで、選んだ人の支出の合計とマスの金額を確かめる。 */
async function expectExpense(
  page: Page,
  date: string,
  name: string,
  amount: string,
) {
  await showMember(page, name);
  await expect(summary(page)).toContainText(`支出￥${amount}収入`);
  await expect(cell(page, date)).toContainText(amount);
}

test.describe("仕様書の受け入れ条件", () => {
  test("スマホの幅（375px）で、月全体が縦スクロールなしで見える", async ({
    browser,
    page,
  }) => {
    await openAsTwo(browser, page);
    const { send, me } = await apiOf(page);
    for (const title of ["朝会", "昼食会", "歯医者", "夕食", "電話"]) {
      await send("post", "/events", newEvent({ title }));
    }
    const categoryId = await (await apiOf(page)).categoryId("expense", "食費");
    await send(
      "post",
      "/transactions",
      newExpense({ bearerId: me, categoryId }),
    );
    await page.setViewportSize(PHONE);
    for (const view of ["", "&view=account-book"]) {
      await page.goto(`/?month=${inYear("06")}${view}`);
      await expect(cell(page, inYear("06-22"))).toContainText(
        view ? "6,000" : "朝会",
      );
      const menu = await page
        .getByRole("navigation", { name: "メニュー" })
        .boundingBox();
      const { cells } = await layout(page);
      expect(cells).toHaveLength(42);
      for (const { left, right, top, bottom } of cells) {
        expect(left).toBeGreaterThanOrEqual(0);
        expect(right).toBeLessThanOrEqual(PHONE.width);
        expect(top).toBeGreaterThanOrEqual(0);
        // 表の行の高さは小数になるので、1px未満は重なりに数えない。
        expect(Math.floor(bottom)).toBeLessThanOrEqual(menu?.y ?? 0);
      }
      // 回しても、画面も中の部分も動かない。
      await cell(page, inYear("06-22")).hover();
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(200);
      expect((await layout(page)).cells).toEqual(cells);
    }
  });

  test("「カレンダー」と「家計簿」、メンバー、月を切り替えても、カレンダーの位置とマスの大きさが変わらない", async ({
    browser,
    page,
  }) => {
    await openAsTwo(browser, page);
    const { send, me, categoryId } = await apiOf(page);
    await send("post", "/events", newEvent({ memberId: me }));
    await send(
      "post",
      "/transactions",
      newExpense({
        bearerId: me,
        categoryId: await categoryId("expense", "食費"),
      }),
    );
    await page.goto("/");
    await expect(cell(page, inYear("06-22"))).toContainText("予定");
    const first = await layout(page);
    expect(first.cells).toHaveLength(42);
    const { buttons } = await headingLayout(page);

    for (const move of ["次の月", "次の月", "前の月", "前の月"]) {
      await button(page, move).click();
      for (const view of ["家計簿", "カレンダー"]) {
        await choice(page, "表示する内容", view).check();
        for (const name of ["たろう", "はなこ", "全体"]) {
          await showMember(page, name);
          expect(await layout(page)).toEqual(first);
          expect((await headingLayout(page)).buttons).toEqual(buttons);
        }
      }
    }
  });

  test("表示名を変えると、切り替えの名前も変わる", async ({
    browser,
    page,
  }) => {
    const partner = await openAsTwo(browser, page);
    await page.goto("/settings");
    await page.getByRole("link", { name: /表示名/ }).click();
    await field(page, "表示名").fill("たろすけ");
    await button(page, "保存").click();
    await expect(page.getByRole("link", { name: /表示名/ })).toContainText(
      "たろすけ",
    );

    for (const target of [page, partner]) {
      for (const path of ["/", "/todos", "/account-book"]) {
        await target.goto(path);
        await expect(
          target
            .getByRole("group", { name: "表示するメンバー" })
            .getByRole("radio"),
        ).toHaveCount(3);
        await expect(
          choice(target, "表示するメンバー", "たろすけ"),
        ).toBeAttached();
        await expect(choice(target, "表示するメンバー", "たろう")).toHaveCount(
          0,
        );
      }
    }
    await page.goto("/events/new");
    await expect(choice(page, "誰の予定", "たろすけ")).toBeAttached();
  });

  test("相手だけの予定は「全体」と相手の表示に出て、自分の表示には出ない", async ({
    browser,
    page,
  }) => {
    const partner = await openAsTwo(browser, page);
    await addEvent(partner, "相手の用事", "はなこ");
    await page.goto(`/?month=${inYear("06")}`);

    const day = cell(page, inYear("06-22"));
    for (const [name, shown] of [
      ["全体", true],
      ["はなこ", true],
      ["たろう", false],
    ] as const) {
      await showMember(page, name);
      await expect(summary(page)).toContainText(`予定${shown ? 1 : 0}件`);
      await expect(day).toHaveAccessibleDescription(shown ? "相手の用事" : "");
      await day.click();
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByText("読み込み中…")).toHaveCount(0);
      await expect(sheet.getByText("相手の用事")).toHaveCount(shown ? 1 : 0);
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
    }
  });

  test("全員の予定は、すべての表示に出る", async ({ browser, page }) => {
    const partner = await openAsTwo(browser, page);
    await addEvent(page, "二人の旅行", "全員");

    for (const target of [page, partner]) {
      await target.goto(`/?month=${inYear("06")}`);
      for (const name of ["全体", "たろう", "はなこ"]) {
        await showMember(target, name);
        await expect(summary(target)).toContainText("予定1件");
        await expect(cell(target, inYear("06-22"))).toHaveAccessibleDescription(
          "二人の旅行",
        );
      }
    }
  });

  test("5,000円を「割り勘」にすると、全体は5,000円、各メンバーは2,500円と表示される", async ({
    browser,
    page,
  }) => {
    await openAsTwo(browser, page);
    const day = inYear("06-22");
    await addHalfExpense(page, day, "5000");

    await page.goto(`/?month=${inYear("06")}&view=account-book`);
    await expectExpense(page, day, "全体", "5,000");
    await expectExpense(page, day, "たろう", "2,500");
    await expectExpense(page, day, "はなこ", "2,500");
  });

  test("5,001円を「割り勘」にすると、グループを作った人が2,501円、相手が2,500円になる", async ({
    browser,
    page,
  }) => {
    // 「たろう」がグループを作り、「はなこ」が後から参加する。
    const partner = await openAsTwo(browser, page);
    for (const [month, recorder] of [
      ["06", page],
      ["07", partner],
    ] as const) {
      const day = inYear(`${month}-22`);
      await addHalfExpense(recorder, day, "5001");

      await recorder.goto(`/?month=${inYear(month)}&view=account-book`);
      await expectExpense(recorder, day, "全体", "5,001");
      await expectExpense(recorder, day, "たろう", "2,501");
      await expectExpense(recorder, day, "はなこ", "2,500");
    }
  });

  test("固定費が、毎月の合計とカテゴリ別の集計に入る", async ({
    browser,
    page,
  }) => {
    await openAsTwo(browser, page);
    await page.goto("/account-book?tab=fixed-costs");
    await page.getByRole("link", { name: "固定費を追加" }).click();
    await field(page, "名前").fill("家賃");
    await field(page, "金額").fill("98000");
    // カテゴリを選んだ直後に近くを押すと、ダブルタップの2回目とみなされるので、先に選ぶ。
    await choice(page, "負担の分け方", "割り勘").check();
    await pickCategory(page, "住居");
    await field(page, "毎月の日付").selectOption("25");
    await button(page, "保存").click();
    await expect(page.getByText("合計 ￥98,000")).toBeVisible();

    const rows = page.getByRole("main").getByRole("listitem");
    for (const month of ["06", "07", "12"]) {
      await page.goto(`/account-book?month=${inYear(month)}`);
      for (const [name, amount] of [
        ["全体", "98,000"],
        ["たろう", "49,000"],
        ["はなこ", "49,000"],
      ] as const) {
        await showMember(page, name);
        await expect(summary(page)).toContainText(`支出￥${amount}収入`);
        await expect(rows).toHaveText([new RegExp(`^住居.*￥${amount}$`)]);
      }
      await page.goto(`/?month=${inYear(month)}&view=account-book`);
      await expect(summary(page)).toContainText("支出￥98,000収入");
    }
    // 始まる前の月には入らない。
    await page.goto(`/account-book?month=${inYear("05")}`);
    await expect(summary(page)).toContainText("支出￥0収入");
  });

  test("日付をタップすると、その日の予定、Todo、支出と収入がまとめて見える", async ({
    browser,
    page,
  }) => {
    await openAsTwo(browser, page);
    const { send, me, categoryId } = await apiOf(page);
    await send("post", "/events", newEvent({ title: "映画" }));
    await send("post", "/todos", newTodo({ title: "席を予約する" }));
    await send(
      "post",
      "/transactions",
      newExpense({
        bearerId: me,
        categoryId: await categoryId("expense", "食費"),
      }),
    );
    const { split: _, ...income } = newExpense({
      bearerId: me,
      categoryId: await categoryId("income", "給与"),
    });
    await send("post", "/transactions", {
      ...income,
      kind: "income",
      memberId: me,
      amount: 260_000,
      note: "6月分",
    });

    for (const view of ["", "&view=account-book"]) {
      await page.goto(`/?month=${inYear("06")}${view}`);
      await cell(page, inYear("06-22")).click();
      const sheet = page.getByRole("dialog", { name: /^6月22日/ });
      for (const [title, text] of [
        ["予定", /映画/],
        ["Todo", /席を予約する/],
        ["支出", /昼食.*￥6,000/],
        ["収入", /6月分.*￥260,000/],
      ] as const) {
        await expect(
          sheet.getByRole("region", { name: title, exact: true }),
        ).toContainText(text);
      }
    }
  });

  test("別のグループのデータを指定しても、読み書きできない", async ({
    browser,
    page,
  }) => {
    await openAsTwo(browser, page);
    const stranger = await openOther(browser);
    await stranger.goto("/");
    await logIn(stranger, "user3@example.com");
    const created = await stranger.request.post("/api/groups", {
      data: { name: "別の家", displayName: "べつ" },
    });
    expect(created.status()).toBe(201);
    const theirs = await apiOf(stranger);
    const mine = await apiOf(page);

    /** 予定のカテゴリ、予定、それに紐づくTodo、完了したTodo、支出、固定費を1つずつ作る。 */
    const seed = async ({ send, me, categoryId }: typeof mine) => {
      const category = await categoryId("expense", "食費");
      const owned = { bearerId: me, categoryId: category };
      const { id: eventCategory } = await send("post", "/categories", {
        kind: "event",
        name: "通院",
        color: "green",
      });
      const event = await send(
        "post",
        "/events",
        newEvent({ title: "秘密", categoryId: eventCategory }),
      );
      const done = await send("post", "/todos", newTodo({ title: "済み" }));
      await send("put", `/todos/${done.id}/completion`, { completed: true });
      return {
        category,
        eventCategory,
        member: me,
        event,
        done,
        todo: await send(
          "post",
          "/todos",
          newTodo({ title: "秘密", eventId: event.id }),
        ),
        expense: await send("post", "/transactions", newExpense(owned)),
        cost: await send("post", "/fixed-costs", newFixedCost(owned)),
      };
    };
    const secret = await seed(theirs);
    const own = await seed(mine);
    const range = `from=${inYear("06-01")}&to=${inYear("06-30")}`;
    const { categories } = await theirs.send("get", "/categories?kind=expense");
    const lists = [
      "",
      `/events?${range}`,
      "/todos/open",
      "/todos/completed",
      `/todos/due?${range}`,
      `/account-book?${range}`,
      "/fixed-costs",
      "/categories?kind=event",
      "/categories?kind=expense",
      "/categories?kind=income",
    ];
    const itemsOf = ({ event, todo, expense }: typeof secret) => [
      `/events/${event.id}`,
      `/events/${event.id}/todos`,
      `/todos/${todo.id}`,
      `/transactions/${expense.id}`,
    ];
    const items = itemsOf(secret);
    const {
      startMonth,
      id: _,
      ...cost
    } = newFixedCost({
      bearerId: secret.member,
      categoryId: secret.category,
    });
    const writes: ["post" | "put" | "patch" | "delete", string, object?][] = [
      ["patch", "", { name: "書き換え" }],
      ["patch", "/members/me", { displayName: "書き換え" }],
      ["post", "/invitations", {}],
      ["post", "/events", newEvent({})],
      ["post", "/todos", newTodo({})],
      [
        "post",
        "/transactions",
        newExpense({ bearerId: secret.member, categoryId: secret.category }),
      ],
      [
        "post",
        "/fixed-costs",
        newFixedCost({ bearerId: secret.member, categoryId: secret.category }),
      ],
      ["post", "/categories", { kind: "event", name: "旅行", color: "sky" }],
      [
        "put",
        "/categories/order",
        {
          kind: "expense",
          categoryIds: categories.map(({ id }: { id: string }) => id).reverse(),
        },
      ],
      ["put", `/categories/${secret.category}`, { name: "変更", color: "red" }],
      ["put", `/categories/${secret.category}/visibility`, { hidden: false }],
      ["put", `/events/${secret.event.id}`, { ...secret.event, title: "変更" }],
      ["put", `/todos/${secret.todo.id}`, { ...secret.todo, title: "変更" }],
      ["put", `/todos/${secret.todo.id}/completion`, { completed: true }],
      [
        "put",
        `/transactions/${secret.expense.id}`,
        { ...secret.expense, note: "変更" },
      ],
      [
        "put",
        `/fixed-costs/${secret.cost.id}`,
        { ...cost, amount: 1, effectiveMonth: startMonth, version: 1 },
      ],
      [
        "put",
        `/fixed-costs/${secret.cost.id}/end`,
        { endMonth: inYear("12"), version: 2 },
      ],
      ["delete", `/events/${secret.event.id}`],
      ["delete", `/todos/${secret.todo.id}`],
      ["delete", `/transactions/${secret.expense.id}`],
      ["delete", `/fixed-costs/${secret.cost.id}`],
    ];
    const read = async ({ send }: typeof mine, paths: string[]) => {
      const found: unknown[] = [];
      for (const path of paths) found.push(await send("get", path));
      return found;
    };
    const theirBefore = await read(theirs, [...lists, ...items]);
    const myPaths = [...lists, ...itemsOf(own)];
    const myBefore = await read(mine, myPaths);
    // 前後を比べるだけでは、初めから混ざっているものを見つけられない。
    const idsIn = (value: unknown): string[] =>
      JSON.stringify(value).match(
        /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g,
      ) ?? [];
    expect(idsIn(theirBefore)).toEqual(
      expect.arrayContaining([
        secret.member,
        secret.category,
        secret.eventCategory,
        ...[secret.event, secret.todo, secret.done].map(({ id }) => id),
        ...[secret.expense, secret.cost].map(({ id }) => id),
      ]),
    );
    for (const [index, path] of myPaths.entries()) {
      const theirIds = idsIn(theirBefore[index]);
      const mixed = idsIn(myBefore[index]).filter((id) =>
        theirIds.includes(id),
      );
      expect(mixed, path).toEqual([]);
    }
    const statusOf = async (method: string, path: string, data?: object) =>
      (await page.request.fetch(path, { method, data })).status();

    // 相手のグループを指定する。
    for (const path of [...lists, ...items]) {
      expect(await statusOf("get", theirs.root + path), path).toBe(404);
    }
    for (const [method, path, data] of writes) {
      expect(await statusOf(method, theirs.root + path, data), path).toBe(404);
    }
    // 自分のグループの中から、相手のものを指定する。
    const owned = { bearerId: own.member, categoryId: own.category };
    for (const path of items) {
      expect(await statusOf("get", mine.root + path), path).toBe(404);
    }
    for (const [method, path, data] of writes) {
      const [, , id] = path.split("/");
      if (!id || id === "me" || id === "order") continue;
      // ほかの項目は自分のものにして、指定した記録だけを相手のものにする。
      const replaced = data && {
        ...data,
        ...("split" in data && {
          categoryId: own.category,
          split: { method: "half" },
        }),
        ...("eventId" in data && { eventId: own.event.id }),
        ...("version" in data && { version: 1 }),
      };
      expect(await statusOf(method, mine.root + path, replaced), path).toBe(
        404,
      );
    }
    const theirOrder = {
      kind: "expense",
      categoryIds: categories.map(({ id }: { id: string }) => id),
    };
    expect(
      await statusOf("put", `${mine.root}/categories/order`, theirOrder),
    ).toBe(409);
    // 相手の記録と同じidで作る。
    for (const [path, data] of [
      ["/events", newEvent({ id: secret.event.id })],
      ["/todos", newTodo({ id: secret.todo.id })],
      ["/transactions", { ...newExpense(owned), id: secret.expense.id }],
      ["/fixed-costs", { ...newFixedCost(owned), id: secret.cost.id }],
    ] as const) {
      expect(await statusOf("post", mine.root + path, data), path).toBe(409);
    }
    // 新しい記録にも、前からある記録にも、相手のものを付けられない。
    const { startMonth: effectiveMonth, ...myCost } = newFixedCost(owned);
    const theirSplit = { method: "single", memberId: secret.member };
    for (const [path, created, saved, theirThings] of [
      [
        "/events",
        newEvent({}),
        own.event,
        { memberId: secret.member, categoryId: secret.eventCategory },
      ],
      [
        "/todos",
        newTodo({}),
        own.todo,
        { memberId: secret.member, eventId: secret.event.id },
      ],
      [
        "/transactions",
        newExpense(owned),
        own.expense,
        { split: theirSplit, categoryId: secret.category },
      ],
      [
        "/fixed-costs",
        newFixedCost(owned),
        { ...myCost, id: own.cost.id, effectiveMonth, version: 1 },
        { split: theirSplit, categoryId: secret.category },
      ],
    ] as const) {
      for (const [key, id] of Object.entries(theirThings)) {
        const answers = [
          await statusOf("post", mine.root + path, { ...created, [key]: id }),
          await statusOf("put", `${mine.root}${path}/${saved.id}`, {
            ...saved,
            [key]: id,
          }),
        ];
        expect(answers, `${path} ${key}`).toEqual([400, 400]);
      }
    }
    for (const path of ["events", "todos", "transactions", "fixed-costs"]) {
      const key = { events: "event", todos: "todo", transactions: "expense" }[
        path
      ] as "event" | undefined;
      const { id } = key ? secret[key] : secret.cost;
      await page.goto(`/${path}/${id}/edit`);
      await expect(page.getByRole("alert")).toContainText("削除されています");
    }

    expect(await read(theirs, [...lists, ...items])).toEqual(theirBefore);
    expect(await read(mine, myPaths)).toEqual(myBefore);
    // 同じ指定でも、グループの本人なら書ける。断られたのは、内容の誤りのためではない。
    for (const [method, path, data] of writes) {
      await theirs.send(method, path, data);
    }
    // 本人が書いても、ほかのグループは変わらない。
    expect(await read(mine, myPaths)).toEqual(myBefore);
  });
});

/** 端末に負担をかけすぎないように、5つずつ同時に行う。 */
async function fiveAtATime<T>(items: T[], run: (item: T) => Promise<void>) {
  const rest = [...items];
  const next = async (): Promise<void> => {
    const item = rest.shift();
    if (item === undefined) return;
    await run(item);
    await next();
  };
  await Promise.all(Array.from({ length: 5 }, next));
}

const FAILED = /サーバーにつながりません|読み込めませんでした/;
const RETRY = "もう一度試す";
const messages = (page: Page) =>
  page.getByRole("alert").or(page.getByRole("status"));

/** 同じ人として開く。時計を進めても、ほかの画面の時計は進まない。 */
async function openAsSame(from: Page) {
  const context = from.context();
  const other = await context.browser()?.newContext({
    storageState: await context.storageState(),
    viewport: from.viewportSize(),
  });
  if (!other) throw new Error("ブラウザがありません");
  const page = await other.newPage();
  await setClock(page);
  return page;
}

/** 途中で通信を切れる画面を、同じ人として開く。画面そのものは読み込める。 */
async function openCuttable(from: Page) {
  const page = await openAsSame(from);
  let connected = true;
  await page.route("**/api/**", (route) =>
    connected ? route.continue() : route.abort(),
  );
  return {
    page,
    setConnected: (value: boolean) => {
      connected = value;
    },
  };
}
type Cuttable = Awaited<ReturnType<typeof openCuttable>>;

/** ほかのアプリから戻る。 */
const returnToApp = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));

/** 画面を読み込み直さずに移る。 */
const moveTo = (page: Page, path: string) =>
  page.evaluate((url) => {
    window.history.pushState({}, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);

/** つながらないことが出てから、つなぎ直して続ける。 */
async function expectRecovery(
  { page, setConnected }: Cuttable,
  path: string,
  content: string | RegExp,
) {
  await skipRetryWaits(page, messages(page).filter({ hasText: FAILED }), path);
  setConnected(true);
  await button(page, RETRY).click();
  await expect(button(page, RETRY), path).toHaveCount(0);
  await expect(messages(page).filter({ hasText: FAILED }), path).toHaveCount(0);
  await expect(page.getByText(content).first(), path).toBeVisible();
}

/** 二人のグループに、1件ずつ記録を入れる。 */
async function seedRecords(page: Page) {
  const { send, me, categoryId } = await apiOf(page);
  const owned = {
    bearerId: me,
    categoryId: await categoryId("expense", "食費"),
  };
  const trip = await send("post", "/categories", {
    kind: "event",
    name: "旅行",
    color: "sky",
  });
  const event = await send(
    "post",
    "/events",
    newEvent({ title: "映画", categoryId: trip.id }),
  );
  const todo = await send(
    "post",
    "/todos",
    newTodo({ title: "席を予約する", eventId: event.id }),
  );
  const expense = await send("post", "/transactions", newExpense(owned));
  const cost = await send("post", "/fixed-costs", newFixedCost(owned));
  return { trip, event, todo, expense, cost };
}
type Records = Awaited<ReturnType<typeof seedRecords>>;

/** 読み込むものがある画面と、読めたときに出るもの。 */
const loadingScreens = (records: Records): [string, string | RegExp][] => [
  ["/", "映画"],
  ["/?view=account-book", "￥104,000"],
  [`/?day=${inYear("06-22")}`, "席を予約する"],
  [`/events/${records.event.id}`, "席を予約する"],
  ["/todos", "席を予約する"],
  ["/todos?status=completed", "完了済みのTodoはありません"],
  // 円グラフの説明にも名前があるので、一覧の名前だけに合わせる。
  ["/account-book", /^食費$/],
  ["/account-book?tab=entries", "昼食"],
  ["/account-book?tab=fixed-costs", "家賃"],
  ["/settings/categories", "旅行"],
];

test.describe("issue #8の受け入れ条件", () => {
  test.describe("通信できないとき、白い画面にならず、つながらないことがわかる", () => {
    test("読み込む前に切れたとき", async ({ browser, page }) => {
      test.setTimeout(90_000);
      await openAsTwo(browser, page);
      const records = await seedRecords(page);
      const screens: [string, string | RegExp][] = [
        ...loadingScreens(records),
        [`/events/${records.event.id}/edit`, "繰り返し"],
        [`/todos/${records.todo.id}/edit`, "Todoを削除"],
        [`/transactions/${records.expense.id}/edit`, "支出を削除"],
        [`/fixed-costs/${records.cost.id}/edit`, "固定費を削除"],
        [`/settings/categories/${records.trip.id}`, "選んだ色は"],
        [`/invite/${"a".repeat(43)}`, /招待リンク/],
      ];
      await fiveAtATime(screens, async ([path, content]) => {
        const target = await openCuttable(page);
        await target.page.goto("/settings");
        await expect(button(target.page, "ログアウト")).toBeVisible();
        target.setConnected(false);
        await moveTo(target.page, path);
        await expectRecovery(target, path, content);
        await target.page.context().close();
      });
    });

    test("内容が出ている間に切れたとき", async ({ browser, page }) => {
      test.setTimeout(90_000);
      await openAsTwo(browser, page);
      const records = await seedRecords(page);
      const screens: [string, string | RegExp][] = [
        ...loadingScreens(records),
        ["/settings", "ふたりの家"],
        ["/settings/members", "ふたりの家"],
      ];
      await fiveAtATime(screens, async ([path, content]) => {
        const target = await openCuttable(page);
        await target.page.goto(path);
        await expect(target.page.getByText(content).first()).toBeVisible();
        target.setConnected(false);
        // 切れる前に始まった読み込みは成功することがあるので、知らせが出るまで戻り直す。
        await expect(async () => {
          await returnToApp(target.page);
          await target.page.clock.fastForward(4000);
          await expect(
            messages(target.page).filter({ hasText: FAILED }),
            path,
          ).toBeVisible({ timeout: 200 });
        }).toPass({ timeout: 40_000, intervals: [50] });
        // 出ていた内容は消えない。
        await expect(target.page.getByText(content).first()).toBeVisible();
        await expectRecovery(target, path, content);
        await target.page.context().close();
      });
    });

    test("保存するときに切れたとき", async ({ browser, page: first }) => {
      test.setTimeout(90_000);
      await openAsTwo(browser, first);
      const { trip, event, todo, expense, cost } = await seedRecords(first);
      const target = await openCuttable(first);
      const { page, setConnected } = target;
      /** 押すと失敗が出て、つなぎ直してもう一度押すと、終わって先へ進む。 */
      const expectRetry = async (
        press: string,
        failure: string | RegExp,
        done: () => Promise<void>,
      ) => {
        await expect(button(page, press)).toBeVisible();
        setConnected(false);
        await button(page, press).click();
        await expect(
          page.getByRole("alert").filter({ hasText: failure }),
        ).toBeVisible();
        setConnected(true);
        await button(page, press).click();
        await done();
      };
      const heading = (name: string | RegExp) =>
        page.getByRole("heading", { level: 1, name });
      const goneFrom = (path: string) => () =>
        expect(page).not.toHaveURL(new RegExp(path));
      const SAVE_FAILED = "保存できませんでした";

      for (const [path, input, value] of [
        [`/events/new?day=${inYear("06-23")}`, "予定名", "買い物"],
        [`/events/${event.id}/edit`, "予定名", "映画と食事"],
        ["/todos/new", "タイトル", "掃除"],
        [`/todos/${todo.id}/edit`, "タイトル", "席を2つ予約する"],
        [`/transactions/${expense.id}/edit`, "金額", "7000"],
        [`/fixed-costs/${cost.id}/edit`, "金額", "99000"],
        ["/settings/categories/new", "名前", "仕事"],
        [`/settings/categories/${trip.id}`, "名前", "旅"],
        ["/settings/display-name", "表示名", "たろすけ"],
        ["/settings/group-name", "グループ名", "新しい家"],
      ] as const) {
        await page.goto(path);
        await field(page, input).fill(value);
        await expectRetry(
          "保存",
          SAVE_FAILED,
          goneFrom(new URL(path, "http://a").pathname),
        );
      }
      for (const path of ["/transactions/new", "/fixed-costs/new"]) {
        await page.goto(path);
        await field(page, "金額").fill("1200");
        if (path.startsWith("/fixed")) await field(page, "名前").fill("通信費");
        const pick = path.startsWith("/fixed") ? pickCategory : chooseCategory;
        await pick(page, "食費");
        await expectRetry("保存", SAVE_FAILED, goneFrom(path));
      }
      await page.goto(`/transactions/new?kind=income`);
      await field(page, "金額").fill("260000");
      await chooseCategory(page, "給与");
      await expectRetry("保存", SAVE_FAILED, goneFrom("/transactions/new"));

      // Todoのチェックは、すぐに変わってから、保存できなければ元に戻る。
      await page.goto("/todos");
      const check = page.getByRole("checkbox", { name: /掃除/ });
      await expect(check).not.toBeChecked();
      setConnected(false);
      await check.click();
      await expect(
        page.getByRole("alert").filter({ hasText: "完了にできませんでした" }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(check).not.toBeChecked();
      setConnected(true);
      await check.click();
      await expect(check).toHaveCount(0);

      // カテゴリの表示と非表示も同じ。
      await page.goto("/settings/categories");
      await expect(button(page, "仕事を非表示にする")).toBeVisible();
      setConnected(false);
      await button(page, "仕事を非表示にする").click();
      await expect(
        page.getByRole("alert").filter({ hasText: /できませんでした/ }),
      ).toBeVisible({ timeout: 20_000 });
      setConnected(true);
      await button(page, "仕事を非表示にする").click();
      await expect(button(page, "仕事を表示する")).toBeVisible();

      for (const [path, name] of [
        [`/todos/${todo.id}/edit`, "Todoを削除"],
        [`/events/${event.id}`, "予定を削除"],
        [`/transactions/${expense.id}/edit`, "支出を削除"],
        [`/fixed-costs/${cost.id}/edit`, "固定費を削除"],
      ] as const) {
        await page.goto(path);
        await button(page, name).click();
        await expectRetry("削除する", "削除できませんでした", goneFrom(path));
      }

      await page.goto("/settings");
      await expectRetry("ログアウト", "ログアウトできませんでした", () =>
        expect(heading("LifeLog")).toBeVisible(),
      );
    });

    test("グループに入る前に切れたとき", async ({ browser, page: first }) => {
      clearGroups();
      const { page, setConnected } = await openCuttable(first);
      const expectFailure = async (text: string | RegExp) => {
        await expect(
          page.getByRole("alert").filter({ hasText: text }),
        ).toBeVisible({ timeout: 20_000 });
        setConnected(true);
      };
      setConnected(false);
      await page.goto("/");
      await expectFailure(FAILED);
      await button(page, RETRY).click();
      await logIn(page, "user1@example.com");
      await field(page, "あなたの表示名").fill("たろう");
      await field(page, "グループ名").fill("ふたりの家");
      setConnected(false);
      await button(page, "グループを作る").click();
      await expectFailure("グループを作れませんでした");
      await button(page, "グループを作る").click();
      const link = await page.getByText("/invite/").innerText();

      await page.goto("/settings/members");
      await expect(button(page, "招待リンクを作る")).toBeVisible();
      setConnected(false);
      await button(page, "招待リンクを作る").click();
      await expectFailure(/作れませんでした/);

      const partner = await openOther(browser);
      await partner.goto("/");
      await logIn(partner, "user2@example.com");
      const joining = await openCuttable(partner);
      await joining.page.goto(link);
      await field(joining.page, "あなたの表示名").fill("はなこ");
      joining.setConnected(false);
      await button(joining.page, "参加する").click();
      await expect(joining.page.getByRole("alert")).toContainText(
        "参加できませんでした",
      );
      joining.setConnected(true);
      await button(joining.page, "参加する").click();
      await expect(homeHeading(joining.page)).toBeVisible();
    });
  });

  test("一方の変更が、もう一方の画面に戻ったときに反映される", async ({
    browser,
    page,
  }) => {
    test.setTimeout(90_000);
    const partner = await openAsTwo(browser, page);
    const { trip, event, todo, expense, cost } = await seedRecords(page);
    const { send } = await apiOf(partner);
    const main = page.getByRole("main");
    const text = (value: string) => main.getByText(value, { exact: true });
    /** 開いたままの画面に、相手が変えたものが、戻ったときに出る。 */
    const expectReflected = async (
      change: () => Promise<unknown>,
      before: () => Promise<void>,
      after: () => Promise<void>,
    ) => {
      await before();
      await page.waitForLoadState("networkidle");
      await change();
      await before();
      await returnToApp(page);
      await after();
    };
    const day = cell(page, inYear("06-22"));
    const described = (value: string | RegExp) => () =>
      expect(day).toHaveAccessibleDescription(value);

    // 予定とTodo。
    await page.goto(`/?month=${inYear("06")}`);
    await expectReflected(
      () =>
        send("put", `/events/${event.id}`, { ...event, title: "映画と食事" }),
      described("映画、席を予約する"),
      described("映画と食事、席を予約する"),
    );
    await expectReflected(
      () => send("post", "/events", newEvent({ title: "朝会" })),
      described("映画と食事、席を予約する"),
      described(/朝会/),
    );
    await page.goto("/todos");
    await expectReflected(
      () => send("post", "/todos", newTodo({ title: "掃除" })),
      () => expect(main.getByRole("listitem")).toHaveCount(1),
      () => expect(main.getByRole("listitem")).toHaveCount(2),
    );
    await expectReflected(
      () => send("put", `/todos/${todo.id}/completion`, { completed: true }),
      () => expect(text("席を予約する")).toHaveCount(1),
      () => expect(text("席を予約する")).toHaveCount(0),
    );
    await page.goto("/todos?status=completed");
    await expectReflected(
      () => send("delete", `/todos/${todo.id}`),
      () => expect(text("席を予約する")).toHaveCount(1),
      () => expect(text("席を予約する")).toHaveCount(0),
    );
    await page.goto(`/events/${event.id}`);
    await expectReflected(
      () => send("delete", `/events/${event.id}`),
      () => expect(text("映画と食事")).toBeVisible(),
      () => expect(page.getByText("この予定は削除されています")).toBeVisible(),
    );

    // 支出、固定費、カテゴリ。
    const total = (amount: string) => () =>
      expect(summary(page)).toContainText(`支出￥${amount}収入`);
    await page.goto(`/account-book?month=${inYear("06")}`);
    await expectReflected(
      () =>
        send("put", `/transactions/${expense.id}`, {
          ...expense,
          amount: 7000,
        }),
      total("104,000"),
      total("105,000"),
    );
    await expectReflected(
      () => send("delete", `/fixed-costs/${cost.id}`),
      total("105,000"),
      total("7,000"),
    );
    const food = `/categories/${expense.categoryId}`;
    await expectReflected(
      () => send("put", food, { name: "食料品", color: "green" }),
      () => expect(text("食費")).toBeVisible(),
      () => expect(text("食料品")).toBeVisible(),
    );
    await page.goto("/settings/categories");
    const color = () =>
      page
        .getByRole("link", { name: "旅行", exact: true })
        .locator("span")
        .first()
        .evaluate((dot) => getComputedStyle(dot).backgroundColor);
    const isColor = (value: string) => async () => {
      await expect.poll(color).toBe(value);
    };
    await expectReflected(
      () =>
        send("put", `/categories/${trip.id}`, { name: "旅行", color: "red" }),
      isColor("rgb(2, 132, 199)"),
      isColor("rgb(220, 38, 38)"),
    );
    await expectReflected(
      () => send("put", `/categories/${trip.id}/visibility`, { hidden: true }),
      () => expect(button(page, "旅行を非表示にする")).toBeVisible(),
      () => expect(button(page, "旅行を表示する")).toBeVisible(),
    );

    // 名前。
    await page.goto("/");
    const partnerName = (name: string) => () =>
      expect(choice(page, "表示するメンバー", name)).toBeAttached();
    await expectReflected(
      () => send("patch", "/members/me", { displayName: "はなちゃん" }),
      partnerName("はなこ"),
      partnerName("はなちゃん"),
    );
    await page.goto("/settings/members");
    await expectReflected(
      () => send("patch", "", { name: "新しい家" }),
      () => expect(text("ふたりの家")).toBeVisible(),
      () => expect(text("新しい家")).toBeVisible(),
    );
  });

  for (const size of [PHONE, PC]) {
    // 条件の文は1つだが、どちらの幅で崩れたかがわかるように分ける。
    test(`375pxと1280pxのどちらでも、文字やボタンが重なったり、はみ出したりしない（${size.width}px）`, async ({
      browser,
      page,
    }) => {
      test.setTimeout(90_000);
      const names = ["あ".repeat(20), "W".repeat(20)] as const;
      await openAsTwo(browser, page, names);
      const { event, todo, expense, cost, trip } = await seedRecords(page);
      const { send, me, other, categoryId } = await apiOf(page);
      const long = "長い名前の予定やTodoや固定費".repeat(6);
      const category = await send("post", "/categories", {
        kind: "expense",
        name: "カテゴリの長い名前".repeat(2),
        color: "orange",
      });
      for (let index = 0; index < 6; index += 1) {
        const memberId = index % 2 ? me : (other ?? null);
        await send("post", "/events", newEvent({ title: long, memberId }));
        await send("post", "/todos", newTodo({ title: long, memberId }));
        await send("post", "/transactions", {
          ...newExpense({ bearerId: me, categoryId: category.id }),
          amount: 99_999_999,
          note: long,
        });
      }
      await send("post", "/fixed-costs", {
        ...newFixedCost({
          bearerId: me,
          categoryId: await categoryId("expense", "住居"),
        }),
        name: long,
        amount: 99_999_999,
      });
      const paths = [
        "/",
        "/?view=account-book",
        `/?day=${inYear("06-22")}`,
        "/events/new",
        `/events/${event.id}`,
        `/events/${event.id}/edit`,
        "/todos",
        "/todos/new",
        `/todos/${todo.id}/edit`,
        "/account-book",
        "/account-book?tab=entries",
        `/account-book?tab=entries&category=${category.id}`,
        "/account-book?tab=fixed-costs",
        "/transactions/new",
        "/transactions/new?kind=income",
        `/transactions/${expense.id}/edit`,
        "/fixed-costs/new",
        `/fixed-costs/${cost.id}/edit`,
        "/settings",
        "/settings/display-name",
        "/settings/members",
        "/settings/group-name",
        "/settings/categories?kind=expense",
        "/settings/categories/new",
        `/settings/categories/${trip.id}`,
      ];
      await fiveAtATime(paths, async (path) => {
        const tab = await page.context().newPage();
        await tab.setViewportSize(size);
        await tab.goto(path);
        await expect(tab.locator("h1").first()).toBeVisible();
        await tab.waitForLoadState("networkidle");
        await expect(tab.getByText("読み込み中…")).toHaveCount(0);
        // 崩れた画面がほかにもあれば、一度にわかるようにする。
        expect.soft(await collisions(tab), path).toEqual([]);
        await tab.close();
      });
    });
  }

  test("幅1280pxの画面で、カレンダーが画面全体に表示され、日付を押すまで「1日の詳細」は出ない", async ({
    browser,
    page,
  }) => {
    await openAsTwo(browser, page);
    await seedRecords(page);
    await page.setViewportSize(PC);
    await page.goto(`/?month=${inYear("06")}`);
    await expect(cell(page, inYear("06-22"))).toContainText("映画");

    const menu = await page
      .getByRole("navigation", { name: "メニュー" })
      .boundingBox();
    const { table, cells } = await layout(page);
    expect(cells).toHaveLength(42);
    // 左のメニューの右から画面の端まで、下まで使う。
    expect(Math.round(table[0].left)).toBe(
      Math.round((menu?.x ?? 0) + (menu?.width ?? 0)),
    );
    expect(Math.round(table[0].right)).toBe(PC.width);
    expect(Math.round(cells.at(-1).bottom)).toBe(PC.height);

    const sheet = page.getByRole("dialog");
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText("昼食")).toHaveCount(0);
    await cell(page, inYear("06-22")).click();
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText("昼食")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });
});

/** 画面の外に出た文字や操作と、互いに重なった文字や操作。 */
function collisions(page: Page) {
  return page.evaluate(() => {
    const found: string[] = [];
    const root = document.querySelector("[role=dialog]") ?? document.body;
    if (document.documentElement.scrollWidth > innerWidth) {
      found.push(
        `横にスクロールできる: ${document.documentElement.scrollWidth}`,
      );
    }
    type Item = {
      name: string;
      layer: Element | null;
      box: DOMRect;
      owner: Element;
    };
    const items: Item[] = [];
    const isShown = (element: Element) =>
      element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      }) && !element.closest(".sr-only");
    const add = (name: string, owner: Element, rect: DOMRect) => {
      // 省略したり、中でスクロールしたりする部分は、見えている所だけにする。
      let { left, right, top, bottom } = rect;
      for (let box: Element | null = owner; box; box = box.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(box);
        const area = box.getBoundingClientRect();
        if (overflowX !== "visible") {
          left = Math.max(left, area.left);
          right = Math.min(right, area.right);
        }
        if (overflowY !== "visible") {
          top = Math.max(top, area.top);
          bottom = Math.min(bottom, area.bottom);
        }
      }
      if (right - left < 1 || bottom - top < 1) return;
      items.push({
        name,
        owner,
        layer: owner.closest("nav, [role=dialog], main"),
        box: new DOMRect(left, top, right - left, bottom - top),
      });
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const owner = node.parentElement;
      const name = node.textContent?.trim();
      if (!owner || !name || owner.closest("option") || !isShown(owner))
        continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      // 文字の枠の高さは書体によって違うので、文字の大きさにそろえる。
      const height = Number.parseFloat(getComputedStyle(owner).fontSize);
      for (const { left, top, width, height: full } of range.getClientRects()) {
        const middle = top + (full - height) / 2;
        add(name.slice(0, 12), owner, new DOMRect(left, middle, width, height));
      }
    }
    for (const input of root.querySelectorAll(
      "input:not([type=radio], [type=checkbox]), select, textarea",
    )) {
      if (!isShown(input)) continue;
      // 金額の「￥」は、欄の左の余白に重ねて置いている。
      const { left, top, width, height } = input.getBoundingClientRect();
      const padding = Number.parseFloat(getComputedStyle(input).paddingLeft);
      add(
        `欄: ${input.id || input.ariaLabel}`,
        input,
        new DOMRect(left + padding, top, width - padding, height),
      );
    }
    for (const { name, box } of items) {
      if (box.left < -0.5 || box.right > innerWidth + 0.5) {
        found.push(`はみ出し: ${name}`);
      }
    }
    items.forEach((a, index) => {
      for (const b of items.slice(index + 1)) {
        // メニューは、スクロールする中身の上に重なる。
        if (a.layer !== b.layer || a.owner === b.owner) continue;
        const x =
          Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const y =
          Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        // 文字の枠には、字の周りの余白も入る。金額の「￥」の枠は、ちょうど2px重なる。
        // WebKitでは端数が出て2pxをわずかに超えるので、その分のゆとりを持たせる。
        if (x > 2.1 && y > 2.1) found.push(`重なり: ${a.name} と ${b.name}`);
      }
    });
    return [...new Set(found)];
  });
}
