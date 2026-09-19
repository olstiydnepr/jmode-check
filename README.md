# jmode-check

Model endpoints in JSON mode still return the odd line that is not JSON: a raw
newline inside a string, a trailing comma, a bare `undefined`. `jmode` walks
each line of a `.jsonl` file with a strict scanner and prints the byte offset
and column of the first thing that breaks the grammar.

## Behaviour

- One record per line; blank lines are skipped, not counted as failures.
- Hand written scanner, so offsets are exact for ASCII input.
- Reports unterminated strings, raw control bytes inside strings, invalid
  escapes, bad numbers, trailing commas and trailing content.
- A line stops at its first fault.
- `--fix-newlines` escapes raw `\n`, `\r`, `\t` and other control bytes inside
  string literals, then rewrites the file in place.
- Exit codes: 0 clean, 1 any invalid record, 2 usage or read error.

## Usage

```
node --experimental-strip-types src/cli.ts out.jsonl
out.jsonl:4: byte 137 col 18: raw line break inside string
out.jsonl:9: byte 402 col 1: trailing content after value
jmode: 12 records, 2 invalid
```

Repair the common case:

```
node --experimental-strip-types src/cli.ts out.jsonl --fix-newlines
jmode: 12 records, 0 invalid, 1 escaped
```

`--max-report N` caps the failure listing, `--quiet` leaves only the exit code.

## Caveats

- `--fix-newlines` needs a file path; stdin is read only.
- Nesting deeper than 200 levels is rejected.
- Grammar only: this does not validate a schema.

## Tests

```
node --experimental-strip-types --test tests/
```
