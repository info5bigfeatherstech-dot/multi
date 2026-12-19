import { apiClient, normalizeApiError } from "./client";

export interface SupportTicketPayload {
  name: string;
  phone: string;
  email?: string;
  orderNumber?: string;
  category: string;
  message: string;
}

export interface SupportTicket {
  id?: string;
  ticketId: string;
  name: string;
  phone: string;
  email: string;
  orderNumber: string;
  category: string;
  message: string;
  status: "Open" | "In Progress" | "Resolved";
  submittedAt: string;
  createdAt?: string;
  updatedAt?: string;
}

export const supportTicketsApi = {
  create: async (payload: SupportTicketPayload) => {
    try {
      const res = await apiClient.post("/support-tickets", payload);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  listAdmin: async (params?: { status?: string; search?: string }) => {
    try {
      const res = await apiClient.get("/admin/support-tickets", {
        params,
        headers: { "x-storefront": "ecomm" },
        useAdminAuth: true,
      } as any);
      return (res.data?.tickets || []) as SupportTicket[];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  updateStatus: async (ticketId: string, status: SupportTicket["status"]) => {
    try {
      const res = await apiClient.patch(
        `/admin/support-tickets/${encodeURIComponent(ticketId)}/status`,
        { status },
        { headers: { "x-storefront": "ecomm" }, useAdminAuth: true } as any
      );
      return res.data?.ticket as SupportTicket;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  remove: async (ticketId: string) => {
    try {
      await apiClient.delete(`/admin/support-tickets/${encodeURIComponent(ticketId)}`, {
        headers: { "x-storefront": "ecomm" },
        useAdminAuth: true,
      } as any);
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};
