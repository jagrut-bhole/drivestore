import { apiClient } from "@/lib/apiClient";
import { LoginResponse, User } from "../types/auth.types";

export const authApi = {
  register: async (data: { name: string; email: string; password: string }) => {
    return apiClient<{ user: { email: string } }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  verifyEmail: (token: string) => apiClient<LoginResponse>("/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  }),

  resendVerification: (email: string) => apiClient<null>("/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email }),
  }),

  getMe: async (): Promise<User> => {
    return apiClient<User>("/users/me", {
      method: "GET"
    })
  },

  logout: async () => {
    return apiClient<void>("/auth/logout", {
      method: "POST"
    })
  },
};
