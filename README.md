# garnet-panel-web

Next.js UI for the garnet panel. Talks only to `garnet-panel-api` through
the server-side proxy in `app/api/[...path]/route.ts` (set `API_URL`), so
the browser stays on one origin and session cookies just work.

Deployed from `ghcr.io` by the GitHub Actions workflow; manifests live in
the `garnet-network` repo under `platform/`.

## Dev

```bash
npm install
API_URL=http://127.0.0.1:8080 npm run dev   # with garnet-panel-api running
```
