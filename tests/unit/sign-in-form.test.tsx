import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SignInForm } from "@/features/auth/components/sign-in-form"

vi.mock("@/features/auth/actions", () => ({
  signIn: vi.fn(async () => ({ error: null })),
}))

describe("SignInForm", () => {
  it("shows a validation error and blocks submission for an invalid email", async () => {
    const user = userEvent.setup()
    render(<SignInForm />)

    await user.type(screen.getByLabelText(/email/i), "not-an-email")
    await user.type(screen.getByLabelText(/password/i), "password123")
    await user.click(screen.getByRole("button", { name: /sign in/i }))

    expect(
      await screen.findByText(/enter a valid email address/i)
    ).toBeInTheDocument()
  })

  it("submits with valid credentials", async () => {
    const { signIn } = await import("@/features/auth/actions")
    const user = userEvent.setup()
    render(<SignInForm />)

    await user.type(screen.getByLabelText(/email/i), "jane@example.com")
    await user.type(screen.getByLabelText(/password/i), "password123")
    await user.click(screen.getByRole("button", { name: /sign in/i }))

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith({
        email: "jane@example.com",
        password: "password123",
      })
    })
  })
})
