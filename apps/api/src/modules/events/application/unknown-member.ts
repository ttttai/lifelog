import { eventProblemMessage } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";

export const unknownMember = () =>
  new AppError("validation_failed", [
    {
      path: "memberId",
      message: eventProblemMessage("memberId", "not_member"),
    },
  ]);
