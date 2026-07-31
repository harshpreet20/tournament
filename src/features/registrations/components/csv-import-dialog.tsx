"use client"

import { useState, useTransition } from "react"
import { AlertTriangle, Upload } from "lucide-react"

import { bulkCreateRegistrations } from "@/features/registrations/actions"
import { coerceParsedRow, mapCsvToRows, parseCsv } from "@/features/registrations/csv"
import { registrationRowSchema, type RegistrationRowInput } from "@/features/registrations/schema"
import {
  findDuplicates,
  type DuplicateMatch,
  type ExistingRegistrationForDuplicateCheck,
} from "@/features/registrations/utils"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

interface PreviewRow {
  key: string
  parsed: RegistrationRowInput | null
  error: string | null
  duplicates: DuplicateMatch[]
  include: boolean
}

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024 // 2 MB — plenty for thousands of registration rows as plain text.

export function CsvImportDialog({
  tournamentId,
  tournamentSlug,
  existingRegistrations,
}: {
  tournamentId: string
  tournamentSlug: string
  existingRegistrations: ExistingRegistrationForDuplicateCheck[]
}) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<PreviewRow[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function reset() {
    setRows([])
    setFileError(null)
    setSubmitError(null)
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    setFileError(null)
    setSubmitError(null)
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return

    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setFileError("Please upload a .csv file. (Excel .xlsx isn't supported yet — export to CSV first.)")
      return
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError("File is too large (max 2 MB).")
      return
    }

    const text = await file.text()
    const parsedRows = mapCsvToRows(parseCsv(text))

    if (parsedRows.length === 0) {
      setFileError("No rows found in this file.")
      return
    }
    if (parsedRows.length > 1000) {
      setFileError("Import is limited to 1000 rows at a time.")
      return
    }

    const seenInBatch: ExistingRegistrationForDuplicateCheck[] = []
    const preview: PreviewRow[] = parsedRows.map((raw, index) => {
      const parseResult = registrationRowSchema.safeParse(coerceParsedRow(raw))
      if (!parseResult.success) {
        return {
          key: `row-${index}`,
          parsed: null,
          error: parseResult.error.issues[0]?.message ?? "Invalid row",
          duplicates: [],
          include: false,
        }
      }

      const duplicates = findDuplicates(parseResult.data, [...existingRegistrations, ...seenInBatch])
      seenInBatch.push({
        id: `pending-${index}`,
        fullName: parseResult.data.fullName,
        email: parseResult.data.email || null,
        phone: parseResult.data.phone || null,
        category: parseResult.data.category,
      })

      return {
        key: `row-${index}`,
        parsed: parseResult.data,
        error: null,
        duplicates,
        include: duplicates.length === 0,
      }
    })

    setRows(preview)
  }

  function toggleRow(key: string, include: boolean) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, include } : row)))
  }

  function handleImport() {
    const toImport = rows.filter((row) => row.include && row.parsed).map((row) => row.parsed!)
    if (toImport.length === 0) return

    setSubmitError(null)
    startTransition(async () => {
      const result = await bulkCreateRegistrations(tournamentId, tournamentSlug, toImport, "csv_upload")
      if (result.error) {
        setSubmitError(result.error)
        return
      }
      setOpen(false)
      reset()
    })
  }

  const includedCount = rows.filter((row) => row.include).length
  const errorCount = rows.filter((row) => row.error).length
  const duplicateCount = rows.filter((row) => row.duplicates.length > 0).length

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
    >
      <DialogTrigger render={<Button variant="outline" />}>
        <Upload className="size-4" />
        Import CSV
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import players from CSV</DialogTitle>
          <DialogDescription>
            Columns recognized: Name, Email, Phone, Category, Seed, Notes (case-insensitive,
            order doesn&apos;t matter).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-sm file:font-medium"
          />
          {fileError ? (
            <p role="alert" className="text-sm text-destructive">
              {fileError}
            </p>
          ) : null}

          {rows.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                <span>{rows.length} rows parsed</span>
                <span>{includedCount} selected for import</span>
                {duplicateCount > 0 ? (
                  <span className="flex items-center gap-1 text-amber-600 dark:text-amber-500">
                    <AlertTriangle className="size-3.5" />
                    {duplicateCount} possible duplicate{duplicateCount === 1 ? "" : "s"}
                  </span>
                ) : null}
                {errorCount > 0 ? (
                  <span className="text-destructive">
                    {errorCount} invalid row{errorCount === 1 ? "" : "s"} will be skipped
                  </span>
                ) : null}
              </div>

              <div className="max-h-80 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10"></TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.key} className={row.error ? "opacity-50" : undefined}>
                        <TableCell>
                          <Checkbox
                            checked={row.include}
                            disabled={!row.parsed}
                            onCheckedChange={(checked) => toggleRow(row.key, checked === true)}
                          />
                        </TableCell>
                        <TableCell>{row.parsed?.fullName ?? "—"}</TableCell>
                        <TableCell>{row.parsed?.category ?? "—"}</TableCell>
                        <TableCell>{row.parsed?.email || "—"}</TableCell>
                        <TableCell>
                          {row.error ? (
                            <span className="text-xs text-destructive">{row.error}</span>
                          ) : row.duplicates.length > 0 ? (
                            <span className="text-xs text-amber-600 dark:text-amber-500">
                              Possible duplicate of {row.duplicates[0].existingName}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">Ready</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : null}

          {submitError ? (
            <p role="alert" className="text-sm text-destructive">
              {submitError}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button onClick={handleImport} disabled={includedCount === 0 || isPending}>
            {isPending ? "Importing…" : `Import ${includedCount || ""} player${includedCount === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
