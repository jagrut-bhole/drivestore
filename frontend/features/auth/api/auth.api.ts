import { apiClient } from "@/lib/apiClient";
import { LoginResponse, User } from "../types/auth.types";

export const authApi = {
  login: async (data: {
    email: string;
    password: string;
  }) => {
    return apiClient<LoginResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(data)
    })
  },


  register: async (data: { name: string; email: string; password: string }) => {
    return apiClient<LoginResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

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
