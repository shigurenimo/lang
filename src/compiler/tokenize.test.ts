import { describe, expect, test } from "vitest"

import { CompileError } from "./error"
import { tokenize } from "./tokenize"

const kinds = (source: string) => tokenize(source).map((token) => [token.type, token.value])

describe("tokenize", () => {
  test("tokenizes a record update expression", () => {
    expect(kinds("{ m with x: m.x + 1 }")).toEqual([
      ["symbol", "{"],
      ["identifier", "m"],
      ["keyword", "with"],
      ["identifier", "x"],
      ["symbol", ":"],
      ["identifier", "m"],
      ["symbol", "."],
      ["identifier", "x"],
      ["symbol", "+"],
      ["number", 1],
      ["symbol", "}"],
    ])
  })

  test('lexes "::" as one token, apart from the field ":"', () => {
    expect(kinds("h :: t")).toEqual([
      ["identifier", "h"],
      ["symbol", "::"],
      ["identifier", "t"],
    ])
    expect(kinds("x: 1")).toEqual([
      ["identifier", "x"],
      ["symbol", ":"],
      ["number", 1],
    ])
  })

  test("records line, column and end of each token", () => {
    expect(tokenize("f x = 12")).toEqual([
      { type: "identifier", value: "f", line: 1, column: 1, end: 2 },
      { type: "identifier", value: "x", line: 1, column: 3, end: 4 },
      { type: "symbol", value: "=", line: 1, column: 5, end: 6 },
      { type: "number", value: 12, raw: "12", line: 1, column: 7, end: 9 },
    ])
  })

  test("tracks lines across newlines and honors startLine", () => {
    const tokens = tokenize("a\n  b", 4)
    expect(tokens).toEqual([
      { type: "identifier", value: "a", line: 4, column: 1, end: 2 },
      { type: "identifier", value: "b", line: 5, column: 3, end: 4 },
    ])
  })

  test("skips # comments to the end of the line", () => {
    expect(kinds("x + 1 # add one\n# whole line\ny")).toEqual([
      ["identifier", "x"],
      ["symbol", "+"],
      ["number", 1],
      ["identifier", "y"],
    ])
  })

  test("tokenizes decimal number with single dot", () => {
    expect(kinds("3.14")).toEqual([["number", 3.14]])
  })

  test("rejects a number literal that overflows", () => {
    const literal = "9".repeat(400)
    expect(() => tokenize(literal)).toThrow(
      `Line 1: Number literal must be finite, but got "${literal}"`,
    )
  })

  test("stops number at second dot", () => {
    expect(kinds("1.2.x")).toEqual([
      ["number", 1.2],
      ["symbol", "."],
      ["identifier", "x"],
    ])
  })

  test("does not include trailing dot in number", () => {
    expect(kinds("42.foo")).toEqual([
      ["number", 42],
      ["symbol", "."],
      ["identifier", "foo"],
    ])
  })

  // "==" と "!=" は言語に無いが、"is" への誘導エラーのために1トークンで読む
  test("tokenizes == and != as single symbols", () => {
    expect(kinds("x == 1")).toEqual([
      ["identifier", "x"],
      ["symbol", "=="],
      ["number", 1],
    ])
    expect(kinds("x != 1")).toEqual([
      ["identifier", "x"],
      ["symbol", "!="],
      ["number", 1],
    ])
  })

  test("tokenizes <= and >= as single symbols", () => {
    expect(kinds("a <= b >= c")).toEqual([
      ["identifier", "a"],
      ["symbol", "<="],
      ["identifier", "b"],
      ["symbol", ">="],
      ["identifier", "c"],
    ])
  })

  test("tokenizes and / or / is as keywords", () => {
    expect(kinds("a and b or c is d")).toEqual([
      ["identifier", "a"],
      ["keyword", "and"],
      ["identifier", "b"],
      ["keyword", "or"],
      ["identifier", "c"],
      ["keyword", "is"],
      ["identifier", "d"],
    ])
  })

  test("reads escape sequences in strings", () => {
    expect(kinds('"a\\"b\\\\c\\nd"')).toEqual([["string", 'a"b\\c\nd']])
  })

  test("reports unclosed strings with their position", () => {
    try {
      tokenize('greet = "hello')
      throw new Error("expected a CompileError")
    } catch (error) {
      expect(error).toBeInstanceOf(CompileError)
      expect((error as CompileError).message).toContain("Unclosed string")
      expect((error as CompileError).line).toBe(1)
      expect((error as CompileError).column).toBe(9)
    }
  })

  test("does not let a string swallow the next line", () => {
    expect(() => tokenize('a = "oops\nb = 1')).toThrow("Unclosed string")
  })

  test("reports unexpected characters with their position", () => {
    try {
      tokenize("x\ny @")
      throw new Error("expected a CompileError")
    } catch (error) {
      expect(error).toBeInstanceOf(CompileError)
      expect((error as CompileError).message).toContain('Unexpected character "@"')
      expect((error as CompileError).line).toBe(2)
      expect((error as CompileError).column).toBe(3)
    }
  })
})
