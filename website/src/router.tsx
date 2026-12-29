import {createRouter as createTanStackRouter, type ErrorComponentProps} from "@tanstack/react-router";
import {useEffect} from "react";
import {
  installChunkErrorRecovery,
  isChunkLoadError,
  tryChunkReload,
} from "./lib/chunkRecovery";
import {routeTree} from "./routeTree.gen";

function DefaultErrorView({error, reset}: ErrorComponentProps) {
  const chunkError = isChunkLoadError(error);

  useEffect(() => {
    if (chunkError) {
      tryChunkReload();
    }
  }, [chunkError]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-24 text-center">
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
        {chunkError ? "Flatport was just updated" : "Something went wrong"}
      </h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        {chunkError
          ? "A new version of the site was published while this page was open. Reload to load the latest version."
          : "This page ran into an unexpected error. Try reloading to continue."}
      </p>
      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Reload page
        </button>
        {!chunkError ? (
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-stone-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function getRouter() {
  installChunkErrorRecovery();
  return createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultErrorComponent: DefaultErrorView,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
