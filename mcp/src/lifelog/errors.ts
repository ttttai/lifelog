// 文はAIに渡るので、URL、証明、記録の中身を入れない。

/** 証明がないので、ブラウザでのログインを始めた。 */
export class LoginRequired extends Error {
  override name = "LoginRequired";
}

/** 保存済みの証明を、Cloudflare AccessかAPIが断った。 */
export class LoginRefused extends Error {
  override name = "LoginRefused";
}

/** LifeLogにつながらない。 */
export class Unreachable extends Error {
  override name = "Unreachable";
}

export type FieldError = { path: string; message: string };

/** APIが、理由を付けて断った。 */
export class ApiError extends Error {
  override name = "ApiError";

  constructor(
    readonly code: string,
    readonly fields: FieldError[] = [],
  ) {
    super(code);
  }
}
