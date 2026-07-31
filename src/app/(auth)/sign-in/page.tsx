import Link from "next/link"
import type { Metadata } from "next"

import { SignInForm } from "@/features/auth/components/sign-in-form"

export const metadata: Metadata = {
  title: "Sign in — ShuttleOS AI",
}

export default function SignInPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-semibold">Welcome back</h1>
        <p className="text-sm text-muted-foreground">
          Sign in to manage your tournaments.
        </p>
      </div>
      <SignInForm />
      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link href="/sign-up" className="font-medium text-foreground underline underline-offset-4">
          Create one
        </Link>
      </p>
    </div>
  )
}
