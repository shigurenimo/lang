import { builtinNames } from "../runtime/builtins"
import type { Definition, Expression, LocalBinding, Pattern, Program, RecordField } from "./ast"
import { isConstructorName } from "./ast"
import { checkProgram } from "./check"
import { CompileError, explain } from "./error"
import { describeToken, type Keyword, type SymbolToken, type Token, tokenize } from "./tokenize"

// --- Token state ---

type State = {
  tokens: Token[]
  index: number
}

function makeState(tokens: Token[]): State {
  return { tokens, index: 0 }
}

function peek(state: State) {
  return state.tokens[state.index]
}

function advance(state: State) {
  const token = state.tokens[state.index]
  state.index += 1
  return token
}

function isAtEnd(state: State) {
  return state.index >= state.tokens.length
}

function fail(state: State, expected: string): never {
  const token = peek(state)
  if (token !== undefined) {
    throw new CompileError(`${expected} but found ${describeToken(token)}`, token)
  }
  const last = state.tokens[state.tokens.length - 1]
  throw new CompileError(
    `${expected} but the line ended`,
    last === undefined ? undefined : { line: last.line, column: last.end },
  )
}

function checkSymbol(state: State, value: SymbolToken) {
  const token = peek(state)
  return token?.type === "symbol" && token.value === value
}

function matchSymbol(state: State, value: SymbolToken) {
  if (!checkSymbol(state, value)) {
    return false
  }
  advance(state)
  return true
}

function expectSymbol(state: State, value: SymbolToken) {
  if (!matchSymbol(state, value)) {
    fail(state, `Expected "${value}"`)
  }
}

function matchKeyword(state: State, value: Keyword) {
  const token = peek(state)
  if (token?.type === "keyword" && token.value === value) {
    advance(state)
    return true
  }
  return false
}

function expectKeyword(state: State, value: Keyword) {
  if (!matchKeyword(state, value)) {
    fail(state, `Expected "${value}"`)
  }
}

function expectIdentifier(state: State, what: string): Token & { type: "identifier" } {
  const token = peek(state)
  if (token?.type !== "identifier") {
    fail(state, `Expected ${what}`)
  }
  advance(state)
  return token as Token & { type: "identifier" }
}

function expectFieldName(state: State) {
  const token = expectIdentifier(state, "a field name")
  if (token.value === "__proto__") {
    throw new CompileError('"__proto__" cannot be used as a field name', token)
  }
  return token.value
}

// --- Expressions ---

export function parseExpression(source: string): Expression {
  try {
    return parseWholeExpression(makeState(tokenize(source)))
  } catch (error) {
    throw explain(error, source)
  }
}

function parseWholeExpression(state: State): Expression {
  const expression = parseIf(state)
  if (!isAtEnd(state)) {
    fail(state, "Expected the line to end")
  }
  return expression
}

function parseIf(state: State): Expression {
  if (matchKeyword(state, "if")) {
    const condition = parseIf(state)
    expectKeyword(state, "then")
    const thenBranch = parseIf(state)
    expectKeyword(state, "else")
    const elseBranch = parseIf(state)
    return { kind: "if", condition, thenBranch, elseBranch }
  }
  return parseBinary(state, 0)
}

const precedence: Record<string, number> = {
  or: 1,
  and: 2,
  is: 3,
  contains: 3,
  "<": 3,
  ">": 3,
  "<=": 3,
  ">=": 3,
  "::": 4,
  "+": 5,
  "-": 5,
  "*": 6,
  "/": 6,
  mod: 6,
}

// 二項演算子は記号 ("+" など) とキーワード ("and" / "or" / "is") の両方がある
function binaryOperator(state: State): string | null {
  const token = peek(state)
  if (token === undefined) {
    return null
  }
  // 他言語の癖への誘導。この言語の比較は "is" / "is not"。式の続きの位置に
  // 現れる "=" も比較のつもりなので同じく誘導する (定義や束縛の "=" は
  // 式を読む前に消費されていて、ここには来ない)
  if (token.type === "symbol" && token.value === "==") {
    throw new CompileError('Write "is" instead of "==" to compare values', token)
  }
  if (token.type === "symbol" && token.value === "!=") {
    throw new CompileError('Write "is not" instead of "!=" to compare values', token)
  }
  if (token.type === "symbol" && token.value === "=") {
    throw new CompileError('To compare values write "is" — "=" only defines a name', token)
  }
  if (token.type === "symbol" || token.type === "keyword") {
    return precedence[token.value] === undefined ? null : token.value
  }
  return null
}

function parseBinary(state: State, minPrecedence: number): Expression {
  let left = parseCall(state)

  while (true) {
    let operator = binaryOperator(state)
    if (operator === null) {
      break
    }

    const current = precedence[operator]!
    if (current < minPrecedence) {
      break
    }

    advance(state)
    // "is not" は2語で1つの演算子。"a is not b" は不等、否定の値が右に
    // 欲しいときだけ "a is (not b)" と括る
    const next = peek(state)
    if (operator === "is" && next?.type === "identifier" && next.value === "not") {
      advance(state)
      operator = "is not"
    }

    // "::" は右結合 (1 :: 2 :: rest)。それ以外は左結合
    const nextMin = operator === "::" ? current : current + 1
    const right = parseBinary(state, nextMin)
    left = { kind: "binary", operator, left, right }
  }

  return left
}

function parseCall(state: State): Expression {
  const start = peek(state)
  const callee = parseField(state)

  if (!startsExpression(peek(state))) {
    return callee
  }

  const args: Expression[] = []
  while (startsExpression(peek(state))) {
    args.push(parseField(state))
  }

  return {
    kind: "call",
    callee,
    args,
    line: start?.line ?? 0,
    column: start?.column ?? 0,
  }
}

function parseField(state: State): Expression {
  let expression = parsePrimary(state)
  while (matchSymbol(state, ".")) {
    expression = {
      kind: "field",
      target: expression,
      name: expectFieldName(state),
    }
  }
  return expression
}

function parsePrimary(state: State): Expression {
  const token = peek(state)
  if (token === undefined) {
    fail(state, "Expected an expression")
  }
  advance(state)

  if (token.type === "identifier") {
    if (token.value === "_") {
      return { kind: "hole", line: token.line, column: token.column }
    }
    return {
      kind: "name",
      name: token.value,
      line: token.line,
      column: token.column,
    }
  }

  if (token.type === "number") {
    return { kind: "number", value: token.value }
  }

  if (token.type === "string") {
    return { kind: "string", value: token.value }
  }

  if (token.type === "keyword" && (token.value === "true" || token.value === "false")) {
    return { kind: "boolean", value: token.value === "true" }
  }

  // 中置語を前置で書いたときの誘導 (contains value list 時代の癖)
  if (token.type === "keyword" && token.value === "contains") {
    throw new CompileError(
      'Write "list contains value" — "contains" goes between its operands',
      token,
    )
  }
  if (token.type === "keyword" && token.value === "mod") {
    throw new CompileError('Write "a mod b" — "mod" goes between its operands', token)
  }

  if (token.type === "symbol") {
    if (token.value === "-") {
      return { kind: "negate", operand: parseCall(state) }
    }

    if (token.value === "(") {
      const expression = parseIf(state)
      expectSymbol(state, ")")
      return expression
    }

    if (token.value === "{") {
      return parseRecord(state)
    }

    if (token.value === "[") {
      return parseList(state)
    }
  }

  state.index -= 1
  fail(state, "Expected an expression")
}

function parseList(state: State): Expression {
  if (matchSymbol(state, "]")) {
    return { kind: "list", items: [] }
  }
  const items = [parseIf(state)]
  while (matchSymbol(state, ",")) {
    items.push(parseIf(state))
  }
  expectSymbol(state, "]")
  return { kind: "list", items }
}

function parseRecord(state: State): Expression {
  if (matchSymbol(state, "}")) {
    return { kind: "record", fields: [] }
  }

  const first = expectIdentifier(state, "a field name or a record to update")

  // Read an optional field path (`m.p.q`) off the leading identifier so a
  // record update can start from a nested field, not just a bare name.
  let base: Expression = {
    kind: "name",
    name: first.value,
    line: first.line,
    column: first.column,
  }
  let hasPath = false
  while (matchSymbol(state, ".")) {
    hasPath = true
    base = { kind: "field", target: base, name: expectFieldName(state) }
  }

  const seen = new Set<string>()

  if (matchKeyword(state, "with")) {
    const fields = [parseRecordField(state, seen)]
    while (matchSymbol(state, ",")) {
      fields.push(parseRecordField(state, seen))
    }
    expectSymbol(state, "}")
    return { kind: "update", base, fields }
  }

  if (hasPath) {
    fail(state, 'Expected "with"')
  }

  if (first.value === "__proto__") {
    throw new CompileError('"__proto__" cannot be used as a field name', first)
  }

  seen.add(first.value)
  expectFieldColon(state, first.value)
  const fields: RecordField[] = [{ name: first.value, value: parseIf(state) }]
  while (matchSymbol(state, ",")) {
    fields.push(parseRecordField(state, seen))
  }

  expectSymbol(state, "}")
  return { kind: "record", fields }
}

function parseRecordField(state: State, seen: Set<string>): RecordField {
  const token = expectIdentifier(state, "a field name")
  if (token.value === "__proto__") {
    throw new CompileError('"__proto__" cannot be used as a field name', token)
  }
  // 同じフィールドを2度書くと JS のオブジェクトリテラルでは黙って後勝ち
  // になる。タイポの取り違えを黙って通さないよう、ここで止める
  if (seen.has(token.value)) {
    throw new CompileError(`The field "${token.value}" appears twice in this record`, token)
  }
  seen.add(token.value)
  expectFieldColon(state, token.value)
  return { name: token.value, value: parseIf(state) }
}

// フィールドは ":"。Elm や旧構文の癖の "=" は ":" へ誘導する
function expectFieldColon(state: State, name: string) {
  const token = peek(state)
  if (token?.type === "symbol" && token.value === "=") {
    throw new CompileError(`Record fields use ":", not "=" — write "${name}: ..."`, token)
  }
  expectSymbol(state, ":")
}

function startsExpression(token: Token | undefined) {
  if (token === undefined) {
    return false
  }

  if (token.type === "identifier" || token.type === "number" || token.type === "string") {
    return true
  }

  if (token.type === "keyword") {
    return token.value === "true" || token.value === "false"
  }

  return (
    token.type === "symbol" && (token.value === "(" || token.value === "{" || token.value === "[")
  )
}

// --- Patterns ---

export function parsePatterns(source: string): {
  name: string
  patterns: Pattern[]
} {
  try {
    return parseDefinitionHead(makeState(tokenize(source)))
  } catch (error) {
    throw explain(error, source)
  }
}

function parseDefinitionHead(state: State) {
  const name = expectIdentifier(state, "a definition name")
  if (name.value === "_") {
    throw new CompileError('"_" cannot be a definition name', name)
  }
  if (isConstructorName(name.value)) {
    throw new CompileError(
      `Definition names must start with a lowercase letter, but got "${name.value}"`,
      name,
    )
  }
  if (checkSymbol(state, ".")) {
    throw new CompileError(fieldAssignmentMessage(name.value), name)
  }

  const bound = new Set<string>()
  const patterns: Pattern[] = []
  while (!isAtEnd(state)) {
    patterns.push(parsePattern(state, bound))
  }

  return { name: name.value, patterns }
}

function parsePattern(state: State, bound: Set<string>): Pattern {
  const token = peek(state)
  if (token === undefined) {
    fail(state, "Expected a pattern")
  }

  if (token.type === "identifier") {
    advance(state)
    if (token.value === "_") {
      return { kind: "wildcard" }
    }

    if (isConstructorName(token.value)) {
      return { kind: "constructor", name: token.value, args: [] }
    }

    if (builtinNames.has(token.value)) {
      throw new CompileError(
        `"${token.value}" is a built-in function and cannot be used as a pattern name`,
        token,
      )
    }

    if (bound.has(token.value)) {
      throw new CompileError(`"${token.value}" is already bound in this pattern`, token)
    }
    bound.add(token.value)
    return { kind: "name", name: token.value }
  }

  if (token.type === "number") {
    advance(state)
    return { kind: "number", value: token.value }
  }

  if (token.type === "symbol" && token.value === "-") {
    advance(state)
    const number = peek(state)
    if (number?.type !== "number") {
      fail(state, 'Expected a number after "-"')
    }
    advance(state)
    return { kind: "number", value: -number.value }
  }

  if (token.type === "string") {
    advance(state)
    return { kind: "string", value: token.value }
  }

  if (token.type === "keyword" && (token.value === "true" || token.value === "false")) {
    advance(state)
    return { kind: "boolean", value: token.value === "true" }
  }

  if (token.type === "symbol" && token.value === "(") {
    return parseParenPattern(state, bound)
  }

  if (token.type === "symbol" && token.value === "[") {
    return parseListPattern(state, bound)
  }

  fail(state, "Expected a pattern")
}

function parseListPattern(state: State, bound: Set<string>): Pattern {
  expectSymbol(state, "[")
  if (matchSymbol(state, "]")) {
    return { kind: "list", items: [] }
  }
  const items = [parsePattern(state, bound)]
  while (matchSymbol(state, ",")) {
    items.push(parsePattern(state, bound))
  }
  expectSymbol(state, "]")
  return { kind: "list", items }
}

// 括弧の中は「コンストラクタ+引数」か、任意のパターンの "::" 連結
function parseParenPattern(state: State, bound: Set<string>): Pattern {
  expectSymbol(state, "(")
  const first = parseConsOperand(state, bound)

  if (first.kind === "name" && !checkSymbol(state, "::") && !checkSymbol(state, ")")) {
    // "(tick x)" — 小文字の名前をコンストラクタのように使っている
    throw new CompileError(
      `Constructor names start with an uppercase letter, but got "${first.name}"`,
      peek(state),
    )
  }

  if (matchSymbol(state, "::")) {
    const pattern = withConsTail(state, bound, first)
    expectSymbol(state, ")")
    return pattern
  }

  expectSymbol(state, ")")
  return first
}

// "::" の右側 (右結合なので再帰)
function withConsTail(state: State, bound: Set<string>, head: Pattern): Pattern {
  const tailStart = peek(state)
  const tail = parseConsOperand(state, bound)
  if (matchSymbol(state, "::")) {
    return { kind: "cons", head, tail: withConsTail(state, bound, tail) }
  }
  if (!canMatchList(tail)) {
    throw new CompileError('The right side of "::" in a pattern must match a list', tailStart)
  }
  return { kind: "cons", head, tail }
}

function canMatchList(pattern: Pattern): boolean {
  return (
    pattern.kind === "wildcard" ||
    pattern.kind === "name" ||
    pattern.kind === "list" ||
    pattern.kind === "cons"
  )
}

// "::" のオペランドになれるパターン。大文字ならコンストラクタ+引数
function parseConsOperand(state: State, bound: Set<string>): Pattern {
  const token = peek(state)
  if (token?.type === "identifier" && isConstructorName(token.value)) {
    return parseConstructorPattern(state, bound)
  }
  return parsePattern(state, bound)
}

function parseConstructorPattern(state: State, bound: Set<string>): Pattern {
  const name = expectIdentifier(state, "a constructor name")

  const args: Pattern[] = []
  while (!checkSymbol(state, ")") && !checkSymbol(state, "::")) {
    if (isAtEnd(state)) {
      fail(state, `Expected ")" to close the "${name.value}" pattern`)
    }
    args.push(parsePattern(state, bound))
  }

  return { kind: "constructor", name: name.value, args }
}

// --- Programs ---

type Row = {
  line: number
  indent: number
  tokens: Token[]
}

export function parseProgram(source: string): Program {
  try {
    const program = parseRows(toRows(source))
    checkProgram(program)
    return program
  } catch (error) {
    throw explain(error, source)
  }
}

function toRows(source: string): Row[] {
  const rows: Row[] = []
  // 閉じていない開き括弧のスタック。空でない間は次の物理行を同じ論理行に
  // 併合する — レコードとリストはこれで複数行に書ける (レイアウトは自由)
  const open: (Token & { type: "symbol" })[] = []

  source
    .replace(/\r\n/g, "\n")
    .split("\n")
    .forEach((text, index) => {
      const line = index + 1
      const indentText = text.slice(0, text.length - text.trimStart().length)
      const tab = indentText.indexOf("\t")
      if (tab !== -1) {
        throw new CompileError("Indent with spaces, not tabs", {
          line,
          column: tab + 1,
        })
      }

      const tokens = tokenize(text, line)
      if (tokens.length === 0) {
        return
      }

      const joining = open.length > 0
      for (const token of tokens) {
        if (token.type !== "symbol") {
          continue
        }
        if (token.value === "(" || token.value === "[" || token.value === "{") {
          open.push(token)
        } else if (token.value === ")" || token.value === "]" || token.value === "}") {
          open.pop()
        }
      }

      if (joining) {
        rows[rows.length - 1]!.tokens.push(...tokens)
      } else {
        rows.push({ line, indent: indentText.length, tokens })
      }
    })

  const unclosed = open[0]
  if (unclosed !== undefined) {
    throw new CompileError(`This "${unclosed.value}" is never closed`, unclosed)
  }

  return rows
}

function parseRows(rows: Row[]): Program {
  const definitions: Definition[] = []
  let index = 0

  while (index < rows.length) {
    const row = rows[index]!
    const first = row.tokens[0]!

    if (row.indent > 0) {
      throw new CompileError(
        "Unexpected indentation — this line does not belong to any definition",
        first,
      )
    }

    const equals = row.tokens.findIndex((token) => token.type === "symbol" && token.value === "=")
    if (equals === -1) {
      const last = row.tokens[row.tokens.length - 1]!
      throw new CompileError('Expected "=" in this definition', {
        line: row.line,
        column: last.end,
      })
    }
    if (equals === 0) {
      throw new CompileError('Expected a definition name before "="', first)
    }

    const { name, patterns } = parseDefinitionHead(makeState(row.tokens.slice(0, equals)))
    if (builtinNames.has(name)) {
      throw new CompileError(`"${name}" is a built-in function and cannot be redefined`, first)
    }

    const bodyTokens = row.tokens.slice(equals + 1)
    let body: Expression

    if (bodyTokens.length > 0) {
      body = parseWholeExpression(makeState(bodyTokens))
      index += 1
    } else {
      const block = parseBlock(rows, index + 1, name)
      body = block.body
      index = block.nextIndex
    }

    definitions.push(
      patterns.length === 0
        ? { kind: "value", name, line: row.line, body }
        : {
            kind: "function",
            name,
            line: row.line,
            clauses: [{ patterns, body, line: row.line }],
          },
    )
  }

  return mergeClauses(definitions)
}

function parseBlock(rows: Row[], startIndex: number, name: string) {
  const bindings: LocalBinding[] = []
  const items: Expression[] = []
  let index = startIndex
  let blockIndent = 0

  while (index < rows.length) {
    const row = rows[index]!
    if (row.indent === 0) {
      break
    }
    if (blockIndent === 0) {
      blockIndent = row.indent
    }
    if (row.indent !== blockIndent) {
      throw new CompileError(
        `Expected ${blockIndent} spaces of indentation, like the line above`,
        row.tokens[0]!,
      )
    }

    const binding = parseLocalBinding(row)
    if (binding !== null) {
      if (items.length > 0) {
        throw new CompileError(
          `Local bindings must come before the result — move "${binding.name}" up`,
          binding,
        )
      }
      bindings.push(binding)
    } else {
      items.push(parseWholeExpression(makeState(row.tokens)))
    }
    index += 1
  }

  if (items.length === 0) {
    if (bindings.length > 0) {
      throw new CompileError(
        `Expected a result expression after the local bindings of "${name}"`,
        bindings[bindings.length - 1],
      )
    }
    const previous = rows[startIndex - 1]!
    const last = previous.tokens[previous.tokens.length - 1]!
    throw new CompileError(`Expected an indented body after "${name} ="`, {
      line: previous.line,
      column: last.end,
    })
  }

  const result = items.length === 1 ? items[0]! : { kind: "sequence" as const, items }
  return {
    body: bindings.length === 0 ? result : { kind: "block" as const, bindings, result },
    nextIndex: index,
  }
}

// ブロック行が "name = 式" の形ならローカル束縛として読む。式の行なら null
function parseLocalBinding(row: Row): LocalBinding | null {
  const equals = topLevelEqualsIndex(row.tokens)
  if (equals === -1) {
    return null
  }

  const first = row.tokens[0]!
  if (first.type !== "identifier") {
    return null
  }

  if (equals !== 1) {
    const second = row.tokens[1]
    if (second?.type === "symbol" && second.value === ".") {
      throw new CompileError(fieldAssignmentMessage(first.value), first)
    }
    throw new CompileError(
      `Local functions are not supported — define "${first.value}" at the top level`,
      first,
    )
  }

  if (first.value === "_") {
    throw new CompileError('"_" cannot be a local name', first)
  }
  if (isConstructorName(first.value)) {
    throw new CompileError(
      `Local names must start with a lowercase letter, but got "${first.value}"`,
      first,
    )
  }
  if (builtinNames.has(first.value)) {
    throw new CompileError(`"${first.value}" is a built-in function and cannot be redefined`, first)
  }

  const rest = row.tokens.slice(2)
  if (rest.length === 0) {
    const equalsToken = row.tokens[1]!
    throw new CompileError('Expected an expression after "="', {
      line: equalsToken.line,
      column: equalsToken.end,
    })
  }

  return {
    name: first.value,
    value: parseWholeExpression(makeState(rest)),
    line: first.line,
    column: first.column,
  }
}

// "m.x = 1" のようなフィールドへの代入に共通のメッセージ。シャドーイングは
// 禁止なので、同じ名前ではなく新しい名前への束縛を提案する
function fieldAssignmentMessage(name: string): string {
  return `Records are immutable — a field cannot be assigned. Bind a new name instead, like "next = { ${name} with ... }"`
}

// 波括弧の中を飛ばした、ブロック行としての "=" の位置。旧構文 { x = 1 } を
// 含む行を束縛や「ローカル関数」と誤読せず、":" への誘導エラーまで運ぶ
function topLevelEqualsIndex(tokens: Token[]): number {
  let depth = 0
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!
    if (token.type !== "symbol") continue
    if (token.value === "{") depth += 1
    else if (token.value === "}") depth -= 1
    else if (token.value === "=" && depth === 0) return i
  }
  return -1
}

function mergeClauses(definitions: Definition[]): Program {
  const byName = new Map<string, Definition>()
  const merged: Definition[] = []

  for (const definition of definitions) {
    const existing = byName.get(definition.name)

    if (existing === undefined) {
      byName.set(definition.name, definition)
      merged.push(definition)
      continue
    }

    if (existing.kind === "function" && definition.kind === "function") {
      const arity = existing.clauses[0]?.patterns.length
      const clause = definition.clauses[0]!
      if (clause.patterns.length !== arity) {
        throw new CompileError(
          `Every clause of "${definition.name}" must take the same number of arguments — ` +
            `line ${existing.line} takes ${arity}, but this clause takes ${clause.patterns.length}`,
          { line: clause.line, column: 1 },
        )
      }
      for (const prior of existing.clauses) {
        if (subsumes(prior.patterns, clause.patterns)) {
          throw new CompileError(
            `This clause of "${definition.name}" can never match — the clause on line ${prior.line} already covers it`,
            { line: clause.line, column: 1 },
          )
        }
      }
      existing.clauses.push(clause)
      continue
    }

    throw new CompileError(`"${definition.name}" is already defined on line ${existing.line}`, {
      line: definition.line,
      column: 1,
    })
  }

  return { definitions: merged }
}

// 先行する節のパターン列 a が、後続の節 b を完全に覆う (b が決して選ばれない)
// かを保守的に判定する。見逃し (誤って通す) は許容、誤検出は不可
function subsumes(a: Pattern[], b: Pattern[]): boolean {
  return a.every((pattern, index) => subsumesPattern(pattern, b[index]!))
}

function subsumesPattern(a: Pattern, b: Pattern): boolean {
  if (a.kind === "wildcard" || a.kind === "name") {
    return true
  }
  if (a.kind === "number" || a.kind === "string" || a.kind === "boolean") {
    return b.kind === a.kind && b.value === a.value
  }
  if (a.kind === "constructor") {
    return (
      b.kind === "constructor" &&
      b.name === a.name &&
      b.args.length === a.args.length &&
      subsumes(a.args, b.args)
    )
  }
  if (a.kind === "list") {
    return b.kind === "list" && b.items.length === a.items.length && subsumes(a.items, b.items)
  }
  return b.kind === "cons" && subsumesPattern(a.head, b.head) && subsumesPattern(a.tail, b.tail)
}
