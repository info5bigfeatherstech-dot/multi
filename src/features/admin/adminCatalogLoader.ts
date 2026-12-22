import { adminProductsApi } from '../../api/adminApi';
import type { AdminProduct, ProductVariant } from '../../store/adminProductsSlice';
import { displayProductCode } from './productCode';
import { realProductImageUrl } from './productImageUpload';

const PAGE_LIMIT = 100;
const MAX_PAGES = 80;
const CACHE_TTL_MS = 60_000;
const MAX_RATE_LIMIT_WAIT_SEC = 15;

type CatalogPageResponse = {
  products?: any[];
  data?: any;
  totalProducts?: number;
  total?: number;
  totalPages?: number;
};

const extractProductList = (res: CatalogPageResponse | any): any[] => {
  const raw = res?.products || res?.data?.products || res?.data || (Array.isArray(res) ? res : []);
  return Array.isArray(raw) ? raw : [];
};

const productKey = (product: any): string =>
  String(product?._id || product?.id || product?.slug || product?.sku || '');

const mergeUniqueProducts = (pages: any[][]): any[] => {
  const merged: any[] = [];
  const seen = new Set<string>();
  for (const list of pages) {
    for (const product of list) {
      const key = productKey(product);
      if (key) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      merged.push(product);
    }
  }
  return merged;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isRateLimitError = (err: any): boolean =>
  err?.status === 429 || /rate limit/i.test(String(err?.message || ''));

async function fetchPageWithRetry(
  fetchPage: (page: number, limit: number) => Promise<any>,
  page: number,
  limit: number
): Promise<any> {
  let lastError: any;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await fetchPage(page, limit);
    } catch (err: any) {
      lastError = err;
      if (!isRateLimitError(err) || attempt === 3) break;
      const retryAfter = Number(err?.retryAfter);
      if (Number.isFinite(retryAfter) && retryAfter > MAX_RATE_LIMIT_WAIT_SEC) {
        throw new Error(`Admin rate limit exceeded. Wait ${Math.ceil(retryAfter)} seconds, then retry.`);
      }
      const waitSec = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : attempt * 2;
      await sleep(Math.min(waitSec, MAX_RATE_LIMIT_WAIT_SEC) * 1000);
    }
  }
  throw lastError;
}

async function fetchAllCatalogPages(
  fetchPage: (page: number, limit: number) => Promise<any>,
  totalField: 'totalProducts' | 'total'
): Promise<{ products: any[]; total: number }> {
  const pages: any[][] = [];
  let expectedTotal: number | null = null;
  let page = 1;

  while (page <= MAX_PAGES) {
    const res = await fetchPageWithRetry(fetchPage, page, PAGE_LIMIT);
    const list = extractProductList(res);
    pages.push(list);

    const reportedTotal = Number(res?.[totalField] ?? res?.data?.[totalField]);
    if (Number.isFinite(reportedTotal) && reportedTotal >= 0) {
      expectedTotal = reportedTotal;
    }

    const reportedPages = Number(res?.totalPages ?? res?.data?.totalPages);
    const mergedCount = mergeUniqueProducts(pages).length;

    if (list.length < PAGE_LIMIT) break;
    if (Number.isFinite(reportedPages) && reportedPages > 0 && page >= reportedPages) break;
    if (expectedTotal !== null && mergedCount >= expectedTotal) break;

    page += 1;
  }

  const products = mergeUniqueProducts(pages);
  if (expectedTotal !== null && products.length < expectedTotal) {
    throw new Error(`Catalog load incomplete: received ${products.length} of ${expectedTotal} products`);
  }
  if (page > MAX_PAGES && (expectedTotal === null || products.length < expectedTotal)) {
    throw new Error('Catalog load stopped at the safety page limit');
  }

  return {
    products,
    total: expectedTotal ?? products.length,
  };
}

type CatalogResult = { products: any[]; total: number };
type CatalogCache = { at: number; data: CatalogResult };

let allProductsInFlight: Promise<CatalogResult> | null = null;
let archivedProductsInFlight: Promise<CatalogResult> | null = null;
let allProductsCache: CatalogCache | null = null;
let archivedProductsCache: CatalogCache | null = null;

const readCache = (cache: CatalogCache | null): CatalogResult | null => {
  if (!cache) return null;
  if (Date.now() - cache.at > CACHE_TTL_MS) return null;
  return cache.data;
};

export function invalidateAdminCatalogCache() {
  allProductsCache = null;
  archivedProductsCache = null;
}

export async function fetchAllAdminProducts(options?: { force?: boolean }): Promise<CatalogResult> {
  if (!options?.force) {
    const cached = readCache(allProductsCache);
    if (cached) return cached;
  }
  if (!allProductsInFlight) {
    allProductsInFlight = fetchAllCatalogPages(
      (page, limit) => adminProductsApi.getAll({ page, limit }),
      'totalProducts'
    )
      .then((data) => {
        allProductsCache = { at: Date.now(), data };
        return data;
      })
      .finally(() => {
        allProductsInFlight = null;
      });
  }
  return allProductsInFlight;
}

export async function fetchAllArchivedAdminProducts(options?: { force?: boolean }): Promise<CatalogResult> {
  if (!options?.force) {
    const cached = readCache(archivedProductsCache);
    if (cached) return cached;
  }
  if (!archivedProductsInFlight) {
    archivedProductsInFlight = fetchAllCatalogPages(
      (page, limit) => adminProductsApi.getArchived({ page, limit }),
      'total'
    )
      .then((data) => {
        archivedProductsCache = { at: Date.now(), data };
        return data;
      })
      .finally(() => {
        archivedProductsInFlight = null;
      });
  }
  return archivedProductsInFlight;
}

const extractImageUrl = (item: any): string => {
  if (!item) return '';
  let url = '';
  if (typeof item === 'string') {
    url = item.trim();
  } else if (typeof item === 'object') {
    url = item.url || item.secure_url || item.src || item.imageUrl || item.path || item.uri || '';
  }
  if (!url) return '';
  if (url.startsWith('/uploads') || url.startsWith('uploads/')) {
    return url.startsWith('/') ? url : `/${url}`;
  }
  return url;
};

const toNumberOrUndefined = (value: any): number | undefined => {
  if (value === '' || value === null || value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export function mapAdminVariantFromApi(v: any, idx: number, productTitle = ''): ProductVariant {
  const productCode = displayProductCode(v);
  const sale = toNumberOrUndefined(v?.price?.sale ?? v?.price?.current ?? (typeof v?.price === 'number' ? v.price : undefined));
  const base = toNumberOrUndefined(v?.price?.base ?? v?.basePrice ?? v?.mrp);
  const variantTitle = String(v?.titleOverride || v?.title || '').trim();
  const imageAssets = Array.isArray(v?.images)
    ? v.images
        .map((im: any, imageIdx: number) => ({
          url: extractImageUrl(im),
          publicId: typeof im === 'object' ? (im.publicId || im.public_id || undefined) : undefined,
          altText: typeof im === 'object' ? im.altText : undefined,
          order: typeof im === 'object' && im.order != null ? Number(im.order) : imageIdx,
        }))
        .map((im: { url: string }) => ({ ...im, url: realProductImageUrl(im.url) }))
        .filter((im: { url: string }) => Boolean(im.url))
        .slice(0, 4)
    : [];
  const images = imageAssets.map((im: { url: string }) => im.url);

  return {
    id: String(v?._id || v?.id || `var-${idx + 1}`),
    name: v?.name || variantTitle || `Variant ${idx + 1}`,
    sku: productCode,
    productCode,
    titleOverride: variantTitle && variantTitle !== productTitle ? variantTitle : '',
    description: v?.description || '',
    price: sale ?? base ?? 0,
    basePrice: base ?? sale ?? 0,
    stock: toNumberOrUndefined(v?.inventory?.quantity ?? v?.stock) ?? 0,
    lowStockAlert: toNumberOrUndefined(v?.inventory?.lowStockThreshold ?? v?.lowStockAlert) ?? 10,
    moq: toNumberOrUndefined(v?.minimumOrderQuantity ?? v?.moq) ?? 1,
    weight: toNumberOrUndefined(v?.shipping?.weight ?? v?.weight),
    dimensions: {
      length: toNumberOrUndefined(v?.shipping?.dimensions?.length ?? v?.dimensions?.length),
      width: toNumberOrUndefined(v?.shipping?.dimensions?.width ?? v?.dimensions?.width),
      height: toNumberOrUndefined(v?.shipping?.dimensions?.height ?? v?.dimensions?.height),
    },
    isActive: v?.isActive !== false,
    ecomVisibility: v?.channelVisibility?.ecomm ? v.channelVisibility.ecomm === 'active' : v?.ecomVisibility !== false,
    trackInventory: v?.inventory?.trackInventory !== false && v?.trackInventory !== false,
    images,
    imageAssets,
    attributes: Array.isArray(v?.attributes)
      ? v.attributes.map((a: any) => ({
          key: a?.key || a?.name || '',
          value: a?.value || '',
        }))
      : [],
  };
}

export function mapAdminProductFromApi(p: any): AdminProduct {
  const firstVariant = p?.variants?.[0] || {};

  let currentPrice = 0;
  if (typeof firstVariant.finalPrice === 'number' && !isNaN(firstVariant.finalPrice)) {
    currentPrice = firstVariant.finalPrice;
  } else if (firstVariant.price) {
    if (typeof firstVariant.price === 'number') {
      currentPrice = firstVariant.price;
    } else if (typeof firstVariant.price === 'object') {
      currentPrice = Number(firstVariant.price.sale ?? firstVariant.price.base ?? 0);
    }
  }
  if (!currentPrice && typeof p.minPrice === 'number') {
    currentPrice = p.minPrice;
  }
  if (!currentPrice && typeof p.price === 'number') {
    currentPrice = p.price;
  } else if (!currentPrice && typeof p.price === 'object') {
    currentPrice = Number(p.price?.sale ?? p.price?.base ?? 0);
  }

  let originalPrice = currentPrice;
  if (firstVariant.price && typeof firstVariant.price === 'object') {
    originalPrice = Number(firstVariant.price.base ?? firstVariant.mrp ?? p.maxPrice ?? currentPrice);
  } else if (typeof firstVariant.mrp === 'number') {
    originalPrice = firstVariant.mrp;
  } else if (typeof p.maxPrice === 'number' && p.maxPrice > 0) {
    originalPrice = p.maxPrice;
  }
  if (originalPrice < currentPrice) {
    originalPrice = currentPrice;
  }

  let discountPercentage = 0;
  if (originalPrice > currentPrice && originalPrice > 0) {
    discountPercentage = Math.round(((originalPrice - currentPrice) / originalPrice) * 100);
  } else if (typeof firstVariant.discountPercentage === 'number') {
    discountPercentage = firstVariant.discountPercentage;
  } else if (typeof p.maxDiscountPercentage === 'number') {
    discountPercentage = p.maxDiscountPercentage;
  }

  const totalStock = Array.isArray(p.variants) && p.variants.length > 0
    ? p.variants.reduce((sum: number, v: any) => {
        const q = v.inventory?.quantity ?? v.stock ?? v.availability?.ecomm?.quantity ?? 0;
        return sum + Number(q || 0);
      }, 0)
    : (typeof p.stock === 'number' ? p.stock : (p.inStock ? 50 : 0));

  const lowStockThreshold = firstVariant.inventory?.lowStockThreshold ?? p.lowStockThreshold ?? 10;

  let resolvedImage = '';
  if (Array.isArray(firstVariant.images) && firstVariant.images.length > 0) {
    resolvedImage = extractImageUrl(firstVariant.images[0]);
  }
  if (!resolvedImage && firstVariant.image) {
    resolvedImage = extractImageUrl(firstVariant.image);
  }
  if (!resolvedImage && firstVariant.thumbnail) {
    resolvedImage = extractImageUrl(firstVariant.thumbnail);
  }
  if (!resolvedImage && Array.isArray(p.variants)) {
    for (const v of p.variants) {
      if (Array.isArray(v.images) && v.images.length > 0) {
        resolvedImage = extractImageUrl(v.images[0]);
        if (resolvedImage) break;
      }
      if (v.image) {
        resolvedImage = extractImageUrl(v.image);
        if (resolvedImage) break;
      }
      if (v.thumbnail) {
        resolvedImage = extractImageUrl(v.thumbnail);
        if (resolvedImage) break;
      }
    }
  }
  if (!resolvedImage && p.cardImage) resolvedImage = extractImageUrl(p.cardImage);
  if (!resolvedImage && p.thumbnail) resolvedImage = extractImageUrl(p.thumbnail);
  if (!resolvedImage && p.image) resolvedImage = extractImageUrl(p.image);
  if (!resolvedImage && p.imageUrl) resolvedImage = extractImageUrl(p.imageUrl);
  if (!resolvedImage && Array.isArray(p.images) && p.images.length > 0) {
    resolvedImage = extractImageUrl(p.images[0]);
  }
  resolvedImage = realProductImageUrl(resolvedImage);

  const allVariantImages = Array.isArray(p.variants)
    ? p.variants.flatMap((v: any) => Array.isArray(v.images) ? v.images : (v.image ? [v.image] : []))
    : [];
  const rawGallery = Array.isArray(p.images) && p.images.length > 0
    ? p.images
    : (allVariantImages.length > 0 ? allVariantImages : []);
  const gallery: string[] = Array.from(
    new Set(
      rawGallery
        .map((g: any) => extractImageUrl(g))
        .map((u: string) => realProductImageUrl(u))
        .filter(Boolean)
    )
  );
  if (gallery.length === 0 && resolvedImage) {
    gallery.push(resolvedImage);
  }
  const galleryAssets = gallery.map((url, order) => {
    const source = rawGallery.find((item: any) => extractImageUrl(item) === url);
    return {
      url,
      publicId: source && typeof source === 'object' ? (source.publicId || source.public_id || undefined) : undefined,
      altText: source && typeof source === 'object' ? source.altText : undefined,
      order,
    };
  });

  const rawCategoryId = typeof p.category === 'object'
    ? (p.category?._id || p.category?.id)
    : (typeof p.category === 'string' && /^[0-9a-fA-F]{24}$/.test(p.category) ? p.category : undefined);

  const categoryName = typeof p.category === 'object' && p.category
    ? (p.category.name || p.category.title || p.category.slug || 'General')
    : (typeof p.category === 'string' ? p.category : 'General');

  const subcategoryName = typeof p.subcategory === 'object' && p.subcategory
    ? (p.subcategory.name || p.subcategory.title || p.subcategory.slug)
    : (typeof p.subcategory === 'string' ? p.subcategory : undefined);

  const brandName = typeof p.brand === 'object' && p.brand
    ? (p.brand.name || 'Generic')
    : (typeof p.brand === 'string' ? p.brand : 'Generic');

  const isArchived = p.status === 'archived' || Boolean(p.isArchived) || p.channelStatus?.ecomm === 'archived' || p.channelStatus?.wholesale === 'archived';
  const productTitle = p.title || p.name || '';
  const mappedVariants = Array.isArray(p.variants)
    ? p.variants.map((variant: any, idx: number) => mapAdminVariantFromApi(variant, idx, productTitle))
    : [];
  const primaryCode = displayProductCode(firstVariant) || displayProductCode(p);
  const productShipping = p.shipping && typeof p.shipping === 'object' ? p.shipping : (firstVariant.shipping || {});
  const moq = toNumberOrUndefined(firstVariant.minimumOrderQuantity ?? firstVariant.moq ?? p.moq ?? p.minimumOrderQuantity);

  return {
    id: p._id || p.id,
    sku: primaryCode || p.slug || `CODE-${String(p._id || '').slice(-6)}`,
    productCode: primaryCode,
    name: p.name || productTitle,
    slug: p.slug || '',
    title: productTitle,
    brand: brandName,
    category: categoryName,
    categoryId: rawCategoryId,
    subcategory: subcategoryName,
    currentPrice,
    originalPrice,
    discountPercentage,
    stock: totalStock,
    lowStockThreshold,
    moq,
    hsnCode: p.hsnCode || '',
    gstRate: p.gstRate ?? p.taxRate ?? p.tax,
    taxRate: p.taxRate ?? p.gstRate ?? p.tax,
    binLocation: p.binLocation || 'Warehouse-A',
    image: resolvedImage,
    gallery,
    galleryAssets,
    rating: Number(p.rating?.value ?? p.rating?.average ?? 0) || 0,
    reviews: Number(p.rating?.count ?? 0) || 0,
    status: isArchived ? 'Archived' : (String(p.status).toLowerCase() === 'active' ? 'Active' : 'Inactive'),
    tag: p.isFeatured ? 'FEATURED' : undefined,
    isFeatured: Boolean(p.isFeatured ?? p.isfeatured ?? p.featured ?? (p.tag === 'FEATURED')),
    badges: p.tags || [],
    description: p.description || '',
    variants: mappedVariants,
    attributes: p.attributes,
    specifications: p.specifications,
    shipping: {
      weight: toNumberOrUndefined(productShipping.weight ?? firstVariant.shipping?.weight ?? firstVariant.weight),
      dimensions: {
        length: toNumberOrUndefined(productShipping.dimensions?.length ?? firstVariant.shipping?.dimensions?.length),
        width: toNumberOrUndefined(productShipping.dimensions?.width ?? firstVariant.shipping?.dimensions?.width),
        height: toNumberOrUndefined(productShipping.dimensions?.height ?? firstVariant.shipping?.dimensions?.height),
      },
    },
    isFragile: Boolean(p.isFragile),
    dateAdded: p.createdAt || new Date().toISOString(),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}
