// コンストラクタ値の実行時表現。"$" は言語の識別子に使えない文字なので、
// ユーザーのレコードと衝突しない
export type CtorValue = { $: string; args: unknown[] }

export function isCtorValue(value: unknown): value is CtorValue {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.hasOwn(value, "$") &&
    Object.hasOwn(value, "args") &&
    typeof (value as CtorValue).$ === "string" &&
    Array.isArray((value as CtorValue).args)
  )
}

export function containsFunction(value: unknown, seen = new WeakSet<object>()): boolean {
  if (typeof value === "function") {
    return true
  }
  if (typeof value !== "object" || value === null) {
    return false
  }
  if (seen.has(value)) {
    return false
  }
  seen.add(value)
  if (Array.isArray(value)) {
    return value.some((item) => containsFunction(item, seen))
  }
  if (isCtorValue(value)) {
    return value.args.some((item) => containsFunction(item, seen))
  }
  return Object.values(value).some((item) => containsFunction(item, seen))
}

export function show(value: unknown, seen = new WeakSet<object>()): string {
  if (typeof value === "string") {
    return JSON.stringify(value)
  }

  if (typeof value === "function") {
    return "<function>"
  }

  if (typeof value === "object" && value !== null) {
    if (seen.has(value)) {
      return "<cycle>"
    }
    seen.add(value)
    try {
      if (isCtorValue(value)) {
        return value.args.length === 0
          ? value.$
          : `(${value.$} ${value.args.map((item) => show(item, seen)).join(" ")})`
      }

      if (Array.isArray(value)) {
        return `[${value.map((item) => show(item, seen)).join(", ")}]`
      }

      const fields = Object.entries(value)
        .map(([name, field]) => `${name} = ${show(field, seen)}`)
        .join(", ")
      return fields === "" ? "{}" : `{ ${fields} }`
    } finally {
      seen.delete(value)
    }
  }

  return String(value)
}
