import { expect, type Page } from "@playwright/test";

type Draft = {
  kind?: "expense" | "income";
  date: string;
  amount: number;
  note?: string;
  /** 省略すると、支出は食費、収入は給与。 */
  category?: string;
};

// 自分の支出か収入を、最初からあるカテゴリで作る。作ったものを消す関数を返す。
export async function createTransactions(page: Page, drafts: Draft[]) {
  const { group } = await (await page.request.get("/api/me")).json();
  const categoryIds: Record<string, string> = {};
  for (const kind of ["expense", "income"]) {
    const response = await page.request.get(
      `/api/groups/${group.id}/categories?kind=${kind}`,
    );
    const { categories } = await response.json();
    for (const { id, name } of categories) categoryIds[`${kind} ${name}`] = id;
  }
  const path = `/api/groups/${group.id}/transactions`;
  const ids: string[] = [];
  for (const draft of drafts) {
    const { kind = "expense", date, amount, note = null } = draft;
    const { category = kind === "expense" ? "食費" : "給与" } = draft;
    const memberId = group.myMemberId;
    const response = await page.request.post(path, {
      data: {
        id: crypto.randomUUID(),
        kind,
        date,
        amount,
        note,
        categoryId: categoryIds[`${kind} ${category}`],
        ...(kind === "expense"
          ? { split: { method: "single", memberId } }
          : { memberId }),
      },
    });
    expect(response.status()).toBe(201);
    ids.push((await response.json()).id);
  }
  return async () => {
    for (const id of ids) await page.request.delete(`${path}/${id}`);
  };
}
