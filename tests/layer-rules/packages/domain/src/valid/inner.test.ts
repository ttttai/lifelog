import { expect, test } from "vitest";
import { inner } from "./inner";

test("読める", () => expect(inner).toBe(1));
