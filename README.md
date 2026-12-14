# abcvisualizer.blueflameapps.com

Browser tool that grants ABC Visualizer the permissions Android keeps behind USB debugging
(`DUMP`, plus optional `RECORD_AUDIO` / `POST_NOTIFICATIONS`), using
[Tango](https://github.com/yume-chan/ya-webadb) (WebUSB ADB). Static site, no backend.

Chrome or Edge on a computer only (WebUSB).

## Develop

    npm ci
    npm run dev        # vite dev server (localhost counts as a secure context for WebUSB)
    npm run build      # typecheck, build, CSP sanity check, write dist/build-hash.json

## Deploy (Cloudflare Pages)

- Create a Pages project from this repo. Build command `npm run build`, output directory `dist`.
- Custom domain: `abcvisualizer.blueflameapps.com`.
- `public/_headers` carries the CSP and other headers; do not add Functions (they bypass `_headers`).
- Turn on: production branch = `main` only, preview deployments off or access-protected.

## Security

See [SECURITY.md](SECURITY.md). The only commands this site can run are in `src/commands.ts`.

## Roadmap

- Shizuku on-phone walkthrough (the page has a placeholder).
- App side: "Grant with Shizuku" button in ABC Visualizer.
