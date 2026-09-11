import { create } from "zustand";

export interface Player {
  id: string;
  email: string;
  created_at: string;
  onboarding_dismissed: boolean;
}

interface AuthState {
  token: string | null;
  player: Player | null;
  setAuth: (token: string, player: Player) => void;
  updatePlayer: (player: Partial<Player>) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  player: null,
  setAuth: (token, player) => {
    set({ token, player });
  },
  updatePlayer: (updated) => {
    set((state) => (state.player ? { player: { ...state.player, ...updated } } : {}));
  },
  clearAuth: () => {
    set({ token: null, player: null });
  },
}));
