export function show(value: unknown): string {
  if (typeof value === "string") {
    return JSON.stringify(value)
  }

  if (typeof value === "function") {
    return "<function>"
  }

  if (Array.isArray(value)) {
    const [name, ...args] = value
    if (typeof name === "string" && /^[A-Z]/.test(name)) {
      return args.length === 0 ? name : `(${name} ${args.map(show).join(" ")})`
    }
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
