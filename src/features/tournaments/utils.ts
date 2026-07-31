/** Converts a tournament name into a URL-safe slug candidate. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
}

/** Appends a short random suffix to reduce slug collisions on insert races. */
export function slugifyWithSuffix(name: string): string {
  const base = slugify(name) || "tournament"
  const suffix = Math.random().toString(36).slice(2, 7)
  return `${base}-${suffix}`
}
