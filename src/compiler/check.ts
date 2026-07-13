import { builtinNames, builtins } from "../runtime/builtins"
import { show } from "../runtime/show"
import type { Expression, FunctionDefinition, Pattern, Program } from "./ast"
import { childrenOf, isConstructorName } from "./ast"
import { CompileError, type Position } from "./error"
import { suggest } from "./suggest"

type Context = {
  scope: Set<string>
  locals: Set<string>
  valueLines: Map<string, number>
  arities: Map<string, number>
  // 値定義 (引数なし = 一度だけ評価される) の本体を検査中ならその名前
  valueName: string | null
  // 検査中の値定義より前に定義済みの値。valueName が null の間は使われない
  defined: Set<string>
  // 関数が (他の関数を経由して) 参照するトップレベル値の集合
  reachedValues: (name: string) => Set<string>
}

export function checkProgram(program: Program): void {
  const functions = new Set<string>()
  const functionDefinitions = new Map<string, FunctionDefinition>()
  const valueLines = new Map<string, number>()
  const arities = new Map<string, number>()
  for (const definition of program.definitions) {
    if (definition.kind === "function") {
      functions.add(definition.name)
      functionDefinitions.set(definition.name, definition)
      arities.set(definition.name, definition.clauses[0]?.patterns.length ?? 0)
    } else {
      valueLines.set(definition.name, definition.line)
    }
  }

  const reachedValues = (name: string) =>
    valuesReachedBy(name, functionDefinitions, valueLines, new Set())

  const defined = new Set<string>()
  for (const definition of program.definitions) {
    if (definition.kind === "value") {
      checkScreen(definition.name, definition.body, definition.line)
      if (definition.name === "init") {
        checkSingleResult("init", definition.body, definition.line)
      }
      checkExpression(definition.body, {
        scope: new Set([...functions, ...defined]),
        locals: new Set(),
        valueLines,
        arities,
        valueName: definition.name,
        defined,
        reachedValues,
      })
      defined.add(definition.name)
      continue
    }

    for (const clause of definition.clauses) {
      if (definition.name === "update") {
        checkSingleResult("update", clause.body, clause.line)
      }
      const locals = new Set<string>()
      for (const pattern of clause.patterns) {
        collectBindings(pattern, locals)
      }
      checkExpression(clause.body, {
        scope: new Set([...functions, ...valueLines.keys(), ...locals]),
        locals,
        valueLines,
        arities,
        valueName: null,
        defined,
        reachedValues,
      })
    }
  }
}

// 関数 name の本体から (他の関数を辿って) 届くトップレベル値の集合。
// 値の本体が関数を参照したとき、その関数がまだ定義されていない値に触れる
// なら、ロード時に生の ReferenceError になる前に静的に止めるために使う
function valuesReachedBy(
  name: string,
  functionDefinitions: Map<string, FunctionDefinition>,
  valueLines: Map<string, number>,
  visiting: Set<string>,
): Set<string> {
  const reached = new Set<string>()
  const definition = functionDefinitions.get(name)
  if (definition === undefined || visiting.has(name)) {
    return reached
  }
  visiting.add(name)

  const referenced = new Set<string>()
  for (const clause of definition.clauses) {
    const locals = new Set<string>()
    for (const pattern of clause.patterns) {
      collectBindings(pattern, locals)
    }
    collectNameReferences(clause.body, locals, referenced)
  }

  for (const reference of referenced) {
    if (valueLines.has(reference)) {
      reached.add(reference)
      continue
    }
    for (const value of valuesReachedBy(reference, functionDefinitions, valueLines, visiting)) {
      reached.add(value)
    }
  }

  return reached
}

// 式の中で参照される名前を集める (ローカル束縛は除く)。名前とスコープを
// 増やすブロック以外は childrenOf の機械的な再帰で足りる
function collectNameReferences(
  expression: Expression,
  locals: Set<string>,
  out: Set<string>,
): void {
  if (expression.kind === "name") {
    if (!locals.has(expression.name)) {
      out.add(expression.name)
    }
    return
  }

  if (expression.kind === "block") {
    const extended = new Set(locals)
    for (const binding of expression.bindings) {
      collectNameReferences(binding.value, extended, out)
      extended.add(binding.name)
    }
    collectNameReferences(expression.result, extended, out)
    return
  }

  for (const child of childrenOf(expression)) {
    collectNameReferences(child, locals, out)
  }
}

function checkExpression(expression: Expression, context: Context): void {
  switch (expression.kind) {
    case "name":
      checkName(expression.name, expression, context)
      return
    case "number":
    case "string":
    case "boolean":
      return
    case "negate":
      checkExpression(expression.operand, context)
      return
    case "call":
      checkCallee(expression)
      checkExpression(expression.callee, context)
      if (expression.callee.kind === "name") {
        checkArity(expression.callee, expression.args.length, context)
        checkFrozenRandom(expression.callee, context)
      }
      // 空欄 (_) は呼び出しの直接引数としてだけ合法。ここで再帰を跳ばす
      for (const argument of expression.args) {
        if (argument.kind !== "hole") {
          checkExpression(argument, context)
        }
      }
      return
    case "hole":
      throw new CompileError(
        '"_" can only be a pattern or a blank argument in a call like "filter (onPad pad _) drops"',
        expression,
      )
    case "binary":
      checkExpression(expression.left, context)
      checkExpression(expression.right, context)
      return
    case "if":
      checkExpression(expression.condition, context)
      checkExpression(expression.thenBranch, context)
      checkExpression(expression.elseBranch, context)
      return
    case "record":
      for (const field of expression.fields) {
        checkExpression(field.value, context)
      }
      return
    case "update":
      checkExpression(expression.base, context)
      for (const field of expression.fields) {
        checkExpression(field.value, context)
      }
      return
    case "field":
      checkExpression(expression.target, context)
      return
    case "sequence":
    case "list":
      for (const item of expression.items) {
        checkExpression(item, context)
      }
      return
    case "block": {
      const scope = new Set(context.scope)
      const locals = new Set(context.locals)
      const extended = { ...context, scope, locals }
      for (const binding of expression.bindings) {
        checkExpression(binding.value, extended)
        if (scope.has(binding.name)) {
          throw new CompileError(
            `"${binding.name}" is already defined — shadowing is not allowed`,
            binding,
          )
        }
        scope.add(binding.name)
        locals.add(binding.name)
      }
      checkExpression(expression.result, extended)
      return
    }
  }
}

// 複数式のボディは「リストになる」— それが欲しいのは view だけ。update や
// init で書くと次のモデルが黙ってリストになり、エラーが1フレーム遅れて別の
// 場所で出る。ここで止めて余分な行を指す
function checkSingleResult(name: string, body: Expression, line: number): void {
  const items =
    body.kind === "sequence"
      ? body.items
      : body.kind === "block" && body.result.kind === "sequence"
        ? body.result.items
        : null
  if (items === null) {
    return
  }
  const what = name === "init" ? "be one starting model" : "return one next model"
  throw new CompileError(
    `"${name}" must ${what}, but its body is ${items.length} expressions — a body of several expressions becomes a list, which only "view" wants. Bind intermediate lines like "name = ..."`,
    firstPosition(items[1]!) ?? { line, column: 1 },
  )
}

// 式の中で位置を持つ最初のノード。エラーの矢印を余分な行に向けるための最善努力
function firstPosition(expression: Expression): Position | null {
  if (expression.kind === "name" || expression.kind === "hole" || expression.kind === "call") {
    return { line: expression.line, column: expression.column }
  }

  if (expression.kind === "block" && expression.bindings.length > 0) {
    const binding = expression.bindings[0]!
    return { line: binding.line, column: binding.column }
  }

  for (const child of childrenOf(expression)) {
    const position = firstPosition(child)
    if (position !== null) {
      return position
    }
  }
  return null
}

// screen の宣言がリテラルなら、ロード時ガードを待たずここで弾く (安く静的に
// できるものは静的に)。式の場合は何もせず start() の実行時ガードに委ねる
function checkScreen(name: string, body: Expression, line: number): void {
  if (name !== "screen") {
    return
  }
  const literal = screenLiteral(body)
  if (literal === null) {
    return
  }
  const value = literal.value
  if (value !== 64 && value !== 128 && value !== 256) {
    throw new CompileError(`"screen" must be 64, 128, or 256, but got ${show(value)}`, {
      line,
      column: 1,
    })
  }
}

function screenLiteral(body: Expression): { value: number | string | boolean } | null {
  if (body.kind === "number" || body.kind === "string" || body.kind === "boolean") {
    return { value: body.value }
  }
  if (body.kind === "negate" && body.operand.kind === "number") {
    return { value: -body.operand.value }
  }
  return null
}

function checkName(name: string, position: Position, context: Context): void {
  if (builtinNames.has(name) || isConstructorName(name) || context.scope.has(name)) {
    checkLoadTimeReach(name, position, context)
    return
  }

  const line = context.valueLines.get(name)
  if (line !== undefined) {
    throw new CompileError(
      `"${name}" (line ${line}) is used before it is defined — move its definition up`,
      position,
    )
  }

  throw new CompileError(`Unknown name "${name}"${suggest(name, context.scope)}`, position)
}

// 値の本体はロード時にその場で評価される。参照している関数が (どれだけ
// 深く経由しても) まだ定義されていない値に触れるなら、生の ReferenceError
// が漏れる前にここで止める。呼ばれない枝でも保守的に拒否する
function checkLoadTimeReach(name: string, position: Position, context: Context): void {
  if (context.valueName === null) {
    return
  }
  for (const value of context.reachedValues(name)) {
    if (context.defined.has(value)) {
      continue
    }
    const line = context.valueLines.get(value)
    throw new CompileError(
      `"${name}" uses "${value}" (line ${line}), which is not yet defined when "${context.valueName}" is computed — move "${value}" above "${context.valueName}"`,
      position,
    )
  }
}

// Rejects calling a value that can never be a function — `5 10 20` parses as a
// call with a number callee, which would otherwise fail as a raw JS error.
function checkCallee(call: Extract<Expression, { kind: "call" }>): void {
  const noun = uncallableNoun(call.callee.kind)
  if (noun === undefined) {
    return
  }

  const hint =
    call.callee.kind === "number"
      ? " — if you meant a negative argument, wrap it in parentheses like (f (-5))"
      : ""
  throw new CompileError(`Cannot call ${noun} like a function${hint}`, {
    line: call.line,
    column: call.column,
  })
}

function uncallableNoun(kind: Expression["kind"]): string | undefined {
  switch (kind) {
    case "number":
      return "a number"
    case "string":
      return "a string"
    case "boolean":
      return "a boolean"
    case "record":
    case "update":
      return "a record"
    case "sequence":
    case "list":
      return "a list"
    case "negate":
    case "binary":
      return "the result of an operator"
    default:
      return undefined
  }
}

// 値は一度しか計算されないので、その本体で random を呼ぶと1回の出目が
// 凍結される。直接呼び出しはここで拒否し、ヘルパー経由は実行時ガードが捕まえる
function checkFrozenRandom(callee: Extract<Expression, { kind: "name" }>, context: Context): void {
  if (callee.name !== "random" || context.valueName === null) {
    return
  }
  throw new CompileError(
    `"${context.valueName}" is computed once — "random" here would freeze a single roll. Give "${context.valueName}" a parameter to make it a function, or roll inside "update".`,
    callee,
  )
}

function checkArity(
  callee: Extract<Expression, { kind: "name" }>,
  got: number,
  context: Context,
): void {
  const expected = expectedArity(callee.name, context)
  if (expected !== undefined && expected !== got) {
    throw new CompileError(
      `"${callee.name}" takes ${expected} argument${expected === 1 ? "" : "s"}, but got ${got}`,
      callee,
    )
  }
}

function expectedArity(name: string, context: Context): number | undefined {
  if (context.locals.has(name)) {
    return undefined
  }

  if (builtinNames.has(name)) {
    const builtin = (builtins as Record<string, unknown>)[name]
    return typeof builtin === "function" ? builtin.length : undefined
  }

  return context.arities.get(name)
}

function collectBindings(pattern: Pattern, names: Set<string>): void {
  if (pattern.kind === "name") {
    names.add(pattern.name)
  }
  if (pattern.kind === "constructor") {
    for (const argument of pattern.args) {
      collectBindings(argument, names)
    }
  }
  if (pattern.kind === "list") {
    for (const item of pattern.items) {
      collectBindings(item, names)
    }
  }
  if (pattern.kind === "cons") {
    collectBindings(pattern.head, names)
    collectBindings(pattern.tail, names)
  }
}
