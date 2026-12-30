const LOCAL_HOSTNAMES = ["localhost", "127.0.0.1"];

export const isLocal = (url: URL) => LOCAL_HOSTNAMES.includes(url.hostname);

/** 証明を送ってよいURLかを確かめ、パスを除いて返す。 */
export function parseLifelogUrl(input: string | undefined): URL {
  const url = URL.parse(input?.trim() ?? "");
  const isSafe =
    url?.protocol === "https:" || (url?.protocol === "http:" && isLocal(url));
  if (!url || !isSafe || url.username !== "" || url.password !== "") {
    throw new Error(
      "LifeLogのURLを、https://から始まる形で指定してください（開発用のlocalhostだけはhttpも使えます）",
    );
  }
  return new URL(url.origin);
}
