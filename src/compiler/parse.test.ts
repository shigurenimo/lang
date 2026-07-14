import { describe, expect, test } from "vitest"

import { parseExpression, parsePatterns, parseProgram } from "./parse"

describe("parseExpression", () => {
  test("parses calls with field-level arguments", () => {
    expect(parseExpression("circle m.x m.y 20")).toMatchObject({
      kind: "call",
      callee: { kind: "name", name: "circle" },
      args: [
        { kind: "field", target: { kind: "name", name: "m" }, name: "x" },
        { kind: "field", target: { kind: "name", name: "m" }, name: "y" },
        { kind: "number", value: 20 },
      ],
    })
  })

  test("keeps binary precedence", () => {
    expect(parseExpression("1 + 2 * 3")).toMatchObject({
      kind: "binary",
      operator: "+",
      left: { kind: "number", value: 1 },
      right: {
        kind: "binary",
        operator: "*",
        left: { kind: "number", value: 2 },
        right: { kind: "number", value: 3 },
      },
    })
  })

  test("binds or below and, and both below comparison", () => {
    expect(parseExpression("a or 1 < x and x < 9")).toMatchObject({
      kind: "binary",
      operator: "or",
      left: { kind: "name", name: "a" },
      right: {
        kind: "binary",
        operator: "and",
        left: { kind: "binary", operator: "<" },
        right: { kind: "binary", operator: "<" },
      },
    })
  })

  test("and / or stop the argument list of a call", () => {
    expect(parseExpression("landed d and onPad pad d")).toMatchObject({
      kind: "binary",
      operator: "and",
      left: {
        kind: "call",
        callee: { kind: "name", name: "landed" },
        args: [{ kind: "name", name: "d" }],
      },
      right: {
        kind: "call",
        callee: { kind: "name", name: "onPad" },
        args: [
          { kind: "name", name: "pad" },
          { kind: "name", name: "d" },
        ],
      },
    })
  })

  test("parses <= and >= at comparison precedence", () => {
    expect(parseExpression("a + 1 <= b * 2")).toMatchObject({
      kind: "binary",
      operator: "<=",
      left: { kind: "binary", operator: "+" },
      right: { kind: "binary", operator: "*" },
    })
  })

  test("parses is and the two-word is not", () => {
    expect(parseExpression("nd is opp")).toMatchObject({
      kind: "binary",
      operator: "is",
      left: { kind: "name", name: "nd" },
      right: { kind: "name", name: "opp" },
    })

    expect(parseExpression("a is not b")).toMatchObject({
      kind: "binary",
      operator: "is not",
      left: { kind: "name", name: "a" },
      right: { kind: "name", name: "b" },
    })

    // 否定した値と比べたいときだけ括る
    expect(parseExpression("a is (not b)")).toMatchObject({
      kind: "binary",
      operator: "is",
      right: {
        kind: "call",
        callee: { kind: "name", name: "not" },
        args: [{ kind: "name", name: "b" }],
      },
    })
  })

  test("parses contains and mod as infix words", () => {
    expect(parseExpression("body contains c")).toMatchObject({
      kind: "binary",
      operator: "contains",
      left: { kind: "name", name: "body" },
      right: { kind: "name", name: "c" },
    })

    // 左に呼び出し、右に値。呼び出しの引数集めは中置語で止まる
    expect(parseExpression("tailOf body contains nh")).toMatchObject({
      kind: "binary",
      operator: "contains",
      left: { kind: "call", callee: { kind: "name", name: "tailOf" } },
    })

    // mod は * / と同じ強さで、+ より強い
    expect(parseExpression("h.x + d.dx mod 16")).toMatchObject({
      kind: "binary",
      operator: "+",
      right: { kind: "binary", operator: "mod" },
    })
  })

  test("guides the prefix spelling of contains and mod", () => {
    expect(() => parseExpression("contains c body")).toThrow(
      'Write "list contains value" — "contains" goes between its operands',
    )
    expect(() => parseExpression("mod a b")).toThrow(
      'Write "a mod b" — "mod" goes between its operands',
    )
  })

  test("guides == and != and a comparison = toward is", () => {
    expect(() => parseExpression("x == 1")).toThrow('Write "is" instead of "==" to compare values')
    expect(() => parseExpression("x != 1")).toThrow(
      'Write "is not" instead of "!=" to compare values',
    )
    expect(() => parseProgram("pick x = if x = 1 then 2 else 3")).toThrow(
      'To compare values write "is" — "=" only defines a name',
    )
  })

  test("calls the result of a parenthesized call instead of merging arguments", () => {
    expect(parseExpression("(f x) y")).toMatchObject({
      kind: "call",
      callee: {
        kind: "call",
        callee: { kind: "name", name: "f" },
        args: [{ kind: "name", name: "x" }],
      },
      args: [{ kind: "name", name: "y" }],
    })
  })

  test("parses unary minus", () => {
    expect(parseExpression("-m.x")).toMatchObject({
      kind: "negate",
      operand: {
        kind: "field",
        target: { kind: "name", name: "m" },
        name: "x",
      },
    })

    expect(parseExpression("2 - -1")).toMatchObject({
      kind: "binary",
      operator: "-",
      left: { kind: "number", value: 2 },
      right: { kind: "negate", operand: { kind: "number", value: 1 } },
    })

    expect(parseExpression("-x * y")).toMatchObject({
      kind: "binary",
      operator: "*",
      left: { kind: "negate", operand: { kind: "name", name: "x" } },
    })
  })

  test("unary minus negates the whole call, not just the callee", () => {
    expect(parseExpression("-absOf b.vy")).toMatchObject({
      kind: "negate",
      operand: {
        kind: "call",
        callee: { kind: "name", name: "absOf" },
        args: [
          {
            kind: "field",
            target: { kind: "name", name: "b" },
            name: "vy",
          },
        ],
      },
    })
  })

  test("parses if, records, updates and empty records", () => {
    expect(parseExpression("if x is 1 then 2 else 3")).toMatchObject({
      kind: "if",
      condition: { kind: "binary", operator: "is" },
    })

    expect(parseExpression("{ x: 1, y: 2 }")).toMatchObject({
      kind: "record",
      fields: [
        { name: "x", value: { kind: "number", value: 1 } },
        { name: "y", value: { kind: "number", value: 2 } },
      ],
    })

    expect(parseExpression("{ m with x: 1 }")).toMatchObject({
      kind: "update",
      base: { kind: "name", name: "m" },
      fields: [{ name: "x", value: { kind: "number", value: 1 } }],
    })

    expect(parseExpression("{ m.p with x: 2 }")).toMatchObject({
      kind: "update",
      base: {
        kind: "field",
        target: { kind: "name", name: "m" },
        name: "p",
      },
      fields: [{ name: "x", value: { kind: "number", value: 2 } }],
    })

    expect(parseExpression("{}")).toMatchObject({ kind: "record", fields: [] })
  })

  test("records the position of names", () => {
    expect(parseExpression("f x")).toMatchObject({
      callee: { name: "f", line: 1, column: 1 },
      args: [{ name: "x", line: 1, column: 3 }],
    })
  })

  test("rejects __proto__ as a field name", () => {
    expect(() => parseExpression("{ __proto__: 1 }")).toThrow("__proto__")
    expect(() => parseExpression("{ m with __proto__: 1 }")).toThrow("__proto__")
    expect(() => parseExpression("m.__proto__")).toThrow("__proto__")
  })

  test("describes unexpected input", () => {
    expect(() => parseExpression("f x )")).toThrow('Expected the line to end but found ")"')
    expect(() => parseExpression("f (")).toThrow("Expected an expression but the line ended")
    expect(() => parseExpression("{ x: }")).toThrow('Expected an expression but found "}"')
  })
})

describe("parseExpression lists", () => {
  test("parses list literals and cons chains", () => {
    expect(parseExpression("[1, 2, 3]")).toMatchObject({
      kind: "list",
      items: [{ value: 1 }, { value: 2 }, { value: 3 }],
    })
    expect(parseExpression("[]")).toMatchObject({ kind: "list", items: [] })
    // :: は右結合で、+ より弱い
    expect(parseExpression("1 + 1 :: 2 :: rest")).toMatchObject({
      kind: "binary",
      operator: "::",
      left: { kind: "binary", operator: "+" },
      right: {
        kind: "binary",
        operator: "::",
        left: { kind: "number", value: 2 },
        right: { kind: "name", name: "rest" },
      },
    })
  })
})

describe("parsePatterns", () => {
  test("parses literal, wildcard and constructor patterns", () => {
    expect(parsePatterns('f _ 1 -2 "hi" true (Pair x (Just y))')).toEqual({
      name: "f",
      patterns: [
        { kind: "wildcard" },
        { kind: "number", value: 1 },
        { kind: "number", value: -2 },
        { kind: "string", value: "hi" },
        { kind: "boolean", value: true },
        {
          kind: "constructor",
          name: "Pair",
          args: [
            { kind: "name", name: "x" },
            {
              kind: "constructor",
              name: "Just",
              args: [{ kind: "name", name: "y" }],
            },
          ],
        },
      ],
    })
  })

  test("rejects a name bound twice in one clause", () => {
    expect(() => parsePatterns("f x x")).toThrow('"x" is already bound')
    expect(() => parsePatterns("f (Pair a a)")).toThrow('"a" is already bound')
  })

  test("rejects uppercase and wildcard definition names", () => {
    expect(() => parsePatterns("Foo x")).toThrow(
      "Definition names must start with a lowercase letter",
    )
    expect(() => parsePatterns("_ x")).toThrow('"_" cannot be a definition name')
  })

  test("parses list and cons patterns", () => {
    expect(parsePatterns("f [] [a, b] (x :: rest)")).toEqual({
      name: "f",
      patterns: [
        { kind: "list", items: [] },
        {
          kind: "list",
          items: [
            { kind: "name", name: "a" },
            { kind: "name", name: "b" },
          ],
        },
        {
          kind: "cons",
          head: { kind: "name", name: "x" },
          tail: { kind: "name", name: "rest" },
        },
      ],
    })

    expect(parsePatterns("f ((Just x) :: rest)")).toEqual({
      name: "f",
      patterns: [
        {
          kind: "cons",
          head: {
            kind: "constructor",
            name: "Just",
            args: [{ kind: "name", name: "x" }],
          },
          tail: { kind: "name", name: "rest" },
        },
      ],
    })
  })

  test("rejects cons tails that can never be lists", () => {
    expect(() => parsePatterns("f (x :: 1)")).toThrow(
      'The right side of "::" in a pattern must match a list',
    )
    expect(() => parsePatterns("f (x :: Tick 1)")).toThrow(
      'The right side of "::" in a pattern must match a list',
    )
    expect(() => parsePatterns("f (x :: y :: false)")).toThrow(
      'The right side of "::" in a pattern must match a list',
    )
  })

  test("rejects builtin names as pattern names", () => {
    expect(() => parsePatterns("f circle")).toThrow(
      '"circle" is a built-in function and cannot be used as a pattern name',
    )
  })

  test("rejects lowercase constructor patterns and unclosed parens", () => {
    expect(() => parsePatterns("f (tick x)")).toThrow("Constructor names")
    expect(() => parsePatterns("f (Tick x")).toThrow('Expected ")" to close the "Tick" pattern')
  })
})

describe("parseProgram", () => {
  test("groups function clauses and turns an indented body into a sequence", () => {
    const source = `
init =
  { x: 80, y: 80 }

update (Tick dt) m =
  { m with x: m.x + dt }

update (Down x y) m =
  { m with x: x, y: y }

view m =
  clear "#111"
  fill "#6cf"
  circle m.x m.y 20
`.trim()

    const program = parseProgram(source)
    expect(program.definitions).toHaveLength(3)
    expect(program.definitions.map((definition) => definition.name)).toEqual([
      "init",
      "update",
      "view",
    ])

    const update = program.definitions[1]!
    expect(update.kind).toBe("function")
    if (update.kind === "function") {
      expect(update.clauses).toHaveLength(2)
    }

    const view = program.definitions[2]!
    if (view.kind === "function") {
      expect(view.clauses[0]?.body).toMatchObject({
        kind: "sequence",
        items: [
          { kind: "call", callee: { name: "clear" } },
          { kind: "call", callee: { name: "fill" } },
          { kind: "call", callee: { name: "circle" } },
        ],
      })
    }
  })

  test("does not split on = inside strings", () => {
    expect(parseProgram("isOne x = if x is 1 then true else false").definitions).toHaveLength(1)

    expect(parseProgram('f "a=b" = 1').definitions[0]).toMatchObject({
      kind: "function",
      clauses: [{ patterns: [{ kind: "string", value: "a=b" }] }],
    })
  })

  test("allows comments anywhere", () => {
    const source = `
# the model
init = 0

double x = x * 2 # doubled
`.trim()
    expect(parseProgram(source).definitions.map((d) => d.name)).toEqual(["init", "double"])
  })

  test("parses local bindings before the result", () => {
    const program = parseProgram("f x =\n  a = x + 1\n  b = a * 2\n  a + b")
    const f = program.definitions[0]!
    if (f.kind === "function") {
      expect(f.clauses[0]?.body).toMatchObject({
        kind: "block",
        bindings: [
          { name: "a", value: { kind: "binary", operator: "+" } },
          { name: "b", value: { kind: "binary", operator: "*" } },
        ],
        result: { kind: "binary", operator: "+" },
      })
    }
  })

  test("local bindings compose with a draw-list result", () => {
    const source = 'view m =\n  shade = "rgb(0, " + toText m + ", 0)"\n  clear "#111"\n  fill shade'
    const view = parseProgram(source).definitions[0]!
    if (view.kind === "function") {
      expect(view.clauses[0]?.body).toMatchObject({
        kind: "block",
        bindings: [{ name: "shade" }],
        result: { kind: "sequence" },
      })
    }
  })

  test("explains every malformed local-binding shape", () => {
    expect(() => parseProgram('f x =\n  clear "#111"\n  a = 1\n  a')).toThrow(
      'Local bindings must come before the result — move "a" up',
    )
    expect(() => parseProgram("f x =\n  a = 1")).toThrow(
      'Expected a result expression after the local bindings of "f"',
    )
    expect(() => parseProgram("f x =\n  g y = y\n  g x")).toThrow(
      'Local functions are not supported — define "g" at the top level',
    )
    expect(() => parseProgram("f x =\n  a =\n  1")).toThrow('Expected an expression after "="')
    expect(() => parseProgram("f x =\n  Foo = 1\n  1")).toThrow(
      'Local names must start with a lowercase letter, but got "Foo"',
    )
    expect(() => parseProgram("f x =\n  clear = 1\n  clear")).toThrow(
      '"clear" is a built-in function and cannot be redefined',
    )
  })

  test("rejects shadowing by local bindings", () => {
    expect(() => parseProgram("f x =\n  x = 1\n  x")).toThrow(
      '"x" is already defined — shadowing is not allowed',
    )
    expect(() => parseProgram("f x =\n  a = 1\n  a = 2\n  a")).toThrow(
      '"a" is already defined — shadowing is not allowed',
    )
    expect(() => parseProgram("top = 1\nf x =\n  top = 2\n  top")).toThrow(
      '"top" is already defined — shadowing is not allowed',
    )
  })

  test("reports a missing = at the end of the line", () => {
    expect(() => parseProgram("view m")).toThrow('Expected "=" in this definition')
  })

  test("rejects duplicate definitions in both directions", () => {
    expect(() => parseProgram("x = 1\nx = 2")).toThrow('"x" is already defined on line 1')
    expect(() => parseProgram("x = 1\nx y = 2")).toThrow('"x" is already defined on line 1')
    expect(() => parseProgram("f y = 2\nf = 1")).toThrow('"f" is already defined on line 1')
  })

  test("rejects clauses with different arities", () => {
    expect(() => parseProgram("f x y = 1\nf x = 2")).toThrow(
      'Every clause of "f" must take the same number of arguments — line 1 takes 2, but this clause takes 1',
    )
  })

  test("rejects redefining a builtin", () => {
    expect(() => parseProgram("circle x = x")).toThrow(
      '"circle" is a built-in function and cannot be redefined',
    )
  })

  test("checks the number of arguments of every resolvable call", () => {
    expect(() => parseProgram("view m = circle m.x m.y")).toThrow(
      '"circle" takes 3 arguments, but got 2',
    )
    expect(() => parseProgram("f x y = x\nmain = f 1")).toThrow('"f" takes 2 arguments, but got 1')
    expect(() => parseProgram("f x = x\nmain = f 1 2")).toThrow('"f" takes 1 argument, but got 2')
    expect(() => parseProgram("v = clamp 1 2")).toThrow('"clamp" takes 3 arguments, but got 2')
  })

  test("skips the arity check when a pattern name shadows a function", () => {
    const source = "f x y = x\napply g = g 1 2\nmain = apply f"
    expect(parseProgram(source).definitions).toHaveLength(3)
  })

  test("explains indentation problems", () => {
    expect(() => parseProgram("init = 1\n  stray")).toThrow("Unexpected indentation")
    expect(() => parseProgram("\tinit = 1")).toThrow("Indent with spaces, not tabs")
    expect(() => parseProgram('view m =\n  clear "#111"\n   circle 1 2 3')).toThrow(
      "Expected 2 spaces of indentation",
    )
    expect(() => parseProgram("f =")).toThrow('Expected an indented body after "f ="')
  })

  test("rejects unknown names and suggests near misses", () => {
    expect(() => parseProgram("view m = circl m.x m.y 20")).toThrow(
      'Unknown name "circl". Did you mean "circle"?',
    )
    expect(() => parseProgram("init = somethingElse")).toThrow('Unknown name "somethingElse"')
    expect(() => parseProgram("f m = { q with x: 1 }")).toThrow('Unknown name "q"')
    expect(() => parseProgram("init = _")).toThrow(
      '"_" can only be a pattern or a blank argument in a call like "filter (onPad pad _) drops"',
    )
  })

  test("blanks are legal only as direct call arguments", () => {
    // 呼び出しの直接引数なら合法 (個数はアリティと一致していること)
    expect(
      parseProgram("onPad pad d = pad <= d and d <= pad + 32\nf pad = onPad pad _").definitions,
    ).toHaveLength(2)

    expect(() => parseProgram("v = _ + 1")).toThrow('"_" can only be a pattern or a blank')
    expect(() => parseProgram("v = [_]")).toThrow('"_" can only be a pattern or a blank')
    expect(() => parseProgram("v = { x: _ }")).toThrow('"_" can only be a pattern or a blank')
    expect(() => parseProgram("f x = if _ then 1 else 2")).toThrow(
      '"_" can only be a pattern or a blank',
    )
    // 空欄込みでも引数の総数はアリティに一致しなければならない
    expect(() => parseProgram("add x y = x + y\ng = add _")).toThrow(
      '"add" takes 2 arguments, but got 1',
    )
  })

  test("rejects random inside a value definition", () => {
    expect(() => parseProgram("spot = { x: random 0 16 }")).toThrow(
      '"spot" is computed once — "random" here would freeze a single roll. Give "spot" a parameter to make it a function, or roll inside "update".',
    )
    expect(() => parseProgram("v =\n  r = random 0 9\n  r + 1")).toThrow('"v" is computed once')
    // 関数の本体では自由
    expect(parseProgram("roll _ = random 0 9").definitions).toHaveLength(1)
  })

  test("rejects a literal screen that is not 64, 128, or 256", () => {
    expect(() => parseProgram("screen = 100")).toThrow(
      '"screen" must be 64, 128, or 256, but got 100',
    )
    expect(() => parseProgram('screen = "big"')).toThrow(
      '"screen" must be 64, 128, or 256, but got "big"',
    )
    expect(() => parseProgram("screen = true")).toThrow(
      '"screen" must be 64, 128, or 256, but got true',
    )
    expect(() => parseProgram("screen = -1")).toThrow(
      '"screen" must be 64, 128, or 256, but got -1',
    )
    // 妥当なリテラルと、リテラルでない式は通す (式は実行時ガードに委ねる)
    expect(parseProgram("screen = 128").definitions).toHaveLength(1)
    expect(parseProgram("screen = 64 * 2").definitions).toHaveLength(1)
  })

  test("reports the line of a bad screen literal", () => {
    expect(() => parseProgram("init = 1\nscreen = 100")).toThrow("Line 2")
  })

  test("rejects a clause that a preceding clause already covers", () => {
    expect(() => parseProgram("f 1 = 1\nf 1 = 2")).toThrow(
      'This clause of "f" can never match — the clause on line 1 already covers it',
    )
    expect(() => parseProgram("f x = 1\nf 1 = 2")).toThrow(
      'This clause of "f" can never match — the clause on line 1 already covers it',
    )
    expect(() => parseProgram("f (Just x) = 1\nf (Just 1) = 2")).toThrow("can never match")
  })

  test("allows distinct clauses that never subsume each other", () => {
    expect(parseProgram("f 1 = 1\nf 2 = 2").definitions).toHaveLength(1)
    expect(parseProgram("f (Just 1) = 1\nf (Just 2) = 2").definitions).toHaveLength(1)
    const update = "update (Tick dt) m = m\nupdate (Down x y) m = m\nupdate _ m = m"
    expect(parseProgram(update).definitions).toHaveLength(1)
  })

  test("rejects a multi-expression body in update or init", () => {
    expect(() => parseProgram("update (Tick dt) m =\n  circle 1 2 3\n  { m with x: 1 }")).toThrow(
      '"update" must return one next model, but its body is 2 expressions — a body of several expressions becomes a list, which only "view" wants. Bind intermediate lines like "name = ..."',
    )
    expect(() => parseProgram('init =\n  clear "#000"\n  { x: 1 }')).toThrow(
      '"init" must be one starting model, but its body is 2 expressions',
    )
    // 矢印は2つ目の式の行を指す
    expect(() => parseProgram("update _ m =\n  m\n  m")).toThrow("Line 3")
    // 束縛 + 複数式も同じく止まる
    expect(() =>
      parseProgram("update (Tick dt) m =\n  nx = m.x + 1\n  circle 1 2 3\n  { m with x: nx }"),
    ).toThrow('"update" must return one next model')
  })

  test("allows single-result update bodies with or without bindings", () => {
    const withBinding = "update (Tick dt) m =\n  nx = m.x + 1\n  { m with x: nx }"
    expect(parseProgram(`init = { x: 1 }\n${withBinding}`).definitions).toHaveLength(2)
    // view は今までどおり複数式がリストになる
    const view = 'view m =\n  clear "#000"\n  circle 1 2 3'
    expect(parseProgram(view).definitions).toHaveLength(1)
  })

  test("rejects using a value before its definition", () => {
    expect(() => parseProgram("a = b\nb = 1")).toThrow('"b" (line 2) is used before it is defined')
    expect(() => parseProgram("a = a")).toThrow("is used before it is defined")
  })

  test("allows recursion and forward references between functions", () => {
    const source = "fact 0 = 1\nfact n = n * fact (n - 1)\nmain = fact 5"
    expect(parseProgram(source).definitions).toHaveLength(2)
  })

  test("rejects calling a value that can never be a function", () => {
    expect(() => parseProgram("v = 5 10 20")).toThrow(
      "Cannot call a number like a function — if you meant a negative argument, wrap it in parentheses like (f (-5))",
    )
    expect(() => parseProgram("v = circle -5 10 20")).toThrow(
      "Cannot call a number like a function — if you meant a negative argument, wrap it in parentheses like (f (-5))",
    )
    expect(() => parseProgram('v = "hi" 1')).toThrow("Cannot call a string like a function")
    expect(() => parseProgram("v = true 1")).toThrow("Cannot call a boolean like a function")
    expect(() => parseProgram("v = { x: 1 } 2")).toThrow("Cannot call a record like a function")
    expect(() => parseProgram("v = (1 + 2) 3")).toThrow(
      "Cannot call the result of an operator like a function",
    )
    expect(() => parseProgram("v = (-1) 2")).toThrow(
      "Cannot call the result of an operator like a function",
    )
  })

  test("rejects calling a list literal like a function", () => {
    expect(() => parseProgram("v = [1, 2] 3")).toThrow("Cannot call a list like a function")
  })

  test("rejects a duplicate field in a record or an update", () => {
    expect(() => parseProgram("r = { x: 1, x: 2 }")).toThrow(
      'The field "x" appears twice in this record',
    )
    expect(() => parseProgram("r = { x: 1 }\ns = { r with x: 2, x: 3 }")).toThrow(
      'The field "x" appears twice in this record',
    )
    expect(parseProgram("r = { x: 1, y: 2 }").definitions).toHaveLength(1)
  })

  test("rejects a value that reaches a later value through a function", () => {
    expect(() => parseProgram("v = f 1\nf x = w + x\nw = 5")).toThrow(
      '"f" uses "w" (line 3), which is not yet defined when "v" is computed — move "w" above "v"',
    )
    // 関数を2枚経由しても捕まる
    expect(() => parseProgram("v = f 1\nf x = g x\ng x = w + x\nw = 5")).toThrow(
      '"f" uses "w" (line 4)',
    )
    // 関数から値の中の自分自身へ戻るサイクルも捕まる
    expect(() => parseProgram("v = f 1\nf x = v")).toThrow(
      '"f" uses "v" (line 1), which is not yet defined when "v" is computed',
    )
    // 先に定義されていれば通る
    expect(parseProgram("w = 5\nf x = w + x\nv = f 1").definitions).toHaveLength(3)
  })

  test("tracks later values through every expression container", () => {
    const source = `
v = f 1
f x =
  negative = -x
  record = if true then { value: later } else { value: negative }
  values = [{ record with value: later }.value]
  values
  later
later = 5
`.trim()

    expect(() => parseProgram(source)).toThrow(
      '"f" uses "later" (line 8), which is not yet defined when "v" is computed',
    )
  })

  test("rejects assigning to a record field", () => {
    expect(() => parseProgram("m.x = 1")).toThrow(
      'Records are immutable — a field cannot be assigned. Bind a new name instead, like "next = { m with ... }"',
    )
    expect(() => parseProgram("f m =\n  m.x = 1\n  m")).toThrow(
      "Records are immutable — a field cannot be assigned",
    )
  })

  test("still allows calling names, calls, fields and if results", () => {
    expect(parseProgram("f x = x\ng h = (if true then f else h) 1").definitions).toHaveLength(2)
  })

  test("updates a record through a field path", () => {
    const program = parseProgram("m = { p: { x: 1 } }\nv = { m.p with x: 2 }")
    expect(program.definitions).toHaveLength(2)
    expect(() => parseProgram("m = { p: { x: 1 } }\nv = { m.p x = 2 }")).toThrow('Expected "with"')
  })

  test("shows the offending line with a caret", () => {
    try {
      parseProgram("view m =\n  circl 1 2 3")
      throw new Error("expected a CompileError")
    } catch (error) {
      expect((error as Error).message).toBe(
        [
          'Line 2: Unknown name "circl". Did you mean "circle"?',
          "",
          "  2 |   circl 1 2 3",
          "        ^",
        ].join("\n"),
      )
    }
  })
})

describe("multi-line records and lists", () => {
  test("joins lines while a bracket is open, so records span lines freely", () => {
    const source = ["init =", "  { x: 0", "  , y: 3", "  }"].join("\n")
    expect(parseProgram(source).definitions[0]).toMatchObject({
      kind: "value",
      name: "init",
      body: { kind: "record", fields: [{ name: "x" }, { name: "y" }] },
    })
  })

  test("joins updates, lists, and binding values across lines", () => {
    const source = [
      "nums =",
      "  [ 1",
      "  , 2",
      "  ]",
      "grow m =",
      "  next = { m with x: m.x + 1",
      "         , y: m.y",
      "         }",
      "  next",
    ].join("\n")
    expect(parseProgram(source).definitions).toHaveLength(2)
  })

  test("reports an unclosed bracket at its opening position", () => {
    expect(() => parseProgram("r = { x: 1")).toThrow('This "{" is never closed')
    expect(() => parseProgram("v = [1, 2")).toThrow('This "[" is never closed')
    expect(() => parseProgram("f x = (x + 1")).toThrow('This "(" is never closed')

    try {
      parseProgram("init =\n  { x: 1\n  , y: 2")
      throw new Error("expected a CompileError")
    } catch (error) {
      expect((error as Error).message).toContain('Line 2: This "{" is never closed')
    }
  })

  test('guides record fields written with "=" to ":"', () => {
    expect(() => parseProgram("r = { x = 1 }")).toThrow(
      'Record fields use ":", not "=" — write "x: ..."',
    )
    expect(() => parseProgram("r = { x: 1 }\ns = { r with y = 2 }")).toThrow(
      'Record fields use ":", not "=" — write "y: ..."',
    )
  })
})
