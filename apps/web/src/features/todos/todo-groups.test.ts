import type { Todo } from "@lifelog/contract";
import { expect, test } from "vitest";
import { sampleTodo } from "../../test-api";
import { groupOpenTodos } from "./todo-groups";

const TODAY = "2027-01-14";
const titles = (todos: Todo[]) => todos.map(({ title }) => title);
const group = (todos: Todo[]) => {
  const { overdue, upcoming, noDueDate } = groupOpenTodos(todos, TODAY);
  return [titles(overdue), titles(upcoming), titles(noDueDate)];
};

test("昨日までを期限切れ、今日からをこれから、日付のないものを締切なしに分ける", () => {
  expect(
    group([
      sampleTodo({ title: "なし" }),
      sampleTodo({ title: "明日", dueDate: "2027-01-15" }),
      sampleTodo({ title: "今日", dueDate: "2027-01-14" }),
      sampleTodo({ title: "昨日", dueDate: "2027-01-13" }),
    ]),
  ).toEqual([["昨日"], ["今日", "明日"], ["なし"]]);
});

test("それぞれ、締切の早い順、同じ日はタイトル順に並べる", () => {
  expect(
    group([
      sampleTodo({ title: "b", dueDate: "2027-01-12" }),
      sampleTodo({ title: "a", dueDate: "2027-01-12" }),
      sampleTodo({ title: "c", dueDate: "2026-12-31" }),
      sampleTodo({ title: "z" }),
      sampleTodo({ title: "y" }),
    ]),
  ).toEqual([["c", "a", "b"], [], ["y", "z"]]);
});

test("渡した配列は並べ替えない", () => {
  const todos = [sampleTodo({ title: "b" }), sampleTodo({ title: "a" })];
  groupOpenTodos(todos, TODAY);
  expect(titles(todos)).toEqual(["b", "a"]);
});
