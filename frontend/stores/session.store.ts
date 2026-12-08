import { create } from "zustand";
import type { User } from "@/features/auth/types/auth.types";

type Identity = Pick<User, "id" | "name" | "email">;

interface SessionState {
  user: Identity | null;
  setUser: (user: Identity | null) => void;
}

// The HTTP-only cookie authenticates requests. This store holds display state only.
export const useSessionStore = create<SessionState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));
