import { AppError } from "./app-error";

// 応答が届かなかった保存は、画面がもう一度送る。サーバーでは済んでいることがあるので、
// 記録を重複させず、ほかの人の変更も上書きしないように、ここで答えを決める。
// 直して送り直した保存より後に、直す前の保存が届くと見分けられないが、まれなので受け入れる。

/** 送られた項目が、どれも保存済みのものと同じか。値が文字や数だけの項目に使う。 */
export const hasSameFields = <Draft extends object>(
  saved: Draft,
  draft: Draft,
): boolean =>
  (Object.keys(draft) as (keyof Draft)[]).every(
    (key) => saved[key] === draft[key],
  );

/** 作成を何度送られても、同じidの記録を1件にする。 */
export async function createOnce<Saved extends { version: number }>(steps: {
  /** idがどのグループでも使われていなければ作る。作れなければundefined。 */
  create: () => Promise<Saved | undefined>;
  /** 同じグループの、同じidの記録。 */
  find: () => Promise<Saved | undefined>;
  isSame: (saved: Saved) => boolean;
  /** versionが1の間だけ、送られた内容にする。 */
  replace: (saved: Saved) => Promise<Saved>;
  isIdTaken: () => Promise<boolean>;
  /** idのほかに、作れなかった理由。 */
  refusal: () => Promise<AppError>;
}): Promise<{ saved: Saved; isNew: boolean }> {
  const created = await steps.create();
  if (created) return { saved: created, isNew: true };

  const current = await steps.find();
  if (!current) {
    throw (await steps.isIdTaken())
      ? new AppError("id_taken")
      : await steps.refusal();
  }
  // 選べなくなったカテゴリやメンバーが付いていても、同じ内容なら保存は済んでいる。
  if (steps.isSame(current)) return { saved: current, isNew: false };
  if (current.version !== 1) throw new AppError("version_conflict");
  return { saved: await steps.replace(current), isNew: false };
}

/**
 * versionが違って更新できなかったときの答え。1つだけ新しくて内容も同じなら、
 * 先に送られた同じ更新が済んでいるので、今の内容を返す。
 */
export function acceptRepeatedUpdate<Saved extends { version: number }>(
  current: Saved,
  sentVersion: number,
  isSame: boolean,
): Saved {
  if (isSame && current.version === sentVersion + 1) return current;
  throw new AppError("version_conflict");
}
