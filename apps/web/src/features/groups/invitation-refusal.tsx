import { Link } from "@tanstack/react-router";
import { Screen } from "../../components/screen";
import { ApiError } from "../../lib/api-client";
import { GROUP_FULL_MESSAGE } from "./group-full-message";

const messages = {
  invitation_used:
    "この招待リンクは使用済みです。新しいリンクを作ってもらってください",
  invitation_expired:
    "この招待リンクは期限が切れています。新しいリンクを作ってもらってください",
  invitation_revoked:
    "この招待リンクは無効になりました。新しいリンクを使ってください",
  invitation_not_found:
    "招待リンクが正しくありません。リンクをもう一度確かめてください",
  already_in_group: "すでにグループに入っているため、参加できません",
  group_full: GROUP_FULL_MESSAGE,
};

export type Refusal = keyof typeof messages;

export const refusalOf = (error: unknown) =>
  error instanceof ApiError && error.code && Object.hasOwn(messages, error.code)
    ? (error.code as Refusal)
    : undefined;

// 参加の後に出たときも、理由が読み上げられるように見出しに移る。
const focusOnMount = (heading: HTMLHeadingElement | null) => heading?.focus();

export function InvitationRefusal({
  refusal,
  hasGroup,
}: {
  refusal: Refusal;
  hasGroup: boolean;
}) {
  return (
    <Screen className="items-center justify-center gap-4 text-center">
      <h1
        ref={focusOnMount}
        tabIndex={-1}
        className="text-lg font-bold text-balance [word-break:auto-phrase]"
      >
        {messages[refusal]}
      </h1>
      <Link to="/" replace className="text-link underline">
        {hasGroup || refusal === "already_in_group"
          ? "カレンダーへ"
          : "はじめの設定へ"}
      </Link>
    </Screen>
  );
}
