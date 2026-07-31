import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import type { Metadata } from "next"
import { ArrowLeft } from "lucide-react"

import { createClient } from "@/lib/supabase/server"
import { getTournamentBySlug } from "@/features/tournaments/queries"
import { isCurrentUserPlatformAdmin } from "@/features/auth/queries"
import { listRegistrations } from "@/features/registrations/queries"
import { RegistrationFormDialog } from "@/features/registrations/components/registration-form-dialog"
import { CsvImportDialog } from "@/features/registrations/components/csv-import-dialog"
import { RegistrationsTable } from "@/features/registrations/components/registrations-table"

interface RegistrationsPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({
  params,
}: RegistrationsPageProps): Promise<Metadata> {
  const { slug } = await params
  const tournament = await getTournamentBySlug(slug)
  return { title: tournament ? `Registrations — ${tournament.name}` : "Tournament not found" }
}

export default async function RegistrationsPage({ params }: RegistrationsPageProps) {
  const { slug } = await params
  const tournament = await getTournamentBySlug(slug)

  if (!tournament) {
    notFound()
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/sign-in")
  }

  const isOrganizer = tournament.organizer_id === user.id
  if (!isOrganizer && !(await isCurrentUserPlatformAdmin())) {
    return (
      <div className="space-y-4">
        <BackLink slug={slug} />
        <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          Only the tournament organizer can manage registrations.
        </div>
      </div>
    )
  }

  const registrations = await listRegistrations(tournament.id)

  return (
    <div className="space-y-6">
      <BackLink slug={slug} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Registrations</h1>
          <p className="text-sm text-muted-foreground">
            {registrations.length} player{registrations.length === 1 ? "" : "s"} registered for{" "}
            {tournament.name}
          </p>
        </div>
        <div className="flex gap-2">
          <CsvImportDialog
            tournamentId={tournament.id}
            tournamentSlug={tournament.slug}
            existingRegistrations={registrations.map((r) => ({
              id: r.id,
              fullName: r.full_name,
              email: r.email,
              phone: r.phone,
              category: r.category,
            }))}
          />
          <RegistrationFormDialog tournamentId={tournament.id} tournamentSlug={tournament.slug} />
        </div>
      </div>

      <RegistrationsTable tournamentSlug={tournament.slug} registrations={registrations} />
    </div>
  )
}

function BackLink({ slug }: { slug: string }) {
  return (
    <Link
      href={`/dashboard/tournaments/${slug}`}
      className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" />
      Back to tournament
    </Link>
  )
}
