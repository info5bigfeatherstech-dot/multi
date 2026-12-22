import { apiClient, normalizeApiError, setAdminTokens, clearAdminTokens, refreshAdminAccessToken } from "./client";

/* ============================================================
   1. ADMIN AUTH & STAFF MANAGEMENT (10 Full API Endpoints)
   ============================================================ */
export const adminStaffApi = {
  // 1. List Staff (GET /admin/staff) - paginated with search & role filter
  listStaff: async (params?: { page?: number; limit?: number; search?: string; role?: string }) => {
    try {
      const res = await apiClient.get("/admin/staff", { params });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // 2. Get Staff Details (GET /admin/staff/:id)
  getStaffDetails: async (id: string) => {
    try {
      const res = await apiClient.get(`/admin/staff/${encodeURIComponent(id)}`);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // 3. Create Staff (POST /admin/staff)
  createStaff: async (payload: {
    name: string;
    email: string;
    phone?: string;
    role: string;
    password?: string;
    permissions?: Record<string, any>;
  }) => {
    try {
      const res = await apiClient.post("/admin/staff", payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // 4. Update Staff (PUT /admin/staff/:id)
  updateStaff: async (
    id: string,
    payload: {
      name?: string;
      phone?: string;
      role?: string;
      isActive?: boolean;
      permissions?: Record<string, any>;
      [key: string]: any;
    }
  ) => {
    try {
      const res = await apiClient.put(`/admin/staff/${encodeURIComponent(id)}`, payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // 5. Delete / Deactivate Staff (DELETE /admin/staff/:id)
  deleteStaff: async (id: string) => {
    try {
      const res = await apiClient.delete(`/admin/staff/${encodeURIComponent(id)}`);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // 6. Initiate Staff Reset (POST /admin/staff/:id/initiate-reset)
  initiateStaffReset: async (id: string) => {
    try {
      const res = await apiClient.post(`/admin/staff/${encodeURIComponent(id)}/initiate-reset`, {});
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // 7. Verify Staff Reset (POST /admin/staff/:id/verify-reset)
  verifyStaffReset: async (id: string, payload: { otp: string; newPassword: string }) => {
    try {
      const res = await apiClient.post(`/admin/staff/${encodeURIComponent(id)}/verify-reset`, payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // 8. Get My Profile (GET /auth/me — matches Offerwale Baba staff/admin auth flow; /admin/staff/profile/me is admin-only)
  getMyProfile: async () => {
    try {
      const res = await apiClient.get("/auth/me", { useAdminAuth: true } as any);
      return res.data?.data || res.data?.user || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  updateMyProfile: async (payload: { name?: string; phone?: string; email?: string; [key: string]: any }) => {
    try {
      const res = await apiClient.put("/admin/staff/profile/me", payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // 9. Initiate Self Reset (POST /admin/staff/profile/me/initiate-password-reset)
  initiateSelfReset: async () => {
    try {
      const res = await apiClient.post("/admin/staff/profile/me/initiate-password-reset", {});
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // 10. Verify Self Reset (POST /admin/staff/profile/me/verify-password-reset)
  verifySelfReset: async (payload: { otp: string; newPassword: string }) => {
    try {
      const res = await apiClient.post("/admin/staff/profile/me/verify-password-reset", payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

export const adminAuthApi = {
  login: async (credentials: { email?: string; identifier?: string; phone?: string; password: string }) => {
    try {
      const clean = (credentials.identifier || credentials.email || credentials.phone || "").trim();
      const isDigitsOnly = /^[0-9+() -]{7,15}$/.test(clean);
      const res = await apiClient.post("/auth/login", {
        identifier: clean,
        email: !isDigitsOnly ? clean : undefined,
        phone: isDigitsOnly ? clean : undefined,
        password: credentials.password,
        portal: "admin-ecomm",
      });
      const data = res.data?.data || res.data;
      const accessToken = data?.accessToken || data?.token || res.data?.accessToken;
      if (accessToken) {
        setAdminTokens(accessToken);
      }
      return {
        ...data,
        accessToken,
        token: accessToken,
      };
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  refreshToken: async () => {
    return refreshAdminAccessToken();
  },
  logout: async () => {
    try {
      await apiClient.post(
        "/auth/logout",
        { portal: "admin-ecomm" },
        {
          useAdminAuth: true,
          headers: { "x-auth-portal": "admin-ecomm" },
        } as any
      );
    } catch {
      // Local session is still cleared even if the access token already expired.
    } finally {
      clearAdminTokens();
    }
  },
  getStaffMembers: async (params?: any) => {
    try {
      const res = await apiClient.get("/admin/staff", { params });
      return res.data?.data?.staff || res.data?.data || res.data?.staff || [];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  createStaff: adminStaffApi.createStaff,
};

/* ============================================================
   2. ADMIN DASHBOARD & ANALYTICS APIs
   ============================================================ */
export const adminAnalyticsApi = {
  getSummary: async (range = "30d") => {
    try {
      const res = await apiClient.get("/admin/analytics/dashboard/summary", { params: { range } });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getCustomers: async (params?: { page?: number; limit?: number; search?: string }) => {
    try {
      const res = await apiClient.get("/admin/analytics/users", { params });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getCustomersPage: async (params?: { page?: number; limit?: number; search?: string }) => {
    try {
      const res = await apiClient.get("/admin/analytics/users", { params });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getCustomerById: async (userId: string) => {
    try {
      const res = await apiClient.get(`/admin/analytics/users/${encodeURIComponent(userId)}`);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getAllCarts: async (params?: { page?: number; limit?: number; sortBy?: string; order?: string }) => {
    try {
      const res = await apiClient.get("/admin/analytics/carts", {
        params: {
          page: params?.page ?? 1,
          limit: params?.limit ?? 20,
          sortBy: params?.sortBy ?? 'createdAt',
          order: params?.order ?? 'desc',
        },
      });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getAbandonedCarts: async (params?: { page?: number; limit?: number; hours?: number }) => {
    try {
      const res = await apiClient.get("/admin/analytics/carts/abandoned", {
        params: params ? { page: params.page ?? 1, limit: params.limit ?? 20, hours: params.hours ?? 24 } : undefined,
      });
      return params ? res.data : (res.data?.data || res.data || []);
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  sendAbandonedCartReminders: async (cartIds: string[]) => {
    try {
      const res = await apiClient.post("/admin/analytics/users/bulk-cart-reminder-push", { cartIds });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  sendBulkCartReminderEmail: async (userIds: string[]) => {
    try {
      const res = await apiClient.post(
        "/admin/analytics/users/bulk-cart-reminder-email",
        { userIds },
        { timeout: 180000 }
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  sendBulkCartReminderPush: async (userIds: string[]) => {
    try {
      const res = await apiClient.post(
        "/admin/analytics/users/bulk-cart-reminder-push",
        { userIds },
        { timeout: 60000 }
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  sendBulkWishlistReminderPush: async (userIds: string[]) => {
    try {
      const res = await apiClient.post(
        "/admin/analytics/users/bulk-wishlist-reminder-push",
        { userIds },
        { timeout: 60000 }
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getAllWishlists: async (params?: { page?: number; limit?: number; sortBy?: string; order?: string }) => {
    try {
      const res = await apiClient.get("/admin/analytics/wishlists", {
        params: {
          page: params?.page ?? 1,
          limit: params?.limit ?? 20,
          sortBy: params?.sortBy ?? 'createdAt',
          order: params?.order ?? 'desc',
        },
      });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getStaleWishlists: async (params?: { page?: number; limit?: number; days?: number }) => {
    try {
      const res = await apiClient.get("/admin/analytics/wishlists/stale", {
        params: {
          page: params?.page ?? 1,
          limit: params?.limit ?? 20,
          days: params?.days ?? 7,
        },
      });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getPopularWishlists: async (params?: { limit?: number }) => {
    try {
      const res = await apiClient.get("/admin/analytics/wishlists/popular-products", {
        params: params?.limit ? { limit: params.limit } : undefined,
      });
      return params ? res.data : (res.data?.data || res.data || []);
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getHighValueCarts: async (params?: { page?: number; limit?: number; minAmount?: number }) => {
    try {
      const res = await apiClient.get("/admin/analytics/carts/high-value", {
        params: params ? { page: params.page ?? 1, limit: params.limit ?? 20, minAmount: params.minAmount ?? 5000 } : undefined,
      });
      return params ? res.data : (res.data?.data || res.data || []);
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getCartById: async (cartId: string) => {
    try {
      const res = await apiClient.get(`/admin/analytics/carts/${encodeURIComponent(cartId)}`);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getWishlistById: async (wishlistId: string) => {
    try {
      const res = await apiClient.get(`/admin/analytics/wishlists/${encodeURIComponent(wishlistId)}`);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  sendCustomerOutreach: async (
    userId: string,
    payload: { context: 'cart' | 'wishlist'; channel: 'email' | 'push' | 'whatsapp' }
  ) => {
    try {
      const res = await apiClient.post(
        `/admin/analytics/users/${encodeURIComponent(userId)}/outreach`,
        payload,
        { timeout: 60000 }
      );
      return res.data?.data || res.data;
    } catch (err: any) {
      const outreach = err?.response?.data?.data;
      const wrapped: any = new Error(normalizeApiError(err));
      wrapped.outreach = outreach || null;
      throw wrapped;
    }
  },
};

/* ============================================================
   3. ADMIN PRODUCTS & MODALS (CRUD, Edit, Bulk Upload)
   ============================================================ */
export const adminProductsApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    status?: string;
    stockStatus?: string;
  }) => {
    try {
      const res = await apiClient.get("/admin/products/all", { params, timeout: 60000 });
      return res.data?.data || res.data;
    } catch (err: any) {
      const wrapped: any = new Error(normalizeApiError(err));
      wrapped.status = err?.response?.status;
      wrapped.retryAfter = Number(err?.response?.data?.retryAfter || err?.response?.headers?.['retry-after'] || 0);
      throw wrapped;
    }
  },
  create: async (payload: FormData | Record<string, any>) => {
    try {
      const isFormData = payload instanceof FormData;
      const res = await apiClient.post("/admin/products", payload, {
        headers: isFormData ? { "Content-Type": "multipart/form-data" } : {},
      });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  update: async (slug: string, updates: FormData | Record<string, any>) => {
    try {
      const isFormData = updates instanceof FormData;
      const res = await apiClient.put(`/admin/products/${encodeURIComponent(slug)}`, updates, {
        headers: isFormData ? { "Content-Type": "multipart/form-data" } : {},
      });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  addVariant: async (slug: string, payload: Record<string, any>) => {
    try {
      const res = await apiClient.post(`/admin/products/${encodeURIComponent(slug)}/variants`, payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  deleteVariant: async (slug: string, productCode: string) => {
    try {
      const res = await apiClient.delete(`/admin/products/${encodeURIComponent(slug)}/variants`, {
        data: { productCode },
      });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  archive: async (slug: string) => {
    try {
      const res = await apiClient.delete(`/admin/products/${encodeURIComponent(slug)}`);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  restore: async (slug: string) => {
    try {
      const res = await apiClient.patch(`/admin/products/restore/${encodeURIComponent(slug)}`);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getArchived: async (params?: { page?: number; limit?: number; search?: string }) => {
    try {
      const res = await apiClient.get("/admin/products/archived", { params, timeout: 60000 });
      return res.data?.data || res.data;
    } catch (err: any) {
      const wrapped: any = new Error(normalizeApiError(err));
      wrapped.status = err?.response?.status;
      wrapped.retryAfter = Number(err?.response?.data?.retryAfter || err?.response?.headers?.['retry-after'] || 0);
      throw wrapped;
    }
  },
  bulkUpdateStatus: async (
    payloadOrIds: string[] | { slugs?: string[]; ids?: string[]; status?: string; channelStatus?: { ecomm?: string; wholesale?: string } },
    maybeStatus?: string
  ) => {
    try {
      let body: any = {};
      if (Array.isArray(payloadOrIds)) {
        const normStatus = String(maybeStatus || 'draft').toLowerCase();
        body = {
          slugs: payloadOrIds,
          status: normStatus === 'active' ? 'active' : 'draft',
          channelStatus: { ecomm: normStatus === 'active' ? 'active' : 'draft' },
        };
      } else {
        const normStatus = payloadOrIds.status ? String(payloadOrIds.status).toLowerCase() : undefined;
        body = {
          slugs: payloadOrIds.slugs || payloadOrIds.ids || [],
          ...(normStatus ? { status: normStatus === 'active' ? 'active' : 'draft' } : {}),
          channelStatus: payloadOrIds.channelStatus || (normStatus ? { ecomm: normStatus === 'active' ? 'active' : 'draft' } : undefined),
        };
      }
      const res = await apiClient.patch("/admin/products/bulk-status", body);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  uploadBulkCsv: async (file: File) => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await apiClient.post("/admin/products/bulk-upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

/* ============================================================
   4. INVENTORY TAB (Stock Adjustment Modal)
   ============================================================ */
export const adminInventoryApi = {
  getLowStock: async () => {
    try {
      const res = await apiClient.get("/admin/products/low-stock");
      return res.data?.data || res.data || [];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  adjustStock: async (payload: {
    productId: string;
    adjustmentQty: number;
    reason: string;
    notes?: string;
  }) => {
    try {
      const res = await apiClient.post("/admin/products/inventory/adjust", payload);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

/* ============================================================
   5. CATEGORIES & SUBCATEGORIES TAB
   ============================================================ */
export const adminCategoriesApi = {
  getAll: async () => {
    try {
      const res = await apiClient.get("/categories/admin/categories");
      return res.data?.categories || res.data?.data || res.data || [];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  create: async (payload: FormData | { name: string; slug?: string; description?: string; status?: string; order?: number; subcategories?: string[]; image?: string; [key: string]: any }) => {
    try {
      const res = await apiClient.post("/categories/admin/categories", payload, {
        headers: payload instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
      });
      return res.data?.category || res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  update: async (id: string, updates: FormData | Record<string, any>) => {
    try {
      const res = await apiClient.put(`/categories/admin/categories/${encodeURIComponent(id)}`, updates, {
        headers: updates instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
      });
      return res.data?.category || res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  delete: async (id: string) => {
    try {
      const res = await apiClient.delete(`/categories/admin/categories/${encodeURIComponent(id)}`);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  reorder: async (categories: Array<{ id: string; order: number }>) => {
    try {
      const res = await apiClient.post("/categories/admin/categories/reorder", { categories });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

/* ============================================================
   5b. ADMIN COUPONS API
   ============================================================ */
export const adminCouponsApi = {
  getAll: async () => {
    try {
      const res = await apiClient.get("/admin/coupons");
      return res.data?.coupons || res.data?.data || res.data || [];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  create: async (payload: any) => {
    try {
      const res = await apiClient.post("/admin/coupons", payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  delete: async (couponId: string) => {
    try {
      const res = await apiClient.delete(`/admin/coupons/${encodeURIComponent(couponId)}`);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  update: async (couponId: string, payload: any) => {
    try {
      const res = await apiClient.put(`/admin/coupons/${encodeURIComponent(couponId)}`, payload);
      return res.data?.coupon || res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  toggleStatus: async (couponId: string, isActive?: boolean) => {
    try {
      if (typeof isActive === 'boolean') {
        const res = await apiClient.put(`/admin/coupons/${encodeURIComponent(couponId)}`, { isActive });
        return res.data?.coupon || res.data?.data || res.data;
      }
      const res = await apiClient.patch(`/admin/coupons/${encodeURIComponent(couponId)}/toggle`);
      return res.data?.coupon || res.data?.data || res.data;
    } catch {
      const res = await apiClient.put(`/admin/coupons/${encodeURIComponent(couponId)}`, { isActive });
      return res.data?.coupon || res.data?.data || res.data;
    }
  },
};

/* ============================================================
   6. PRODUCT LABELS / BADGES TAB
   ============================================================ */
export interface ProductLabelItem {
  _id?: string;
  id?: string;
  name: string;
  slug: string;
  pagePath?: string;
  description?: string;
  style?: string;
  showInNav?: boolean;
  showOnHomepage?: boolean;
  homepageLimit?: number;
  homepageSortOrder?: number;
  storefronts?: string[];
  productCount?: number;
  isActive?: boolean;
  isDefault?: boolean;
  icon?: string;
  badgeText?: string;
  badgeStyle?: string;
  color?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const adminLabelsApi = {
  getAll: async (params?: { activeOnly?: boolean; search?: string }) => {
    try {
      const res = await apiClient.get("/admin/product-labels", { params });
      const payload = res.data?.data || res.data || [];
      if (Array.isArray(payload)) return payload;
      if (Array.isArray(payload?.labels)) return payload.labels;
      return [];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getById: async (idOrSlug: string) => {
    try {
      const res = await apiClient.get(`/admin/product-labels/${encodeURIComponent(idOrSlug)}`);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  create: async (label: Partial<ProductLabelItem>) => {
    try {
      const res = await apiClient.post("/admin/product-labels", label);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  update: async (idOrSlug: string, label: Partial<ProductLabelItem>) => {
    try {
      const res = await apiClient.put(`/admin/product-labels/${encodeURIComponent(idOrSlug)}`, label);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  delete: async (idOrSlug: string) => {
    try {
      const res = await apiClient.delete(`/admin/product-labels/${encodeURIComponent(idOrSlug)}`);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  updateFlags: async (payload: { slugs: string[]; flagType: string; value: boolean }) => {
    try {
      const res = await apiClient.put("/admin/products/updateFlags", payload);
      return res.data?.data || res.data;
    } catch {
      // Fallback
      const res = await apiClient.post("/admin/products/assign-labels", payload);
      return res.data?.data || res.data;
    }
  },
  assignToProducts: async (payload: { slugs: string[]; flagType: string; value: boolean }) => {
    return adminLabelsApi.updateFlags(payload);
  },
};

/* ============================================================
   7. ADMIN ORDERS, FULFILLMENT & RTO APIs
   ============================================================ */
export const adminOrdersApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    status?: string;
    bucket?: string;
    rangePreset?: string;
    from?: string;
    to?: string;
    search?: string;
    shippingSpeedScope?: 'standard' | 'same_day' | 'all' | string;
  }) => {
    try {
      const queryParams: any = { ...params };
      if (!queryParams.bucket && queryParams.status) {
        const s = String(queryParams.status).toLowerCase();
        if (s === 'pending') queryParams.bucket = 'new';
        else if (s === 'confirmed') queryParams.bucket = 'bill_sent';
        else if (s === 'ready to ship' || s === 'ready_to_ship') queryParams.bucket = 'ready_to_ship';
        else if (s === 'processing') queryParams.bucket = 'ready_to_pick';
        else if (s === 'shipped') queryParams.bucket = 'in_transit';
        else if (s === 'delivered') queryParams.bucket = 'completed';
        else if (s === 'cancelled') queryParams.bucket = 'others';
        else if (s === 'rto') queryParams.bucket = 'rto';
        else if (s === 'all') queryParams.bucket = 'all';
      }
      if (!queryParams.rangePreset && !queryParams.search) {
        queryParams.rangePreset = 'all';
      }
      const res = await apiClient.get("/admin/orders", { params: queryParams });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getSummary: async (params?: {
    shippingSpeedScope?: 'standard' | 'same_day' | 'all' | string;
    rangePreset?: string;
    from?: string;
    to?: string;
  }) => {
    try {
      const res = await apiClient.get("/admin/orders/summary", { params });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  downloadOrdersReport: async (params?: {
    rangePreset?: string;
    from?: string;
    to?: string;
    bucket?: string;
    search?: string;
  }): Promise<{ blob: Blob; filename: string; truncated: boolean }> => {
    try {
      const res = await apiClient.get("/admin/orders/report", {
        params,
        responseType: "blob",
        timeout: 120000,
        useAdminAuth: true,
      } as any);
      const blob: Blob = res.data;
      const ct = String(res.headers?.["content-type"] || "");
      if (ct.includes("application/json")) {
        const text = await blob.text();
        let msg = "Order report download failed";
        try {
          const parsed = JSON.parse(text);
          msg = parsed?.message || parsed?.error || msg;
        } catch {
          // keep fallback
        }
        throw new Error(msg);
      }
      if (!(blob instanceof Blob) || blob.size === 0) {
        throw new Error("Order report was empty.");
      }
      const cd = String(res.headers?.["content-disposition"] || "");
      const match = /filename="?([^";]+)"?/i.exec(cd);
      return {
        blob,
        filename: match?.[1] || `orders-report-${Date.now()}.csv`,
        truncated: String(res.headers?.["x-report-truncated"] || "") === "1",
      };
    } catch (err: any) {
      if (err instanceof Error && err.message && !(err as any)?.response) throw err;
      const data = err?.response?.data;
      if (data instanceof Blob) {
        try {
          const text = await data.text();
          const parsed = JSON.parse(text);
          throw new Error(parsed?.message || normalizeApiError(err));
        } catch (inner: any) {
          if (inner?.message && !String(inner.message).includes("JSON")) throw inner;
        }
      }
      throw new Error(normalizeApiError(err));
    }
  },
  updateFulfillmentStatus: async (
    orderId: string,
    status: string,
    trackingNumber?: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    const cleanId = String(orderId || "").replace(/^#/, "").trim();
    try {
      // Staff status endpoint is storefront-scoped (supports dropship isolation).
      const res = await apiClient.put(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/status`,
        { status, trackingNumber },
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  // RTO / Reverse Pickup
  getRtoOrders: async () => {
    try {
      const res = await apiClient.get("/admin/rto/orders");
      return res.data?.data || res.data || [];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  processRefund: async (orderId: string, amount: number) => {
    try {
      const res = await apiClient.post("/admin/rto/refund", { orderId, amount });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getById: async (orderId: string) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.get("/admin/orders", {
        params: { search: cleanId }
      });
      const data = res.data?.data || res.data;
      const orders = data?.orders || (Array.isArray(data) ? data : []);
      if (Array.isArray(orders) && orders.length > 0) {
        return orders.find((o: any) => o.orderId === cleanId || o.orderIdDisplay?.includes(cleanId)) || orders[0];
      }
      return null;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getBySearch: async (orderId: string) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.get("/admin/orders", {
        params: { search: cleanId }
      });
      const data = res.data?.data || res.data;
      const orders = data?.orders || (Array.isArray(data) ? data : []);
      if (Array.isArray(orders) && orders.length > 0) {
        return orders.find((o: any) => o.orderId === cleanId || o.orderIdDisplay?.includes(cleanId)) || orders[0];
      }
      return null;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  updateStatus: async (orderId: string, status: string) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.put(`/orders/admin/items/${encodeURIComponent(cleanId)}/status`, { status });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getOrderDetail: async (
    orderId: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    const cleanId = orderId.replace(/^#/, '').trim();
    if (!cleanId) return null;

    // Primary: dedicated admin full-detail endpoint (customer, address, items, paymentInfo)
    try {
      const res = await apiClient.get(
        `/admin/orders/${encodeURIComponent(cleanId)}`,
        adminOrderScopeConfig(storefront)
      );
      const data = res.data?.data || res.data;
      if (data?.order) return data.order;
      if (data?.orderId) return data;
    } catch (err: any) {
      const status = err?.response?.status;
      // 404 = truly missing; other errors still allow soft fallbacks below
      if (status && status !== 404) {
        throw new Error(normalizeApiError(err));
      }
    }

    // Dropship channel fallback: dedicated dropship admin order endpoint
    if (storefront === "dropship") {
      try {
        const res = await apiClient.get(
          `/admin/dropshipper/orders/${encodeURIComponent(cleanId)}`,
          adminOrderScopeConfig("dropship")
        );
        const data = res.data?.order || res.data?.data || res.data;
        if (data?.orderId || data?.order) {
          const order = data.order || data;
          if (res.data?.dropshipper && !order.dropshipper) {
            order.dropshipper = res.data.dropshipper;
          }
          return order;
        }
      } catch {
        // continue
      }
    }

    // Fallback: user/staff getOrder (populated) — admin token is allowed by getOrder
    try {
      const res = await apiClient.get(
        `/orders/items/${encodeURIComponent(cleanId)}`,
        adminOrderScopeConfig(storefront)
      );
      const data = res.data?.data || res.data;
      if (data?.order) return data.order;
      if (data?.orderId) return data;
    } catch {
      // continue
    }

    // Last resort: list search (summary row — incomplete; avoid if possible)
    try {
      const found = await adminOrdersApi.getBySearch(cleanId);
      if (found?.addressSnapshot || found?.items?.length) return found;
      // Skinny list rows lack address/customer — do not pretend they are full detail
      if (found) return found;
    } catch {
      // ignore
    }
    return null;
  },
  editPendingAddress: async (
    orderId: string,
    addressPatch: any,
    alsoUpdateSavedAddress = false,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/edit-pending-address`,
        {
          addressPatch,
          alsoUpdateSavedAddress,
        },
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  previewPendingAddressEdit: async (
    orderId: string,
    addressPatch: any,
    alsoUpdateSavedAddress = false,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/edit-pending-address/preview`,
        {
          addressPatch,
          alsoUpdateSavedAddress,
        },
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  refreshAddressIntelligence: async (
    orderId: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.get(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/address-intelligence?refresh=1`,
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  previewPendingOrderEdit: async (
    orderId: string,
    itemUpdates: Array<{ productId: string; variantId: string; quantity: number }>,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/edit-pending/preview`,
        {
          itemUpdates,
        },
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  applyPendingOrderEdit: async (
    orderId: string,
    itemUpdates: Array<{ productId: string; variantId: string; quantity: number }>,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/edit-pending`,
        {
          itemUpdates,
        },
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  ensureShipment: async (
    orderId: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    const cleanId = orderId.replace(/^#/, '');
    try {
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/fulfillment/ensure-shipment`,
        {},
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err: any) {
      const data = err?.response?.data;
      if (data && typeof data === 'object') return { success: false, ...data };
      throw new Error(normalizeApiError(err));
    }
  },
  assignShip: async (
    orderId: string,
    body?: {
      courierId?: number;
      confirmSubstitute?: boolean;
      bookAnyway?: boolean;
      hold?: boolean;
      reason?: string;
      liveRateInr?: number | null;
    },
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    const cleanId = orderId.replace(/^#/, '');
    try {
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/fulfillment/assign-ship`,
        body || {},
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err: any) {
      const data = err?.response?.data;
      if (data && typeof data === 'object') return { success: false, ...data };
      throw new Error(normalizeApiError(err));
    }
  },
  getPickupCalendar: async (
    params?: { daysAhead?: number; refresh?: boolean },
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const query: Record<string, any> = {};
      if (params?.daysAhead != null) query.daysAhead = params.daysAhead;
      if (params?.refresh) query.refresh = '1';
      const res = await apiClient.get("/orders/admin/fulfillment/pickup-calendar", {
        ...adminOrderScopeConfig(storefront),
        params: query,
      });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  bulkConfirm: async (
    orderIds: string[],
    concurrency?: number,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const payload: Record<string, any> = { orderIds };
      if (concurrency != null) payload.concurrency = concurrency;
      const res = await apiClient.post(
        "/orders/admin/items/bulk-approval/confirm",
        payload,
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  bulkCancel: async (
    orderIds: string[],
    concurrency?: number,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const payload: Record<string, any> = { orderIds };
      if (concurrency != null) payload.concurrency = concurrency;
      const res = await apiClient.post(
        "/orders/admin/items/bulk-approval/cancel",
        payload,
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  bulkShipNow: async (
    orderIds: string[],
    options?: { concurrency?: number; courierId?: number },
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const payload: Record<string, any> = { orderIds };
      if (options?.concurrency != null) payload.concurrency = options.concurrency;
      if (options?.courierId != null) payload.courierId = options.courierId;
      const res = await apiClient.post(
        "/orders/admin/items/bulk-fulfillment/ship-now",
        payload,
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  bulkSchedulePickup: async (
    orderIds: string[],
    pickupDate: string,
    concurrency?: number,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const payload: Record<string, any> = { orderIds, pickupDate };
      if (concurrency != null) payload.concurrency = concurrency;
      const res = await apiClient.post(
        "/orders/admin/items/bulk-fulfillment/schedule-pickup",
        payload,
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  bulkSyncShiprocket: async (
    orderIds: string[],
    concurrency?: number,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    try {
      const payload: Record<string, any> = { orderIds };
      if (concurrency != null) payload.concurrency = concurrency;
      const res = await apiClient.post(
        "/orders/admin/items/bulk-fulfillment/sync-shiprocket",
        payload,
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  bulkDownloadZip: async (
    kind: 'shipping-labels-zip' | 'manifests-zip' | 'tax-invoices-zip',
    orderIds: string[],
    options?: { concurrency?: number; labelSource?: string },
    storefront: LabelSettingsStorefront = "ecomm"
  ): Promise<{ blob: Blob; filename: string }> => {
    const payload: Record<string, any> = {
      orderIds,
      concurrency: options?.concurrency ?? 4,
    };
    if (options?.labelSource) payload.labelSource = options.labelSource;
    const res = await apiClient.post(
      `/orders/admin/items/bulk-documents/${kind}`,
      payload,
      {
        ...adminOrderScopeConfig(storefront),
        responseType: 'blob',
        timeout: 180000,
      }
    );
    const blob: Blob = res.data;
    const ct = String(res.headers?.['content-type'] || '');
    if (ct.includes('application/json')) {
      const text = await blob.text();
      let msg = 'Bulk download failed';
      try {
        const parsed = JSON.parse(text);
        msg = parsed?.message || parsed?.error || msg;
      } catch {
        // ignore parse error
      }
      throw new Error(msg);
    }
    if (!(blob instanceof Blob) || blob.size === 0) {
      throw new Error('Unexpected empty response from server.');
    }
    const prefix =
      kind === 'shipping-labels-zip'
        ? 'shipping-labels-bulk'
        : kind === 'manifests-zip'
        ? 'shiprocket-manifests-bulk'
        : 'tax-invoices-bulk';
    return { blob, filename: `${prefix}-${Date.now()}.zip` };
  },
  schedulePickup: async (
    orderId: string,
    pickupDate: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    const cleanId = String(orderId || "").replace(/^#/, "").trim();
    try {
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/fulfillment/schedule-pickup`,
        { pickupDate },
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err: any) {
      const data = err?.response?.data;
      if (data && typeof data === "object") return { success: false, ...data };
      throw new Error(normalizeApiError(err));
    }
  },
  syncShiprocket: async (
    orderId: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    const cleanId = String(orderId || "").replace(/^#/, "").trim();
    try {
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/fulfillment/sync-shiprocket`,
        {},
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err: any) {
      const data = err?.response?.data;
      if (data && typeof data === "object") return { success: false, ...data };
      throw new Error(normalizeApiError(err));
    }
  },
  generateManifest: async (
    orderId: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    const cleanId = String(orderId || "").replace(/^#/, "").trim();
    try {
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/fulfillment/manifest`,
        {},
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err: any) {
      const data = err?.response?.data;
      if (data && typeof data === "object") return { success: false, ...data };
      throw new Error(normalizeApiError(err));
    }
  },
  downloadManifestFile: async (
    orderId: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ): Promise<{ blob: Blob; filename: string }> => {
    const cleanId = String(orderId || "").replace(/^#/, "").trim();
    try {
      const res = await apiClient.get(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/fulfillment/manifest-file`,
        {
          ...adminOrderScopeConfig(storefront),
          responseType: "blob",
          timeout: 120000,
        }
      );
      const blob: Blob = res.data;
      const ct = String(res.headers?.["content-type"] || "");
      if (ct.includes("application/json")) {
        const text = await blob.text();
        let msg = "Manifest download failed";
        try {
          const parsed = JSON.parse(text);
          msg = parsed?.message || parsed?.error || msg;
        } catch {
          // keep fallback message
        }
        throw new Error(msg);
      }
      if (!(blob instanceof Blob) || blob.size === 0) {
        throw new Error("Manifest file was empty.");
      }
      const cd = String(res.headers?.["content-disposition"] || "");
      const match = /filename="?([^";]+)"?/i.exec(cd);
      return { blob, filename: match?.[1] || `manifest-${cleanId}.pdf` };
    } catch (err: any) {
      if (err instanceof Error && err.message && !(err as any)?.response) throw err;
      const data = err?.response?.data;
      if (data instanceof Blob) {
        try {
          const text = await data.text();
          const parsed = JSON.parse(text);
          throw new Error(parsed?.message || normalizeApiError(err));
        } catch (inner: any) {
          if (inner?.message && !String(inner.message).includes("JSON")) throw inner;
        }
      }
      throw new Error(normalizeApiError(err));
    }
  },
  retryPickup: async (
    orderId: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    const cleanId = String(orderId || "").replace(/^#/, "").trim();
    try {
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/fulfillment/retry-pickup`,
        {},
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err: any) {
      const data = err?.response?.data;
      if (data && typeof data === "object") return { success: false, ...data };
      throw new Error(normalizeApiError(err));
    }
  },
  cancelShipment: async (
    orderId: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ) => {
    const cleanId = String(orderId || "").replace(/^#/, "").trim();
    try {
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/fulfillment/cancel-shipment`,
        {},
        adminOrderScopeConfig(storefront)
      );
      return res.data?.data || res.data;
    } catch (err: any) {
      const data = err?.response?.data;
      if (data && typeof data === "object") return { success: false, ...data };
      throw new Error(normalizeApiError(err));
    }
  },
  downloadInvoiceHtml: async (
    orderId: string,
    storefront: LabelSettingsStorefront = "ecomm"
  ): Promise<Blob> => {
    const cleanId = String(orderId || "").replace(/^#/, "").trim();
    try {
      const res = await apiClient.get(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/invoice-html`,
        {
          ...adminOrderScopeConfig(storefront),
          responseType: "blob",
        }
      );
      const blob: Blob = res.data;
      const ct = String(res.headers?.["content-type"] || "");
      if (ct.includes("application/json")) {
        const text = await blob.text();
        let msg = "Invoice download failed";
        try {
          const parsed = JSON.parse(text);
          msg = parsed?.message || parsed?.error || msg;
        } catch {
          // keep fallback message
        }
        throw new Error(msg);
      }
      if (!(blob instanceof Blob) || blob.size === 0) {
        throw new Error("Invoice was empty.");
      }
      return blob;
    } catch (err: any) {
      if (err instanceof Error && err.message && !(err as any)?.response) throw err;
      const data = err?.response?.data;
      if (data instanceof Blob) {
        try {
          const text = await data.text();
          const parsed = JSON.parse(text);
          throw new Error(parsed?.message || normalizeApiError(err));
        } catch (inner: any) {
          if (inner?.message && !String(inner.message).includes("JSON")) throw inner;
        }
      }
      throw new Error(normalizeApiError(err));
    }
  },
};

/* ============================================================
   11. ADMIN PRODUCT REVIEWS & CUSTOM REVIEWS API
   ============================================================ */
export interface AdminReviewItem {
  _id: string;
  source: 'customer' | 'admin' | 'generated';
  storefront: string;
  rating: number;
  title?: string;
  comment: string;
  displayName?: string;
  isActive: boolean;
  verifiedPurchase?: boolean;
  orderId?: string | null;
  variantCode?: string;
  images?: Array<string | { url?: string; publicId?: string }>;
  adminReply?: { comment: string; repliedAt: string } | null;
  createdAt: string;
  updatedAt: string;
  product?: { _id?: string; id?: string; title?: string; name?: string; slug?: string; thumb?: string | null };
  customer?: { name?: string; phone?: string; email?: string } | null;
}

export interface ReviewSummary {
  averageRating: number | null;
  totalReviews: number;
  reviewCount?: number;
  distribution?: Record<string, number>;
}

export interface PublicReview {
  _id: string;
  rating: number;
  title?: string;
  comment: string;
  displayName?: string;
  verifiedPurchase: boolean;
  source: 'customer' | 'admin' | 'generated';
  adminReply?: { comment: string; repliedAt: string } | null;
  images?: string[];
  createdAt: string;
}

export const adminReviewsApi = {
  list: async (params?: {
    page?: number; limit?: number; productId?: string;
    source?: 'all' | 'customer' | 'admin' | 'generated';
    isActive?: 'true' | 'false' | boolean; search?: string; rating?: number | string;
  }) => {
    try {
      const q: any = { ...params };
      if (typeof q.isActive === 'boolean') q.isActive = q.isActive ? 'true' : 'false';
      const res = await apiClient.get("/admin/product-reviews", { params: q });
      return res.data?.data || res.data;
    } catch (err) { throw new Error(normalizeApiError(err)); }
  },
  patchStatus: async (id: string, isActive: boolean) => {
    try {
      const res = await apiClient.patch(`/admin/product-reviews/${encodeURIComponent(id)}/status`, { isActive });
      return res.data?.data || res.data;
    } catch (err) { throw new Error(normalizeApiError(err)); }
  },
  /** POST /api/admin/product-reviews/:id/reply — gracefully handles 404 if not supported by backend yet */
  addReply: async (id: string, comment: string) => {
    try {
      const res = await apiClient.post(`/admin/product-reviews/${encodeURIComponent(id)}/reply`, { comment });
      return res.data?.data || res.data;
    } catch (err: any) {
      if (err?.response?.status === 404) throw new Error('Admin reply endpoint not yet available on backend');
      throw new Error(normalizeApiError(err));
    }
  },
  createGenerated: async (payload: {
    productId: string; variantCode?: string;
    displayName?: string; reviewerName?: string;
    rating: number; title?: string; comment: string;
    verifiedPurchase?: boolean; isActive?: boolean;
    date?: string;
  }) => {
    try {
      const body = { ...payload, displayName: payload.displayName || payload.reviewerName || '' };
      const res = await apiClient.post("/admin/product-reviews/generated", body);
      return res.data?.data || res.data;
    } catch (err) { throw new Error(normalizeApiError(err)); }
  },
  updateGenerated: async (id: string, updates: {
    rating?: number; title?: string; comment?: string;
    displayName?: string; reviewerName?: string;
    isActive?: boolean; verifiedPurchase?: boolean; date?: string;
  }) => {
    try {
      const body = { ...updates, displayName: updates.displayName || updates.reviewerName };
      const res = await apiClient.put(`/admin/product-reviews/generated/${encodeURIComponent(id)}`, body);
      return res.data?.data || res.data;
    } catch (err) { throw new Error(normalizeApiError(err)); }
  },
  deleteGenerated: async (id: string) => {
    try {
      const res = await apiClient.delete(`/admin/product-reviews/generated/${encodeURIComponent(id)}`);
      return res.data?.data || res.data;
    } catch (err) { throw new Error(normalizeApiError(err)); }
  },
};

/* ============================================================
   12. ADMIN OUT OF STOCK INQUIRIES API
   ============================================================ */
export interface AdminOosInquiry {
  id: string;
  productId: string;
  variantId: string;
  productName: string;
  productSlug?: string | null;
  variantSku?: string | null;
  productImage?: string | null;
  email?: string | null;
  phone?: string | null;
  status: 'pending' | 'notified' | 'closed';
  storefront: string;
  reason?: string;
  createdAt: string;
  updatedAt: string;
  notifiedAt?: string | null;
  closedAt?: string | null;
  adminNote?: string | null;
}

export const adminOosInquiriesApi = {
  list: async (params?: { page?: number; limit?: number; status?: string; search?: string; days?: number }) => {
    try {
      const res = await apiClient.get("/admin/oos-inquiries", { params });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  updateStatus: async (id: string, payload: { status: 'pending' | 'notified' | 'closed'; adminNote?: string }) => {
    try {
      const res = await apiClient.patch(`/admin/oos-inquiries/${encodeURIComponent(id)}/status`, payload);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

/* ============================================================
   13. ADMIN RETURNS & REFUNDS API
   ============================================================ */
export interface AdminReturnRequestItem {
  orderId: string;
  createdAt: string;
  updatedAt: string;
  totalAmount: number;
  paymentStatus: string;
  orderStatus: string;
  customerName?: string | null;
  customerPhone?: string | null;
  returnInfo: {
    status?: string | null;
    reasonType?: string | null;
    reasonMessage?: string | null;
    refundContext?: string | null;
    requestedAt?: string | null;
    approvedAt?: string | null;
    rejectedAt?: string | null;
    reverseProviderStatus?: string | null;
    reverseAwb?: string | null;
    reverseCarrier?: string | null;
    decisionReason?: string | null;
    proofs?: string[];
    proofVideo?: string | null;
    proofImages?: string[] | null;
    windowDays?: number;
  };
}

export const adminReturnsApi = {
  listRequests: async (params?: { status?: string; page?: number; limit?: number }) => {
    try {
      const res = await apiClient.get("/orders/admin/returns/requests", {
        params,
        headers: { "x-storefront": "ecomm" },
      });
      return res.data;
    } catch (err: any) {
      const serverCode = err.response?.data?.code;
      const serverMsg = err.response?.data?.message || err.response?.data?.error || normalizeApiError(err);
      const customErr = new Error(serverMsg) as any;
      customErr.code = serverCode;
      customErr.status = err.response?.status;
      customErr.response = err.response;
      throw customErr;
    }
  },
  getRequest: async (orderId: string) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.get(`/orders/admin/returns/requests/${encodeURIComponent(cleanId)}`, {
        headers: { "x-storefront": "ecomm" },
      });
      return res.data;
    } catch (err: any) {
      const serverCode = err.response?.data?.code;
      const serverMsg = err.response?.data?.message || err.response?.data?.error || normalizeApiError(err);
      const customErr = new Error(serverMsg) as any;
      customErr.code = serverCode;
      customErr.status = err.response?.status;
      customErr.response = err.response;
      throw customErr;
    }
  },
  decide: async (
    orderId: string,
    payload: {
      decision: 'approve' | 'reject';
      decisionReason?: string;
      returnReasonId?: string;
      customerRequest?: string;
    }
  ) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/admin/returns/requests/${encodeURIComponent(cleanId)}/decision`,
        payload,
        { headers: { "x-storefront": "ecomm" } }
      );
      return res.data;
    } catch (err: any) {
      const serverCode = err.response?.data?.code;
      const serverMsg = err.response?.data?.message || err.response?.data?.error || normalizeApiError(err);
      const customErr = new Error(serverMsg) as any;
      customErr.code = serverCode;
      customErr.status = err.response?.status;
      customErr.response = err.response;
      throw customErr;
    }
  },
  initiateRefund: async (orderId: string, payload?: { amountInr?: number; amount?: number }) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/admin/returns/requests/${encodeURIComponent(cleanId)}/refund`,
        payload || {},
        { headers: { "x-storefront": "ecomm" } }
      );
      return res.data;
    } catch (err: any) {
      const serverCode = err.response?.data?.code;
      const serverMsg = err.response?.data?.message || err.response?.data?.error || normalizeApiError(err);
      const customErr = new Error(serverMsg) as any;
      customErr.code = serverCode;
      customErr.status = err.response?.status;
      customErr.response = err.response;
      throw customErr;
    }
  },
  getChat: async (orderId: string) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.get(`/orders/admin/returns/requests/${encodeURIComponent(cleanId)}/chat`, {
        headers: { "x-storefront": "ecomm" },
      });
      return res.data;
    } catch (err: any) {
      const serverCode = err.response?.data?.code;
      const serverMsg = err.response?.data?.message || err.response?.data?.error || normalizeApiError(err);
      const customErr = new Error(serverMsg) as any;
      customErr.code = serverCode;
      customErr.status = err.response?.status;
      customErr.response = err.response;
      throw customErr;
    }
  },
  sendChat: async (orderId: string, message: string) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/admin/returns/requests/${encodeURIComponent(cleanId)}/chat`,
        { message: message.trim(), text: message.trim() },
        { headers: { "x-storefront": "ecomm" } }
      );
      return res.data;
    } catch (err: any) {
      const serverCode = err.response?.data?.code;
      const serverMsg = err.response?.data?.message || err.response?.data?.error || normalizeApiError(err);
      const customErr = new Error(serverMsg) as any;
      customErr.code = serverCode;
      customErr.status = err.response?.status;
      customErr.response = err.response;
      throw customErr;
    }
  },
  retryReversePickup: async (orderId: string) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/admin/returns/requests/${encodeURIComponent(cleanId)}/reverse-pickup/retry`,
        {},
        { headers: { "x-storefront": "ecomm" } }
      );
      return res.data;
    } catch (err: any) {
      const serverCode = err.response?.data?.code;
      const serverMsg = err.response?.data?.message || err.response?.data?.error || normalizeApiError(err);
      const customErr = new Error(serverMsg) as any;
      customErr.code = serverCode;
      customErr.status = err.response?.status;
      customErr.response = err.response;
      throw customErr;
    }
  },
  adminOrderRefund: async (orderId: string, payload?: { amount?: number }) => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/refund`,
        payload || {},
        { headers: { "x-storefront": "ecomm" } }
      );
      return res.data;
    } catch (err: any) {
      const serverCode = err.response?.data?.code;
      const serverMsg = err.response?.data?.message || err.response?.data?.error || normalizeApiError(err);
      const customErr = new Error(serverMsg) as any;
      customErr.code = serverCode;
      customErr.status = err.response?.status;
      customErr.response = err.response;
      throw customErr;
    }
  },
};

/* ============================================================
   14. ADMIN RTO API (Expanded)
   ============================================================ */
export interface AdminRtoOrder {
  orderId: string;
  orderIdDisplay?: string;
  customerName?: string;
  contactPhone?: string;
  subtotalInr?: number;
  amountInr?: number;
  totalAmount?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  orderStatus?: string;
  providerStatus?: string | null;
  rtoStatus: string;
  rtoStage?: string;
  rtoReason?: string;
  rtoReasonCategory?: string;
  rtoRefundAmount?: number | null;
  refundCalculation?: {
    eligible: boolean;
    maxRefundableInr: number;
    deductions?: number;
    netRefund?: number;
  };
  warehouseDelivered?: boolean;
  adminActionRequired?: boolean;
  shipmentInfo?: any;
  createdAt: string;
  updatedAt?: string;
}

export const adminRtoApi = {
  getOrders: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    section?: string;
    sortBy?: string;
    sortOrder?: string;
    preset?: string;
    from?: string;
    to?: string;
  }) => {
    try {
      const res = await apiClient.get("/admin/rto/orders", { params });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getAnalytics: async (params?: { from?: string; to?: string; preset?: string }) => {
    try {
      const res = await apiClient.get("/admin/rto/analytics", { params });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  exportReport: async (params?: { format?: 'csv' | 'json'; status?: string; section?: string; preset?: string }) => {
    try {
      const res = await apiClient.get("/admin/rto/report", {
        params,
        responseType: params?.format === 'json' ? 'json' : 'blob',
      });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  autoSyncStatuses: async (params?: { preset?: string; staleMinutes?: number }) => {
    try {
      const res = await apiClient.post("/admin/rto/auto-sync-statuses", null, { params });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  processRefund: async (payload: { orderId: string; rtoShippingOverride?: number }) => {
    try {
      const res = await apiClient.post("/admin/rto/refund", payload);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  rejectRefund: async (payload: { orderId: string; note?: string; action?: 'reject' | 'close' }) => {
    try {
      const res = await apiClient.post("/admin/rto/reject", payload);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  bulkAction: async (payload: { action: 'refund' | 'reject' | 'close'; orderIds: string[]; note?: string }) => {
    try {
      const res = await apiClient.post("/admin/rto/bulk-action", payload);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

/* ============================================================
   14. STORE SETTINGS & CONTROLS APIs
   ============================================================ */

export interface AdminStoreControlsData {
  globalStoreAccess: boolean;
  deliveryServices: boolean;
  selfPickup: boolean;
  businessFramework: string;
}

// Store Operational Controls API
export const adminStoreControlsApi = {
  getControls: async (): Promise<AdminStoreControlsData> => {
    try {
      const res = await apiClient.get("/admin/store-controls");
      if (res.data?.data) return res.data.data;
      if (res.data) return res.data;
    } catch {}

    // Check shipping settings for deliveryServices status
    let deliveryServices = true;
    try {
      const shipping = await adminShippingSettingsApi.getSettings();
      if (shipping && typeof shipping.enabled === 'boolean') {
        deliveryServices = shipping.enabled;
      }
    } catch {}

    const saved = typeof window !== 'undefined' ? localStorage.getItem('abb_store_controls') : null;
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          globalStoreAccess: parsed.globalStoreAccess ?? true,
          deliveryServices: typeof parsed.deliveryServices === 'boolean' ? parsed.deliveryServices : deliveryServices,
          selfPickup: parsed.selfPickup ?? false,
          businessFramework: parsed.businessFramework || 'Business to Customer (B2C)',
        };
      } catch {}
    }

    return {
      globalStoreAccess: true,
      deliveryServices,
      selfPickup: false,
      businessFramework: 'Business to Customer (B2C)',
    };
  },

  updateControls: async (payload: Partial<AdminStoreControlsData>): Promise<AdminStoreControlsData> => {
    // If deliveryServices is being updated, sync with shipping provider settings API
    if (typeof payload.deliveryServices === 'boolean') {
      try {
        await adminShippingSettingsApi.updateSettings({
          enabled: payload.deliveryServices,
        });
      } catch (err) {
        console.warn('Syncing deliveryServices to shipping provider settings failed:', err);
      }
    }

    try {
      const res = await apiClient.put("/admin/store-controls", payload);
      const data = res.data?.data || res.data;
      if (typeof window !== 'undefined' && data) {
        localStorage.setItem('abb_store_controls', JSON.stringify(data));
      }
      return data;
    } catch {
      // Local fallback sync
      const saved = typeof window !== 'undefined' ? localStorage.getItem('abb_store_controls') : null;
      const current = saved ? JSON.parse(saved) : {
        globalStoreAccess: true,
        deliveryServices: true,
        selfPickup: false,
        businessFramework: 'Business to Customer (B2C)',
      };
      const merged = { ...current, ...payload };
      if (typeof window !== 'undefined') {
        localStorage.setItem('abb_store_controls', JSON.stringify(merged));
      }
      return merged;
    }
  },
};

// 1. Controls API (COD & Partial Payment Policies)
export const adminCheckoutSettingsApi = {
  getPolicy: async () => {
    try {
      const res = await apiClient.get("/checkout/admin/settings");
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  updatePolicy: async (payload: {
    codEnabled?: boolean;
    partialPaymentEnabled?: boolean;
    partialPaymentPercent?: number | null;
  }) => {
    try {
      const res = await apiClient.put("/checkout/admin/settings", payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

// 2. Delivery & Shipping Provider Settings API
export const adminShippingSettingsApi = {
  getSettings: async () => {
    try {
      const res = await apiClient.get("/shipping-provider/admin/settings");
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  updateSettings: async (payload: {
    activeProvider?: string;
    warehouseId?: string;
    pickupPincode?: string;
    enabled?: boolean;
    shipmozo?: any;
    sameDay?: {
      enabled?: boolean;
      pincodes?: string[] | string;
      openHour?: number;
      cutoffHour?: number;
      floorFeeInr?: number;
      feeBuffer?: number;
      warehouseLat?: number | null;
      warehouseLng?: number | null;
    };
    standardDelivery?: {
      enabled?: boolean;
    };
  }) => {
    try {
      const body: any = {};
      if (payload.activeProvider !== undefined) {
        body.activeProvider = payload.activeProvider;
      }
      if (payload.sameDay !== undefined) {
        body.sameDay = payload.sameDay;
      }
      if (payload.standardDelivery !== undefined) {
        body.standardDelivery = payload.standardDelivery;
      }
      if (payload.shipmozo !== undefined || payload.warehouseId !== undefined || payload.pickupPincode !== undefined || payload.enabled !== undefined) {
        body.shipmozo = payload.shipmozo || {
          warehouseId: payload.warehouseId || undefined,
          pickupPincode: payload.pickupPincode ? payload.pickupPincode.replace(/\D/g, '').slice(0, 6) : undefined,
          enabled: payload.enabled ?? true,
        };
      }
      const res = await apiClient.put("/shipping-provider/admin/settings", body);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getWarehouses: async () => {
    try {
      const res = await apiClient.get("/shipping-provider/admin/shipmozo/warehouses");
      return res.data?.data || res.data || [];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  testShipmozo: async () => {
    try {
      const res = await apiClient.post("/shipping-provider/admin/shipmozo/test");
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

// 3. Custom shipping label settings (ecomm standard | dropship — independent configs)
export type LabelSettingsStorefront = "ecomm" | "dropship" | "wholesale";

function labelSettingsHeaders(storefront: LabelSettingsStorefront = "ecomm") {
  return {
    "x-storefront": storefront,
  } as Record<string, string>;
}

/** Admin order/fulfillment calls scoped by storefront (dropship stays isolated). */
function adminOrderScopeConfig(storefront: LabelSettingsStorefront = "ecomm") {
  return {
    headers: labelSettingsHeaders(storefront),
    useAdminAuth: true,
  } as any;
}

export const adminShipmozoLabelSettingsApi = {
  getSettings: async (storefront: LabelSettingsStorefront = "ecomm") => {
    try {
      const res = await apiClient.get("/shipping-provider/admin/shipmozo-label-settings", {
        headers: labelSettingsHeaders(storefront),
        useAdminAuth: true,
      } as any);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  updateSettings: async (payload: any, storefront: LabelSettingsStorefront = "ecomm") => {
    try {
      const res = await apiClient.put("/shipping-provider/admin/shipmozo-label-settings", payload, {
        headers: labelSettingsHeaders(storefront),
        useAdminAuth: true,
      } as any);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  preview: async (payload: any, storefront: LabelSettingsStorefront = "ecomm") => {
    try {
      const res = await apiClient.post(
        "/shipping-provider/admin/shipmozo-label-settings/preview",
        payload,
        {
          headers: labelSettingsHeaders(storefront),
          useAdminAuth: true,
        } as any
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  uploadLogo: async (file: File, storefront: LabelSettingsStorefront = "ecomm") => {
    try {
      const formData = new FormData();
      formData.append("logo", file);
      const res = await apiClient.post("/shipping-provider/admin/shipmozo-label-settings/logo", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
          ...labelSettingsHeaders(storefront),
        },
        useAdminAuth: true,
      } as any);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  removeLogo: async (storefront: LabelSettingsStorefront = "ecomm") => {
    try {
      const res = await apiClient.delete("/shipping-provider/admin/shipmozo-label-settings/logo", {
        headers: labelSettingsHeaders(storefront),
        useAdminAuth: true,
      } as any);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

/** Download shipping label file — admin chooses Custom vs Provider. */
export const adminShippingLabelApi = {
  downloadLabelFile: async (
    orderId: string,
    opts?: {
      labelSource?: "custom" | "provider";
      /** Use dropship scope for dropship channel orders (never mix with ecomm). */
      storefront?: LabelSettingsStorefront;
    }
  ): Promise<{ blob: Blob; filename: string; labelSource: string }> => {
    const cleanId = String(orderId || "").replace(/^#/, "").trim();
    if (!cleanId) throw new Error("orderId is required");
    const labelSource = opts?.labelSource === "provider" ? "provider" : "custom";
    const storefront = opts?.storefront || "ecomm";
    try {
      const res = await apiClient.get(
        `/orders/admin/items/${encodeURIComponent(cleanId)}/fulfillment/shipping-label-file`,
        {
          params: { labelSource },
          responseType: "blob",
          headers: labelSettingsHeaders(storefront),
          useAdminAuth: true,
        } as any
      );
      const cd = String(res.headers?.["content-disposition"] || "");
      const match = /filename="?([^";]+)"?/i.exec(cd);
      const filename = match?.[1] || `${labelSource}-label-${cleanId}.pdf`;
      const resolvedSource = String(res.headers?.["x-label-source"] || labelSource);
      return { blob: res.data as Blob, filename, labelSource: resolvedSource };
    } catch (err: any) {
      // Axios blob errors may hide JSON message — try to surface it.
      const data = err?.response?.data;
      if (data instanceof Blob) {
        try {
          const text = await data.text();
          const parsed = JSON.parse(text);
          throw new Error(parsed?.message || normalizeApiError(err));
        } catch (inner: any) {
          if (inner?.message && !String(inner.message).includes("JSON")) throw inner;
        }
      }
      throw new Error(normalizeApiError(err));
    }
  },
};

/* ============================================================
   SIMPLE SAME DAY DELIVERY ADMIN — not Shiprocket Quick
   ============================================================ */
export const adminSameDayDeliveryApi = {
  getSettings: async () => {
    try {
      const res = await apiClient.get("/admin/same-day-delivery/settings");
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  updateSettings: async (payload: { enabled?: boolean; pincodes?: string[] | string }) => {
    try {
      const res = await apiClient.put("/admin/same-day-delivery/settings", payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  getOrdersSummary: async (params?: {
    rangePreset?: string;
    from?: string;
    to?: string;
    presetDays?: number | string;
  }) => {
    try {
      const res = await apiClient.get("/admin/same-day-delivery/orders/summary", { params });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  listOrders: async (params?: {
    tab?: 'pending' | 'shipped' | 'cancelled' | string;
    page?: number;
    limit?: number;
    search?: string;
    rangePreset?: string;
    from?: string;
    to?: string;
  }) => {
    try {
      const res = await apiClient.get("/admin/same-day-delivery/orders", { params });
      return {
        data: res.data?.data || [],
        pagination: res.data?.pagination || { page: 1, totalPages: 0, total: 0, limit: 20 },
        success: res.data?.success !== false,
      };
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  getOrder: async (orderId: string) => {
    try {
      const cleanId = String(orderId || '').replace(/^#/, '');
      const res = await apiClient.get(
        `/admin/same-day-delivery/orders/${encodeURIComponent(cleanId)}`
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  shipOrder: async (orderId: string) => {
    try {
      const cleanId = String(orderId || '').replace(/^#/, '');
      const res = await apiClient.post(
        `/admin/same-day-delivery/orders/${encodeURIComponent(cleanId)}/ship`,
        {}
      );
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  cancelOrder: async (orderId: string, reason?: string) => {
    try {
      const cleanId = String(orderId || '').replace(/^#/, '');
      const res = await apiClient.post(
        `/admin/same-day-delivery/orders/${encodeURIComponent(cleanId)}/cancel`,
        { reason: reason || 'admin_cancelled_same_day' }
      );
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  previewEdit: async (
    orderId: string,
    itemUpdates: Array<{ productId: string; variantId: string; quantity: number }>
  ) => {
    try {
      const cleanId = String(orderId || '').replace(/^#/, '');
      const res = await apiClient.post(
        `/admin/same-day-delivery/orders/${encodeURIComponent(cleanId)}/edit/preview`,
        { itemUpdates }
      );
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  applyEdit: async (
    orderId: string,
    itemUpdates: Array<{ productId: string; variantId: string; quantity: number }>
  ) => {
    try {
      const cleanId = String(orderId || '').replace(/^#/, '');
      const res = await apiClient.post(
        `/admin/same-day-delivery/orders/${encodeURIComponent(cleanId)}/edit`,
        { itemUpdates }
      );
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

