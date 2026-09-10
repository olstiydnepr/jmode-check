import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { UsageError, main, parseArgs } from "../src/cli.ts";

function tempFile(name: string, body: string): string {
  const dir = mkdtempSync(join(tmpdir(), "jmode-"));
  const file = join(dir, name);
  writeFileSync(file, body);
  return file;
}

test("parses flags and path", () => {
  const options = parseArgs(["out.jsonl", "--fix-newlines", "--max-report", "5"]);
  assert.equal(options.input, "out.jsonl");
  assert.equal(options.fixNewlines, true);
  assert.equal(options.maxReport, 5);
});

test("rejects unknown flags", () => {
  assert.throws(() => parseArgs(["out.jsonl", "--nope"]), UsageError);
  assert.throws(() => parseArgs([]), UsageError);
});

test("exits 0 on clean input", () => {
  const file = tempFile("clean.jsonl", '{"a":1}\n{"b":[true,null]}\n');
  assert.equal(main([file, "--quiet"]), 0);
});

test("exits 1 on a broken record", () => {
  const file = tempFile("broken.jsonl", '{"a":1}\n{"a":2,}\n');
  assert.equal(main([file, "--quiet"]), 1);
});

test("--fix-newlines rewrites the file", () => {
  const file = tempFile("raw.jsonl", '{"msg":"a\nb"}\n');
  assert.equal(main([file, "--fix-newlines", "--quiet"]), 0);
  assert.match(readFileSync(file, "utf8"), /"a\\nb"/);
});
