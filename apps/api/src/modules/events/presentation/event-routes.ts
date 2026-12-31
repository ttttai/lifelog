import {
  createEventRequestSchema,
  dateRangeQuerySchema,
  recordSearchQuerySchema,
  updateEventRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import {
  validateJson,
  validateQuery,
} from "../../../shared/presentation/validate-json";
import type { EventRepository } from "../application/event-repository";
import {
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  searchEvents,
  updateEvent,
} from "../application/events";

// 認証と所属の確認は、app.tsがパスにまとめてかける。検索のパスは、:eventIdより先に置く。
export function eventRoutes(deps: { events: EventRepository }) {
  return new Hono<GroupEnv>()
    .get("/:groupId/events", validateQuery(dateRangeQuerySchema), async (c) =>
      c.json(await listEvents(deps, c.var.access, c.req.valid("query"))),
    )
    .post(
      "/:groupId/events",
      validateJson(createEventRequestSchema),
      async (c) => {
        const input = c.req.valid("json");
        const { saved, isNew } = await createEvent(deps, c.var.access, input);
        return c.json(saved, isNew ? 201 : 200);
      },
    )
    .get(
      "/:groupId/events/search",
      validateQuery(recordSearchQuerySchema),
      async (c) =>
        c.json(await searchEvents(deps, c.var.access, c.req.valid("query"))),
    )
    .get("/:groupId/events/:eventId", async (c) =>
      c.json(await getEvent(deps, c.var.access, c.req.param("eventId"))),
    )
    .put(
      "/:groupId/events/:eventId",
      validateJson(updateEventRequestSchema),
      async (c) => {
        const eventId = c.req.param("eventId");
        const input = c.req.valid("json");
        return c.json(await updateEvent(deps, c.var.access, eventId, input));
      },
    )
    .delete("/:groupId/events/:eventId", async (c) => {
      await deleteEvent(deps, c.var.access, c.req.param("eventId"));
      return c.body(null, 204);
    });
}
