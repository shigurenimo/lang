export type Program = {
  definitions: Definition[]
}

export type Definition = ValueDefinition | FunctionDefinition

export type ValueDefinition = {
  kind: "value"
  name: string
  line: number
  body: Expression
}

export type FunctionDefinition = {
  kind: "function"
  name: string
  line: number
  clauses: FunctionClause[]
}

export type FunctionClause = {
  patterns: Pattern[]
  body: Expression
  line: number
}

export type Pattern =
  | { kind: "wildcard" }
  | { kind: "name"; name: string }
  | { kind: "number"; value: number }
  | { kind: "string"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "constructor"; name: string; args: Pattern[] }

export type Expression =
  | { kind: "name"; name: string; line: number; column: number }
  | { kind: "number"; value: number }
  | { kind: "string"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "negate"; operand: Expression }
  | {
      kind: "call"
      callee: Expression
      args: Expression[]
      line: number
      column: number
    }
  | { kind: "binary"; operator: string; left: Expression; right: Expression }
  | {
      kind: "if"
      condition: Expression
      thenBranch: Expression
      elseBranch: Expression
    }
  | { kind: "record"; fields: RecordField[] }
  | { kind: "update"; base: Expression; fields: RecordField[] }
  | { kind: "field"; target: Expression; name: string }
  | { kind: "sequence"; items: Expression[] }

export type RecordField = {
  name: string
  value: Expression
}

export function isConstructorName(name: string) {
  return /^[A-Z]/.test(name)
}
