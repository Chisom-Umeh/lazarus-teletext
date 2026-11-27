#!/usr/bin/env node
/**
 * Page budget checker.
 * Reads every *.txt and *.json file under content/ and asserts each
 * is under 1024 bytes. Exits with code 1 if any file exceeds the budget,
 * printing the offending files.
 *
 * Used by the .kiro/hooks/quality.json hook.
 */

import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const CONTENT_DIR = join(__dirname, "..", "content");
const BUDGET_BYTES = 1024;

async function walk(dir) {
  let files = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    // content/ may not exist yet
    return files;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(await walk(full));
    } else if (entry.isFile() && (entry.name.endsWith(".txt") || entry.name.endsWith(".json"))) {
      files.push(full);
    }
  }
  return files;
}

async function main() {
  const files = await walk(CONTENT_DIR);

  if (files.length === 0) {
    console.log("check-page-budget: no content files found (skipping).");
    process.exit(0);
  }

  const over = [];
  for (const file of files) {
    const contents = await readFile(file);
    if (contents.length > BUDGET_BYTES) {
      over.push({ file: relative(process.cwd(), file), bytes: contents.length });
    }
  }

  if (over.length > 0) {
    console.error("check-page-budget: FAIL — the following files exceed 1 KB:");
    for (const { file, bytes } of over) {
      console.error(`  ${file}: ${bytes} bytes (limit ${BUDGET_BYTES})`);
    }
    process.exit(1);
  } else {
    console.log(`check-page-budget: OK — ${files.length} file(s) all under ${BUDGET_BYTES} bytes.`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error("check-page-budget error:", err);
  process.exit(1);
});
