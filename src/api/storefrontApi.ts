import axios from "axios";
import { apiClient, normalizeApiError, loadRazorpayScript, setUserTokens, clearUserTokens, refreshCustomerAccessToken } from "./client";
import { persistUserPhone } from "../utils/authGuard";

export type StorefrontApiError = Error & {
  code?: string;
  status?: number;
  orderId?: string;
  details?: Record<string, unknown>;
};

function throwStorefrontApiError(err: unknown): never {
  const apiErr = new Error(normalizeApiError(err)) as StorefrontApiError;
  if (axios.isAxiosError(err)) {
    const data = (err.response?.data || {}) as {
      code?: string;
      orderId?: string;
      details?: Record<string, unknown>;
    };
    apiErr.code = data.code;
    apiErr.status = err.response?.status;
    apiErr.details = data.details;
    apiErr.orderId = String(data.orderId || data.details?.orderId || "").trim() || undefined;
  }
  throw apiErr;
}

const customerOrderInflight = new Map<string, Promise<any>>();

function withCustomerOrderInflight<T>(key: string, factory: () => Promise<T>): Promise<T> {
  const existing = customerOrderInflight.get(key);
  if (existing) return existing as Promise<T>;
  const pending = factory().finally(() => {
    customerOrderInflight.delete(key);
  });
  customerOrderInflight.set(key, pending);
  return pending;
}

/* ============================================================
   1. CUSTOMER AUTHENTICATION & PROFILE APIs
   ============================================================ */
export const storefrontAuthApi = {
  register: async (data: { name: string; email: string; phone: string; password?: string }) => {
    try {
      if (data.phone) {
        persistUserPhone(data.email, data.phone);
      }
      const res = await apiClient.post("/auth/register", data);
      const resData = res.data?.data || res.data;
      const accessToken = resData?.accessToken || resData?.token;
      const refreshToken = resData?.refreshToken || resData?.refresh_token;
      if (accessToken) {
        setUserTokens(accessToken, refreshToken);
        if (!refreshToken) {
          try {
            await refreshCustomerAccessToken();
          } catch {
            // ignore
          }
        }
      }
      if (data.phone) {
        persistUserPhone(data.email, data.phone);
      }
      return resData;
    } catch (err) {
      if (data.phone) {
        persistUserPhone(data.email, data.phone);
      }
      throw new Error(normalizeApiError(err));
    }
  },
  login: async (credentials: { email?: string; phone?: string; password?: string }) => {
    try {
      const res = await apiClient.post("/auth/login", credentials);
      const data = res.data?.data || res.data;
      const accessToken = data?.accessToken || data?.token;
      const refreshToken = data?.refreshToken || data?.refresh_token;
      if (accessToken) {
        setUserTokens(accessToken, refreshToken);
        if (!refreshToken) {
          try {
            await refreshCustomerAccessToken();
          } catch {
            // ignore
          }
        }
      }
      return data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  verifyOtpLogin: async (payload: { phone: string; otp: string }) => {
    try {
      const res = await apiClient.post("/auth/otp-verify-login", payload);
      const data = res.data?.data || res.data;
      const accessToken = data?.accessToken || data?.token;
      const refreshToken = data?.refreshToken || data?.refresh_token;
      if (accessToken) {
        setUserTokens(accessToken, refreshToken);
        if (!refreshToken) {
          try {
            await refreshCustomerAccessToken();
          } catch {
            // ignore
          }
        }
      }
      return data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getProfile: async () => {
    try {
      const res = await apiClient.get("/auth/me");
      const userObj = res.data?.user || res.data?.data?.user || res.data?.data || res.data;
      if (typeof window !== "undefined" && userObj && typeof userObj === "object") {
        const hasPhone = Boolean(userObj.phone && String(userObj.phone).trim());
        localStorage.setItem("abb_backend_has_phone", hasPhone ? "true" : "false");
        if (hasPhone) {
          wishlistForbidden = false;
        }
      }
      return userObj;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  updateProfile: async (updates: { name?: string; phone?: string; email?: string; avatarUrl?: string }) => {
    try {
      if (updates.phone) {
        const email = updates.email || localStorage.getItem('abb_user_profile_email') || '';
        persistUserPhone(email, updates.phone);
      }
      const res = await apiClient.put("/auth/profile", updates);
      if (updates.phone) {
        const email = updates.email || localStorage.getItem('abb_user_profile_email') || '';
        persistUserPhone(email, updates.phone);
      }
      return res.data?.data || res.data;
    } catch (err) {
      if (updates.phone) {
        const email = updates.email || localStorage.getItem('abb_user_profile_email') || '';
        persistUserPhone(email, updates.phone);
      }
      throw new Error(normalizeApiError(err));
    }
  },
  refreshToken: async () => {
    return refreshCustomerAccessToken();
  },
  logout: async () => {
    try {
      await apiClient.post("/auth/logout", { portal: "ecomm" });
    } finally {
      clearUserTokens();
    }
  },
};

/* ============================================================
   2. CUSTOMER ADDRESS BOOK APIs
   ============================================================ */
export const storefrontAddressApi = {
  list: async () => {
    try {
      const res = await apiClient.get("/addresses");
      const d = res.data;
      if (Array.isArray(d)) return d;
      if (Array.isArray(d?.data)) return d.data;
      const list = Array.isArray(d?.addresses) ? d.addresses : [];
      if (d?.defaultAddress && typeof d.defaultAddress === 'object') {
        const def = { ...d.defaultAddress, isDefault: true };
        const exists = list.some((a: any) => String(a._id || a.id) === String(def._id || def.id));
        if (!exists) {
          return [def, ...list];
        }
      }
      return list;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  create: async (address: {
    fullName?: string;
    name?: string;
    phone: string;
    houseNumber?: string;
    area?: string;
    postalCode?: string;
    pincode?: string;
    addressLine1?: string;
    addressLine2?: string;
    street?: string;
    city: string;
    state: string;
    landmark?: string;
    isDefault?: boolean;
    type?: "Home" | "Work" | "Other" | string;
    [key: string]: any;
  }) => {
    try {
      const res = await apiClient.post("/addresses", address);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  update: async (id: string, address: Record<string, any>) => {
    try {
      const res = await apiClient.put(`/addresses/${encodeURIComponent(id)}`, address);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  delete: async (id: string) => {
    try {
      const res = await apiClient.delete(`/addresses/${encodeURIComponent(id)}`);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  checkDeliveryPincode: async (pincode: string) => {
    try {
      const res = await apiClient.post("/delivery/check-delivery", { pincode });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

/* ============================================================
   3. PRODUCTS, CATEGORIES & REVIEWS APIs
   ============================================================ */
export const CATEGORY_SLUG_TO_ID_MAP: Record<string, string> = {
  'gifts-and-lifestyle': '6ab20497a4ded8a3ec7458b2',
  'gifts': '6ab20497a4ded8a3ec7458b2',
  'electronics-and-gadgets': '6ab20435a4ded8a3ec745887',
  'electronics': '6ab20435a4ded8a3ec745887',
  'smart-life-gadget': '6ab20435a4ded8a3ec745887',
  'home-and-living': '6ab2040aa4ded8a3ec745879',
  'home-living': '6ab2040aa4ded8a3ec745879',
  'home-kitchen': '6ab20426a4ded8a3ec745880',
  'home-decor': '6ab20483a4ded8a3ec7458a4',
  'decor': '6ab20483a4ded8a3ec7458a4',
  'jewellery-and-accessories': '6ab20473a4ded8a3ec74589d',
  'jewellery': '6ab20473a4ded8a3ec74589d',
  'jewelry': '6ab20473a4ded8a3ec74589d',
  'fashion-world': '6ab20473a4ded8a3ec74589d',
  'kitchen-and-dining': '6ab20426a4ded8a3ec745880',
  'kitchen': '6ab20426a4ded8a3ec745880',
  'stationery-office-and-school': '6ab2048ea4ded8a3ec7458ab',
  'stationery': '6ab2048ea4ded8a3ec7458ab',
  'stationary': '6ab2048ea4ded8a3ec7458ab',
  'travel-and-outdoor': '6ab204a5a4ded8a3ec7458b9',
  'travel': '6ab204a5a4ded8a3ec7458b9',
  'tours-travels': '6ab204a5a4ded8a3ec7458b9',
  'sports-and-fitness': '69b7990226573d44aced3a4a',
  'sports': '69b7990226573d44aced3a4a',
  'sports-fitness': '69b7990226573d44aced3a4a',
  'beauty-and-personal-care': '6a196ffad1c7c35896eaca75',
  'beauty': '6a196ffad1c7c35896eaca75',
  'beauty-personal-care': '6a196ffad1c7c35896eaca75',
  'mix-items': '6a01cacfcdebe15ec6267e6e',
};

export const storefrontProductsApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    category?: string;
    subcategory?: string;
    subcategories?: string;
    minPrice?: number | string;
    maxPrice?: number | string;
    color?: string;
    mainColor?: string;
    rating?: number | string;
    minRating?: number | string;
    discount?: number | string;
    minDiscount?: number | string;
    inStock?: boolean | string;
    deals?: boolean | string;
    newArrivals?: boolean | string;
    bestSellers?: boolean | string;
    sale?: boolean | string;
    sort?: string;
    search?: string;
    [key: string]: any;
  }) => {
    try {
      const cleanParams: Record<string, any> = { ...(params || {}) };

      // Ensure `category` is a valid 24-character hexadecimal ObjectId to prevent Mongoose CastError 500
      if (cleanParams.category && typeof cleanParams.category === 'string') {
        const cat = cleanParams.category.trim();
        if (/^[0-9a-fA-F]{24}$/.test(cat)) {
          cleanParams.category = cat;
        } else {
          const norm = cat.toLowerCase();
          const mapped = CATEGORY_SLUG_TO_ID_MAP[norm] || CATEGORY_SLUG_TO_ID_MAP[norm.replace(/[^a-z0-9]+/g, '-')];
          if (mapped && /^[0-9a-fA-F]{24}$/.test(mapped)) {
            cleanParams.category = mapped;
          } else {
            // Delete invalid non-ObjectId string to avoid Mongoose Cast to ObjectId crash
            delete cleanParams.category;
          }
        }
      }

      const res = await apiClient.get("/products/all", { params: cleanParams });
      return res.data?.data && typeof res.data.data === 'object' && !Array.isArray(res.data.data) && (res.data.data.products || res.data.data.items)
        ? res.data.data
        : (res.data?.data || res.data);
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getByCategory: async (
    slug: string,
    params?: {
      page?: number;
      limit?: number;
      tags?: string;
      [key: string]: any;
    }
  ) => {
    try {
      const res = await apiClient.get(`/products/category/${encodeURIComponent(slug)}`, { params });
      return res.data?.data && typeof res.data.data === 'object' && !Array.isArray(res.data.data) && (res.data.data.products || res.data.data.items)
        ? res.data.data
        : (res.data?.data || res.data);
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  search: async (q: string, limit = 12) => {
    try {
      const res = await apiClient.get("/products/search", { params: { q, limit } });
      const products = res.data?.products || res.data?.data || (Array.isArray(res.data) ? res.data : []);
      return products;
    } catch (err) {
      console.warn("Primary /products/search endpoint failed, falling back to /products/all:", err);
      try {
        const fallbackRes = await apiClient.get("/products/all", { params: { search: q, limit } });
        return fallbackRes.data?.products || fallbackRes.data?.data || (Array.isArray(fallbackRes.data) ? fallbackRes.data : []);
      } catch {
        throw new Error(normalizeApiError(err));
      }
    }
  },
  getBySlug: async (slug: string) => {
    try {
      const res = await apiClient.get(`/products/${encodeURIComponent(slug)}`);
      return res.data?.product || res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getById: async (id: string) => {
    try {
      const res = await apiClient.get(`/products/detailed/${encodeURIComponent(id)}`);
      return res.data?.product || res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  getRelated: async (slug: string) => {
    try {
      const res = await apiClient.get(`/products/${encodeURIComponent(slug)}/related`);
      const raw = res.data?.related || res.data?.data || res.data?.products || (Array.isArray(res.data) ? res.data : []);
      return Array.isArray(raw) ? raw : [];
    } catch (err) {
      console.warn(`Failed to fetch related products for ${slug}:`, err);
      return [];
    }
  },
  getCategories: (() => {
    let inflight: Promise<any[]> | null = null;
    let cached: { data: any[]; ts: number } | null = null;
    const CACHE_TTL_MS = 5 * 60 * 1000;
    return async () => {
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        return cached.data;
      }
      if (inflight) return inflight;
      inflight = (async () => {
        try {
          const res = await apiClient.get("/categories/categories");
          const data = res.data?.categories || res.data?.data || res.data || [];
          const arr = Array.isArray(data) ? data : [];
          cached = { data: arr, ts: Date.now() };
          return arr;
        } catch (err) {
          throw new Error(normalizeApiError(err));
        } finally {
          inflight = null;
        }
      })();
      return inflight;
    };
  })(),
  getMyReview: async (productId: string) => {
    try {
      const res = await apiClient.get(`/product-reviews/mine/${encodeURIComponent(productId)}`);
      return res.data?.review !== undefined ? res.data.review : (res.data?.data || res.data);
    } catch (err: any) {
      if (err?.response?.status === 401 || err?.response?.status === 404) {
        return null;
      }
      console.warn(`Failed to fetch user review for ${productId}:`, err);
      return null;
    }
  },
  /**
   * GET /api/product-reviews/eligibility/:productId (Auth Required)
   * Check if the logged-in customer is eligible to review this product.
   */
  checkReviewEligibility: async (productId: string): Promise<{ isEligible: boolean; canReview: boolean; reason?: string }> => {
    try {
      const res = await apiClient.get(`/product-reviews/eligibility/${encodeURIComponent(productId)}`);
      return res.data?.data || res.data || { isEligible: true, canReview: true };
    } catch (err: any) {
      if (err?.response?.status === 401) return { isEligible: false, canReview: false, reason: 'Not logged in' };
      if (err?.response?.status === 404) return { isEligible: true, canReview: true };
      return { isEligible: true, canReview: true };
    }
  },
  /**
   * GET /api/product-reviews/public/:productId — paginated public reviews list
   */
  getPublicReviews: async (productId: string, params?: {
    page?: number; limit?: number; sort?: 'newest' | 'highest' | 'lowest';
  }) => {
    try {
      const res = await apiClient.get(`/product-reviews/public/${encodeURIComponent(productId)}`, { params });
      const data = res.data;
      const reviews = data?.reviews || data?.data?.reviews || (Array.isArray(data) ? data : []);
      const pagination = data?.pagination || data?.data?.pagination || null;
      return { reviews, pagination };
    } catch (err: any) {
      console.warn(`Failed to fetch public reviews for ${productId}:`, err);
      return { reviews: [], pagination: null };
    }
  },
  /**
   * GET /api/product-reviews/public/:productId/summary — aggregated rating metrics
   */
  getPublicReviewSummary: async (productId: string) => {
    try {
      const res = await apiClient.get(`/product-reviews/public/${encodeURIComponent(productId)}/summary`);
      const data = res.data?.summary || res.data?.data || res.data;
      return {
        averageRating: data?.averageRating ?? data?.average ?? null,
        totalReviews: data?.totalReviews ?? data?.reviewCount ?? 0,
        distribution: data?.distribution || {},
      };
    } catch (err: any) {
      console.warn(`Failed to fetch review summary for ${productId}:`, err);
      return { averageRating: null, totalReviews: 0, distribution: {} };
    }
  },
  submitReview: async (payload: {
    productId: string;
    rating: number;
    title?: string;
    comment: string;
    images?: string[];
  }) => {
    try {
      const res = await apiClient.post("/product-reviews", payload);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  requestOosAlert: async (payload: { productId: string; email?: string; phone?: string; variantId?: string; reason?: string; name?: string }) => {
    try {
      const res = await apiClient.post("/oos-inquiries", payload);
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

/* ============================================================
   4. CART & WISHLIST APIs
   ============================================================ */
export const storefrontCartApi = {
  getCart: async () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem("user_access_token") || localStorage.getItem("user_refresh_token")) : null;
    if (!token) {
      return { items: [] };
    }
    try {
      const res = await apiClient.get("/cart");
      return res.data?.data || res.data || { items: [] };
    } catch (err: any) {
      if (err?.response?.status === 401) {
        return { items: [] };
      }
      throw new Error(normalizeApiError(err));
    }
  },
  addItem: async (productId: string, quantity = 1, variantId?: string, productSlug?: string) => {
    try {
      const isObjectId = /^[0-9a-fA-F]{24}$/.test(productId);
      const res = await apiClient.post("/cart", { 
        productId: isObjectId ? productId : undefined,
        productSlug: productSlug || (!isObjectId ? productId : undefined),
        quantity, 
        variantId 
      });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  updateQuantity: async (
    payload: { productId: string; variantId?: string; quantity: number } | string, 
    quantity?: number, 
    variantId?: string
  ) => {
    try {
      let reqProductId = typeof payload === 'object' ? payload.productId : payload;
      let reqQuantity = typeof payload === 'object' ? payload.quantity : (quantity ?? 1);
      let reqVariantId = typeof payload === 'object' ? payload.variantId : variantId;

      // Auto-resolve exact productId and variantId from live cart if missing
      if (!reqVariantId || !/^[0-9a-fA-F]{24}$/.test(reqProductId)) {
        try {
          const cartRes = await apiClient.get("/cart");
          const items = cartRes.data?.cart?.items || cartRes.data?.items || [];
          const match = items.find((it: any) => {
            const pId = String(it.productId?._id || it.productId || it.product?._id || '');
            const cId = String(it._id || '');
            const slug = String(it.product?.slug || it.slug || '');
            return pId === reqProductId || cId === reqProductId || (slug && slug === reqProductId);
          });
          if (match) {
            reqProductId = String(match.productId?._id || match.productId || match.product?._id);
            reqVariantId = String(match.variantId?._id || match.variantId || match.variant?._id || match.product?.variants?.[0]?._id);
          }
        } catch {
          // ignore resolution fallback
        }
      }

      const res = await apiClient.put("/cart/item", { 
        productId: reqProductId,
        variantId: reqVariantId,
        quantity: reqQuantity 
      });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  removeItem: async (
    payload: { productId: string; variantId?: string } | string, 
    variantId?: string
  ) => {
    try {
      let reqProductId = typeof payload === 'object' ? payload.productId : payload;
      let reqVariantId = typeof payload === 'object' ? payload.variantId : variantId;

      if (!reqVariantId || !/^[0-9a-fA-F]{24}$/.test(reqProductId)) {
        try {
          const cartRes = await apiClient.get("/cart");
          const items = cartRes.data?.cart?.items || cartRes.data?.items || [];
          const match = items.find((it: any) => {
            const pId = String(it.productId?._id || it.productId || it.product?._id || '');
            const cId = String(it._id || '');
            const slug = String(it.product?.slug || it.slug || '');
            return pId === reqProductId || cId === reqProductId || (slug && slug === reqProductId);
          });
          if (match) {
            reqProductId = String(match.productId?._id || match.productId || match.product?._id);
            reqVariantId = String(match.variantId?._id || match.variantId || match.variant?._id || match.product?.variants?.[0]?._id);
          }
        } catch {
          // ignore resolution fallback
        }
      }

      const res = await apiClient.delete("/cart/item", { 
        data: { 
          productId: reqProductId,
          variantId: reqVariantId 
        } 
      });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  clearCart: async () => {
    try {
      const res = await apiClient.post("/cart/clear");
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

let wishlistForbidden = false;
if (typeof window !== "undefined") {
  window.addEventListener("abb_auth_change", () => {
    wishlistForbidden = false;
  });
}

export const storefrontWishlistApi = {
  getWishlist: async () => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("user_access_token");
      const noPhoneOnBackend = localStorage.getItem("abb_backend_has_phone") === "false";
      if (!token || wishlistForbidden || noPhoneOnBackend) {
        return [];
      }
    }
    try {
      const res = await apiClient.get("/wishlist");
      const d = res.data;
      if (Array.isArray(d)) return d;
      if (Array.isArray(d?.data)) return d.data;
      if (Array.isArray(d?.wishlist?.products)) return d.wishlist.products;
      if (Array.isArray(d?.products)) return d.products;
      return [];
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 403) {
        wishlistForbidden = true;
        return [];
      }
      if (status === 401) {
        return [];
      }
      throw new Error(normalizeApiError(err));
    }
  },
  add: async (slug: string, variantId?: string) => {
    const cleanSlug = String(slug || '').trim();
    if (!cleanSlug) return null;
    try {
      const res = await apiClient.post("/wishlist/add", { 
        productSlug: cleanSlug,
        variantId: variantId || undefined,
      });
      return res.data?.data || res.data;
    } catch (err: any) {
      const msg = String(err?.response?.data?.message || err?.message || '');
      if (msg.toLowerCase().includes('already in wishlist')) {
        return null;
      }
      throw new Error(normalizeApiError(err));
    }
  },
  toggle: async (productId: string, slug?: string) => {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(productId);
    const resolvedSlug = String(slug || (!isObjectId ? productId : '')).trim();
    if (!resolvedSlug) return null;
    try {
      const res = await apiClient.post("/wishlist/add", { 
        productSlug: resolvedSlug,
      });
      return res.data?.data || res.data;
    } catch (err: any) {
      const msg = String(err?.response?.data?.message || err?.message || '');
      if (msg.toLowerCase().includes('already in wishlist')) {
        return null;
      }
      throw new Error(normalizeApiError(err));
    }
  },
  merge: async (items: Array<{ slug?: string; productId?: string }>) => {
    try {
      const validItems = items.filter(it => it.slug?.trim());
      if (validItems.length === 0) return null;
      const res = await apiClient.post("/wishlist/merge", { items: validItems });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  remove: async (slug: string, variantId?: string) => {
    const cleanSlug = String(slug || '').trim();
    if (!cleanSlug) return null;
    try {
      const res = await apiClient.delete(`/wishlist/remove/${encodeURIComponent(cleanSlug)}`, {
        params: variantId ? { variantId } : undefined,
      });
      return res.data;
    } catch {
      return null;
    }
  },
};

/* ============================================================
   4b. SIMPLE SAME DAY DELIVERY (public) — not Shiprocket Quick
   ============================================================ */
export const storefrontSameDayDeliveryApi = {
  /** GET /api/same-day-delivery/eligibility?pincode=&addressId= */
  getEligibility: async (params: { pincode?: string; addressId?: string }) => {
    try {
      const res = await apiClient.get("/same-day-delivery/eligibility", { params });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  /** POST /api/same-day-delivery/quote — online full, deliveryCharges 0 */
  quote: async (payload: { addressId: string; couponCode?: string }) => {
    try {
      const res = await apiClient.post("/same-day-delivery/quote", {
        addressId: payload.addressId,
        couponCode: payload.couponCode || undefined,
      });
      // Controller returns flat fields (quoteId, amountPayable, …) not nested under data
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  /** POST /api/same-day-delivery/confirm — validates quote before createOrder */
  confirm: async (payload: { quoteId: string }) => {
    try {
      const res = await apiClient.post("/same-day-delivery/confirm", {
        quoteId: payload.quoteId,
      });
      return res.data?.data || res.data;
    } catch (err) {
      throwStorefrontApiError(err);
    }
  },
};

/* ============================================================
   5. CHECKOUT & RAZORPAY PAYMENT GATEWAY APIs
   ============================================================ */
export const storefrontCheckoutApi = {
  // Step 1: Store Checkout Settings & Policies
  getSettings: async () => {
    try {
      const res = await apiClient.get("/checkout/settings");
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Serviceability check for pincode & courier
  checkDelivery: async (pincode: string, cartId?: string) => {
    try {
      const res = await apiClient.post("/delivery/check-delivery", { pincode, cartId });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Public coupons for product and marketing pages. Guests can read these.
  getPublicCoupons: async () => {
    try {
      const res = await apiClient.get("/public/coupons");
      return res.data?.coupons || res.data?.data || res.data || [];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Available promotional discount coupons
  getAvailableCoupons: async () => {
    try {
      const res = await apiClient.get("/coupons/available");
      return res.data?.coupons || res.data?.data || res.data || [];
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Validate coupon (supports both object payload and legacy parameters)
  validateCoupon: async (
    payload: string | { couponCode: string; useServercart?: boolean; subtotal?: number },
    cartTotal?: number
  ) => {
    try {
      const body = typeof payload === "string"
        ? { couponCode: payload, code: payload, cartTotal: cartTotal || 0, subtotal: cartTotal || 0, useServercart: true }
        : { ...payload, code: payload.couponCode, cartTotal: payload.subtotal, useServercart: payload.useServercart ?? true };

      const res = await apiClient.post("/coupons/validate", body);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Step 3: Establish Authoritative Checkout Quote (standard delivery)
  getQuote: async (payload: {
    addressId: string;
    paymentMethodHint?: "online" | "full_cod" | "advance" | "cod" | string;
    paymentPlan?: "full" | "advance" | string;
    paymentAdvancePercent?: number;
    balanceCollection?: "online" | "cod" | string;
    couponCode?: string;
    loyaltyPointsToRedeem?: number;
    /** Ignored by backend for simple SDD — use storefrontSameDayDeliveryApi.quote instead. */
    shippingSpeed?: "standard" | "same_day" | string;
    deliveryMode?: "standard" | "same_day" | string;
  }) => {
    try {
      const sanitizedPayload = {
        ...payload,
        paymentMethodHint:
          payload.paymentMethodHint === "full_cod"
            ? "cod"
            : payload.paymentMethodHint === "advance"
            ? "online"
            : payload.paymentMethodHint,
      };
      const res = await apiClient.post("/checkout/quote", sanitizedPayload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Step 4: Lock Payment Choice (Confirm Quote)
  confirmQuote: async (payload: {
    quoteId: string;
    paymentMethod: "online" | "full_cod" | "advance" | "cod" | string;
    paymentPlan?: "full" | "advance" | string;
    paymentAdvancePercent?: number;
    balanceCollection?: "online" | "cod" | string;
  }) => {
    try {
      const sanitizedPayload = {
        ...payload,
        paymentMethod:
          payload.paymentMethod === "full_cod"
            ? "cod"
            : payload.paymentMethod === "advance"
            ? "online"
            : payload.paymentMethod,
      };
      const res = await apiClient.post("/checkout/confirm", sanitizedPayload);
      return res.data?.data || res.data;
    } catch (err) {
      throwStorefrontApiError(err);
    }
  },

  // Backward compatible initiateOrder alias
  initiateOrder: async (payload: {
    addressId: string;
    paymentMethod: "COD" | "RAZORPAY" | string;
    couponCode?: string;
    quoteId?: string;
  }) => {
    const isCod = payload.paymentMethod.toUpperCase() === "COD";
    if (payload.quoteId) {
      return storefrontCheckoutApi.confirmQuote({
        quoteId: payload.quoteId,
        paymentMethod: isCod ? "cod" : "online",
        paymentPlan: "full",
        balanceCollection: isCod ? "cod" : "online",
      });
    }
    // Fallback direct confirm
    try {
      const res = await apiClient.post("/checkout/confirm", {
        addressId: payload.addressId,
        paymentMethod: isCod ? "cod" : "online",
        couponCode: payload.couponCode,
      });
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Step 5: Place Order (Two-Phase Commit final execution)
  createOrder: async (payload: {
    addressId: string;
    paymentMethod: "online" | "full_cod" | "advance" | "cod" | string;
    onlinePaymentMode?: "full" | "advance" | string;
    balanceCollection?: "online" | "cod" | string;
    paymentAdvancePercent?: number;
    quoteId?: string;
    couponCode?: string;
    orderIntent?: any;
    [key: string]: any;
  }) => {
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `idemp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

      const sanitizedPayload = {
        ...payload,
        paymentMethod:
          payload.paymentMethod === "full_cod"
            ? "cod"
            : payload.paymentMethod === "advance"
            ? "online"
            : payload.paymentMethod,
      };

      const res = await apiClient.post("/orders/items", sanitizedPayload, {
        headers: {
          "Idempotency-Key": idempotencyKey,
          "x-storefront": "ecomm",
        },
      });
      return res.data?.data || res.data;
    } catch (err) {
      throwStorefrontApiError(err);
    }
  },

  // Razorpay Payment Verification
  verifyPayment: async (payload: {
    orderId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => {
    try {
      const res = await apiClient.post("/orders/items/verify-payment", payload);
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Retry Pending Payment if Razorpay modal was aborted
  retryPendingPayment: async (orderId: string) => {
    try {
      const res = await apiClient.post(`/orders/items/${encodeURIComponent(orderId)}/initiate-payment`, {});
      return res.data?.data || res.data;
    } catch (err) {
      throwStorefrontApiError(err);
    }
  },

  // Pay remaining order balance for partial advance orders
  payOrderBalance: async (orderId: string) => {
    try {
      const res = await apiClient.post(`/orders/items/${encodeURIComponent(orderId)}/pay-balance`, {});
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Record Razorpay dismiss without cancelling; unpaid checkout stays retryable until the hold ends.
  abandonOnlineCheckout: async (orderId: string) => {
    try {
      const res = await apiClient.post(`/orders/items/${encodeURIComponent(orderId)}/abandon-online-checkout`, {});
      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },

  // Open Razorpay Checkout Window & Verify Payment on Success
  processRazorpayPayment: async ({
    orderId,
    razorpayOrder,
    razorpayOrderId,
    amount,
    currency = "INR",
    customerName,
    customerEmail,
    customerPhone,
    onSuccess,
    onFailure,
    onDismiss,
  }: {
    orderId: string;
    razorpayOrder?: { id: string; amount: number; currency?: string };
    razorpayOrderId?: string;
    amount?: number; // in rupees or paise
    currency?: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    onSuccess: (verifyResult: any) => void;
    onFailure: (err: any) => void;
    onDismiss?: () => void;
  }) => {
    const loaded = await loadRazorpayScript();
    if (!loaded) {
      throw new Error("Razorpay SDK failed to load. Please check your internet connection.");
    }

    const rzpOrderId = razorpayOrder?.id || razorpayOrderId;
    if (!rzpOrderId) {
      throw new Error("Missing Razorpay order ID from backend.");
    }

    // Determine amount in paise (backend returns paise in razorpayOrder.amount)
    const amountInPaise = razorpayOrder?.amount ?? (amount ? Math.round(amount * 100) : 100);
    const orderCurrency = razorpayOrder?.currency || currency || "INR";
    const razorpayKey = String((import.meta as any).env?.VITE_RAZORPAY_KEY_ID || "").trim();
    if (!razorpayKey) {
      throw new Error("Razorpay key is not configured.");
    }

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let paymentCaptured = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      const options = {
        key: razorpayKey,
        amount: amountInPaise,
        currency: orderCurrency,
        name: "Mehta Mart",
        description: `Payment for Order #${orderId}`,
        order_id: rzpOrderId,
        prefill: {
          name: customerName,
          email: customerEmail,
          contact: customerPhone,
        },
        notes: {
          orderId: orderId,
        },
        theme: { color: "#A44101" },
        handler: async function (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) {
          try {
            const verifyRes = await storefrontCheckoutApi.verifyPayment({
              orderId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            paymentCaptured = true;
            onSuccess(verifyRes);
          } catch (verifyErr) {
            onFailure(verifyErr);
          } finally {
            finish();
          }
        },
        modal: {
          ondismiss: function () {
            if (paymentCaptured) {
              finish();
              return;
            }
            storefrontCheckoutApi.abandonOnlineCheckout(orderId).catch(() => { });
            if (onDismiss) {
              onDismiss();
            } else {
              onFailure(new Error("Payment was cancelled by user."));
            }
            finish();
          },
        },
      };

      try {
        let paymentFailedNotified = false;
        const rzp = new (window as any).Razorpay(options);
        rzp.on("payment.failed", function (resp: any) {
          if (paymentFailedNotified || paymentCaptured) return;
          paymentFailedNotified = true;
          console.error("Razorpay Payment Failed:", resp?.error?.description);
          onFailure(new Error(resp?.error?.description || "Payment failed at gateway."));
        });
        rzp.open();
      } catch (openErr) {
        reject(openErr);
      }
    });
  },

  // Customer Orders List & Live Courier Tracking
  getMyOrders: async (page = 1, limit = 20) => {
    return withCustomerOrderInflight(`list:${page}:${limit}`, async () => {
      try {
        const res = await apiClient.get("/orders/items", { params: { page, limit } });
        return res.data?.data || res.data;
      } catch (err) {
        throw new Error(normalizeApiError(err));
      }
    });
  },
  getOrderDetails: async (orderId: string) => {
    return withCustomerOrderInflight(`detail:${orderId}`, async () => {
      try {
        const res = await apiClient.get(`/orders/items/${encodeURIComponent(orderId)}`);
        return res.data?.data || res.data;
      } catch (err) {
        throw new Error(normalizeApiError(err));
      }
    });
  },
  trackOrder: async (orderId: string) => {
    return withCustomerOrderInflight(`track:${orderId}`, async () => {
      try {
        const res = await apiClient.get(`/orders/items/${encodeURIComponent(orderId)}/track`);
        return res.data?.data || res.data;
      } catch (err) {
        throw new Error(normalizeApiError(err));
      }
    });
  },
  downloadInvoice: async (orderId: string) => {
    try {
      const res = await apiClient.get(`/orders/items/${encodeURIComponent(orderId)}/invoice`, {
        responseType: "blob",
      });
      return res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
  // Customer Product Returns & Chat delegates
  createReturnRequest: async (
    orderId: string,
    data: CreateReturnRequestInput | FormData
  ): Promise<ReturnRequestResponse> => {
    return customerReturnsApi.createReturnRequest(orderId, data);
  },
  getReturnChat: async (orderId: string): Promise<ReturnChatResponse> => {
    return customerReturnsApi.getReturnChat(orderId);
  },
  sendReturnChat: async (orderId: string, message: string): Promise<ReturnChatResponse> => {
    return customerReturnsApi.sendReturnChat(orderId, message);
  },
};

/* ============================================================
   11b. CUSTOMER PRODUCT RETURN & CHAT APIs
   ============================================================ */
export type ReturnReasonType = 'damaged' | 'wrong_item';

export interface CreateReturnRequestInput {
  reasonType: ReturnReasonType;
  reasonMessage: string;
  proofVideo: File;
  proofImages: File[]; // 1 to 3 images
}

export interface ReturnRequestSummary {
  orderId: string;
  status: 'requested' | 'approved' | 'rejected' | 'refunded' | 'approval_failed' | string;
  reasonType: ReturnReasonType | string;
  requestedAt: string;
  reasonMessage?: string;
  proofs?: Array<string | { kind: 'image' | 'video'; url: string }>;
  proofVideo?: string;
  proofImages?: string[];
  windowDays?: number;
  reverseAwb?: string;
  reverseCarrier?: string;
  decisionReason?: string | null;
  [key: string]: any;
}

export interface ReturnChatMessage {
  sender: 'user' | 'admin';
  message: string;
  createdAt: string;
  senderType?: 'user' | 'admin';
  text?: string;
}

export interface ReturnChatResponse {
  success: boolean;
  chat: ReturnChatMessage[];
  userLastRead?: string;
  adminLastRead?: string;
  chatWindowDeadline?: string;
  isChatActive?: boolean;
}

export interface ReturnRequestResponse {
  success: boolean;
  message: string;
  returnRequest: ReturnRequestSummary;
}

export const customerReturnsApi = {
  /**
   * 1. Create return request
   * POST /orders/items/:orderId/return-request
   * Content-Type: multipart/form-data
   * Headers: Authorization: Bearer <token>, x-storefront: ecomm
   */
  createReturnRequest: async (
    orderId: string,
    data: CreateReturnRequestInput | FormData
  ): Promise<ReturnRequestResponse> => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      let formData: FormData;
      if (data instanceof FormData) {
        formData = data;
      } else {
        formData = new FormData();
        formData.append('reasonType', data.reasonType);
        formData.append('reasonMessage', data.reasonMessage.trim());
        if (data.proofVideo) {
          formData.append('proofVideo', data.proofVideo);
        }
        if (Array.isArray(data.proofImages)) {
          data.proofImages.forEach((img) => {
            formData.append('proofImages', img);
          });
        }
      }

      const res = await apiClient.post(
        `/orders/items/${encodeURIComponent(cleanId)}/return-request`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
            'x-storefront': 'ecomm',
          },
        }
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

  /**
   * 2. Return chat — get messages
   * GET /orders/items/:orderId/return-chat
   */
  getReturnChat: async (orderId: string): Promise<ReturnChatResponse> => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.get(
        `/orders/items/${encodeURIComponent(cleanId)}/return-chat`,
        {
          headers: { 'x-storefront': 'ecomm' },
        }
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

  /**
   * 3. Return chat — send message
   * POST /orders/items/:orderId/return-chat
   * Body: { message: string }
   */
  sendReturnChat: async (orderId: string, message: string): Promise<ReturnChatResponse> => {
    try {
      const cleanId = orderId.replace(/^#/, '');
      const res = await apiClient.post(
        `/orders/items/${encodeURIComponent(cleanId)}/return-chat`,
        { message: message.trim() },
        {
          headers: { 'x-storefront': 'ecomm' },
        }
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
   12. PRODUCT REVIEWS APIs
   ============================================================ */
export interface PublicReviewItem {
  id: string;
  _id?: string;
  author: string | { id?: string; name: string; avatar?: string };
  displayName?: string;
  rating: number; // Clamped 1 to 5
  comment: string;
  images?: Array<string | { url: string; publicId?: string }>;
  verifiedPurchase: boolean;
  createdAt: string;
  source?: 'customer' | 'admin';
  isActive: boolean;
}

export interface ProductReviewSummaryData {
  average: number; // Overall rating (e.g. 4.5)
  averageRating?: number | null; // Compatibility alias
  count: number; // Total number of reviews
  reviewCount?: number; // Compatibility alias
  distribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
  starDistribution?: Record<string, number>;
}

export interface ReviewEligibilityData {
  canReview?: boolean;
  canCreate?: boolean;
  hasPurchased?: boolean;
  orderId?: string | null;
}

export const storefrontReviewsApi = {
  /**
   * 1. GET /api/products/:productId/reviews/summary
   * Returns product review summary with average, count, and star distribution
   */
  getSummary: async (productId: string): Promise<ProductReviewSummaryData> => {
    try {
      let res;
      try {
        res = await apiClient.get(`/product-reviews/public/${encodeURIComponent(productId)}/summary`);
      } catch (err: any) {
        if (err?.response?.status === 404) {
          res = await apiClient.get(`/products/${encodeURIComponent(productId)}/reviews/summary`);
        } else {
          throw err;
        }
      }
      const raw = res.data?.summary || res.data?.data?.summary || res.data?.data || res.data || {};
      const count = Number(raw.count ?? raw.reviewCount ?? raw.total ?? 0);
      const rawAvg = Number(raw.average ?? raw.averageRating ?? raw.rating ?? 0);
      const average = count > 0 ? Math.min(5, Math.max(1, Math.round(rawAvg * 10) / 10)) : 0;

      const rawDist = raw.distribution || raw.starDistribution || {};
      const distribution = {
        1: Number(rawDist['1'] ?? rawDist[1] ?? 0),
        2: Number(rawDist['2'] ?? rawDist[2] ?? 0),
        3: Number(rawDist['3'] ?? rawDist[3] ?? 0),
        4: Number(rawDist['4'] ?? rawDist[4] ?? 0),
        5: Number(rawDist['5'] ?? rawDist[5] ?? 0),
      };

      return {
        average,
        averageRating: average,
        count,
        reviewCount: count,
        distribution,
        starDistribution: {
          '1': distribution[1],
          '2': distribution[2],
          '3': distribution[3],
          '4': distribution[4],
          '5': distribution[5],
        },
      };
    } catch {
      return {
        average: 0,
        averageRating: 0,
        count: 0,
        reviewCount: 0,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        starDistribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      };
    }
  },

  /**
   * 2. GET /api/products/:productId/reviews
   * Returns the list of public, approved reviews with sanitization & clamping
   */
  list: async (
    productId: string,
    params?: { page?: number; limit?: number }
  ): Promise<{ reviews: PublicReviewItem[]; pagination?: any }> => {
    try {
      let res;
      try {
        res = await apiClient.get(`/product-reviews/public/${encodeURIComponent(productId)}`, { params });
      } catch (err: any) {
        if (err?.response?.status === 404) {
          res = await apiClient.get(`/products/${encodeURIComponent(productId)}/reviews`, { params });
        } else {
          throw err;
        }
      }

      const rawList = res.data?.reviews || res.data?.data?.reviews || (Array.isArray(res.data?.data) ? res.data.data : (Array.isArray(res.data) ? res.data : []));
      const pagination = res.data?.pagination || res.data?.data?.pagination;

      // Data sanitization: filter out inactive/hidden reviews (isActive !== false), clamp rating 1 to 5
      const sanitized: PublicReviewItem[] = (Array.isArray(rawList) ? rawList : [])
        .filter((r: any) => r && r.isActive !== false && r.status !== 'Inactive')
        .map((r: any) => {
          const rawRating = Number(r.rating || 5);
          const rating = Math.min(5, Math.max(1, Math.round(rawRating)));
          const author = r.author || r.displayName || r.user?.name || r.userName || 'Customer';
          const authorName = typeof author === 'string' ? author : (author?.name || 'Customer');
          const images = Array.isArray(r.images) 
            ? r.images.map((img: any) => (typeof img === 'string' ? img : img?.url)).filter(Boolean)
            : [];

          return {
            id: r.id || r._id || `rev-${Math.random().toString(36).slice(2, 9)}`,
            author,
            displayName: authorName,
            rating,
            comment: typeof r.comment === 'string' ? r.comment : (r.text || ''),
            images,
            verifiedPurchase: Boolean(r.verifiedPurchase || r.isVerifiedPurchase || r.orderId),
            createdAt: r.createdAt || new Date().toISOString(),
            source: r.source || 'customer',
            isActive: r.isActive !== false,
          };
        });

      return {
        reviews: sanitized,
        pagination,
      };
    } catch {
      return { reviews: [] };
    }
  },

  /**
   * 3. GET /api/products/:productId/reviews/mine (Protected)
   * Checks if currently authenticated user has already submitted a review
   */
  getMine: async (productId: string): Promise<PublicReviewItem | null> => {
    try {
      let res;
      try {
        res = await apiClient.get(`/product-reviews/mine/${encodeURIComponent(productId)}`);
      } catch (err: any) {
        if (err?.response?.status === 404) {
          res = await apiClient.get(`/products/${encodeURIComponent(productId)}/reviews/mine`);
        } else {
          throw err;
        }
      }

      const r = res.data?.review || res.data?.data?.review || res.data?.data || res.data;
      if (!r || typeof r !== 'object' || (!r.id && !r._id && !r.rating)) {
        return null;
      }

      const rawRating = Number(r.rating || 5);
      const rating = Math.min(5, Math.max(1, Math.round(rawRating)));
      const author = r.author || r.displayName || r.user?.name || 'You';
      const authorName = typeof author === 'string' ? author : (author?.name || 'You');
      const images = Array.isArray(r.images) 
        ? r.images.map((img: any) => (typeof img === 'string' ? img : img?.url)).filter(Boolean)
        : [];

      return {
        id: r.id || r._id || 'my-review',
        author,
        displayName: authorName,
        rating,
        comment: r.comment || r.text || '',
        images,
        verifiedPurchase: Boolean(r.verifiedPurchase || r.orderId),
        createdAt: r.createdAt || new Date().toISOString(),
        source: r.source || 'customer',
        isActive: r.isActive !== false,
      };
    } catch {
      return null;
    }
  },

  /**
   * Review eligibility check
   */
  getEligibility: async (productId: string): Promise<ReviewEligibilityData | null> => {
    try {
      let res;
      try {
        res = await apiClient.get(`/product-reviews/eligibility/${encodeURIComponent(productId)}`);
      } catch (err: any) {
        if (err?.response?.status === 404) {
          res = await apiClient.get(`/products/${encodeURIComponent(productId)}/reviews/eligibility`);
        } else {
          throw err;
        }
      }
      return res.data?.eligibility || res.data?.data?.eligibility || res.data?.data || res.data || null;
    } catch {
      return null;
    }
  },

  /**
   * 4. POST /api/products/:productId/reviews (Protected)
   * Submits a new review with rating, comment, and optional photos
   */
  submitReview: async (payload: {
    productId: string;
    rating: number;
    comment?: string;
    orderId?: string;
    images?: File[];
  }) => {
    try {
      const clampedRating = Math.min(5, Math.max(1, Math.round(payload.rating)));
      const cleanComment = (payload.comment || '').trim();

      let res;
      if (payload.images && payload.images.length > 0) {
        const fd = new FormData();
        fd.append('productId', payload.productId);
        fd.append('rating', String(clampedRating));
        if (cleanComment) fd.append('comment', cleanComment);
        if (payload.orderId) fd.append('orderId', payload.orderId.trim());
        payload.images.forEach((file) => {
          fd.append('reviewImages', file);
          fd.append('images', file);
        });

        try {
          res = await apiClient.post('/product-reviews', fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } catch (err: any) {
          if (err?.response?.status === 404) {
            res = await apiClient.post(`/products/${encodeURIComponent(payload.productId)}/reviews`, fd, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
          } else {
            throw err;
          }
        }
      } else {
        const body = {
          productId: payload.productId,
          rating: clampedRating,
          comment: cleanComment,
          ...(payload.orderId ? { orderId: payload.orderId } : {}),
        };

        try {
          res = await apiClient.post('/product-reviews', body);
        } catch (err: any) {
          if (err?.response?.status === 404) {
            res = await apiClient.post(`/products/${encodeURIComponent(payload.productId)}/reviews`, body);
          } else {
            throw err;
          }
        }
      }

      return res.data?.data || res.data;
    } catch (err) {
      throw new Error(normalizeApiError(err));
    }
  },
};

