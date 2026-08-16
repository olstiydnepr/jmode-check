export type Fail = {
  ok: false;
  offset: number;
  line: number;
  column: number;
  reason: string;
};

export type Pass = { ok: true; offset: number };

export type ScanResult = Pass | Fail;

type Abort = {
  marker: "jmode.scan";
  reason: string;
  offset: number;
  line: number;
  column: number;
};

const MAX_DEPTH = 200;
const ESCAPES = new Set(['"', "\\", "/", "b", "f", "n", "r", "t", "u"]);
const HEX = /^[0-9a-fA-F]{4}$/;
const NUMBER = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/;

function locate(source: string, offset: number): { line: number; column: number } {
  const head = source.slice(0, Math.min(offset, source.length));
  const rows = head.split("\n");
  return { line: rows.length, column: rows[rows.length - 1].length + 1 };
}

export function scanStrict(source: string): ScanResult {
  let pos = 0;

  const abort = (reason: string, at: number = pos): never => {
    const { line, column } = locate(source, at);
    const error: Abort = { marker: "jmode.scan", reason, offset: at, line, column };
    throw error;
  };

  const skipSpace = (): void => {
    while (pos < source.length) {
      const ch = source[pos];
      if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") pos += 1;
      else break;
    }
  };

  const parseString = (): void => {
    pos += 1;
    while (pos < source.length) {
      const ch = source[pos];
      if (ch === '"') {
        pos += 1;
        return;
      }
      if (ch === "\\") {
        const next = source[pos + 1];
        if (next === undefined) abort("unterminated escape", pos);
        if (!ESCAPES.has(next)) abort(`invalid escape \\${next}`, pos);
        if (next === "u") {
          const hex = source.slice(pos + 2, pos + 6);
          if (!HEX.test(hex)) abort("invalid unicode escape", pos);
          pos += 6;
        } else {
          pos += 2;
        }
        continue;
      }
      const code = ch.charCodeAt(0);
      if (code < 0x20) {
        if (ch === "\n" || ch === "\r") abort("raw line break inside string", pos);
        abort(`raw control byte 0x${code.toString(16).padStart(2, "0")} inside string`, pos);
      }
      pos += 1;
    }
    abort("unterminated string", source.length);
  };

  const parseNumber = (): void => {
    const match = NUMBER.exec(source.slice(pos));
    if (match === null) abort("invalid number", pos);
    pos += match[0].length;
  };

  const parseLiteral = (): void => {
    if (source.startsWith("true", pos)) {
      pos += 4;
      return;
    }
    if (source.startsWith("false", pos)) {
      pos += 5;
      return;
    }
    if (source.startsWith("null", pos)) {
      pos += 4;
      return;
    }
    abort(`unexpected token ${JSON.stringify(source[pos] ?? "")}`, pos);
  };

  const parseObject = (depth: number): void => {
    pos += 1;
    skipSpace();
    if (source[pos] === "}") {
      pos += 1;
      return;
    }
    while (true) {
      skipSpace();
      if (source[pos] !== '"') abort("expected object key string", pos);
      parseString();
      skipSpace();
      if (source[pos] !== ":") abort("expected ':' after key", pos);
      pos += 1;
      skipSpace();
      parseValue(depth + 1);
      skipSpace();
      const ch = source[pos];
      if (ch === ",") {
        pos += 1;
        continue;
      }
      if (ch === "}") {
        pos += 1;
        return;
      }
      abort("expected ',' or '}' in object", pos);
    }
  };

  const parseArray = (depth: number): void => {
    pos += 1;
    skipSpace();
    if (source[pos] === "]") {
      pos += 1;
      return;
    }
    while (true) {
      skipSpace();
      parseValue(depth + 1);
      skipSpace();
      const ch = source[pos];
      if (ch === ",") {
        pos += 1;
        continue;
      }
      if (ch === "]") {
        pos += 1;
        return;
      }
      abort("expected ',' or ']' in array", pos);
    }
  };

  const parseValue = (depth: number): void => {
    if (depth > MAX_DEPTH) abort("nesting too deep", pos);
    const ch = source[pos];
    if (ch === undefined) abort("unexpected end of input", pos);
    if (ch === "{") {
      parseObject(depth);
      return;
    }
    if (ch === "[") {
      parseArray(depth);
      return;
    }
    if (ch === '"') {
      parseString();
      return;
    }
    if (ch === "-" || (ch >= "0" && ch <= "9")) {
      parseNumber();
      return;
    }
    parseLiteral();
  };

  try {
    skipSpace();
    if (pos >= source.length) abort("empty input", 0);
    parseValue(0);
    skipSpace();
    if (pos < source.length) abort("trailing content after value", pos);
    return { ok: true, offset: pos };
  } catch (error) {
    const failure = error as Abort;
    if (failure !== null && typeof failure === "object" && failure.marker === "jmode.scan") {
      return {
        ok: false,
        offset: failure.offset,
        line: failure.line,
        column: failure.column,
        reason: failure.reason
      };
    }
    throw error;
  }
}

export function formatFail(result: Fail): string {
  return `byte ${result.offset} col ${result.column}: ${result.reason}`;
}
