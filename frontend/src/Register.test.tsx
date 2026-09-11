import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { Register } from "./pages/Register";
import { useAuthStore } from "./stores/auth";
import { api } from "./api/client";

function renderRegisterPage() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/register"]}>
        <Routes>
          <Route path="/register" element={<Register />} />
          <Route path="/" element={<div>Dashboard Home</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Register Component", () => {
  beforeEach(() => {
    useAuthStore.getState().clearAuth();
    vi.restoreAllMocks();
  });

  it("renders password field with proper type and label", () => {
    renderRegisterPage();
    const passwordInput = screen.getByLabelText(/^Password$/i);
    expect(passwordInput).toBeInTheDocument();
    expect(passwordInput).toHaveAttribute("type", "password");
    expect(passwordInput).toHaveAttribute("required");
  });

  it("displays error message when registering with a duplicate email", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: undefined,
      error: { detail: "Email already registered" } as never,
      response: new Response(null, { status: 409 }),
    });

    renderRegisterPage();

    await user.type(screen.getByLabelText(/Email/i), "duplicate@example.com");
    await user.type(screen.getByLabelText(/^Password$/i), "secret123");
    await user.click(screen.getByRole("button", { name: /Register/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Registration failed. Email may already be in use./i
    );
    expect(useAuthStore.getState().token).toBeNull();
  });

  it("navigates away to dashboard upon successful registration", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: {
        access_token: "new-registered-jwt-token",
        player: {
          id: "player-999-uuid",
          email: "newplayer@example.com",
          created_at: new Date().toISOString(),
          onboarding_dismissed: false,
        },
      },
      error: undefined,
      response: new Response(),
    });

    renderRegisterPage();

    await user.type(screen.getByLabelText(/Email/i), "newplayer@example.com");
    await user.type(screen.getByLabelText(/^Password$/i), "freshpassword123");
    await user.click(screen.getByRole("button", { name: /Register/i }));

    await waitFor(() => {
      expect(useAuthStore.getState().token).toBe("new-registered-jwt-token");
      expect(useAuthStore.getState().player?.email).toBe("newplayer@example.com");
    });

    expect(await screen.findByText(/Dashboard Home/i)).toBeInTheDocument();
  });
});
