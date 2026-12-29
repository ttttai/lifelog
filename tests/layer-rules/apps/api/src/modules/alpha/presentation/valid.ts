import { Hono } from "hono";
import { repo } from "../application/valid";

export const routes = () => new Hono().get("/", (c) => c.json(repo.days()));
