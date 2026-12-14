// Verifies the signed manifest, then checks either the fresh build (default) or the live site (--live URL)
// against it. An attacker who can change the repo or the host still cannot produce a valid signature.
import { createPublicKey, createHash, verify } from "node:crypto";
import { readFileSync } from "node:fs";

const pub = createPublicKey(readFileSync("release/public-key.pem"));
const manifestBytes = readFileSync("release/manifest.json");
const sig = Buffer.from(readFileSync("release/manifest.sig", "utf8").trim(), "base64");
if (!verify(null, manifestBytes, pub, sig)) { console.error("BAD SIGNATURE on release/manifest.json"); process.exit(1); }
const want = JSON.parse(manifestBytes.toString("utf8")).files;
const live = process.argv[2] === "--live" ? process.argv[3].replace(/\/$/, "") : null;
let bad = 0;
for (const [f, h] of Object.entries(want)) {
  let bytes;
  if (live) {
    const r = await fetch(`${live}/${f}`, { headers: { "Cache-Control": "no-cache" } });
    if (!r.ok) { console.error("MISSING", f, r.status); bad++; continue; }
    bytes = Buffer.from(await r.arrayBuffer());
  } else bytes = readFileSync(`dist/${f}`);
  if (createHash("sha256").update(bytes).digest("hex") !== h) { console.error("MISMATCH", f); bad++; }
}
if (!live) {
  const built = Object.keys(JSON.parse(readFileSync("dist/build-hash.json", "utf8")).files);
  for (const f of built) if (!(f in want)) { console.error("UNSIGNED FILE", f); bad++; }
}
if (bad) process.exit(1);
console.log(`signature valid; ${Object.keys(want).length} files match ${live ?? "the build"}`);
