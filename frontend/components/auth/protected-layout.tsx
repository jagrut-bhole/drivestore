"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import { useCurrentUser } from "@/features/auth/hooks/use-auth";
import { useSessionStore } from "@/stores/session.store";
import { ApiError } from "@/utils/apiError";

export function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: user, isPending, error, refetch } = useCurrentUser();
  const setUser = useSessionStore((state) => state.setUser);

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401) {
      setUser(null);
      queryClient.removeQueries({ queryKey: ["projects"] });
      queryClient.removeQueries({ queryKey: ["project-keys"] });
      router.replace("/signup");
    } else if (user) {
      setUser({ id: user.id, name: user.name, email: user.email });
    }
  }, [error, queryClient, router, setUser, user]);

  if (error && !(error instanceof ApiError && error.status === 401)) {
    return <main className="dashboard-content"><p role="alert">{error.message}</p><button onClick={() => void refetch()}>Try again</button></main>;
  }
  if (isPending || error || !user) {
    return <div>Loading...</div>;
  }

  return <>{children}</>;
}
