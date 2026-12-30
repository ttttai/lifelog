import {
  focusManager,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { act, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { z } from "zod";
import { useLogout } from "../features/auth/use-logout";
import { useMe } from "../features/auth/use-me";
import { requestJson } from "../lib/api-client";
import { apiError, json, stubSession } from "../test-api";
import { renderWithSession } from "../test-render";
import { AuthGate } from "./auth-gate";

afterEach(() => {
  focusManager.setFocused(undefined);
});

const noteSchema = z.object({ text: z.string() });

// グループの画面の代わり。読み直さない設定にして、捨てられない限り残るようにする。
function Notes() {
  const queryClient = useQueryClient();
  const me = useMe();
  const logout = useLogout();
  const [draft, setDraft] = useState("");
  const note = useQuery({
    queryKey: ["note"],
    queryFn: () => requestJson("/api/note", { schema: noteSchema }),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const saved = useQuery({
    queryKey: ["saved"],
    queryFn: () => "なし",
    staleTime: Number.POSITIVE_INFINITY,
  });
  const save = useMutation({
    mutationFn: () =>
      requestJson("/api/note", { method: "POST", schema: noteSchema }),
    onSuccess: ({ text }) => queryClient.setQueryData(["saved"], text),
  });
  return (
    <>
      <p>利用者: {me.data?.user.email}</p>
      <p>メモ: {note.data?.text}</p>
      <p>保存: {saved.data}</p>
      <input
        aria-label="下書き"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button type="button" onClick={() => save.mutate()}>
        保存する
      </button>
      <button type="button" onClick={() => logout.mutate()}>
        ログアウト
      </button>
    </>
  );
}

function renderNotes() {
  const api = stubSession("user1@example.com");
  api.routes["GET /api/note"] = () =>
    api.session.email
      ? json({ text: `${api.session.email}のメモ` })
      : apiError("unauthenticated", 401);
  const view = renderWithSession(
    <AuthGate>
      <Notes />
    </AuthGate>,
  );
  return { ...api, ...view };
}

const refocus = () =>
  act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

function deferred() {
  let resolve: (response: Response) => void = () => {};
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("ログアウトするとログイン画面に戻り、前の人のデータが残らない", async () => {
  const { routes, user } = renderNotes();
  const load = routes["GET /api/note"];
  const lateQuery = deferred();
  const lateMutation = deferred();
  routes["GET /api/note"] = () => lateQuery.promise;
  routes["POST /api/note"] = () => lateMutation.promise;
  await user.type(await screen.findByLabelText("下書き"), "書きかけ");
  await user.click(await screen.findByRole("button", { name: "保存する" }));
  await user.click(screen.getByRole("button", { name: "ログアウト" }));
  const next = await screen.findByRole("button", {
    name: /user2@example\.com/,
  });
  // 自分でログアウトしたときは、期限が切れたとは伝えない。
  expect(screen.queryByText(/期限が切れました/)).not.toBeInTheDocument();
  expect(screen.queryByLabelText("下書き")).not.toBeInTheDocument();

  if (load) routes["GET /api/note"] = load;
  await user.click(next);
  await screen.findByRole("button", { name: "保存する" });
  // 次の人がログインした後に届いても、混ざらない。
  await act(async () => {
    lateQuery.resolve(json({ text: "user1のメモ" }));
    lateMutation.resolve(json({ text: "user1の保存" }));
  });

  expect(
    await screen.findByText("メモ: user2@example.comのメモ"),
  ).toBeVisible();
  expect(screen.getByText("保存: なし")).toBeVisible();
  expect(screen.getByLabelText("下書き")).toHaveValue("");
  expect(screen.queryByText(/user1/)).not.toBeInTheDocument();
});

test("別のタブで利用者が変わったら、前の人のデータは残らない", async () => {
  const { session, user } = renderNotes();
  await screen.findByText("メモ: user1@example.comのメモ");
  await user.type(screen.getByLabelText("下書き"), "書きかけ");

  session.email = "user2@example.com";
  await refocus();

  expect(
    await screen.findByText("メモ: user2@example.comのメモ"),
  ).toBeVisible();
  expect(screen.getByText("利用者: user2@example.com")).toBeVisible();
  expect(screen.getByLabelText("下書き")).toHaveValue("");
  expect(screen.queryByText(/user1/)).not.toBeInTheDocument();
});

test("ログインが切れた後に別のタブで別の人がログインしても、前の人のデータは残らない", async () => {
  const { session, routes, user } = renderNotes();
  await screen.findByText("メモ: user1@example.comのメモ");
  routes["POST /api/note"] = () => apiError("unauthenticated", 401);
  session.email = undefined;
  await user.click(screen.getByRole("button", { name: "保存する" }));
  await screen.findByRole("button", { name: /user2@example\.com/ });

  session.email = "user2@example.com";
  await refocus();

  expect(
    await screen.findByText("メモ: user2@example.comのメモ"),
  ).toBeVisible();
  expect(screen.queryByText(/user1/)).not.toBeInTheDocument();
});
