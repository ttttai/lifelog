import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AppError } from "../application/app-error";
import { handleError } from "./error-response";

const logged = vi.fn();

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(logged);
});

afterEach(() => {
  vi.restoreAllMocks();
  logged.mockReset();
});

function respondTo(error: Error) {
  return new Hono()
    .get("/", () => {
      throw error;
    })
    .onError(handleError)
    .request("/");
}

test("AppErrorは決めた状態コードとcodeで返る", async () => {
  const res = await respondTo(new AppError("already_in_group"));

  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: { code: "already_in_group" } });
  expect(logged).not.toHaveBeenCalled();
});

test("想定外のエラーは500とinternal_errorだけを返し、原因をログに残す", async () => {
  const cause = new Error("secret detail");

  const res = await respondTo(cause);

  expect(res.status).toBe(500);
  expect(await res.text()).toBe('{"error":{"code":"internal_error"}}');
  expect(logged).toHaveBeenCalledExactlyOnceWith(cause);
});

test("400以外のHTTPExceptionはmessageを返さずinternal_errorにする", async () => {
  const cause = new HTTPException(403, { message: "secret detail" });

  const res = await respondTo(cause);

  expect(res.status).toBe(500);
  expect(await res.text()).toBe('{"error":{"code":"internal_error"}}');
  expect(logged).toHaveBeenCalledExactlyOnceWith(cause);
});
