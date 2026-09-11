import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { Login } from "./pages/Login";
import { useAuthStore } from "./stores/auth";
import { api } from "./api/client";

function renderLoginPage() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<div>Dashboard Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Login Component", () => {
  beforeEach(() => {
    useAuthStore.getState().clearAuth();
    vi.restoreAllMocks();
  });

  it("displays error message when login fails with wrong password", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: undefined,
      error: { detail: "Incorrect email or password" } as never,
      response: new Response(null, { status: 401 }),
    });

    renderLoginPage();

    await user.type(screen.getByLabelText(/Email/i), "player@example.com");
    await user.type(screen.getByLabelText(/Password/i), "wrongpassword");
    await user.click(screen.getByRole("button", { name: /Sign In/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Invalid email or password/i);
    expect(useAuthStore.getState().token).toBeNull();
  });

  it("prevents form submit when email is empty", async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(api, "POST");

    renderLoginPage();

    await user.type(screen.getByLabelText(/Password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /Sign In/i }));

    expect(postSpy).not.toHaveBeenCalled();
  });

  it("navigates to dashboard upon successful login", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: {
        access_token: "mock-valid-token",
        player: {
          id: "1234-uuid",
          email: "player@example.com",
          created_at: new Date().toISOString(),
          onboarding_dismissed: true,
        },
      },
      error: undefined,
      response: new Response(),
    });

    renderLoginPage();

    await user.type(screen.getByLabelText(/Email/i), "player@example.com");
    await user.type(screen.getByLabelText(/Password/i), "correctpassword");
    await user.click(screen.getByRole("button", { name: /Sign In/i }));

    await waitFor(() => {
      expect(useAuthStore.getState().token).toBe("mock-valid-token");
      expect(useAuthStore.getState().player?.email).toBe("player@example.com");
    });

    expect(await screen.findByText(/Dashboard Page/i)).toBeInTheDocument();
  });
});
