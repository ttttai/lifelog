import {
  createEventRequestSchema,
  dateRangeQuerySchema,
  updateEventRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import {
  validateJson,
  validateQuery,
} from "../../../shared/presentation/validate-json";
import { createEvent } from "../application/create-event";
import { deleteEvent } from "../application/delete-event";
import type { EventRepository } from "../application/event-repository";
import { getEvent } from "../application/get-event";
import { listEvents } from "../application/list-events";
import { updateEvent } from "../application/update-event";

// 認証と所属の確認は、app.tsがパスにまとめてかける。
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
