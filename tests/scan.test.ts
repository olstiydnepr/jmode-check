import assert from "node:assert/strict";
import test from "node:test";

import { escapeRawNewlines } from "../src/jsonl.ts";
import { scanStrict } from "../src/scan.ts";

test("accepts a compact record", () => {
  const result = scanStrict('{"id":1,"tags":["a","b"],"ok":true,"score":-1.5e2,"note":null}');
  assert.equal(result.ok, true);
});

test("accepts surrounding whitespace", () => {
  assert.equal(scanStrict("  [1, 2, 3]\n").ok, true);
});

test("rejects a trailing comma at the comma offset", () => {
  const result = scanStrict('{"a":1,}');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.offset, 7);
  assert.match(result.reason, /object key/);
});

test("reports a raw line break inside a string", () => {
  const result = scanStrict('{"msg":"one\ntwo"}');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.offset, 11);
  assert.equal(result.line, 1);
  assert.equal(result.column, 12);
  assert.match(result.reason, /raw line break/);
});

test("rejects invalid escapes and trailing content", () => {
  const escape = scanStrict('{"path":"a\\qb"}');
  assert.equal(escape.ok, false);
  if (!escape.ok) assert.match(escape.reason, /invalid escape/);
  const trailing = scanStrict('{"a":1} {}');
  assert.equal(trailing.ok, false);
  if (!trailing.ok) assert.match(trailing.reason, /trailing content/);
});

test("escapeRawNewlines repairs a broken record", () => {
  const repaired = escapeRawNewlines('{"msg":"one\ntwo","n":1}');
  assert.equal(repaired.replaced, 1);
  assert.equal(scanStrict(repaired.text).ok, true);
  assert.match(repaired.text, /one\\ntwo/);
});
