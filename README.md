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
  { x: 200, y: 200, vx: 120 }

update (Tick dt) m =
  { m with x: m.x + m.vx * dt / 1000 }

update (Down x y) m =
  { m with x: x, y: y }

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
  record updates (`{ m with ball: … }`), the bitmap-font scoreboard, life
  pips, and a pixel skull with click-to-restart on game over.
- [catch.html](catch.html) — a retro 256x256 pixel game: falling blocks spawn
  into a list, `map (glide dt _)` moves them, `filter` splits the landed
  from the airborne, and five misses end the game. When a helper needs extra
  state (the pad position, the frame's `dt`), a blank hands it over —
  `filter (onPad m.pad _) fallen` — instead of a lambda; that is the idiom
  here.
- [bricks.html](bricks.html) — a ball-and-paddle brick breaker: hold
  left/right (or `a` / `d`) to steer, `and` chains carry every collision
  test, a two-literal-pattern recursion lays the 8x5 wall, and
  `filter (outlives b _)` drops the bricks the ball has hit. Clear the wall
  to win; lose three balls and the skull appears.
- [snake.html](snake.html) — the arcade snake on a `screen = 128` grid of
  16x16 cells. Arrow keys or WASD (`Press "left"` / `Press "a"` … / `Release`)
  steer; the head wraps
  at the walls with `mod 16`; eating a `random`-placed apple (drawn with
  `sprite`) grows the snake and scores a point; biting your own tail ends the
  game with a skull and click-to-restart. Turns buffer into a pending
  direction so a double tap can never reverse the snake into itself.
- [wave.html](wave.html) — generative art on a `screen = 128` grid: two
  layers of breathing squares built from recursive rows and columns, a
  triangle wave from `abs`, and wrapped time. No randomness, all rhythm.

## Design

Two rules drive everything:

1. **Small.** Few syntax forms, few builtins, no configuration. If a feature
   can be left out, it is. Features graduate in only when a real program
   needs them (`abs` and `clamp` earned their place in a paddle game; lists
   earned theirs when "draw N things" became unwritable; `and` / `or` /
   `<=` / `>=` earned theirs when every collision test contorted into
   `if … then false else true`).
2. **Nothing fails silently.** There is no static type system, but every
   primitive validates its inputs at runtime, so any mistake stops the program
   at the exact line it happens — with a message that shows the offending
   value the way you would have written it, and, where possible, how to fix
   it.
3. **Reads aloud.** Where a word and a symbol compete, the word wins if the
   line then reads like English: `if … then … else`, `and`, `or`, `not`,
   `is`, `is not`, `list contains value`, `a mod b`, `{ m with x: 1 }`.
   Arithmetic stays symbolic — math is already a notation. Writing `==`,
   `!=`, or a comparison `=` is not an unknown-symbol error but a pointer to
   the word this language uses.

### What this language deliberately is not

These are decisions, not omissions. Each one holds until a real program
proves it wrong.

- **Not statically typed.** A type checker would triple the compiler and put
  a wall between a beginner and their first bouncing ball. The runtime
  guards below catch every type mismatch — at the cost of catching them at
  runtime, on the executed path only. That trade is taken knowingly.
- **Not a functional programming language.** It borrows FP's *data* tools —
  pure functions, immutable records, pattern matching — and rejects FP's
  *abstraction* tools: no lambdas, no implicit currying, no point-free
  style, no operator sections. Every function has a name and a top-level
  home you can point at. Higher-order builtins like `map` take named
  functions. One concession, earned after three samples grew mirror-image
  recursions just to thread one extra value to a predicate: a call may
  leave a **blank** — `filter (onPad pad _) drops` is the function of the
  blank, with `pad` fixed. The blank is explicit, so forgetting an argument
  is still a loud error, not a silently created function; blanks do not
  work in operators (no sections), and the resulting function checks its
  argument count like any named function.
- **No monads, no Maybe/Result.** The problems monads solve are removed by
  construction instead: effects belong to the runtime (the Elm loop),
  absence is a constructor plus a pattern match, and errors stop the
  program loudly rather than traveling through it as values. A `Result`
  type would reintroduce silent failure as a feature. (Elm itself refuses
  the monad abstraction; this language goes one step further and refuses
  the chain.)
- **`random` is deliberately impure.** It is the one builtin that breaks
  `update`'s purity: calling `random lo hi` twice gives two different numbers,
  so a program's output is no longer a pure function of its messages. This is
  a chosen trade — a game that wants a scattered starfield or a random spawn
  reads far better calling `random` where it needs a number than threading a
  seed through every model. It follows from "not an FP language": purity is a
  tool here, not a law. The cost is that deterministic replay and time-travel
  debugging are off the table while it stays this way; if a program ever needs
  them, `random` gets replaced by a seeded generator carried in the model
  (`Random.step`-style), not patched. Recorded so the swap is a decision, not
  a surprise.

  A zero-argument definition is a *value*, computed once at startup — so
  `spot = { x: random 0 16 }` would freeze a single roll forever. The
  language refuses to let that happen: a direct `random` call inside a value
  is a compile error, and an indirect one (through any helper, however deep)
  is stopped at load time by a runtime guard. Give the definition a parameter
  to make it a function (`spot _ = …`, called as `spot 0`), or roll inside
  `update`. Randomness belongs to the program's life, not its shape.
- **No canvas fonts, no free resolution.** The screen is a fixed square
  grid — 64, 128, or 256, declared by the program — and every command is
  rasterized to whole pixels; `text` draws a built-in 4x5 bitmap font out
  of rects. Canvas fonts are antialiased and arbitrary resolutions invite
  subpixel smudge — with a fixed grid, crisp is a property of the engine,
  not a discipline asked of every program.
- **No `let ... in`, no expression layout rules.** Locals are plain
  `name = expression` lines at the top of a block, and the last expression
  is the result. The one layout liberty is inside brackets: while a `{`,
  `[`, or `(` is open, the following physical lines join into the same
  logical line, so a record or list can span lines in any layout (Elm's
  leading-comma style works). Everything else stays line-oriented — that
  is the reason the whole compiler stays readable in an afternoon, and no
  convenience is worth losing it.
- **No user-defined operators.** The infix words (`and`, `or`, `is`,
  `is not`, `contains`, `mod`) are grammar, promoted one at a time. A
  program cannot mint its own: calls are juxtaposition (`f x y`), so letting
  any name sit infix would make `map dot list` ambiguous between a call and
  an operator chain, and the parser would need per-name declarations to
  decide. A word is granted infix status when it takes two arguments, reads
  subject-verb-object in English, and a real sample already uses it — and
  its prefix spelling dies the same day, so there is never two ways to
  write one thing.

```
Line 2: Unknown name "circl". Did you mean "circle"?

  2 |   circl m.x m.y 20
        ^
```

Mistakes that JavaScript would let through are errors here:

| You write | You get |
|---|---|
| `"a" + 1` | `"+" expects two numbers or two strings, but got "a" and 1` |
| `a == b` | `Write "is" instead of "==" to compare values` |
| `a != b` | `Write "is not" instead of "!=" to compare values` |
| `if x = 1 then …` | `To compare values write "is" — "=" only defines a name` |
| `[1, toText] is [2, toText]` | `"is" cannot compare functions` |
| `5 10 20` | `Cannot call a number like a function` |
| `1 / 0` | `Cannot divide 1 by zero` |
| `if score then ...` | `"if" expects true or false, but got 42` |
| `1 and true` | `"and" expects true or false, but got 1` |
| `not 5` | `"not" expects true or false, but got 5` |
| `"a" <= 1` | `"<=" expects numbers, but got "a"` |
| `m.speling` | `The record { x: 1 } has no field "speling"` |
| `{ m with q: 1 }` (no `q`) | `The record { x: 1 } has no field "q"` |
| `update (Tick dt) m` on a click | `No pattern of "update" matched: (Down 10 20), { x: 200 } — add a final clause like "update _ _ = ..." to handle the rest` |
| `f -1` (meaning `f (-1)`) | `"-" expects numbers, but got <function> — if you meant a negative argument, write the call like f (-1)` |
| `1 :: 2` | `"::" expects a list on the right, but got 2` |
| `circle 10 10 (-3)` | `"circle" expects a size of 0 or more, but got -3` |
| `circle huge 10 5` (`huge` overflows) | `"circle" expects a finite number, but got Infinity` |
| `clear "#zzz"` | `"clear" expects a color like "#0f172a" or "rgb(...)", but got "#zzz"` |
| `clear "red"` | `"clear" expects a color like "#0f172a" or "rgb(...)", but got "red"` |
| `text 42 10 20` | `"text" expects a string, but got 42 — convert it with "toText"` |
| `textWidth 5` | `"textWidth" expects a string, but got 5` |
| `toText [toText]` | `"toText" cannot convert a function` |
| `screen = 100` | `"screen" must be 64, 128, or 256, but got 100` |
| `f 1 = 1` then `f 1 = 2` | `This clause of "f" can never match — the clause on line 1 already covers it` |
| `spot = { x: random 0 16 }` | `"spot" is computed once — "random" here would freeze a single roll. Give "spot" a parameter to make it a function, or roll inside "update".` |
| `double 1 2` | `"double" takes 1 argument, but got 2` |
| `v = _ + 1` | `"_" can only be a pattern or a blank argument in a call like "filter (onPad pad _) drops"` |
| `(onPad pad _) a b` | `"onPad … _" takes 1 argument, but got 2` |
| `5 mod 0` | `"mod" expects a non-zero divisor, but got 0` |
| `mod a b` | `Write "a mod b" — "mod" goes between its operands` |
| `contains c body` | `Write "list contains value" — "contains" goes between its operands` |
| `sqrt (-1)` | `"sqrt" expects 0 or more, but got -1` |
| `random 5 1` | `"random" needs low <= high, but got 5 and 1` |
| `sprite ["Xo"] 0 0` | `"sprite" rows may only contain "X", "." or spaces, but got "o"` |
| `{ x: 1, x: 2 }` | `The field "x" appears twice in this record` |
| `{ x = 1 }` | `Record fields use ":", not "=" — write "x: ..."` |
| `{ x: 1` (no `}`) | `This "{" is never closed` |
| `[1, 2] 3` | `Cannot call a list like a function` |
| `v = 5` then `g x = v x` | `Cannot call "v" like a function — it is 5` (at the call) |
| `view = 1` | `The program "view" must be a function` |
| `update = 1` | `The program "update" must be a function` |
| `m.x = 1` | `Records are immutable — a field cannot be assigned. Bind a new name instead, like "next = { m with ... }"` |
| `map 5 []` | `"map" expects a function, but got 5` |
| `map add []` where `add` takes two arguments | `"map" expects its function to take 1 argument, but got one taking 2 arguments` |
| `[] contains toText` | `"is" cannot compare functions` |
| an `update` body of two result lines | `"update" must return one next model, but its body is 2 expressions — a body of several expressions becomes a list, which only "view" wants. Bind intermediate lines like "name = ..."` |
| `chase x = chase (x + 1)` runs | `"chase" recursed too deeply — no clause stopped the recursion. Check that a base clause matches and the arguments move toward it` |
| `range 0 1000000` | `"range" cannot create more than 1000000 items, but got 0 to 1000000` |
| `range 9007199254740992 9007199254740994` | `"range" cannot step by 1 from 9007199254740992` |
| `view` returns `{ kind: "clear" }` | `"view" must return draw commands, but got { kind: "clear" }` — only commands built by `clear`/`circle`/… count, a record that merely looks like one is refused |
| `v = f 1` before `w = 5`, where `f` uses `w` | `"f" uses "w" (line 3), which is not yet defined when "v" is computed — move "w" above "v"` |

`is` compares records and constructor values structurally:
`{ x: 1 } is { x: 1 }` is `true`, and `is not` is its negation.

## Language tour

**Definitions** bind a name to a value or a function. Names start with a
lowercase letter or `_`; `_` by itself is reserved for wildcard patterns and
blank arguments. Uppercase names are constructors. `#` starts a comment.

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

bounce (Tick dt) m = { m with x: m.x + dt }
bounce (Down x y) m = { m with x: x, y: y }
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
  { m with x: clampX nx m.r, y: clampY ny m.r }
```

**Constructors** are capitalized names and need no declaration: `Tick 16`,
`Down 10 20`, `Ready`. They carry data and are taken apart by pattern
matching.

**Records** hold named fields, written `name: value` (`:` is the field mark;
`=` only defines and binds). `{ r with … }` copies a record with some fields
replaced (the fields must already exist). The base can be a field path, so you
can update a nested record: `{ m.p with x: 2 }`.

```
init = { x: 200, y: 200 }
moved = { init with x: 100 }
answer = init.x + init.y
```

While a bracket is open, lines join — a record or list that outgrows one
line spans several, in any layout:

```
freshGame =
  { ball: { x: 128, y: 64 }
  , paddle: 100
  , score: 0
  , lives: 3
  }
```

**Lists** hold any number of values. `::` prepends (right-associative), and
patterns take lists apart: `[]`, fixed shapes like `[a, b]`, and
`(x :: rest)` for head and tail. `map`, `filter`, `fold f start list`
(`f` receives the accumulated value then the item), `length`, and `range`
are built in, and `list contains value` (structural equality) is an infix
word like `is`. The higher-order builtins take named functions with the
matching arity (`map` / `filter`: one argument, `fold`: two), so "draw one
circle per item" is a `map` in `view`.

When the named function needs context, fill it in with a **blank**:
`filter (onPad pad _) drops` fixes `pad` now and passes each drop into the
`_` later. A call with blanks is the function of its blanks — the fixed
arguments are computed once, when the function is made, and calling it with
the wrong number of values fails like any arity mistake
(`"onPad … _" takes 1 argument, but got 2`). Blanks only work as call
arguments — not in operators, and never implicitly: `onPad pad` without the
blank is still an error.

```
sum [] = 0
sum (x :: rest) = x + sum rest

view m =
  clear "#111"
  map dot (range 1 m.count)

dot n = circle (n * 30) 50 10
```

**Expressions**: numbers, strings, `true` / `false`, arithmetic
(`+ - * /` and `a mod b`, which binds like `*`), ordering (`< > <= >=`),
equality `is` / `is not` (structural), membership `list contains value`,
boolean `and` / `or`, unary minus, and `if … then … else …` (an expression,
always with both branches). `+` adds two numbers or joins two strings — the
operands must be the same type; the ordering comparisons are numbers only.
`and` / `or` take boolean operands, bind looser than comparison
(`0 <= x and x < 9` needs no parentheses, `and` binds tighter than `or`), and
short-circuit — the right side is not evaluated when the left side already
decides. `not` is a builtin function; `is not` is one two-word operator, so
comparing against a negated value needs parentheses: `a is (not b)`.

```
sign n = if n < 0 then -1 else 1
inside x = 0 <= x and x <= 255
moved a b = a is not b
```

`abs n` gives the magnitude, `clamp value low high` keeps a number within a
range, `min a b` / `max a b` pick the smaller or larger, `floor` and `round`
snap to whole numbers, `a mod b` is the euclidean remainder (never negative),
`sin d` / `cos d` take degrees, and `sqrt` refuses negatives.

**Numbers.** `floor n` rounds toward negative infinity. `sqrt n` needs `n >= 0`.
Number literals must be finite; an excessively large literal is rejected
instead of silently becoming `Infinity`.
`a mod b` is the *euclidean* remainder — the result is always `0` or more, so
`(-1) mod 4` is `3`, which is what you want when wrapping a position around the
screen. `sin d` and `cos d` take *degrees*, so `sin 90` is `1`. `random lo hi`
returns a float in `[lo, hi)` (so `lo` is possible, `hi` is not; equal bounds
return `lo`). It is the one impure builtin — for a whole number combine it with
`floor`, as in `floor (random 0 5)` for one of `0..4`.
`range from to` advances by exactly 1, refuses bounds where floating-point
precision cannot make that step, and creates at most 1,000,000 items.

**Drawing.** `view` returns draw commands. An indented block of several
expressions becomes a list, so a view body is just commands in order:
`clear color`, `fill color`, `circle x y r`, `rect x y w h` (a filled
rectangle), `frame x y w h` (a 1px outline in the current fill color),
`sprite rows x y` (a dot-image), and `text s x y`. Use `toText` to display
non-string values; functions, even inside lists or records, are refused. `text`
draws a 4x5 bitmap font and has no lowercase glyphs, so lowercase letters
render as their uppercase form. `textWidth s` gives the pixel width that string
will take, so centering is `(screen - textWidth s) / 2` instead of a
hand-counted magic number.

A `frame` whose rounded width or height is zero draws nothing. Circles are
rasterized only across visible screen rows, so a large off-screen radius does
not turn into an unbounded scanline loop.

Colors are hex (`#rgb` or `#rrggbb`) or comma-separated `rgb(...)` /
`rgba(...)` / `hsl(...)` / `hsla(...)` strings with finite channel values.
Named colors like `"red"` are rejected — a fantasy console is hex culture, and
the canvas would silently keep the old color on a typo like `"redd"` rather
than fail. Every coordinate and size must also be a finite number: an
`Infinity` or `NaN` (say from an overflow inside the model) is stopped at the
drawing builtin, not quietly dropped by the canvas.

`sprite` takes a list of strings and paints one pixel per `"X"`
cell in the current fill color; `"."` and spaces are transparent. Any other
character stops the program.

```
heart = [".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."]

view m =
  clear "#000"
  fill "#f43f5e"
  sprite heart 10 10
```

```
view m =
  clear "#111"
  fill "#6cf"
  circle m.x m.y 20
  text (toText m.x) 10 30
```

**The loop.** `init` is the starting model. `update message model` returns
the next model; messages are `Tick dt` (each animation frame, dt in ms),
`Down x y` (pointer down), and `Press key` / `Release key` (a keyboard key
went down or up). The key is a short lowercase string: arrows are `"left"`,
`"right"`, `"up"`, `"down"`; named keys are `"space"`, `"enter"`, `"escape"`;
single characters come through lowercased (`"a"`, `"1"`). Held-key OS repeats
and lone modifier keys (Shift, Ctrl, …) are not delivered. `view model`
returns what to draw. `update` must match every message it receives; to ignore
the ones you don't handle (a keypress in a `Tick`-only program, say), end with
a catch-all clause like `update _ m = m`.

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
stop }`. Options are `animate` (default off), `pointer` (default on), and
`keys` (default on — subscribes to keyboard events on the page). `stop`
unsubscribes from everything. A runtime error in `update` or `view` is drawn
onto the canvas as well as thrown, so a mistake is visible without opening the
console.

## Development

```sh
bun run test     # run the test suite (vite-plus / Vitest)
bun run check    # type-check (tsc, strict)
bun run build    # bundle to dist/ (tsdown)
bun run lint     # lint (vite-plus / Oxlint)
bun run format   # format (vite-plus / Oxfmt)
```

Architecture notes for working on the compiler live in
[CLAUDE.md](CLAUDE.md).

## Non-goals (so far)

- **Lambdas, nested indentation** — the language grows a form only when a real
  program needs it. Lists, local bindings, keyboard events (`Press`/`Release`),
  and `random` graduated this way; these have not yet.
- **Sound** — retro games deserve beeps, but audio is a subsystem of its own
  (commands, timing, a second guard surface). It waits for the same
  grows-when-needed rule as everything else.
- The permanent refusals (static types, FP abstraction, monads) are design
  decisions, recorded above.
