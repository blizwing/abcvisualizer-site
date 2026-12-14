// Run on YOUR PC after `npm run build`. Signs dist/build-hash.json with the private key that lives
// outside OneDrive / GitHub / Cloudflare, and writes release/manifest.json + release/manifest.sig.
// Usage: node scripts/sign.mjs [path-to-private.pem]
import { createPrivateKey, sign } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const keyPath = process.argv[2] ?? process.env.ABC_SIGN_KEY ?? join(homedir(), ".abcvisualizer-signing", "private.pem");
const key = createPrivateKey(readFileSync(keyPath));
mkdirSync("release", { recursive: true });
copyFileSync("dist/build-hash.json", "release/manifest.json");
const sig = sign(null, readFileSync("release/manifest.json"), key).toString("base64");
writeFileSync("release/manifest.sig", sig + "\n");
console.log("signed release/manifest.json with", keyPath);
