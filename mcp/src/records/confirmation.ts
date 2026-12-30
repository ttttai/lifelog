/** 何も変えずに、利用者に見せる内容を返す。 */
export const needsConfirmation = (records: unknown[], warning = "") => ({
  status: "needs_confirmation" as const,
  message: `まだ何も変えていません。${warning}内容を利用者に見せ、了承をもらってから、confirmed: true を付けてもう一度呼んでください`,
  records,
});
