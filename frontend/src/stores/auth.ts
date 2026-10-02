import { createStore } from "./createStore";

export interface Player {
  id: string;
  email: string;
  created_at: string;
  onboarding_dismissed: boolean;
  estimated_elo?: number;
}

interface AuthState {
  token: string | null;
  player: Player | null;
  setAuth: (token: string, player: Player) => void;
  setToken: (token: string) => void;
  updatePlayer: (player: Partial<Player>) => void;
  clearAuth: () => void;
  clearToken: () => void;
}

const TOKEN_KEY = "chessbud_token";

const getInitialToken = (): string | null => {
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
};

export const useAuthStore = createStore<AuthState>((set) => ({
  token: getInitialToken(),
  player: null,
  setAuth: (token, player) => {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(TOKEN_KEY, token);
      }
    } catch {
      // Ignore storage write errors
    }
    set({ token, player });
  },
  setToken: (token) => {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(TOKEN_KEY, token);
      }
    } catch {
      // Ignore storage write errors
    }
    set({ token });
  },
  updatePlayer: (updated) => {
    set((state) => (state.player ? { player: { ...state.player, ...updated } } : {}));
  },
  clearAuth: () => {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      // Ignore storage removal errors
    }
    set({ token: null, player: null });
  },
  clearToken: () => {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      // Ignore storage removal errors
    }
    set({ token: null });
  },
}));
