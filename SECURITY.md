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

## Signed releases (tamper detection)

- `release/manifest.json` lists the SHA-256 of every served file; `release/manifest.sig` is its Ed25519 signature.
- The **private key never leaves the maintainer's PC** (not in OneDrive, GitHub or Cloudflare). The public key is
  `release/public-key.pem`: `MCowBQYDK2VwAyEABJLcxeBrdE+ophgBpK4rc6zQpVryy/W0EG3cEe6IjqI=` (base64 of the SPKI DER).
- Releasing: `npm run build && node scripts/sign.mjs && git add release && git commit`. CI fails if the build differs
  from the signed manifest, so an unsigned source change cannot pass.
- `verify-live.yml` runs hourly: signature valid, every live file equals the signed hash, headers present.
  Anyone can run `node scripts/verify.mjs --live https://abcvisualizer.blueflameapps.com` themselves.
- Scripts and stylesheets carry Subresource Integrity hashes, so the browser refuses a modified bundle.
- Extra layer (dashboard, not in the repo): set the CSP as a Cloudflare Transform Rule so a repo change alone cannot loosen it.

## Review notes (2026-12-14)

Reviewed: command allowlist, DOM building, headers/CSP, dependencies, workflows, key handling.
- No string reaches the phone except frozen argv from `commands.ts`; the page builds DOM with `textContent` only; no `fetch`,
  storage of user data, `eval` or inline script; `npm audit` reports 0 vulnerabilities; dependencies are pinned exactly.
- Residual risks, accepted or to watch:
  1. Anyone with write access to this repo could replace `release/public-key.pem` together with a new manifest. The key is
     therefore also published out of band (app repo / site footer): compare before trusting a fork.
  2. The signature covers the built files, not npm. Dependencies are pinned by `package-lock.json` and installed with `npm ci --ignore-scripts`.
  3. The ADB key the browser creates lives in this origin's IndexedDB. A script injection would expose it, which is why the CSP forbids
     anything but our own files. After setup, revoke "USB debugging authorisations" in the phone's developer options if you ticked "always allow".
  4. The no-exit-code fallback for very old phones judges success from output text (heuristic).
  5. Losing the signing key means re-keying: replace `release/public-key.pem`, re-sign, and tell users the new key.
