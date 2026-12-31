import type { EventsResponse } from "@lifelog/contract";
import { act, screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { json, sampleEvent, stubApi } from "../../test-api";
import { renderWithSession } from "../../test-render";
import { monthsKey } from "./event-queries";
import { eventSearchQuery } from "./event-search";
import { useCreateEvent, useUpdateEvent } from "./use-event-mutations";

const PATH = "/api/groups/g1/events";
const { id: _, category: __, version: ___, ...draft } = sampleEvent();

function Probe() {
  const create = useCreateEvent("g1");
  const update = useUpdateEvent("g1", "old", () => {});
  return (
    <>
      <button
        type="button"
        onClick={() => create.mutate({ ...draft, id: "new" })}
      >
        追加
      </button>
      <button
        type="button"
        onClick={() => update.mutate({ ...draft, version: 1 })}
      >
        編集
      </button>
    </>
  );
}

test("保存した予定を、月の一覧には足し、検索の結果では前からあるものだけを直す", async () => {
  stubApi({
    [`POST ${PATH}`]: () => json(sampleEvent({ id: "new", title: "会議" })),
    [`PUT ${PATH}/old`]: () => json(sampleEvent({ id: "old", title: "歯科" })),
  });
  const { current, user } = renderWithSession(<Probe />);
  const month = [...monthsKey("g1"), "2027-01-01", "2027-01-31"];
  const { queryKey: search } = eventSearchQuery("g1", { text: "歯" });
  const events = [sampleEvent({ id: "old", title: "歯医者" })];
  act(() => {
    current.client?.setQueryData(month, { events });
    current.client?.setQueryData(search, { events });
  });
  const titles = (key: readonly unknown[]) =>
    current.client
      ?.getQueryData<EventsResponse>(key)
      ?.events.map(({ title }) => title);

  await user.click(screen.getByRole("button", { name: "追加" }));
  await waitFor(() => expect(titles(month)).toEqual(["歯医者", "会議"]));
  expect(titles(search)).toEqual(["歯医者"]);

  await user.click(screen.getByRole("button", { name: "編集" }));
  await waitFor(() => expect(titles(month)).toEqual(["会議", "歯科"]));
  expect(titles(search)).toEqual(["歯科"]);
});
