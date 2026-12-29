import { type QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import { ApiError } from "./api-client";
import { createQueryClient } from "./query-client";

const fail = (status: number) =>
  vi.fn(async (): Promise<never> => {
    throw new ApiError("失敗", { status });
  });

function signedInClient() {
  const client = createQueryClient();
  client.setQueryData(["me"], { user: {} });
  return client;
}

const isMeStale = (client: QueryClient) =>
  client.getQueryState(["me"])?.isInvalidated;

test("読み取りで401が返ったら、自分の情報を取り直させる", async () => {
  const client = signedInClient();
  const queryFn = fail(401);

  await client.query({ queryKey: ["group"], queryFn }).catch(() => {});

  expect(isMeStale(client)).toBe(true);
  expect(queryFn).toHaveBeenCalledOnce();
});

test("更新で401が返ったら、自分の情報を取り直させる", async () => {
  const client = signedInClient();

  await client
    .getMutationCache()
    .build(client, { mutationFn: fail(401) })
    .execute(undefined)
    .catch(() => {});

  expect(isMeStale(client)).toBe(true);
});

test("自分の情報の401では、取り直しを繰り返さない", async () => {
  const client = createQueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");

  await client.query({ queryKey: ["me"], queryFn: fail(401) }).catch(() => {});

  expect(invalidate).not.toHaveBeenCalled();
});

test("401でない失敗では取り直さない", async () => {
  const client = signedInClient();

  await client
    .query({ queryKey: ["group"], queryFn: fail(500), retry: false })
    .catch(() => {});

  expect(isMeStale(client)).toBe(false);
});

test("ログインしているのに401を返し続けるものがあっても、読み直しを繰り返さない", async () => {
  const client = createQueryClient();
  const loadMe = vi.fn(async () => ({ user: {} }));
  const loadGroup = fail(401);
  const stops = [
    new QueryObserver(client, { queryKey: ["me"], queryFn: loadMe }),
    new QueryObserver(client, { queryKey: ["group"], queryFn: loadGroup }),
  ].map((observer) => observer.subscribe(() => {}));

  await vi.waitFor(() => expect(loadMe).toHaveBeenCalledTimes(2));
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(loadMe).toHaveBeenCalledTimes(2);
  expect(loadGroup).toHaveBeenCalledOnce();
  for (const stop of stops) stop();
});
