import {
  acceptInvitationRequestSchema,
  previewInvitationRequestSchema,
} from "@lifelog/contract";
import { Hono } from "hono";
import { z } from "zod";
import type { Clock } from "../../../shared/application/clock";
import type { MembershipLookup } from "../../../shared/application/group-access";
import type { GroupEnv } from "../../../shared/presentation/require-group-access";
import type { RequireUser } from "../../../shared/presentation/require-user";
import { validateJson } from "../../../shared/presentation/validate-json";
import { acceptInvitation } from "../application/accept-invitation";
import { createInvitation } from "../application/create-invitation";
import type { GroupRepository } from "../application/group-repository";
import type {
  InvitationRepository,
  InvitationTokens,
} from "../application/invitation-repository";
import { previewInvitation } from "../application/preview-invitation";

type Deps = {
  invitations: InvitationRepository;
  invitationTokens: InvitationTokens;
  clock: Clock;
};

// /api/groups の下。認証と所属の確認は、app.tsがパスにまとめてかける。
export function groupInvitationRoutes(deps: Deps) {
  return new Hono<GroupEnv>().post(
    "/:groupId/invitations",
    // 本文は使わないが、ほかのサイトのフォームから作り直せないようにJSONを求める。
    validateJson(z.object({})),
    async (c) => c.json(await createInvitation(deps, c.var.access), 201),
  );
}

// 参加する前なので、グループの下には置かない。
export function invitationRoutes(
  deps: Deps & {
    requireUser: RequireUser;
    memberships: MembershipLookup;
    groups: GroupRepository;
  },
) {
  return new Hono()
    .post(
      "/preview",
      deps.requireUser,
      validateJson(previewInvitationRequestSchema),
      async (c) => {
        const { token } = c.req.valid("json");
        const userId = c.var.user.id;
        return c.json(await previewInvitation(deps, { userId, token }));
      },
    )
    .post(
      "/accept",
      deps.requireUser,
      validateJson(acceptInvitationRequestSchema),
      async (c) => {
        const input = c.req.valid("json");
        const userId = c.var.user.id;
        return c.json(await acceptInvitation(deps, { userId, ...input }));
      },
    );
}
