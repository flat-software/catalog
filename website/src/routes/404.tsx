import {createFileRoute} from "@tanstack/react-router";
import {NotFoundView} from "../components/NotFoundView";

export const Route = createFileRoute("/404")({
  head: () => ({
    meta: [
      {title: "Page Not Found | Flatport"},
      {name: "robots", content: "noindex"},
    ],
  }),
  component: () => <NotFoundView />,
});
