import { apiClient } from "@/lib/apiClient";

export const driveApi = {
  connect: () => apiClient<{ url: string }>("/drive/connect"),
  disconnect: (driveId: string) => apiClient<{ disconnected: boolean }>(`/drive/account/${driveId}`, { method: "DELETE" }),
};
