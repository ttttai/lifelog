/** 本文が、LINEから届いたそのままのものか。LINEの設定がなければ、いつもfalse。 */
export type VerifyLineSignature = (
  body: ArrayBuffer,
  signature: string,
) => Promise<boolean>;
