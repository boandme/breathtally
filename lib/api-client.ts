/**
 * Calls an API route. On a Node host this is a normal request. On the static GitHub Pages build there is no server,
 * so the same route handler is loaded and run in the browser instead.
 */
type Handler = (req: Request) => Response | Promise<Response>;

const ROUTES: Record<string, () => Promise<{ GET?: unknown; POST?: unknown }>> = {
  "/api/analyze": () => import("@/app/api/analyze/route.api"),
  "/api/benchmark": () => import("@/app/api/benchmark/route.api"),
  "/api/thresholds": () => import("@/app/api/thresholds/route.api"),
};

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (process.env.NEXT_PUBLIC_STATIC !== "1") return fetch(path, init);
  const { signal, ...rest } = init;
  const url = new URL(path, window.location.origin);
  const load = ROUTES[url.pathname];
  if (!load) return Response.json({ ok: false, error: "Not found." }, { status: 404 });
  const mod = await load();
  // let the page paint its loading state before the calculation starts
  await new Promise((done) => setTimeout(done, 0));
  signal?.throwIfAborted();
  const handler = (rest.method === "POST" ? mod.POST : mod.GET) as Handler | undefined;
  if (!handler) return Response.json({ ok: false, error: "Method not allowed." }, { status: 405 });
  const res = await handler(new Request(url, rest));
  signal?.throwIfAborted();
  return res;
}

/** Prefix for files in /public when the site is served from a sub-path. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
