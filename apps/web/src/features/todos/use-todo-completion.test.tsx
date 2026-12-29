import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { json, offline, sampleTodo, stubApi } from "../../test-api";
import { renderWithSession } from "../../test-render";
import { useTodoCompletion } from "./use-todo-completion";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const todo = sampleTodo({ id: "a" });

function Probe() {
  const completion = useTodoCompletion("g1");
  return (
    <button type="button" onClick={() => completion.setCompleted(todo, true)}>
      完了
    </button>
  );
}

test.each([
  [
    "保存できた",
    () => json({ ...todo, completedAt: "2027-01-14T03:00:00.000Z" }),
  ],
  ["保存できなかった", offline],
])("%s後は、しばらくすると記録を捨てる", async (_, answer) => {
  stubApi({ "PUT /api/groups/g1/todos/a/completion": answer });
  const { current } = renderWithSession(<Probe />);
  const mutations = () => current.client?.getMutationCache().getAll().length;

  await act(async () => screen.getByRole("button").click());
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(mutations()).toBe(1);

  await act(() => vi.advanceTimersByTimeAsync(10 * 60 * 1000));
  expect(mutations()).toBe(0);
});
