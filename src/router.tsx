import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { EsperaPagina } from "./components/EsperaPagina";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: EsperaPagina,
    defaultPendingMs: 200,
    defaultPendingMinMs: 200,
  });

  return router;
};
