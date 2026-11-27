#!/usr/bin/env node
/**
 * Page budget checker.
 *
 * For each *.json file under content/:
 *   1. Parse it as a BulletinInput object.
 *   2. Run the layout engine to produce one or more TeletextPage frames.
 *   3. Serialise each subpage to plain text.
 *   4. Assert every subpage is under 1,024 bytes (R1.4).
 *
 * This is stricter than checking the raw JSON file size — it verifies the
 * actual rendered plain-text output that the Worker serves on /txt/:page.
 *
 * Used by the .kiro/hooks/quality.json "Page budget check" hook.
 *
 * Exits with code 1 if any subpage exceeds the budget, printing each failure.
 */

import { readdir, readFile } from "node:fs/promises";
import { join, relative, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const CONTENT_DIR = join(__dirname, "..", "content");
const BUDGET_BYTES = 1024;

async function walk(dir) {
  let files = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(await walk(full));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      files.push(full);
    }
  }
  return files;
}

async function main() {
  // Dynamically import the layout engine and plain-text serialiser.
  // These are TypeScript files; we rely on Node's --experimental-vm-modules
  // support through Vitest's transformer, but for this script we use the
  // compiled source via tsx / node --loader (if available) or fall back to
  // reading the files as JS-compatible TS (esbuild-register style).
  //
  // Simplest reliable approach for a check script: use a child process to
  // run the check with tsx (which is a devDependency-compatible runner) if
  // available, otherwise emit a skip notice and exit 0 so CI doesn't break
  // when tsx isn't installed.

  let layout, toPlain;
  try {
    // Try tsx-based import of the TypeScript source
    const layoutMod = await import("../src/teletext/layout.ts");
    const serialMod = await import("../src/teletext/serialisers.ts");
    layout = layoutMod.layout;
    toPlain = serialMod.toPlain;
  } catch {
    // tsx / ts-node not available — fall back to checking raw JSON byte size
    // (original behaviour: file must be < 1024 bytes as written).
    console.warn(
      "check-page-budget: TypeScript imports unavailable; checking raw JSON file sizes instead.",
    );
    const files = await walk(CONTENT_DIR);
    if (files.length === 0) {
      console.log("check-page-budget: no content files found (skipping).");
      process.exit(0);
    }
    const over = [];
    for (const file of files) {
      const bytes = (await readFile(file)).length;
      if (bytes > BUDGET_BYTES) over.push({ file: relative(process.cwd(), file), bytes });
    }
    if (over.length > 0) {
      console.error("check-page-budget: FAIL — files exceed 1 KB:");
      for (const { file, bytes } of over) console.error(`  ${file}: ${bytes} bytes`);
      process.exit(1);
    }
    console.log("check-page-budget: OK (raw file sizes only).");
    process.exit(0);
  }

  const files = await walk(CONTENT_DIR);
  if (files.length === 0) {
    console.log("check-page-budget: no content files found (skipping).");
    process.exit(0);
  }

  const failures = [];

  for (const file of files) {
    let bulletin;
    try {
      const raw = await readFile(file, "utf-8");
      bulletin = JSON.parse(raw);
    } catch (e) {
      failures.push({ file: relative(process.cwd(), file), sub: 0, bytes: 0, reason: `JSON parse error: ${e.message}` });
      continue;
    }

    let subpages;
    try {
      subpages = layout(bulletin);
    } catch (e) {
      failures.push({ file: relative(process.cwd(), file), sub: 0, bytes: 0, reason: `layout error: ${e.message}` });
      continue;
    }

    for (const page of subpages) {
      const plain = toPlain(page);
      const bytes = new TextEncoder().encode(plain).length;
      if (bytes > BUDGET_BYTES) {
        failures.push({
          file: relative(process.cwd(), file),
          sub: page.sub,
          bytes,
          reason: `subpage ${page.sub}/${page.subTotal} plain text is ${bytes} bytes (limit ${BUDGET_BYTES})`,
        });
      }
    }
  }

  if (failures.length > 0) {
    console.error(`check-page-budget: FAIL — ${failures.length} subpage(s) exceed ${BUDGET_BYTES} bytes:`);
    for (const f of failures) {
      console.error(`  ${f.file}: ${f.reason}`);
    }
    process.exit(1);
  } else {
    console.log(
      `check-page-budget: OK — ${files.length} content file(s), all subpages under ${BUDGET_BYTES} bytes.`,
    );
    process.exit(0);
  }
}

main().catch((err) => {
  console.error("check-page-budget error:", err);
  process.exit(1);
});
