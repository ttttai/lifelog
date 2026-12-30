import { expect, type Page } from "@playwright/test";

// 作った予定を消す関数を返す。
export async function createEvents(
  page: Page,
  drafts: {
    title: string;
    startDate: string;
    endDate?: string;
    mine?: boolean;
    startTime?: string;
    endTime?: string;
  }[],
) {
  const { group } = await (await page.request.get("/api/me")).json();
  const path = `/api/groups/${group.id}/events`;
  const ids: string[] = [];
  for (const {
    title,
    startDate,
    endDate = startDate,
    mine,
    startTime = null,
    endTime = null,
  } of drafts) {
    const response = await page.request.post(path, {
      data: {
        id: crypto.randomUUID(),
        title,
        startDate,
        endDate,
        memberId: mine ? group.myMemberId : null,
        categoryId: null,
        startTime,
        endTime,
        location: null,
        note: null,
        recurrence: "none",
        recurrenceUntil: null,
      },
    });
    expect(response.status()).toBe(201);
    ids.push((await response.json()).id);
  }
  return async () => {
    for (const id of ids) await page.request.delete(`${path}/${id}`);
  };
}
