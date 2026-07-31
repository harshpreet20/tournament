"use client"

import { useTransition } from "react"
import { toast } from "sonner"

import { removeRegistration, updateRegistrationStatus } from "@/features/registrations/actions"
import type { RegistrationRow } from "@/features/registrations/queries"
import {
  REGISTRATION_STATUSES,
  REGISTRATION_STATUS_LABELS,
} from "@/features/registrations/schema"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Database } from "@/types/database.types"

type RegistrationStatus = Database["public"]["Enums"]["registration_status"]

export function RegistrationsTable({
  tournamentSlug,
  registrations,
}: {
  tournamentSlug: string
  registrations: RegistrationRow[]
}) {
  const [isPending, startTransition] = useTransition()

  function handleStatusChange(registrationId: string, status: RegistrationStatus) {
    startTransition(async () => {
      const result = await updateRegistrationStatus(registrationId, tournamentSlug, status)
      if (result.error) {
        toast.error(result.error)
      }
    })
  }

  function handleRemove(registrationId: string) {
    startTransition(async () => {
      const result = await removeRegistration(registrationId, tournamentSlug)
      if (result.error) {
        toast.error(result.error)
      }
    })
  }

  if (registrations.length === 0) {
    return (
      <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
        No players registered yet.
      </div>
    )
  }

  return (
    <div className="overflow-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {registrations.map((registration) => (
            <TableRow key={registration.id}>
              <TableCell className="font-medium">{registration.full_name}</TableCell>
              <TableCell>{registration.category}</TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {registration.email ?? registration.phone ?? "—"}
              </TableCell>
              <TableCell>
                <Select
                  value={registration.status}
                  onValueChange={(value) =>
                    handleStatusChange(registration.id, value as RegistrationStatus)
                  }
                  disabled={isPending}
                >
                  <SelectTrigger size="sm" className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REGISTRATION_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {REGISTRATION_STATUS_LABELS[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
              <TableCell className="text-right">
                <AlertDialog>
                  <AlertDialogTrigger render={<Button variant="ghost" size="sm" disabled={isPending} />}>
                    Remove
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Remove {registration.full_name}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This removes them from the roster. This can&apos;t be undone from this
                        screen.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => handleRemove(registration.id)}>
                        Remove
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
