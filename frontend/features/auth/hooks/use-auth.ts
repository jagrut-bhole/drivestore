import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi } from "../api/auth.api";
import { useSessionStore } from "@/stores/session.store";

export const AUTH_KEY = ["auth", "me"];

export function useCurrentUser() {
  return useQuery({
    queryKey: AUTH_KEY,
    queryFn: authApi.getMe,
    retry: false,
  });
}

export function useRegister() {
  return useMutation({ mutationFn: authApi.register });
}

export function useLogout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: authApi.logout,

    onSuccess: async () => {
      useSessionStore.getState().setUser(null);
      queryClient.clear();

    }
  })
}
