import type { FixedCostRepository } from "./modules/account-book/application/fixed-cost-repository";
import { listAccountBook } from "./modules/account-book/application/list-account-book";
import type { TransactionRepository } from "./modules/account-book/application/transaction-repository";
import type { EventRepository } from "./modules/events/application/event-repository";
import type { GroupRepository } from "./modules/groups/application/group-repository";
import type { ReportSource } from "./modules/line/application/report-source";
import type { TodoRepository } from "./modules/todos/application/todo-repository";

/** LINEのカードに載せる記録を、それぞれの機能から集める。 */
export const createReportSource = (deps: {
  groups: GroupRepository;
  transactions: TransactionRepository;
  fixedCosts: FixedCostRepository;
  events: EventRepository;
  todos: TodoRepository;
}): ReportSource => ({
  listMembers: async (access) =>
    (await deps.groups.find(access))?.members ?? [],
  listEntries: async (access, range) =>
    (await listAccountBook(deps, access, range)).entries,
  listEvents: (access, range) => deps.events.list(access, range),
  listDueTodos: (access, range) => deps.todos.listDue(access, range),
});
