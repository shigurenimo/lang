import { beginDefiningValues, builtinNames, builtins, endDefiningValues } from "../runtime/builtins"
import { translateOverflow } from "../runtime/overflow"
import type {
  Definition,
  Expression,
  FunctionDefinition,
  LocalBinding,
  Pattern,
  Program,
  ValueDefinition,
} from "./ast"
import { isConstructorName } from "./ast"
import { parseProgram } from "./parse"

export function compile(source: string) {
  return compileProgram(parseProgram(source))
}

export function compileProgram(program: Program) {
  const lines = ["return ((runtime) => {"]

  for (const definition of program.definitions) {
    lines.push(compileDefinition(definition))
  }

  const exports = program.definitions
    .map((definition) => `${exportKey(definition.name)}: ${mangle(definition.name)}`)
    .join(", ")
  lines.push(`return { ${exports} };`)
  lines.push("});")

  return lines.join("\n")
}

export function evaluate(source: string) {
  return evaluateFactory(compile(source))
}

export function evaluateFactory(factorySource: string, runtime: typeof builtins = builtins) {
  const factory = new Function(factorySource)() as (
    runtime: typeof builtins,
  ) => Record<string, unknown>
  beginDefiningValues()
  try {
    return factory(runtime)
  } catch (error) {
    throw translateOverflow(error) ?? error
  } finally {
    endDefiningValues()
  }
}

// User names are prefixed with "_" in the generated JavaScript so they can
// never collide with reserved words or the generated "runtime" and "$n" names.
function mangle(name: string) {
  return `_${name}`
}

function exportKey(name: string) {
  return name === "__proto__" ? `[${JSON.stringify(name)}]` : name
}

function compileDefinition(definition: Definition) {
  if (definition.kind === "value") {
    return compileValueDefinition(definition)
  }

  return compileFunctionDefinition(definition)
}

function compileValueDefinition(definition: ValueDefinition) {
  return `const ${mangle(definition.name)} = ${compileExpression(definition.body)};`
}

function compileFunctionDefinition(definition: FunctionDefinition) {
  const arity = definition.clauses[0]?.patterns.length ?? 0
  const args = Array.from({ length: arity }, (_, index) => `$${index}`)
  const lines = [
    `function ${mangle(definition.name)}(${args.join(", ")}) {`,
    `if (arguments.length !== ${arity}) runtime.badArity(${JSON.stringify(definition.name)}, ${arity}, arguments.length);`,
  ]

  for (const clause of definition.clauses) {
    const checks: string[] = []
    const bindings: string[] = []

    clause.patterns.forEach((pattern, index) => {
      const compiled = compilePattern(pattern, args[index]!)
      checks.push(...compiled.checks)
      bindings.push(...compiled.bindings)
    })

    lines.push(`if (${checks.length === 0 ? "true" : checks.join(" && ")}) {`)
    lines.push(...bindings)
    if (clause.body.kind === "block") {
      // 節の本体では IIFE を挟まず、束縛をそのまま文として並べる
      for (const binding of clause.body.bindings) {
        lines.push(`const ${mangle(binding.name)} = ${compileExpression(binding.value)};`)
      }
      lines.push(`return ${compileExpression(clause.body.result)};`)
    } else {
      lines.push(`return ${compileExpression(clause.body)};`)
    }
    lines.push("}")
  }

  lines.push(`runtime.noMatch(${JSON.stringify(definition.name)}, [${args.join(", ")}]);`)
  lines.push("}")
  return lines.join("\n")
}

export function compileExpression(expression: Expression): string {
  switch (expression.kind) {
    case "name":
      if (builtinNames.has(expression.name)) {
        return compileBuiltinReference(expression.name)
      }
      if (isConstructorName(expression.name)) {
        return `runtime.ctor(${JSON.stringify(expression.name)})`
      }
      return mangle(expression.name)
    case "number":
      return String(expression.value)
    case "string":
      return JSON.stringify(expression.value)
    case "boolean":
      return expression.value ? "true" : "false"
    case "negate":
      return `runtime.neg(${compileExpression(expression.operand)})`
    case "call":
      return compileCall(expression)
    case "binary":
      return compileBinary(expression)
    case "if":
      return `(runtime.cond(${compileExpression(expression.condition)}) ? ${compileExpression(expression.thenBranch)} : ${compileExpression(expression.elseBranch)})`
    case "record":
      return `({${compileFields(expression.fields)}})`
    case "update":
      return `runtime.update(${compileExpression(expression.base)}, {${compileFields(expression.fields)}})`
    case "field":
      return `runtime.field(${compileExpression(expression.target)}, ${JSON.stringify(expression.name)})`
    case "sequence":
    case "list":
      return `[${expression.items.map(compileExpression).join(", ")}]`
    case "block":
      return `(() => {\n${compileBindings(expression.bindings)}return ${compileExpression(expression.result)};\n})()`
    case "hole":
      // checker が呼び出しの直接引数以外を拒否し、引数の空欄は compileCall
      // が消費するので、ここには来ない
      throw new Error('unreachable: "_" outside a call survived the checker')
  }
}

function compileBuiltinReference(name: string) {
  return `runtime.withArity(${JSON.stringify(name)}, ${builtinArity(name)}, runtime.${name})`
}

function builtinArity(name: string) {
  const builtin = (builtins as Record<string, unknown>)[name]
  return typeof builtin === "function" ? builtin.length : 0
}

function compileBindings(bindings: LocalBinding[]) {
  return bindings
    .map((binding) => `const ${mangle(binding.name)} = ${compileExpression(binding.value)};\n`)
    .join("")
}

// Every operator routes through a runtime guard so type mismatches fail
// loudly (see src/runtime/ops.ts).
const operatorFunctions: Record<string, string> = {
  "::": "cons",
  "+": "add",
  "-": "sub",
  "*": "mul",
  "/": "div",
  "<": "lt",
  ">": "gt",
  "<=": "le",
  ">=": "ge",
  is: "eq",
  "is not": "ne",
  contains: "contains",
  mod: "mod",
}

function compileBinary(expression: Extract<Expression, { kind: "binary" }>): string {
  const left = compileExpression(expression.left)
  const right = compileExpression(expression.right)

  // "and" / "or" は短絡するので関数呼び出しにできない。素の && / || に
  // 落とし、両側を bool ガードで包んで型違いだけ止める
  if (expression.operator === "and" || expression.operator === "or") {
    const jsOperator = expression.operator === "and" ? "&&" : "||"
    const name = JSON.stringify(expression.operator)
    return `(runtime.bool(${name}, ${left}) ${jsOperator} runtime.bool(${name}, ${right}))`
  }

  return `runtime.${operatorFunctions[expression.operator]}(${left}, ${right})`
}

function compileFields(fields: { name: string; value: Expression }[]) {
  return fields
    .map((field) => `${JSON.stringify(field.name)}: ${compileExpression(field.value)}`)
    .join(", ")
}

function compileCall(expression: Extract<Expression, { kind: "call" }>) {
  const { callee, args } = expression

  if (args.some((argument) => argument.kind === "hole")) {
    return compileHoledCall(expression)
  }

  if (callee.kind === "name" && isConstructorName(callee.name)) {
    const rest = args.length === 0 ? "" : `, ${args.map(compileExpression).join(", ")}`
    return `runtime.ctor(${JSON.stringify(callee.name)}${rest})`
  }

  const compiledArgs = args.map(compileExpression).join(", ")

  if (callee.kind === "name" && builtinNames.has(callee.name)) {
    return `runtime.${callee.name}(${compiledArgs})`
  }

  // 呼び出し先が本当に関数かは実行時にしか分からない (値やフィールドに
  // 数が入っているかもしれない)。callable が読めるメッセージで止める
  return `runtime.callable(${compileExpression(callee)}, ${JSON.stringify(calleeLabel(callee))})(${compiledArgs})`
}

// 空欄 (_) を持つ呼び出しは「空欄を引数に取る関数」になる。固定引数と
// 呼び出し先は関数を作った瞬間に一度だけ評価し、withArity で包むので
// 空欄の数と違う個数で呼べば今までどおり大声で止まる
function compileHoledCall(expression: Extract<Expression, { kind: "call" }>) {
  const { callee, args } = expression

  const fixedParams: string[] = []
  const fixedValues: string[] = []
  const holeParams: string[] = []
  const callArgs = args.map((argument, index) => {
    if (argument.kind === "hole") {
      const hole = `$h${index}`
      holeParams.push(hole)
      return hole
    }
    const fixed = `$f${index}`
    fixedParams.push(fixed)
    fixedValues.push(compileExpression(argument))
    return fixed
  })

  const label = holedLabel(expression)
  let call: string

  if (callee.kind === "name" && isConstructorName(callee.name)) {
    call = `runtime.ctor(${JSON.stringify(callee.name)}, ${callArgs.join(", ")})`
  } else if (callee.kind === "name" && builtinNames.has(callee.name)) {
    call = `runtime.${callee.name}(${callArgs.join(", ")})`
  } else {
    fixedParams.unshift("$callee")
    fixedValues.unshift(
      `runtime.callable(${compileExpression(callee)}, ${JSON.stringify(calleeLabel(callee))})`,
    )
    call = `$callee(${callArgs.join(", ")})`
  }

  const partial = `runtime.withArity(${JSON.stringify(label)}, ${holeParams.length}, (${holeParams.join(", ")}) => ${call})`
  if (fixedParams.length === 0) {
    return partial
  }
  return `((${fixedParams.join(", ")}) => ${partial})(${fixedValues.join(", ")})`
}

// 空欄呼び出しのエラー用ラベル: 固定引数は "…"、空欄は "_" で形を写す
function holedLabel(expression: Extract<Expression, { kind: "call" }>): string {
  const name = expression.callee.kind === "name" ? expression.callee.name : "this call"
  const shape = expression.args.map((argument) => (argument.kind === "hole" ? "_" : "…"))
  return [name, ...shape].join(" ")
}

function calleeLabel(callee: Expression): string {
  if (callee.kind === "name" || callee.kind === "field") {
    return `"${callee.name}"`
  }
  return "this expression"
}

export type PatternCompilation = {
  checks: string[]
  bindings: string[]
}

export function compilePattern(pattern: Pattern, value: string): PatternCompilation {
  switch (pattern.kind) {
    case "wildcard":
      return { checks: [], bindings: [] }
    case "name":
      return {
        checks: [],
        bindings: [`const ${mangle(pattern.name)} = ${value};`],
      }
    case "number":
      return { checks: [`${value} === ${pattern.value}`], bindings: [] }
    case "string":
      return {
        checks: [`${value} === ${JSON.stringify(pattern.value)}`],
        bindings: [],
      }
    case "boolean":
      return { checks: [`${value} === ${pattern.value}`], bindings: [] }
    case "constructor":
      return compileConstructor(pattern, value)
    case "list":
      return compileListPattern(pattern, value)
    case "cons":
      return compileConsPattern(pattern, value)
  }
}

function compileListPattern(
  pattern: Extract<Pattern, { kind: "list" }>,
  value: string,
): PatternCompilation {
  const checks = [`Array.isArray(${value})`, `${value}.length === ${pattern.items.length}`]
  const bindings: string[] = []
  pattern.items.forEach((item, index) => {
    const compiled = compilePattern(item, `${value}[${index}]`)
    checks.push(...compiled.checks)
    bindings.push(...compiled.bindings)
  })
  return { checks, bindings }
}

function compileConsPattern(
  pattern: Extract<Pattern, { kind: "cons" }>,
  value: string,
): PatternCompilation {
  const checks = [`Array.isArray(${value})`, `${value}.length >= 1`]
  const head = compilePattern(pattern.head, `${value}[0]`)
  const tail = compilePattern(pattern.tail, `${value}.slice(1)`)
  return {
    checks: [...checks, ...head.checks, ...tail.checks],
    bindings: [...head.bindings, ...tail.bindings],
  }
}

function compileConstructor(
  pattern: Extract<Pattern, { kind: "constructor" }>,
  value: string,
): PatternCompilation {
  const checks = [
    `runtime.isCtor(${value}, ${JSON.stringify(pattern.name)}, ${pattern.args.length})`,
  ]
  const bindings: string[] = []

  pattern.args.forEach((argument, index) => {
    const compiled = compilePattern(argument, `${value}.args[${index}]`)
    checks.push(...compiled.checks)
    bindings.push(...compiled.bindings)
  })

  return { checks, bindings }
}
