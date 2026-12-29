import { Hono } from "hono";
import { code } from "../application/valid";

export const app = () => new Hono().get("/", (c) => c.text(code));
