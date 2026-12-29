import { expect, type Page } from "@playwright/test";

// 作ったTodoを消す関数を返す。
export async function createTodos(
  page: Page,
  drafts: { title: string; dueDate?: string; mine?: boolean }[],
) {
  const { group } = await (await page.request.get("/api/me")).json();
  const path = `/api/groups/${group.id}/todos`;
  const ids: string[] = [];
  for (const { title, dueDate = null, mine } of drafts) {
    const response = await page.request.post(path, {
      data: {
        id: crypto.randomUUID(),
        title,
        dueDate,
        memberId: mine ? group.myMemberId : null,
        eventId: null,
        note: null,
      },
    });
    expect(response.status()).toBe(201);
    ids.push((await response.json()).id);
  }
  return async () => {
    for (const id of ids) await page.request.delete(`${path}/${id}`);
  };
}
