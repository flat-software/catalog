import {Context, Hono} from "hono";
import {Constants} from "./db/constants.ts";
import {DbRequest, filterDb} from "./db/filter.ts";

//
// Registry request.
//

function handleRegistryRequest(c: Context) {
  const queries = c.req.queries();
  const request = Object.keys(queries).reduce((result, key) => {
    if (key === "repository") {
      return {
        ...result,
        repository: queries[key],
      };
    }

    if (key === "tag") {
      return {
        ...result,
        tag: queries[key],
      };
    }

    if (key === "os") {
      return {
        ...result,
        os: queries[key],
      };
    }

    if (key === "architecture") {
      return {
        ...result,
        architecture: queries[key],
      };
    }

    if (!key.startsWith(Constants.labelPrefix)) {
      return result;
    }

    const labelName = key.slice(Constants.labelPrefix.length);
    if (labelName.endsWith(Constants.existsSuffix)) {
      return {
        ...result,
        hasLabel: [
          ...(result.hasLabel || []),
          labelName.slice(0, -Constants.existsSuffix.length),
        ],
      };
    }

    const labelValues = queries[key];
    if (labelValues) {
      return {
        ...result,
        label: {
          ...(result.label || {}),
          [labelName]: labelValues,
        },
      };
    }

    return result;
  }, {} as DbRequest);

  const index = filterDb(request);
  return c.json(index);
}

//
// Routing.
//

const indexRoutes = new Hono();

indexRoutes.get("/static", handleRegistryRequest);
indexRoutes.get("/dynamic", handleRegistryRequest);

const app = new Hono();

app.route("/index", indexRoutes);
app.get("/", c => c.text("Welcome to the FlatSoftware repository!"));

export default app;
