import { scanStrict, type ScanResult } from "./scan.ts";

export type RecordReport = {
  line: number;
  text: string;
  result: ScanResult;
};

export function checkJsonl(source: string): RecordReport[] {
  const reports: RecordReport[] = [];
  const lines = source.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    const text = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (text.trim() === "") continue;
    reports.push({ line: index + 1, text, result: scanStrict(text) });
  }
  return reports;
}

export function escapeRawNewlines(source: string): { text: string; replaced: number } {
  let out = "";
  let inString = false;
  let escaped = false;
  let replaced = 0;
  for (const ch of source) {
    if (!inString) {
      out += ch;
      if (ch === '"') inString = true;
      continue;
    }
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      out += ch;
      inString = false;
      continue;
    }
    if (ch === "\n") {
      out += "\\n";
      replaced += 1;
      continue;
    }
    if (ch === "\r") {
      out += "\\r";
      replaced += 1;
      continue;
    }
    if (ch === "\t") {
      out += "\\t";
      replaced += 1;
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code < 0x20) {
      out += `\\u${code.toString(16).padStart(4, "0")}`;
      replaced += 1;
      continue;
    }
    out += ch;
  }
  return { text: out, replaced };
}
