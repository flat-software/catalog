import {createServerFn} from "@tanstack/react-start";
import {staticFunctionMiddleware} from "@tanstack/start-static-server-functions";
import {buildCatalogIndex, findCatalogApp} from "./catalog";

export const getCatalogIndex = createServerFn({method: "GET"})
  .middleware([staticFunctionMiddleware])
  .handler(async () => {
    return buildCatalogIndex();
  });

export const getCatalogApp = createServerFn({method: "GET"})
  .middleware([staticFunctionMiddleware])
  .validator((appId: string) => appId)
  .handler(async ({data: appId}) => {
    return findCatalogApp(appId);
  });
