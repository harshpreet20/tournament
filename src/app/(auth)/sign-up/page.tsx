import Link from "next/link"
import type { Metadata } from "next"

import { SignUpForm } from "@/features/auth/components/sign-up-form"

export const metadata: Metadata = {
  title: "Create account — ShuttleOS AI",
}

export default function SignUpPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-semibold">Create your account</h1>
        <p className="text-sm text-muted-foreground">
          Organize and run badminton tournaments.
        </p>
      </div>
      <SignUpForm />
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-foreground underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  )
}
