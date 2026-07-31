/**
 * Minimal, dependency-free CSV parser (RFC 4180: quoted fields, escaped
 * "" quotes, commas/newlines inside quotes, \r\n or \n line endings).
 *
 * We deliberately do NOT depend on the "xlsx" npm package for bulk
 * import: every version on npm carries unpatched high-severity
 * prototype-pollution and ReDoS advisories, and this feature's whole
 * job is parsing untrusted user-uploaded files — exactly the exploit
 * vector those advisories describe. Excel (.xlsx) upload is deferred
 * until a safe parser is available; CSV (which Excel/Sheets/Numbers
 * all export to) covers the same organizer workflow today.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let inQuotes = false

  const pushField = () => {
    row.push(field)
    field = ""
  }
  const pushRow = () => {
    pushField()
    rows.push(row)
    row = []
  }

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"'
        i += 1
      } else if (char === '"') {
        inQuotes = false
      } else {
        field += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
    } else if (char === ",") {
      pushField()
    } else if (char === "\n") {
      pushRow()
    } else if (char === "\r") {
      // skip; \n (if present) handles the row break
    } else {
      field += char
    }
  }

  if (field.length > 0 || row.length > 0) {
    pushRow()
  }

  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""))
}

const HEADER_ALIASES: Record<string, string> = {
  name: "fullName",
  fullname: "fullName",
  "full name": "fullName",
  player: "fullName",
  "player name": "fullName",
  email: "email",
  "email address": "email",
  phone: "phone",
  mobile: "phone",
  "phone number": "phone",
  "mobile number": "phone",
  category: "category",
  event: "category",
  division: "category",
  seed: "seed",
  notes: "notes",
  note: "notes",
}

export interface ParsedImportRow {
  fullName?: unknown
  email?: unknown
  phone?: unknown
  category?: unknown
  seed?: unknown
  notes?: unknown
}

/** Maps a parsed CSV's header row + data rows to our registration row shape via flexible header matching. */
export function mapCsvToRows(rows: string[][]): ParsedImportRow[] {
  if (rows.length === 0) return []

  const [headerRow, ...dataRows] = rows
  const fieldKeys = headerRow.map((header) => HEADER_ALIASES[header.trim().toLowerCase()])

  return dataRows
    .filter((row) => row.some((cell) => cell.trim() !== ""))
    .map((row) => {
      const parsed: ParsedImportRow = {}
      fieldKeys.forEach((key, index) => {
        if (key) {
          ;(parsed as Record<string, unknown>)[key] = row[index]
        }
      })
      return parsed
    })
}

/**
 * Coerces a raw parsed CSV row (all cells are strings or undefined) into
 * the plain shape `registrationRowSchema` expects — trimmed strings and
 * a parsed `seed` number. Kept separate from the Zod schema itself (no
 * z.preprocess) so the same schema can also back the manual
 * react-hook-form dialog without input/output type mismatches.
 */
export function coerceParsedRow(raw: ParsedImportRow): {
  fullName: string
  email: string
  phone: string
  category: string
  seed?: number
  notes: string
} {
  const asString = (value: unknown): string => (typeof value === "string" ? value.trim() : "")
  const seedString = asString(raw.seed)
  const seedNumber = seedString ? Number(seedString) : NaN

  return {
    fullName: asString(raw.fullName),
    email: asString(raw.email),
    phone: asString(raw.phone),
    category: asString(raw.category),
    seed: Number.isInteger(seedNumber) && seedNumber > 0 ? seedNumber : undefined,
    notes: asString(raw.notes),
  }
}
