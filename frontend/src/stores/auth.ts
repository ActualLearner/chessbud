import { create } from "zustand";

export interface Player {
  id: string;
  email: string;
  created_at: string;
}

interface AuthState {
  token: string | null;
  player: Player | null;
  setAuth: (token: string, player: Player) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  player: null,
  setAuth: (token, player) => {
    set({ token, player });
  },
  clearAuth: () => {
    set({ token: null, player: null });
  },
}));
