import { describe, it, expect, beforeEach, vi } from "vitest";
import { useAuthStore } from "./auth";

describe("useAuthStore persistence", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    vi.restoreAllMocks();
  });

  it("stores token in localStorage on setToken and clears on clearToken", () => {
    useAuthStore.getState().setToken("sample-token-123");
    expect(useAuthStore.getState().token).toBe("sample-token-123");
    expect(localStorage.getItem("chessbud_token")).toBe("sample-token-123");

    useAuthStore.getState().clearToken();
    expect(useAuthStore.getState().token).toBeNull();
    expect(localStorage.getItem("chessbud_token")).toBeNull();
  });

  it("stores token in localStorage on setAuth and clears on clearAuth", () => {
    useAuthStore.getState().setAuth("sample-auth-token", {
      id: "p1",
      email: "p1@example.com",
      created_at: new Date().toISOString(),
      onboarding_dismissed: true,
    });
    expect(useAuthStore.getState().token).toBe("sample-auth-token");
    expect(localStorage.getItem("chessbud_token")).toBe("sample-auth-token");

    useAuthStore.getState().clearAuth();
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().player).toBeNull();
    expect(localStorage.getItem("chessbud_token")).toBeNull();
  });
});
