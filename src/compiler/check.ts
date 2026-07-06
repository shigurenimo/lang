import { builtinNames } from "../runtime/builtins"
import type { Expression, Pattern, Program } from "./ast"
import { isConstructorName } from "./ast"
import { CompileError, type Position } from "./error"

export function checkProgram(program: Program): void {
  const functions = new Set<string>()
  const valueLines = new Map<string, number>()
  for (const definition of program.definitions) {
    if (definition.kind === "function") {
      functions.add(definition.name)
    } else {
      valueLines.set(definition.name, definition.line)
    }
  }

  const defined = new Set<string>()
  for (const definition of program.definitions) {
    if (definition.kind === "value") {
      checkExpression(
        definition.body,
        new Set([...functions, ...defined]),
        valueLines,
      )
      defined.add(definition.name)
      continue
    }

    for (const clause of definition.clauses) {
      const scope = new Set([...functions, ...valueLines.keys()])
      for (const pattern of clause.patterns) {
        collectBindings(pattern, scope)
      }
      checkExpression(clause.body, scope, valueLines)
    }
  }
}

function checkExpression(
  expression: Expression,
  scope: Set<string>,
  valueLines: Map<string, number>,
): void {
  switch (expression.kind) {
    case "name":
      checkName(expression.name, expression, scope, valueLines)
      return
    case "number":
    case "string":
    case "boolean":
      return
    case "negate":
      checkExpression(expression.operand, scope, valueLines)
      return
    case "call":
      checkExpression(expression.callee, scope, valueLines)
      for (const argument of expression.args) {
        checkExpression(argument, scope, valueLines)
      }
      return
    case "binary":
      checkExpression(expression.left, scope, valueLines)
      checkExpression(expression.right, scope, valueLines)
      return
    case "if":
      checkExpression(expression.condition, scope, valueLines)
      checkExpression(expression.thenBranch, scope, valueLines)
      checkExpression(expression.elseBranch, scope, valueLines)
      return
    case "record":
      for (const field of expression.fields) {
        checkExpression(field.value, scope, valueLines)
      }
      return
    case "update":
      if (!scope.has(expression.base)) {
        throw new CompileError(
          `Unknown record "${expression.base}"${suggest(expression.base, scope)}`,
          expression,
        )
      }
      for (const field of expression.fields) {
        checkExpression(field.value, scope, valueLines)
      }
      return
    case "field":
      checkExpression(expression.target, scope, valueLines)
      return
    case "sequence":
      for (const item of expression.items) {
        checkExpression(item, scope, valueLines)
      }
      return
  }
}

function checkName(
  name: string,
  position: Position,
  scope: Set<string>,
  valueLines: Map<string, number>,
): void {
  if (name === "_") {
    throw new CompileError('"_" can only be used as a pattern', position)
  }

  if (builtinNames.has(name) || isConstructorName(name) || scope.has(name)) {
    return
  }

  const line = valueLines.get(name)
  if (line !== undefined) {
    throw new CompileError(
      `"${name}" (line ${line}) is used before it is defined — move its definition up`,
      position,
    )
  }

  throw new CompileError(
    `Unknown name "${name}"${suggest(name, scope)}`,
    position,
  )
}

function collectBindings(pattern: Pattern, scope: Set<string>): void {
  if (pattern.kind === "name") {
    scope.add(pattern.name)
  }
  if (pattern.kind === "constructor") {
    for (const argument of pattern.args) {
      collectBindings(argument, scope)
    }
  }
}

function suggest(name: string, scope: Set<string>): string {
  let best: string | undefined
  let bestDistance = 3

  for (const candidate of [...scope, ...builtinNames]) {
    const d = distance(name, candidate)
    if (d < bestDistance) {
      bestDistance = d
      best = candidate
    }
  }

  return best === undefined ? "" : `. Did you mean "${best}"?`
}

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) {
    return 3
  }

  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= b.length; j += 1) {
      next.push(
        Math.min(
          row[j]! + 1,
          next[j - 1]! + 1,
          row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
        ),
      )
    }
    row = next
  }
  return row[b.length]!
}
