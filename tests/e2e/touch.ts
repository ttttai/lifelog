import type { CDPSession } from "@playwright/test";

// fingersは指ごとの動き始め。すべての指を同じだけ動かして離す。
export const fingerDrag =
  (devtools: CDPSession) =>
  async (
    fingers: { x: number; y: number }[],
    move: { x: number; y: number },
    end: "touchEnd" | "touchCancel" = "touchEnd",
  ) => {
    const points = (step: number) =>
      fingers.map(({ x, y }, id) => ({
        id,
        x: x + (move.x * step) / 5,
        y: y + (move.y * step) / 5,
      }));
    await devtools.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points(0),
    });
    for (let step = 1; step <= 5; step++) {
      await devtools.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: points(step),
      });
    }
    await devtools.send("Input.dispatchTouchEvent", {
      type: end,
      touchPoints: [],
    });
  };
