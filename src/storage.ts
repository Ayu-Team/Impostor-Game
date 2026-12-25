const fallback = new Map<string, string>()
export function saved(key: string, value?: string | null): string | null {
  const tab = key === 'ticket' || key.startsWith('imposteur.mj.')
  try {
    const store = tab ? sessionStorage : localStorage
    if (value === undefined) return store.getItem(key)
    if (value === null) store.removeItem(key)
    else store.setItem(key, value)
  } catch {
    if (value === undefined) return fallback.get(key) ?? null
    if (value === null) fallback.delete(key)
    else fallback.set(key, value)
  }
  return value
}
export function readJson<T>(key: string): T | undefined {
  try {
    return JSON.parse(saved(key) ?? 'null') ?? undefined
  } catch {
    saved(key, null)
    return undefined
  }
}
