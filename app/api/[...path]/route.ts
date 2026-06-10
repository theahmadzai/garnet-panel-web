// Server-side proxy to panel-api: keeps the browser on one origin so the
// session cookie just works, and the API stays unreachable except through
// this app. API_URL is a runtime env var (in-cluster service DNS).
import type { NextRequest } from "next/server";

const API = process.env.API_URL ?? "http://127.0.0.1:8080";

async function proxy(req: NextRequest,
                     ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const search = new URL(req.url).search;
  const res = await fetch(`${API}/api/${path.join("/")}${search}`, {
    method: req.method,
    headers: {
      "content-type": req.headers.get("content-type") ?? "application/json",
      cookie: req.headers.get("cookie") ?? "",
    },
    body: req.method === "GET" || req.method === "HEAD"
      ? undefined
      : await req.text(),
    redirect: "manual",
  });
  const headers = new Headers();
  headers.set("content-type",
    res.headers.get("content-type") ?? "application/json");
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) headers.set("set-cookie", setCookie);
  return new Response(await res.arrayBuffer(),
    { status: res.status, headers });
}

export { proxy as GET, proxy as POST, proxy as DELETE };
