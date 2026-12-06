import { cp, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const output = path.join(root, "dist");
const publicFiles = [
  "index.html", "about.html", "404.html", "app.js", "date-search.js", "otp-session-upgrade.js",
  "premium-management-v2.js", "premium-mobile-fixes.js", "premium-motion.js",
  "popular-news.js", "urdu-ui.js", "workspace-fixes.js",
  "styles.css", "design-system-refresh.css", "enhancements.css", "free-editorial.css", "header-compact.css",
  "layout-tune.css", "mobile-fixes.css", "popular-news.css", "premium-motion.css",
  "ux-polish.css", "visual-refinement.css", "workspace-fixes.css",
  "config.js", "favicon.svg", "header-logo.svg", "logo.svg",
  "manifest.webmanifest", "robots.txt", "sw.js", "_headers",
  "google849facd699539393.html"
];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of publicFiles) {
  const source = path.join(root, file);
  if (existsSync(source)) await cp(source, path.join(output, file));
}
for (const directory of ["news-images"]) {
  const source = path.join(root, directory);
  if (existsSync(source)) await cp(source, path.join(output, directory), { recursive: true });
}
console.log("Netlify static site built in dist/. Server source and functions remain outside the publish directory.");
