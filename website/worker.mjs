const IMMUTABLE_PREFIXES = ["/assets/", "/media/"];
const R2_FALLBACK_PREFIXES = ["/assets/", "/media/", "/__tsr/"];
const R2_WEBSITE_PREFIX = "website/";

const CONTENT_TYPES = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
};

function cacheControlFor(pathname) {
  if (IMMUTABLE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return "public, max-age=31536000, immutable";
  }
  return "public, max-age=60, stale-while-revalidate=300";
}

function contentTypeFor(pathname) {
  const dot = pathname.lastIndexOf(".");
  if (dot === -1) return "application/octet-stream";
  const ext = pathname.slice(dot).toLowerCase();
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

function toR2Key(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (!decoded.startsWith("/") || decoded.includes("..") || decoded.includes("\\") || decoded.includes("\0")) {
    return null;
  }
  return `${R2_WEBSITE_PREFIX}${decoded.slice(1)}`;
}

async function fetchFromR2Fallback(request, env, pathname) {
  if (!env.SITE_ASSETS) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return null;

  const key = toR2Key(pathname);
  if (!key) return null;

  const isHead = request.method === "HEAD";
  const object = isHead ? await env.SITE_ASSETS.head(key) : await env.SITE_ASSETS.get(key);
  if (!object) return null;

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", contentTypeFor(pathname));
  }
  headers.set("ETag", object.httpEtag);
  headers.set("Cache-Control", cacheControlFor(pathname));
  if (typeof object.size === "number") {
    headers.set("Content-Length", String(object.size));
  }

  const ifNoneMatch = request.headers.get("If-None-Match");
  if (ifNoneMatch && (ifNoneMatch === object.httpEtag || ifNoneMatch === `W/${object.httpEtag}`)) {
    if (!isHead && object.body) {
      await object.body.cancel().catch(() => {});
    }
    return new Response(null, {status: 304, headers});
  }

  return new Response(isHead ? null : object.body, {
    status: 200,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    const isManagedAsset = R2_FALLBACK_PREFIXES.some((prefix) => pathname.startsWith(prefix));
    const response = await env.ASSETS.fetch(request);

    if (!isManagedAsset) {
      return response;
    }

    if (response.status === 404) {
      const fallback = await fetchFromR2Fallback(request, env, pathname);
      if (fallback) {
        return fallback;
      }
    }

    const headers = new Headers(response.headers);
    if (response.status === 200) {
      headers.set("Cache-Control", cacheControlFor(pathname));
    } else if (response.status !== 304) {
      headers.set("Cache-Control", "no-store");
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
