# lang

A tiny programming language for interactive 2D pixel graphics. Programs follow
the Elm architecture (`init` / `update` / `view`), compile to plain JavaScript,
and draw on a fixed pixel screen — fantasy-console style. The screen is
256x256 by default; a program can declare `screen = 128` (or 64) to pick a
chunkier grid. The display scales with CSS; the logical resolution never
changes while running.

The whole implementation — tokenizer, parser, checker, code generator, and
runtime — is small enough to read in an afternoon.

```
init =
  { x = 200, y = 200, vx = 120 }

update (Tick dt) m =
  { m with x = m.x + m.vx * dt / 1000 }

update (Down x y) m =
  { m with x = x, y = y }

view m =
  clear "#1a1a2e"
  fill "#e94560"
  circle m.x m.y 20
```

## Examples

- [playground.html](playground.html) — an in-browser editor that compiles and
  runs your source on the spot, showing compile errors with the line and caret
  excerpt inline.
- [demo.html](demo.html) — a bouncing ball you can relaunch by clicking.
- [paddle.html](paddle.html) — a paddle game: click to move the paddle and
  keep the ball in the air. Shows `abs` / `clamp` for the physics, nested
  record updates (`{ m with ball = … }`), the bitmap-font scoreboard, life
  pips, and a pixel skull with click-to-restart on game over.
- [catch.html](catch.html) — a retro 256x256 pixel game: falling blocks spawn
  into a list, recursion moves and settles them, `map` draws them, and five
  misses end the game. When a helper needs extra state (the pad position, the
  frame's `dt`), it recurses over the list instead of reaching for a lambda —
  that is the idiom here.
- [wave.html](wave.html) — generative art on a `screen = 128` grid: two
  layers of breathing squares built from recursive rows and columns, a
  triangle wave from `abs`, and wrapped time. No randomness, all rhythm.

## Design

Two rules drive everything:

1. **Small.** Few syntax forms, few builtins, no configuration. If a feature
   can be left out, it is. Features graduate in only when a real program
   needs them (`abs` and `clamp` earned their place in a paddle game; lists
   earned theirs when "draw N things" became unwritable).
2. **Nothing fails silently.** There is no static type system, but every
   primitive validates its inputs at runtime, so any mistake stops the program
   at the exact line it happens — with a message that shows the offending
   value the way you would have written it, and, where possible, how to fix
   it.

### What this language deliberately is not

These are decisions, not omissions. Each one holds until a real program
proves it wrong.

- **Not statically typed.** A type checker would triple the compiler and put
  a wall between a beginner and their first bouncing ball. The runtime
  guards below catch every type mismatch — at the cost of catching them at
  runtime, on the executed path only. That trade is taken knowingly.
- **Not a functional programming language.** It borrows FP's *data* tools —
  pure functions, immutable records, pattern matching — and rejects FP's
  *abstraction* tools: no lambdas, no currying, no point-free style, no
  operator sections. Every function has a name and a top-level home you can
  point at. Higher-order builtins like `map` take named functions.
- **No monads, no Maybe/Result.** The problems monads solve are removed by
  construction instead: effects belong to the runtime (the Elm loop),
  absence is a constructor plus a pattern match, and errors stop the
  program loudly rather than traveling through it as values. A `Result`
  type would reintroduce silent failure as a feature. (Elm itself refuses
  the monad abstraction; this language goes one step further and refuses
  the chain.)
- **No canvas fonts, no free resolution.** The screen is a fixed square
  grid — 64, 128, or 256, declared by the program — and every command is
  rasterized to whole pixels; `text` draws a built-in 4x5 bitmap font out
  of rects. Canvas fonts are antialiased and arbitrary resolutions invite
  subpixel smudge — with a fixed grid, crisp is a property of the engine,
  not a discipline asked of every program.
- **No `let ... in`, no expression layout rules.** Locals are plain
  `name = expression` lines at the top of a block, and the last expression
  is the result. Every line still parses on its own — the line-oriented
  parser is the reason the whole compiler stays readable in an afternoon,
  and no convenience is worth losing that.

```
Line 2: Unknown name "circl". Did you mean "circle"?

  2 |   circl m.x m.y 20
        ^
```

Mistakes that JavaScript would let through are errors here:

| You write | You get |
|---|---|
| `"a" + 1` | `"+" expects two numbers or two strings, but got "a" and 1` |
| `5 10 20` | `Cannot call a number like a function` |
| `1 / 0` | `Cannot divide 1 by zero` |
| `if score then ...` | `"if" expects true or false, but got 42` |
| `m.speling` | `The record { x = 1 } has no field "speling"` |
| `{ m with q = 1 }` (no `q`) | `The record { x = 1 } has no field "q"` |
| `update (Tick dt) m` on a click | `No pattern of "update" matched: (Down 10 20), { x = 200 } — add a final clause like "update _ _ = ..." to handle the rest` |
| `f -1` (meaning `f (-1)`) | `"-" expects numbers, but got <function> — if you meant a negative argument, write the call like f (-1)` |
| `1 :: 2` | `"::" expects a list on the right, but got 2` |
| `circle 10 10 (-3)` | `"circle" expects a size of 0 or more, but got -3` |
| `text 42 10 20` | `"text" expects a string, but got 42 — convert it with "toText"` |
| `screen = 100` | `"screen" must be 64, 128, or 256, but got 100` |
| `double 1 2` | `"double" takes 1 argument, but got 2` |

`==` compares records and constructor values structurally:
`{ x = 1 } == { x = 1 }` is `true`.

## Language tour

**Definitions** bind a name to a value or a function. Names start with a
lowercase letter. `#` starts a comment.

```
greeting = "hello"   # a value
double x = x * 2     # a function
add x y = x + y
```

**Functions pattern-match.** Write one clause per case; the first matching
clause wins. Patterns can be names, `_`, literals (`1`, `-2`, `"hi"`, `true`),
or constructors.

```
fact 0 = 1
fact n = n * fact (n - 1)

bounce (Tick dt) m = { m with x = m.x + dt }
bounce (Down x y) m = { m with x = x, y = y }
```

**Local bindings.** In an indented body, lines of the form `name = expression`
before the result bind local names — the value of the body is the last
expression (or the list of draw commands). Bindings come first, see each
other in order, and may not shadow anything already in scope. Local
functions are not supported; define them at the top level.

```
update (Tick dt) m =
  nx = m.x + m.vx * dt / 1000
  ny = m.y + m.vy * dt / 1000
  { m with x = clampX nx m.r, y = clampY ny m.r }
```

**Constructors** are capitalized names and need no declaration: `Tick 16`,
`Down 10 20`, `Ready`. They carry data and are taken apart by pattern
matching.

**Records** hold named fields. `{ r with … }` copies a record with some
fields replaced (the fields must already exist). The base can be a field path,
so you can update a nested record: `{ m.p with x = 2 }`.

```
init = { x = 200, y = 200 }
moved = { init with x = 100 }
answer = init.x + init.y
```

**Lists** hold any number of values. `::` prepends (right-associative), and
patterns take lists apart: `[]`, fixed shapes like `[a, b]`, and
`(x :: rest)` for head and tail. `map`, `filter`, `length`, and `range` are
built in — they take named functions, so "draw one circle per item" is a
`map` in `view`:

```
sum [] = 0
sum (x :: rest) = x + sum rest

view m =
  clear "#111"
  map dot (range 1 m.count)

dot n = circle (n * 30) 50 10
```

**Expressions**: numbers, strings, `true` / `false`, arithmetic
(`+ - * /`), comparison (`< > ==`), unary minus, and
`if … then … else …` (an expression, always with both branches). `+` adds two
numbers or joins two strings — the operands must be the same type; the other
operators are numbers only. Unary minus binds looser than a function call, so
`-abs x` means `-(abs x)`; write `f (-1)` to pass a negative argument.

```
sign n = if n < 0 then -1 else 1
```

`abs n` gives the magnitude of a number and `clamp value low high` keeps a
number within a range (`low` must not exceed `high`).

**Drawing.** `view` returns draw commands. An indented block of several
expressions becomes a list, so a view body is just commands in order:
`clear color`, `fill color`, `stroke color`, `lineWidth n`,
`circle x y r`, `rect x y w h`, `text s x y`. Use `toText` to display
non-string values.

```
view m =
  clear "#111"
  fill "#6cf"
  circle m.x m.y 20
  text (toText m.x) 10 390
```

**The loop.** `init` is the starting model. `update message model` returns
the next model; messages are `Tick dt` (each animation frame, dt in ms) and
`Down x y` (pointer down). `view model` returns what to draw. `update` must
match every message it receives; to ignore the ones you don't handle (a click
in a `Tick`-only program, say), end with a catch-all clause like
`update _ m = m`.

## Running a program

```html
<canvas id="c" width="400" height="400"></canvas>
<script type="module">
  import { evaluate, start } from "./dist/index.mjs"

  const program = evaluate(sourceCode)
  start(document.getElementById("c"), program, { pointer: true, animate: true })
</script>
```

`evaluate(source)` compiles and returns the program's bindings; compile
errors throw with line, column, and a source excerpt. `start(canvas,
program, options)` runs the loop and returns `{ dispatch, render, getModel,
stop }`. A runtime error in `update` or `view` is drawn onto the canvas as
well as thrown, so a mistake is visible without opening the console.

## Development

```sh
bun test         # run the test suite
bun run check    # type-check (tsc, strict)
bun run build    # bundle to dist/ (tsdown)
bun run format   # lint & format (biome)
```

Architecture notes for working on the compiler live in
[CLAUDE.md](CLAUDE.md).

## Non-goals (so far)

- **Lambdas, nested indentation, keyboard events, random numbers** — the
  language grows a form only when a real program needs it. Lists and local
  bindings graduated this way; these have not yet.
- The permanent refusals (static types, FP abstraction, monads) are design
  decisions, recorded above.
