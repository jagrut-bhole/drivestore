import { apiClient } from "@/lib/apiClient";

export const driveApi = {
  connect: (reconnect?: string) =>
    apiClient<{ url: string }>(`/drive/connect${reconnect ? `?reconnect=${encodeURIComponent(reconnect)}` : ""}`),
  disconnect: (driveId: string) => apiClient<{ disconnected: boolean }>(`/drive/account/${driveId}`, { method: "DELETE" }),
};
