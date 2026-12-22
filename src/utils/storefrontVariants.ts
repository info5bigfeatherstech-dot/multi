export type StorefrontVariant = {
  _id?: string;
  id?: string;
  sku?: string;
  productCode?: string;
  title?: string;
  description?: string;
  attributes?: Array<{ key?: string; value?: string }>;
  images?: Array<string | { url?: string }>;
  price?: { base?: number; sale?: number; current?: number };
  finalPrice?: number;
  discountPercentage?: number;
  inventory?: { quantity?: number; trackInventory?: boolean };
  availability?: { quantity?: number | null; purchasable?: boolean; listed?: boolean };
  isActive?: boolean;
  shipping?: {
    weight?: number;
    dimensions?: { length?: number; width?: number; height?: number };
  };
};

const VOLUMETRIC_WEIGHT_DIVISOR = 5000;

const positiveNumber = (value: unknown): number | null => {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
};

export const formatStorefrontKg = (value: number): string => {
  const rounded = value >= 0.01 ? Math.round(value * 100) / 100 : Math.round(value * 10000) / 10000;
  return `${rounded} kg`;
};

export const storefrontShippingWeightKg = (
  variant?: StorefrontVariant | null,
  productShipping?: StorefrontVariant['shipping'] | null
): number | null =>
  positiveNumber(variant?.shipping?.weight) ?? positiveNumber(productShipping?.weight);

const completeDimensions = (dims?: { length?: number; width?: number; height?: number } | null) => {
  const length = positiveNumber(dims?.length);
  const width = positiveNumber(dims?.width);
  const height = positiveNumber(dims?.height);
  if (length == null || width == null || height == null) return null;
  return { length, width, height };
};

export const storefrontShippingDimensions = (
  variant?: StorefrontVariant | null,
  productShipping?: StorefrontVariant['shipping'] | null
): { length: number; width: number; height: number } | null =>
  completeDimensions(variant?.shipping?.dimensions) || completeDimensions(productShipping?.dimensions);

export const storefrontVolumetricWeightKg = (
  variant?: StorefrontVariant | null,
  productShipping?: StorefrontVariant['shipping'] | null
): number | null => {
  const dims = storefrontShippingDimensions(variant, productShipping);
  if (!dims) return null;
  return (dims.length * dims.width * dims.height) / VOLUMETRIC_WEIGHT_DIVISOR;
};

export const formatStorefrontCm = (value: number): string => `${value} cm`;

export const storefrontVariantDisplayTitle = (
  variant: StorefrontVariant | null | undefined,
  productTitle: string,
  isPrimary: boolean
): string => {
  if (!isPrimary) {
    const title = String(variant?.title || '').trim();
    if (title) return title;
  }
  return String(productTitle || '').trim();
};

export const storefrontVariantDisplayDescription = (
  variant: StorefrontVariant | null | undefined,
  productDescription: string,
  isPrimary: boolean
): string => {
  if (!isPrimary) {
    const description = String(variant?.description || '').trim();
    if (description) return description;
  }
  return String(productDescription || '').trim();
};

export const storefrontVariantId = (variant?: StorefrontVariant | null): string =>
  String(variant?._id || variant?.id || variant?.productCode || variant?.sku || '');

const normalizeAttributeList = (raw: unknown): Array<{ key: string; value: string }> => {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  return list
    .map((attr: any) => ({
      key: String(attr?.key || '').trim(),
      value: String(attr?.value || '').trim(),
    }))
    .filter((attr) => attr.key && attr.value);
};

export const storefrontVariantAttributes = (variant?: StorefrontVariant | null) =>
  normalizeAttributeList(variant?.attributes);

export const storefrontProductAttributes = (product?: { attributes?: unknown } | null) =>
  normalizeAttributeList(product?.attributes);

export const isStorefrontPrimaryVariant = (
  variant: StorefrontVariant | null | undefined,
  index?: number
): boolean => {
  const code = String(variant?.productCode || '').trim();
  if (/(?:^|-)1$/.test(code)) return true;
  if (code) return false;
  return index === 0;
};

export const storefrontVariantLabel = (
  variant: StorefrontVariant | null | undefined,
  index = 0,
  productAttributes?: unknown
): string => {
  const attrs = storefrontVariantAttributes(variant);
  const fallbackAttrs =
    attrs.length === 0 && isStorefrontPrimaryVariant(variant, index)
      ? storefrontProductAttributes({ attributes: productAttributes })
      : [];
  const resolved = attrs.length > 0 ? attrs : fallbackAttrs;
  if (resolved.length > 0) {
    return resolved.map((attr) => `${attr.key}: ${attr.value}`).join(' · ');
  }
  const code = String(variant?.productCode || variant?.sku || '').trim();
  const title = String(variant?.title || '').trim();
  if (title && title !== code) return title;
  if (code) return code;
  return index === 0 ? 'Option 1' : `Option ${index + 1}`;
};

export const isPlaceholderProductImage = (url?: string | null): boolean => {
  const value = String(url || '').trim();
  if (!value) return true;
  return /images\.unsplash\.com/i.test(value);
};

export const storefrontRealImageUrl = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') {
    const url = value.trim();
    return url && !isPlaceholderProductImage(url) ? url : '';
  }
  if (typeof value === 'object') {
    const url = String((value as { url?: string; secure_url?: string }).url || (value as { secure_url?: string }).secure_url || '').trim();
    return url && !isPlaceholderProductImage(url) ? url : '';
  }
  return '';
};

export const storefrontProductImage = (product: any, variant?: StorefrontVariant | null): string => {
  const variantImage = storefrontVariantImages(variant)[0] || '';
  if (variantImage && !isPlaceholderProductImage(variantImage)) return variantImage;
  const candidates = [
    product?.variants?.[0]?.images?.[0],
    product?.cardImage,
    Array.isArray(product?.images) ? product.images[0] : null,
    product?.thumbnail,
    product?.image,
  ];
  for (const candidate of candidates) {
    const url = storefrontRealImageUrl(candidate);
    if (url) return url;
  }
  return '';
};

export const storefrontVariantImages = (variant?: StorefrontVariant | null): string[] => {
  if (!Array.isArray(variant?.images)) return [];
  return variant.images
    .map((image) => (typeof image === 'string' ? image : String(image?.url || '')))
    .filter(Boolean);
};

export const storefrontVariantPrice = (variant?: StorefrontVariant | null): number => {
  const current = Number(
    variant?.finalPrice ??
    variant?.price?.current ??
    variant?.price?.sale ??
    variant?.price?.base ??
    0
  );
  return Number.isFinite(current) ? current : 0;
};

export const storefrontVariantStock = (variant?: StorefrontVariant | null): number | null => {
  if (typeof variant?.availability?.quantity === 'number') return variant.availability.quantity;
  if (typeof variant?.inventory?.quantity === 'number') return variant.inventory.quantity;
  return null;
};

export const isStorefrontVariantOutOfStock = (variant?: StorefrontVariant | null): boolean => {
  if (!variant) return false;
  if (variant.isActive === false) return true;
  if (variant.availability && variant.availability.purchasable === false) return true;
  const stock = storefrontVariantStock(variant);
  const tracksInventory = variant.inventory?.trackInventory !== false;
  return tracksInventory && stock === 0;
};

export const cartLineId = (productId: string, variantId?: string): string => {
  const pid = String(productId || '').trim();
  const vid = String(variantId || '').trim();
  return vid ? `${pid}::${vid}` : pid;
};

export const storefrontCardVariantFields = (product: any): {
  variantCount?: number;
  variantId?: string;
  maxPrice?: number;
} => {
  const variants = Array.isArray(product?.variants) ? product.variants : [];
  if (variants.length === 0) return {};
  const prices = variants
    .map((variant: StorefrontVariant) => storefrontVariantPrice(variant))
    .filter((price: number) => price > 0);
  return {
    variantCount: variants.length,
    variantId: variants.length === 1 ? storefrontVariantId(variants[0]) || undefined : undefined,
    maxPrice: prices.length > 0 ? Math.max(...prices) : undefined,
  };
};

export const productNeedsOptionChoice = (product?: {
  variantCount?: number;
  variantId?: string;
} | null): boolean => Number(product?.variantCount || 0) > 1 && !String(product?.variantId || '').trim();

export const applyStorefrontVariantToItem = <T extends {
  id: string;
  title: string;
  currentPrice: number;
  originalPrice: number;
  discountPercentage: number;
  image: string;
  variantId?: string;
  variantCount?: number;
}>(
  item: T,
  rawProduct: any,
  variantId?: string
): T & { variantLabel?: string } => {
  const variants: StorefrontVariant[] = Array.isArray(rawProduct?.variants) ? rawProduct.variants : [];
  const wanted = String(variantId || '').trim();
  const matched = wanted
    ? variants.find((entry) => storefrontVariantId(entry) === wanted)
    : undefined;
  const variant = matched || (wanted ? undefined : variants[0]);
  if (!variant) {
    return wanted ? { ...item, variantId: wanted } : item;
  }

  const price = storefrontVariantPrice(variant);
  const base = Number(variant.price?.base || item.originalPrice || price);
  const image = storefrontProductImage(rawProduct, variant) || (isPlaceholderProductImage(item.image) ? '' : item.image);
  const title = String(variant.title || '').trim() || item.title;
  const index = Math.max(0, variants.findIndex((entry) => storefrontVariantId(entry) === storefrontVariantId(variant)));

  return {
    ...item,
    title,
    currentPrice: price > 0 ? price : item.currentPrice,
    originalPrice: base > 0 ? base : item.originalPrice,
    discountPercentage: Number(variant.discountPercentage ?? item.discountPercentage ?? 0),
    image,
    variantId: storefrontVariantId(variant) || item.variantId,
    variantCount: 1,
    variantLabel: storefrontVariantLabel(variant, index, rawProduct?.attributes),
  };
};
