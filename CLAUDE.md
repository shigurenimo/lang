# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A custom programming language that compiles to JavaScript, with a 2D canvas runtime for interactive graphics. The language uses pattern matching, indentation-based blocks, and an Elm-like architecture (init/update/view).

The human-facing language tour and error-message catalog live in README.md — keep it in sync when changing syntax, builtins, or error messages. The grammar's source of truth is `src/compiler/parse.ts` and its tests.

Design rules that override "just add it": keep the language and compiler small, and never let a mistake pass silently — every new primitive needs a runtime guard (`src/runtime/ops.ts`) or a compile-time check (`src/compiler/check.ts`), plus a test asserting its exact error message.

Standing design decisions (recorded in README "What this language deliberately is not" — do not undo them casually): no static type system; no FP abstraction layer (no lambdas, implicit currying, point-free — named top-level functions only, and higher-order builtins take named functions; the one recorded concession is the explicit blank: `filter (onPad pad _) drops` is the function of the `_`, and forgetting an argument without a blank is still a loud error); no monads and no Maybe/Result error threading (errors throw, absence is a constructor + pattern match); no `let ... in` (locals are block lines); no user-defined operators (infix words like `is` / `contains` / `mod` are grammar, promoted one at a time, and the prefix spelling dies on promotion). New features must arrive through the grows-when-needed rule: a real program has to hit the wall first.

## Commands

- **Build:** `bun run build` (uses tsdown)
- **Test:** `bun run test` (vite-plus / Vitest)
- **Single test:** `bunx vp test src/compiler/parse.test.ts --run`
- **Lint:** `bun run lint` (vite-plus / Oxlint)
- **Format:** `bun run format` (vite-plus / Oxfmt, no-semicolon only — see `vite.config.ts`)
- **Dev/watch:** `bun run dev`

## Architecture

The project has two main subsystems: **compiler** and **runtime**.

### Compiler Pipeline

`source string → tokenize → parseProgram (parse + checkProgram) → compileProgram → JavaScript string`

1. **Tokenizer** (`src/compiler/tokenize.ts`): Lexes source into tokens carrying `line`/`column`/`end` positions. Handles keywords (`if/then/else/with/true/false/and/or/is/contains/mod`), symbols, strings with escapes, and `#` line comments. `==` and `!=` are lexed even though the language does not have them, so the parser can point at `is` / `is not`.
2. **Parser** (`src/compiler/parse.ts`): Line-oriented, indentation-sensitive parser over token arrays (never raw text, so `=` inside strings is safe). One layout exception: while a `{` / `[` / `(` is open, following physical lines join into the same logical row (`toRows`), so records and lists span lines freely (Elm's leading-comma style works); an unclosed bracket is an error at its opening token. Record fields use `:` (`{ x: 1 }`; a field `=` is a parse error pointing at `:`, so `=` means only "define/bind"). Definitions split at the first `=` token; heads become patterns, bodies become expressions. In an indented block, leading `name = expr` lines are local bindings (`block` node — bindings first, then the result; shadowing and local functions are rejected) and the remaining expression lines become the result (a `sequence` when there are several). Multiple clauses with the same function name are merged into multi-clause pattern-matched functions; duplicates, arity mismatches, builtin redefinition, uppercase definition names, and unreachable clauses (a later clause a preceding one already subsumes) are rejected here.
3. **Checker** (`src/compiler/check.ts`, suggestions in `suggest.ts`, mechanical tree walks via `childrenOf` in `ast.ts`): Resolves every name reference (with "Did you mean" suggestions), rejects use-before-definition among values, `_` outside patterns and call-argument blanks, multi-expression bodies in `update` / `init` (they would silently become a list — only `view` wants that), and calls with the wrong number of arguments (when the callee resolves to a top-level function or builtin; higher-order calls are guarded at runtime via `runtime.badArity`). A call with blank arguments (`onPad pad _`) must still match the callee's arity, blanks included. Also rejects direct `random` calls inside value definitions (values are computed once; the indirect case is caught by a load-time runtime guard in builtins.ts). Runs inside `parseProgram`.
4. **Codegen** (`src/compiler/compile.ts`): Emits a JS factory function `(runtime) => { ... }` that receives runtime builtins. All user names are mangled with a `_` prefix so JS reserved words and generated names (`runtime`, `$0…`) can never collide. Pattern matching compiles to if-checks and variable bindings; a fall-through calls `runtime.noMatch` for a readable error. A call with blanks compiles to a `runtime.withArity`-wrapped arrow whose parameters are the blanks — fixed arguments and the callee are evaluated once, when the function is made, and the wrapper's label (`onPad … _`) keeps arity mistakes readable.

Errors are `CompileError` (`src/compiler/error.ts`) with `line`/`column`; `explain()` appends a source excerpt with a caret to the message.

Key convention: identifiers starting with uppercase are constructors (`src/compiler/ast.ts: isConstructorName`), represented at runtime as `{ $: name, args: [...] }` via `ctor()` (the `$` field is unforgeable — `$` is not a legal identifier character in the language). Plain JS arrays are the language's lists, so the two can never collide.

### Runtime

- **Builtins** (`src/runtime/builtins.ts`): The assembly point — builds the `runtime` object compiled code receives and the name-resolvable set `builtinNames`; only the generated-code contracts live here directly (`ctor` / `isCtor` / `noMatch` / `badArity` / `withArity` / `not`). The primitives live one concern per file: **draw.ts** (clear, fill, circle, rect, frame, sprite, text producing validated `DrawCommand`s, plus `toText` / `textWidth`), **numbers.ts** (abs, clamp, floor, mod, sin/cos in degrees, sqrt, min, max, round), **lists.ts** (map, filter, length, range, fold, contains), **random.ts** (the one impure builtin plus the defining-values freeze guard), **color.ts** (`colorOf` accepts only hex `#rgb` / `#rrggbb` or `rgb(`/`rgba(`/`hsl(`/`hsla(…)` strings — named colors rejected, the canvas would silently ignore a typo), and **guards.ts** (shared `numberOf` / `sizeOf` / `listOf` / `functionOf`; `numberOf` rejects non-finite numbers so an `Infinity`/`NaN` coordinate can't be silently dropped by the canvas). Numeric helpers `abs`, `clamp`, `floor`, `sin` / `cos` (degrees), `sqrt`, and the one impure builtin `random lo hi` (float in `[lo, hi)`), plus `not` (boolean-guarded; the language has no `!=`) and list builtins `map` / `filter` / `length` / `range` (all guarded like every primitive). `a mod b` (euclidean, non-negative) and `list contains value` (structural) are infix keywords, not name-resolvable builtins — their guard functions ride on the runtime object for the compiled operators, and the old prefix spellings get a parse error pointing at the infix form. Plus `ctor` for tagged values, `noMatch` (pattern-failure error), and `badArity`.
- **Ops** (`src/runtime/ops.ts`): Type-guarded implementations of every operator. Compiled code never uses raw JS operators: `- * / < > <= >=` require numbers (division by zero throws), `+` adds two numbers or concatenates two strings (mixed operands throw), `::` prepends to a list (right-associative), `if` requires a boolean, `is` / `is not` compare structurally (functions are rejected; `==` / `!=` / a comparison `=` are parse errors pointing at `is`), field access and `{ r with … }` require the field to exist. `and` / `or` are the one exception to the no-raw-operators rule: they compile to `&&` / `||` for short-circuit, with each operand wrapped in the `bool` guard. The language has no static type system by design — these guards make every type mismatch fail loudly at the point it happens instead. Ops deliberately do not check finiteness — a transient overflow inside the model is allowed; non-finite numbers are stopped at the builtin boundary (`numberOf`) where they would actually reach the canvas.
- **Show** (`src/runtime/show.ts`): Pretty-printer used by all runtime error messages (`(Tick 16)`, `{ x: 1 }`).
- **Overflow** (`src/runtime/overflow.ts`): The language has no loop syntax, so every runaway program ends in a stack overflow. `translateOverflow` turns the engine's raw `RangeError` into a readable error naming the runaway function (majority vote over the mangled `_name` frames in the stack). Wired into `start`'s update/view guard and `evaluateFactory`.
- **Render** (`src/runtime/render.ts`): Flattens nested `DrawValue` arrays, rejects values that are not draw commands, and rasterizes every command to whole pixels on the fixed square screen (`SCREEN_SIZE`/`SCREEN_SIZES` in types.ts): coordinates are rounded, circles become scanline rects, `frame` is four 1px rects, `sprite` paints one rect per `"X"` cell (any other non-`"."`/non-space character throws here at draw time), `text` draws the bitmap font — the engine guarantees crispness, programs never see antialiasing.
- **Font** (`src/runtime/font.ts`): 4x5 bitmap glyph table (`CHAR_W` 5px, lowercase maps to uppercase) drawn with 1px fillRects; used by the `text` command and the error overlay.
- **Start** (`src/runtime/start.ts`): Elm-architecture loop — takes a canvas + `{ init, update, view }` program, sizes the canvas to the program's `screen` declaration (64/128/256, default 256 — anything else throws), handles pointer events (scaled by the canvas's CSS display size), animation frames, and keyboard events. With `keys` (default on) it subscribes to `globalThis` keydown/keyup, ignores OS repeats, normalizes key names (arrows → `left`/`right`/`up`/`down`, `space`/`enter`/`escape`, single chars lowercased, everything else dropped), and unsubscribes on `stop`; environments without `globalThis.addEventListener` (tests) silently skip. `dispatch` after `stop` throws; runtime errors in `update`/`view` are drawn onto the canvas as an error overlay and then re-thrown.
- **Messages** (`src/runtime/messages.ts`): `Tick(dt)`, `Down(x, y)`, and `Press(key)` / `Release(key)` constructors for runtime events.

### Evaluation

`evaluate(source)` is the end-to-end shortcut: parse → compile → `new Function()` → call factory with builtins → returns exported bindings.
