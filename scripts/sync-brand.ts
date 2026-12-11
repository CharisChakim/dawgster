#!/usr/bin/env bun
/**
 * Published favicons and installable app icons must live under each bundler's public directory.
 * Copy them from the shared assets so the build is the only thing that writes the public copies.
 */

import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "..");

const COPIES = [
  { from: "packages/shared/assets/favicon-64.png", to: "apps/dashboard/public/favicon.png" },
  { from: "packages/shared/assets/favicon-site.png", to: "apps/site/public/favicon.png" },
  // The dashboard uses the Dawgster portrait, with opaque backgrounds for masks and Apple home screens.
  { from: "packages/shared/assets/app-icons/icon-192.png", to: "apps/dashboard/public/icons/icon-192.png" },
  { from: "packages/shared/assets/app-icons/icon-512.png", to: "apps/dashboard/public/icons/icon-512.png" },
  { from: "packages/shared/assets/app-icons/icon-maskable-512.png", to: "apps/dashboard/public/icons/icon-maskable-512.png" },
  { from: "packages/shared/assets/app-icons/apple-touch-icon.png", to: "apps/dashboard/public/icons/apple-touch-icon.png" },
];

for (const { from } of COPIES) {
  if (await Bun.file(join(ROOT, from)).exists()) continue;
  console.error(`✗ ${from} is missing — the brand assets live in packages/shared/assets`);
  process.exit(1);
}

for (const { from, to } of COPIES) {
  const path = join(ROOT, to);
  await mkdir(dirname(path), { recursive: true });
  await copyFile(join(ROOT, from), path);
}

console.log(`✓ brand marks synced: ${COPIES.length} files`);
