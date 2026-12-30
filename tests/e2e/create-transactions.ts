import { expect, type Page } from "@playwright/test";

type Draft = {
  kind?: "expense" | "income";
  date: string;
  amount: number;
  note?: string;
};

// 自分の支出か収入を、最初からあるカテゴリで作る。作ったものを消す関数を返す。
export async function createTransactions(page: Page, drafts: Draft[]) {
  const { group } = await (await page.request.get("/api/me")).json();
  const categoryIds: Record<string, string> = {};
  for (const [kind, name] of [
    ["expense", "食費"],
    ["income", "給与"],
  ] as const) {
    const response = await page.request.get(
      `/api/groups/${group.id}/categories?kind=${kind}`,
    );
    const { categories } = await response.json();
    categoryIds[kind] = categories.find(
      (category: { name: string }) => category.name === name,
    ).id;
  }
  const path = `/api/groups/${group.id}/transactions`;
  const ids: string[] = [];
  for (const { kind = "expense", date, amount, note = null } of drafts) {
    const memberId = group.myMemberId;
    const response = await page.request.post(path, {
      data: {
        kind,
        date,
        amount,
        note,
        memberId,
        categoryId: categoryIds[kind],
        ...(kind === "expense" && { split: { method: "single", memberId } }),
      },
    });
    expect(response.status()).toBe(201);
    ids.push((await response.json()).id);
  }
  return async () => {
    for (const id of ids) await page.request.delete(`${path}/${id}`);
  };
}
