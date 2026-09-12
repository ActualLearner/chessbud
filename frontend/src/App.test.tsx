import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, beforeEach, vi } from "vitest";
import App from "./App";
import { useAuthStore } from "./stores/auth";
import { api } from "./api/client";

function renderWithRouter(initialEntries: string[] = ["/"]) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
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
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    vi.restoreAllMocks();
  });

  it("after login, refreshing the page (re-mounting the app) keeps the player logged in", async () => {
    const user = userEvent.setup();
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");

    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: {
        access_token: "persistent-jwt-token",
        player: {
          id: "123e4567-e89b-12d3-a456-426614174000",
          email: "player@example.com",
          created_at: new Date().toISOString(),
          onboarding_dismissed: true,
        },
      },
      error: undefined,
      response: new Response(),
    });

    vi.spyOn(api, "GET").mockImplementation((path: unknown) => {
      if (path === "/api/profile/insights") {
        return Promise.resolve({
          data: {
            confidence_score: "Low",
            total_games: 0,
            strengths: [],
            weaknesses: [],
            suggestions: [],
          },
          error: undefined,
          response: new Response(),
        } as never);
      }
      return Promise.resolve({
        data: {
          player: {
            id: "123e4567-e89b-12d3-a456-426614174000",
            email: "player@example.com",
            created_at: new Date().toISOString(),
            onboarding_dismissed: true,
          },
          data_sources: [],
        },
        error: undefined,
        response: new Response(),
      } as never);
    });

    const { unmount } = renderWithRouter(["/login"]);

    await user.type(screen.getByLabelText(/Email/i), "player@example.com");
    await user.type(screen.getByLabelText(/Password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /Sign In/i }));

    expect(await screen.findByText(/ChessBud Dashboard/i)).toBeInTheDocument();
    expect(setItemSpy).toHaveBeenCalledWith("chessbud_token", "persistent-jwt-token");

    unmount();

    // Simulate page refresh / re-mount where in-memory state is re-read from localStorage
    useAuthStore.setState({
      token: localStorage.getItem("chessbud_token"),
      player: null,
    });

    renderWithRouter(["/"]);

    expect(await screen.findByText(/ChessBud Dashboard/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Player Login/i })).not.toBeInTheDocument();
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
          onboarding_dismissed: true,
        },
      },
      error: undefined,
      response: new Response(),
    });

    vi.spyOn(api, "GET").mockImplementation((path: unknown) => {
      if (path === "/api/profile/insights") {
        return Promise.resolve({
          data: {
            confidence_score: "Low",
            total_games: 0,
            strengths: [],
            weaknesses: [],
            suggestions: [],
          },
          error: undefined,
          response: new Response(),
        } as never);
      }
      return Promise.resolve({
        data: {
          player: {
            id: "123e4567-e89b-12d3-a456-426614174000",
            email: "player@example.com",
            created_at: new Date().toISOString(),
            onboarding_dismissed: true,
          },
          data_sources: [],
        },
        error: undefined,
        response: new Response(),
      } as never);
    });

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

  it("shows onboarding modal for new player and dismisses it", async () => {
    const user = userEvent.setup();
    useAuthStore.getState().setAuth("fake-token", {
      id: "123e4567-e89b-12d3-a456-426614174000",
      email: "newplayer@example.com",
      created_at: new Date().toISOString(),
      onboarding_dismissed: false,
    });

    vi.spyOn(api, "GET").mockImplementation((path: unknown) => {
      if (path === "/api/profile/insights") {
        return Promise.resolve({
          data: {
            confidence_score: "Low",
            total_games: 0,
            strengths: [],
            weaknesses: [],
            suggestions: [],
          },
          error: undefined,
          response: new Response(),
        } as never);
      }
      return Promise.resolve({
        data: {
          player: {
            id: "123e4567-e89b-12d3-a456-426614174000",
            email: "newplayer@example.com",
            created_at: new Date().toISOString(),
            onboarding_dismissed: false,
          },
          data_sources: [],
        },
        error: undefined,
        response: new Response(),
      } as never);
    });

    const postSpy = vi.spyOn(api, "POST").mockResolvedValue({
      data: { success: true },
      error: undefined,
      response: new Response(),
    });

    renderWithRouter(["/"]);

    expect(await screen.findByText(/Connect your Chess Account/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Skip for now/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/api/profile/dismiss-modal", expect.anything());
      expect(useAuthStore.getState().player?.onboarding_dismissed).toBe(true);
    });
  });

  it("submits data source form to connect account", async () => {
    const user = userEvent.setup();
    useAuthStore.getState().setAuth("fake-token", {
      id: "123e4567-e89b-12d3-a456-426614174000",
      email: "test@example.com",
      created_at: new Date().toISOString(),
      onboarding_dismissed: true,
    });

    vi.spyOn(api, "GET").mockImplementation((path: unknown) => {
      if (path === "/api/profile/insights") {
        return Promise.resolve({
          data: {
            confidence_score: "Low",
            total_games: 0,
            strengths: [],
            weaknesses: [],
            suggestions: [],
          },
          error: undefined,
          response: new Response(),
        } as never);
      }
      return Promise.resolve({
        data: {
          player: {
            id: "123e4567-e89b-12d3-a456-426614174000",
            email: "test@example.com",
            created_at: new Date().toISOString(),
            onboarding_dismissed: true,
          },
          data_sources: [],
        },
        error: undefined,
        response: new Response(),
      } as never);
    });

    const postSpy = vi.spyOn(api, "POST").mockResolvedValue({
      data: {
        data_source: {
          id: "ds-1",
          player_id: "123e4567-e89b-12d3-a456-426614174000",
          type: "chessdotcom",
          username: "magnuscarlsen",
          last_synced_at: null,
        },
        status: "importing",
      },
      error: undefined,
      response: new Response(),
    });

    renderWithRouter(["/"]);

    const input = await screen.findByLabelText(/^Username$/i);
    await user.type(input, "magnuscarlsen");
    await user.click(screen.getByRole("button", { name: /Connect Account/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/api/profile/sources",
        expect.objectContaining({
          body: { type: "chessdotcom", username: "magnuscarlsen" },
        })
      );
    });
  });
});
