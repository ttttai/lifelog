import { meResponseSchema } from "@lifelog/contract";
import { focusManager, useQuery } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { requestJson } from "../lib/api-client";
import { apiError, offline, stubSession } from "../test-api";
import { renderWithSession } from "../test-render";
import { AuthGate } from "./auth-gate";

afterEach(() => {
  focusManager.setFocused(undefined);
});

function GroupData() {
  const { data } = useQuery({
    queryKey: ["group"],
    queryFn: () => requestJson("/api/group", { schema: meResponseSchema }),
  });
  return <p>中身{data?.user.email}</p>;
}

const refocus = () =>
  act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

test("使っている途中で401が返ったら、ログイン画面に戻る", async () => {
  const { session, routes } = stubSession("user1@example.com");
  routes["GET /api/group"] = () => {
    session.email = undefined;
    return apiError("unauthenticated", 401);
  };
  renderWithSession(
    <AuthGate>
      <GroupData />
    </AuthGate>,
  );

  expect(
    await screen.findByRole("button", { name: /user1@example\.com/ }),
  ).toBeVisible();
  expect(screen.queryByText("中身")).not.toBeInTheDocument();
});

test("切れた後に別の利用者でログインしても、前の人のデータは残らない", async () => {
  const { session, routes } = stubSession("user1@example.com");
  routes["GET /api/group"] = () =>
    session.email
      ? new Response(
          JSON.stringify({
            user: { id: "g", email: "前の人のデータ" },
            group: null,
          }),
        )
      : apiError("unauthenticated", 401);
  const { user, current } = renderWithSession(
    <AuthGate>
      <GroupData />
    </AuthGate>,
  );
  await screen.findByText("中身前の人のデータ");

  session.email = undefined;
  await act(async () => {
    await current.client?.invalidateQueries({ queryKey: ["group"] });
  });
  routes["GET /api/group"] = () => new Promise(() => {});
  await user.click(
    await screen.findByRole("button", { name: /user2@example\.com/ }),
  );

  expect(await screen.findByText("中身")).toBeVisible();
});

test("ログイン後の読み直しに失敗しても、表示中の画面は消さない", async () => {
  const { routes } = stubSession("user1@example.com");
  const { current } = renderWithSession(<AuthGate>中身</AuthGate>);
  await screen.findByText("中身");

  routes["GET /api/me"] = offline;
  await refocus();
  await waitFor(() =>
    expect(current.client?.getQueryState(["me"])?.status).toBe("error"),
  );

  expect(screen.getByText("中身")).toBeVisible();
});

test("ログイン画面のままウィンドウに戻っても、読み込み中にしない", async () => {
  const { fetch } = stubSession();
  renderWithSession(<AuthGate>中身</AuthGate>);
  await screen.findByRole("button", { name: /user1@example\.com/ });
  const meCalls = () =>
    fetch.mock.calls.filter(([path]) => path === "/api/me").length;
  const before = meCalls();

  await refocus();

  expect(screen.queryByText("読み込み中…")).not.toBeInTheDocument();
  expect(meCalls()).toBe(before);
});
