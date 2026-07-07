// コンストラクタ値の実行時表現。"$" は言語の識別子に使えない文字なので、
// ユーザーのレコードと衝突しない
export type CtorValue = { $: string; args: unknown[] }

export function isCtorValue(value: unknown): value is CtorValue {
  return (
    typeof value === "object" &&
    value !== null &&
    "$" in value &&
    typeof (value as CtorValue).$ === "string" &&
    Array.isArray((value as CtorValue).args)
  )
}

export function show(value: unknown): string {
  if (typeof value === "string") {
    return JSON.stringify(value)
  }

  if (typeof value === "function") {
    return "<function>"
  }

  if (isCtorValue(value)) {
    return value.args.length === 0
      ? value.$
      : `(${value.$} ${value.args.map(show).join(" ")})`
  }

  if (Array.isArray(value)) {
    return `[${value.map(show).join(", ")}]`
  }

  if (typeof value === "object" && value !== null) {
    const fields = Object.entries(value)
      .map(([name, field]) => `${name} = ${show(field)}`)
      .join(", ")
    return fields === "" ? "{}" : `{ ${fields} }`
  }

  return String(value)
}
