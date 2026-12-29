const IMMUTABLE_PREFIXES = ["/assets/", "/media/"];

export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    const {pathname} = new URL(request.url);
    if (!IMMUTABLE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      return response;
    }

    const headers = new Headers(response.headers);
    if (response.status === 200) {
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
    } else {
      headers.set("Cache-Control", "no-store");
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
