// D1をSQLで書き出すAPIを呼ぶ。
// エラーの文はCloudflareの管理画面に残るので、元のエラーや応答の中身を入れない。
// トークンや、だれでも開けるファイルのURLが入ることがあるため。

export type ExportApi = {
  accountId: string;
  databaseId: string;
  token: string;
  fetch: typeof fetch;
};

type ExportResult = {
  at_bookmark?: string;
  status?: string;
  signed_url?: string;
  result?: { signed_url?: string };
};

/** 書き出しを始め、続きを調べるためのブックマークを返す。 */
export async function startExport(api: ExportApi): Promise<string> {
  const { status, result } = await callExport(api, {});
  if (!result?.at_bookmark) {
    throw new Error(`書き出しを始められませんでした（HTTP ${status}）`);
  }
  return result.at_bookmark;
}

/** 書き出したファイルのURLを返す。終わっていなければ、呼び出し元がやり直せるように例外を投げる。 */
export async function findExport(
  api: ExportApi,
  bookmark: string,
): Promise<{ url: string }> {
  const { status, result } = await callExport(api, {
    current_bookmark: bookmark,
  });
  // Cloudflareの資料の例ではresultの直下、Wranglerの実装ではその中のresultにある。
  const url = result?.result?.signed_url ?? result?.signed_url;
  if (url) {
    return { url };
  }
  if (result?.status === "error") {
    throw new Error("書き出しに失敗しました");
  }
  throw new Error(`書き出しが終わっていません（HTTP ${status}）`);
}

async function callExport(
  api: ExportApi,
  body: { current_bookmark?: string },
): Promise<{ status: number; result: ExportResult | undefined }> {
  const { fetch } = api;
  let response: Response;
  try {
    response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${api.accountId}/d1/database/${api.databaseId}/export`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${api.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ output_format: "polling", ...body }),
      },
    );
  } catch {
    throw new Error("CloudflareのAPIにつながりませんでした");
  }
  try {
    const json = (await response.json()) as { result?: ExportResult };
    return { status: response.status, result: json.result };
  } catch {
    return { status: response.status, result: undefined };
  }
}
