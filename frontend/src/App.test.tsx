import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, beforeEach, vi } from "vitest";
import App from "./App";
import { useAuthStore } from "./stores/auth";
import { api } from "./api/client";

function renderWithRouter(initialEntries: string[] = ["/"]) {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Auth and Navigation", () => {
  beforeEach(() => {
    useAuthStore.getState().clearAuth();
    vi.restoreAllMocks();
  });

  it("redirects unauthenticated player from protected route to login", async () => {
    renderWithRouter(["/"]);
    expect(await screen.findByRole("heading", { name: /Player Login/i })).toBeInTheDocument();
  });

  it("submits login form and stores token in memory", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: {
        access_token: "fake-jwt-token",
        player: {
          id: "123e4567-e89b-12d3-a456-426614174000",
          email: "player@example.com",
          created_at: new Date().toISOString(),
        },
      },
      error: undefined,
      response: new Response(),
    } as never);

    renderWithRouter(["/login"]);

    await user.type(screen.getByLabelText(/Email/i), "player@example.com");
    await user.type(screen.getByLabelText(/Password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /Sign In/i }));

    await waitFor(() => {
      expect(useAuthStore.getState().token).toBe("fake-jwt-token");
      expect(useAuthStore.getState().player?.email).toBe("player@example.com");
    });

    expect(await screen.findByText(/ChessBud Dashboard/i)).toBeInTheDocument();
  });
});
