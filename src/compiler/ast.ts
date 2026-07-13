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
  | { kind: "list"; items: Pattern[] }
  | { kind: "cons"; head: Pattern; tail: Pattern }

export type Expression =
  | { kind: "name"; name: string; line: number; column: number }
  // 呼び出しの引数に書く空欄 (_)。空欄を持つ呼び出しは「空欄が引数になる
  // 関数」に評価される。呼び出しの直接引数の外では checker が拒否する
  | { kind: "hole"; line: number; column: number }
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
  | { kind: "list"; items: Expression[] }
  | { kind: "block"; bindings: LocalBinding[]; result: Expression }

export type RecordField = {
  name: string
  value: Expression
}

// ブロック本体の先頭に並ぶローカル束縛。最後の式 (または式の列) が結果になる
export type LocalBinding = {
  name: string
  value: Expression
  line: number
  column: number
}

export function isConstructorName(name: string) {
  return /^[A-Z]/.test(name)
}

// 式の直接の子を評価順で返す。木を機械的に歩く処理 (名前収集・位置探索) が
// ノード種別の列挙を繰り返さないための唯一の場所。新しい式を足したら
// ここの網羅チェックが教えてくれる
export function childrenOf(expression: Expression): Expression[] {
  switch (expression.kind) {
    case "name":
    case "hole":
    case "number":
    case "string":
    case "boolean":
      return []
    case "negate":
      return [expression.operand]
    case "call":
      return [expression.callee, ...expression.args]
    case "binary":
      return [expression.left, expression.right]
    case "if":
      return [expression.condition, expression.thenBranch, expression.elseBranch]
    case "record":
      return expression.fields.map((field) => field.value)
    case "update":
      return [expression.base, ...expression.fields.map((field) => field.value)]
    case "field":
      return [expression.target]
    case "sequence":
    case "list":
      return expression.items
    case "block":
      return [...expression.bindings.map((binding) => binding.value), expression.result]
  }
}
