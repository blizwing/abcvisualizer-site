# Security

This site talks to a phone over WebUSB with a full ADB connection, so it is held to a strict standard.

## Design rules (please keep them true)

1. **Fixed command allowlist.** `src/commands.ts` is the only source of commands. `run()` takes a command id, never a string.
2. **No network after load.** CSP `connect-src 'none'`; no analytics, fonts, CDNs or third-party scripts.
3. **No inline script or style, no `eval`.** `script-src 'self'`. `scripts/post-build.mjs` fails the build otherwise.
4. **No framing.** `frame-ancestors 'none'` (header) plus a frame check in `src/main.ts`.
5. **No dynamic HTML.** Only `textContent`; never `innerHTML`.
6. **No backend, no Pages Functions, no secrets, no user data.**
7. **Pinned dependencies** (exact versions + lockfile); `npm audit` in CI.

## Reporting a problem

Use GitHub's private vulnerability reporting on this repository
(Security tab → Report a vulnerability). Please do not open a public issue.

## Verifying what you were served

`/build-hash.json` lists the SHA-256 of every served file. Build the repo (`npm ci && npm run build`)
and compare with `dist/build-hash.json`. A scheduled workflow does this hourly against the live site.
