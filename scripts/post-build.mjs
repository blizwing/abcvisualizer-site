// Runs after `vite build`. Fails the build if anything could break the CSP
// (inline scripts / third-party URLs) and writes dist/build-hash.json with a SHA-256
// for every file, so anyone can compare what they were served with the source.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const problems = [];
const pages = walk(dist).filter((f) => f.endsWith(".html"));
if (pages.length < 2) problems.push("expected at least 2 html pages, found " + pages.length);
for (const page of pages) {
  const name = relative(dist, page).replaceAll("\\", "/");
  const html = readFileSync(page, "utf8");
  // Any <script> without src is an inline script, which the CSP would block.
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
    if (!/\bsrc=/.test(m[1])) problems.push("inline <script> in " + name);
  }
  if (/\son[a-z]+\s*=/i.test(html)) problems.push("inline event handler attribute in " + name);
  if (/<style\b/i.test(html)) problems.push("inline <style> in " + name);
  // Our own HTML must not load anything from another origin (outbound <a> links are fine).
  for (const m of html.matchAll(/<(script|link|img|iframe)\b[^>]*\b(?:src|href)=["'](?:https?:)?\/\/[^"']+/gi)) {
    problems.push("external resource in " + name + ": " + m[0].slice(0, 80));
  }
}
if (problems.length) {
  console.error("post-build check failed:\n - " + problems.join("\n - "));
  process.exit(1);
}

const files = {};
for (const f of walk(dist).sort()) {
  const rel = relative(dist, f).replaceAll("\\", "/");
  if (rel === "build-hash.json") continue;
  files[rel] = createHash("sha256").update(readFileSync(f)).digest("hex");
}
writeFileSync(join(dist, "build-hash.json"), JSON.stringify({ files }, null, 2) + "\n");
console.log(`post-build ok: ${Object.keys(files).length} files hashed`);
