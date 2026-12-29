import {
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { Loading } from "../components/loading";
import { Home } from "./home";
import { NotFound, RouteError } from "./route-fallbacks";

const rootRoute = createRootRoute();
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Home,
});

export function createAppRouter() {
  return createRouter({
    routeTree: rootRoute.addChildren([homeRoute]),
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
    defaultPendingComponent: Loading,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
