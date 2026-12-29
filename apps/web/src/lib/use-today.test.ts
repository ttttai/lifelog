import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useToday } from "./use-today";

beforeEach(() => {
  vi.useFakeTimers();
  // 日本時間の2026-12-29 12:00。
  vi.setSystemTime(new Date("2026-12-29T03:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

test.each([
  ["タブの表示", () => document.dispatchEvent(new Event("visibilitychange"))],
  ["ウィンドウの選択", () => window.dispatchEvent(new Event("focus"))],
])(
  "画面に戻ったとき、日付が変わっていれば新しい日になる: %s",
  (_, comeBack) => {
    const { result } = renderHook(useToday);

    // タイマーは進めずに、時計だけを進める。端末が眠っていた状態にあたる。
    vi.setSystemTime(new Date("2026-12-30T03:00:00Z"));
    expect(result.current).toBe("2026-12-29");
    act(() => {
      comeBack();
    });

    expect(result.current).toBe("2026-12-30");
  },
);

test("開いたまま日本時間の0時を過ぎるたびに、新しい日になる", () => {
  vi.setSystemTime(new Date("2026-12-31T14:59:00Z"));
  const { result } = renderHook(useToday);
  expect(result.current).toBe("2026-12-31");

  act(() => {
    vi.advanceTimersByTime(60_000);
  });
  expect(result.current).toBe("2027-01-01");

  act(() => {
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
  });
  expect(result.current).toBe("2027-01-02");
});

test("画面を閉じると、タイマーを残さない", () => {
  renderHook(useToday).unmount();

  expect(vi.getTimerCount()).toBe(0);
});
