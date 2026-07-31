import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { ArrowLeft } from "lucide-react"

import { createClient } from "@/lib/supabase/server"
import { getTournamentBySlug } from "@/features/tournaments/queries"
import { isCurrentUserPlatformAdmin } from "@/features/auth/queries"
import { listRegistrations } from "@/features/registrations/queries"
import { listConfirmedCategories, listMatches } from "@/features/fixtures/queries"
import { isSupportedFixtureFormat } from "@/features/fixtures/engine"
import { GenerateFixturesButton } from "@/features/fixtures/components/generate-fixtures-button"
import { BracketView } from "@/features/fixtures/components/bracket-view"
import { RoundRobinView } from "@/features/fixtures/components/round-robin-view"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

interface FixturesPageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ category?: string }>
}

export async function generateMetadata({ params }: FixturesPageProps): Promise<Metadata> {
  const { slug } = await params
  const tournament = await getTournamentBySlug(slug)
  return { title: tournament ? `Fixtures — ${tournament.name}` : "Tournament not found" }
}

export default async function FixturesPage({ params, searchParams }: FixturesPageProps) {
  const { slug } = await params
  const { category: requestedCategory } = await searchParams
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
          Only the tournament organizer can manage fixtures.
        </div>
      </div>
    )
  }

  const categories = await listConfirmedCategories(tournament.id)

  if (categories.length === 0) {
    return (
      <div className="space-y-4">
        <BackLink slug={slug} />
        <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          No confirmed registrations yet.{" "}
          <Link
            href={`/dashboard/tournaments/${slug}/registrations`}
            className="underline underline-offset-4"
          >
            Manage registrations
          </Link>{" "}
          and confirm at least 2 players in a category to generate fixtures.
        </div>
      </div>
    )
  }

  const category = requestedCategory && categories.includes(requestedCategory)
    ? requestedCategory
    : categories[0]

  const [matches, registrations] = await Promise.all([
    listMatches(tournament.id, category),
    listRegistrations(tournament.id),
  ])

  const nameById = Object.fromEntries(registrations.map((r) => [r.id, r.full_name]))
  const formatSupported = isSupportedFixtureFormat(tournament.format)

  return (
    <div className="space-y-6">
      <BackLink slug={slug} />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Fixtures</h1>
        <p className="text-sm text-muted-foreground">{tournament.name}</p>
      </div>

      {categories.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <Link key={c} href={`/dashboard/tournaments/${slug}/fixtures?category=${encodeURIComponent(c)}`}>
              <Badge
                variant={c === category ? "default" : "outline"}
                className={cn("cursor-pointer", c === category && "pointer-events-none")}
              >
                {c}
              </Badge>
            </Link>
          ))}
        </div>
      ) : null}

      {!formatSupported ? (
        <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          Fixture generation for &quot;{tournament.format.replace(/_/g, " ")}&quot; isn&apos;t
          available yet. Single elimination and round robin are supported today.
        </div>
      ) : matches.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-16 text-center">
          <p className="text-sm text-muted-foreground">
            No fixtures generated yet for {category}.
          </p>
          <GenerateFixturesButton
            tournamentId={tournament.id}
            tournamentSlug={slug}
            category={category}
            mode="generate"
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <GenerateFixturesButton
              tournamentId={tournament.id}
              tournamentSlug={slug}
              category={category}
              mode="regenerate"
            />
          </div>
          {tournament.format === "single_elimination" ? (
            <BracketView matches={matches} nameById={nameById} />
          ) : (
            <RoundRobinView matches={matches} nameById={nameById} />
          )}
        </div>
      )}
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
