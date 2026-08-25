#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { checkJsonl, escapeRawNewlines } from "./jsonl.ts";
import { formatFail } from "./scan.ts";

export const USAGE = [
  "usage: jmode <file.jsonl|-> [options]",
  "",
  "  --fix-newlines   escape raw control bytes inside strings, rewrite file",
  "  --max-report N   cap printed failures (default 20)",
  "  --quiet          no output, exit code only"
].join("\n");

export type Options = {
  input: string;
  fixNewlines: boolean;
  quiet: boolean;
  maxReport: number;
};

export class UsageError extends Error {}

export function parseArgs(argv: string[]): Options {
  const options: Options = { input: "", fixNewlines: false, quiet: false, maxReport: 20 };
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--fix-newlines") options.fixNewlines = true;
    else if (arg === "--quiet") options.quiet = true;
    else if (arg === "--max-report") {
      const value = argv[i + 1];
      if (value === undefined) throw new UsageError("--max-report needs a value");
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new UsageError("--max-report must be a positive integer");
      }
      options.maxReport = parsed;
      i += 1;
    } else if (arg.startsWith("--")) throw new UsageError(`unknown flag ${arg}`);
    else positional.push(arg);
  }
  if (positional.length !== 1) throw new UsageError("exactly one input path is required");
  options.input = positional[0];
  if (options.fixNewlines && options.input === "-") {
    throw new UsageError("--fix-newlines needs a file path, not stdin");
  }
  return options;
}

export function main(argv: string[]): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`${error.message}\n${USAGE}\n`);
      return 2;
    }
    throw error;
  }

  let source: string;
  try {
    source = options.input === "-" ? readFileSync(0, "utf8") : readFileSync(options.input, "utf8");
  } catch {
    process.stderr.write(`jmode: cannot read ${options.input}\n`);
    return 2;
  }

  let text = source;
  let fixed = 0;
  if (options.fixNewlines) {
    const repaired = escapeRawNewlines(source);
    text = repaired.text;
    fixed = repaired.replaced;
    if (fixed > 0) writeFileSync(options.input, text);
  }

  const reports = checkJsonl(text);
  const failures = reports.filter((record) => !record.result.ok);

  if (!options.quiet) {
    for (const record of failures.slice(0, options.maxReport)) {
      const result = record.result;
      if (result.ok) continue;
      process.stdout.write(`${options.input}:${record.line}: ${formatFail(result)}\n`);
    }
    if (failures.length > options.maxReport) {
      process.stdout.write(`... ${failures.length - options.maxReport} more\n`);
    }
    const fixedNote = fixed > 0 ? `, ${fixed} escaped` : "";
    process.stdout.write(`jmode: ${reports.length} records, ${failures.length} invalid${fixedNote}\n`);
  }

  return failures.length === 0 ? 0 : 1;
}

const invokedDirectly = process.argv[1] !== undefined && process.argv[1] === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exitCode = main(process.argv.slice(2));
}
