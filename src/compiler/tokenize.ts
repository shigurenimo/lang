import { CompileError } from "./error"

export type Keyword =
  | "if"
  | "then"
  | "else"
  | "with"
  | "true"
  | "false"
  | "and"
  | "or"
  | "is"
  | "contains"
  | "mod"

export type SymbolToken =
  | "("
  | ")"
  | "{"
  | "}"
  | ","
  | "."
  | "="
  | "+"
  | "-"
  | "*"
  | "/"
  | "=="
  | "!="
  | "<"
  | ">"
  | "<="
  | ">="
  | "["
  | "]"
  | "::"
  | ":"

type TokenPosition = {
  line: number
  column: number
  end: number
}

type TokenBody =
  | { type: "identifier"; value: string }
  | { type: "number"; value: number; raw: string }
  | { type: "string"; value: string }
  | { type: "keyword"; value: Keyword }
  | { type: "symbol"; value: SymbolToken }

export type Token = TokenPosition & TokenBody

const keywords = new Set<Keyword>([
  "if",
  "then",
  "else",
  "with",
  "true",
  "false",
  "and",
  "or",
  "is",
  "contains",
  "mod",
])

export function tokenize(source: string, startLine = 1): Token[] {
  const tokens: Token[] = []
  let index = 0
  let line = startLine
  let column = 1

  const push = (token: TokenBody, width: number) => {
    tokens.push({ ...token, line, column, end: column + width })
    index += width
    column += width
  }

  while (index < source.length) {
    const char = source[index]!

    if (char === "\n") {
      index += 1
      line += 1
      column = 1
      continue
    }

    if (/\s/.test(char)) {
      index += 1
      column += 1
      continue
    }

    if (char === "#") {
      while (index < source.length && source[index] !== "\n") {
        index += 1
        column += 1
      }
      continue
    }

    if (char === '"') {
      const { value, width } = readString(source, index, line, column)
      push({ type: "string", value }, width)
      continue
    }

    if (isDigit(char)) {
      const raw = readNumber(source, index)
      const value = Number(raw)
      if (!Number.isFinite(value)) {
        throw new CompileError(`Number literal must be finite, but got "${raw}"`, {
          line,
          column,
        })
      }
      push({ type: "number", value, raw }, raw.length)
      continue
    }

    if (isIdentifierStart(char)) {
      const value = readIdentifier(source, index)
      if (keywords.has(value as Keyword)) {
        push({ type: "keyword", value: value as Keyword }, value.length)
      } else {
        push({ type: "identifier", value }, value.length)
      }
      continue
    }

    const symbol = readSymbol(source, index)
    if (symbol !== null) {
      push({ type: "symbol", value: symbol }, symbol.length)
      continue
    }

    throw new CompileError(`Unexpected character "${char}"`, { line, column })
  }

  return tokens
}

export function describeToken(token: Token): string {
  if (token.type === "string") {
    return JSON.stringify(token.value)
  }
  if (token.type === "number") {
    return `"${token.raw}"`
  }
  return `"${token.value}"`
}

function readString(source: string, start: number, line: number, column: number) {
  let value = ""
  let index = start + 1

  while (index < source.length && source[index] !== "\n") {
    const char = source[index]!

    if (char === '"') {
      return { value, width: index + 1 - start }
    }

    if (char === "\\") {
      const next = source[index + 1]
      const escaped = next === "n" ? "\n" : next === '"' || next === "\\" ? next : null
      if (escaped === null) {
        throw new CompileError(`Unsupported escape sequence "\\${next ?? ""}"`, {
          line,
          column: column + index - start,
        })
      }
      value += escaped
      index += 2
      continue
    }

    value += char
    index += 1
  }

  throw new CompileError('Unclosed string — missing the ending "', {
    line,
    column,
  })
}

function readNumber(source: string, start: number) {
  let index = start
  let hasDot = false
  while (index < source.length) {
    if (source[index] === ".") {
      if (hasDot || !isDigit(source[index + 1])) break
      hasDot = true
    } else if (!isDigit(source[index])) {
      break
    }
    index += 1
  }
  return source.slice(start, index)
}

function readIdentifier(source: string, start: number) {
  let index = start
  while (index < source.length && isIdentifierPart(source[index]!)) {
    index += 1
  }
  return source.slice(start, index)
}

const symbols = new Set<string>("(){}[],.=+-*/<>:".split(""))

function readSymbol(source: string, start: number): SymbolToken | null {
  // "==" と "!=" は言語には無いが、他言語の癖で書いたとき "is" へ誘導する
  // ためにトークンとしては読む (パーサが読めるメッセージで拒否する)
  const two = source.slice(start, start + 2)
  if (two === "==" || two === "!=" || two === "::" || two === "<=" || two === ">=") {
    return two
  }

  const one = source[start]!
  return symbols.has(one) ? (one as SymbolToken) : null
}

const reDigit = /[0-9]/
const reIdentifierStart = /[A-Za-z_]/
const reIdentifierPart = /[A-Za-z0-9_]/

function isDigit(char: string | undefined) {
  return char !== undefined && reDigit.test(char)
}

function isIdentifierStart(char: string) {
  return reIdentifierStart.test(char)
}

function isIdentifierPart(char: string) {
  return reIdentifierPart.test(char)
}
