import {createServerFn} from "@tanstack/react-start";
import {staticFunctionMiddleware} from "@tanstack/start-static-server-functions";
import {
  buildCatalogIndex,
  buildPublishersList,
  findCatalogApp,
  findCatalogPublisher,
} from "./catalog";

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

export const getCatalogPublishers = createServerFn({method: "GET"})
  .middleware([staticFunctionMiddleware])
  .handler(async () => {
    return buildPublishersList();
  });

export const getCatalogPublisher = createServerFn({method: "GET"})
  .middleware([staticFunctionMiddleware])
  .validator((slug: string) => slug)
  .handler(async ({data: slug}) => {
    return findCatalogPublisher(slug);
  });
