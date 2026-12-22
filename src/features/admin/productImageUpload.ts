export type ProductImageAsset = {
  url: string;
  publicId?: string;
  altText?: string;
  order?: number;
};

export const PRODUCT_IMAGE_PLACEHOLDER = '/images/products/placeholder.svg';
const STOCK_FALLBACK_IMAGE_ID = 'photo-1584269600464-37b1b58a9fe7';

export const isFallbackProductImage = (url?: string | null): boolean => {
  const value = String(url || '').trim();
  if (!value) return true;
  return value.includes('placeholder') || value.includes(STOCK_FALLBACK_IMAGE_ID);
};

export const realProductImageUrl = (url?: string | null): string => {
  const value = String(url || '').trim();
  return isFallbackProductImage(value) ? '' : value;
};

export const displayProductImage = (url?: string | null): string =>
  realProductImageUrl(url) || PRODUCT_IMAGE_PLACEHOLDER;

export const imageUrlOf = (image: string | ProductImageAsset | null | undefined): string => {
  if (!image) return '';
  return typeof image === 'string' ? image : String(image.url || '');
};

export const sameImageUrls = (left: Array<string | ProductImageAsset> = [], right: Array<string | ProductImageAsset> = []): boolean => {
  const a = left.map(imageUrlOf).filter(Boolean);
  const b = right.map(imageUrlOf).filter(Boolean);
  return a.length === b.length && a.every((url, idx) => url === b[idx]);
};

const extensionForType = (type: string): string => {
  if (type.includes('png')) return 'png';
  if (type.includes('webp')) return 'webp';
  if (type.includes('gif')) return 'gif';
  return 'jpg';
};

export async function imageSourceToFile(src: string, filename: string): Promise<File | null> {
  const source = String(src || '').trim();
  if (!source || source.includes('placeholder')) return null;

  try {
    const response = await fetch(source);
    if (!response.ok) return null;
    const blob = await response.blob();
    if (blob.type && !blob.type.startsWith('image/') && blob.type !== 'application/octet-stream') {
      return null;
    }
    const type = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
    const safeName = filename.includes('.') ? filename : `${filename}.${extensionForType(type)}`;
    return new File([blob], safeName, { type });
  } catch {
    return null;
  }
}

export async function collectImageFiles(
  images: Array<string | ProductImageAsset>,
  originalAssets: ProductImageAsset[],
  namePrefix: string
): Promise<{ files: File[]; failedUrls: string[] }> {
  const originalUrls = new Set(originalAssets.map((asset) => asset.url));
  const files: File[] = [];
  const failedUrls: string[] = [];

  for (let idx = 0; idx < images.length; idx += 1) {
    const url = imageUrlOf(images[idx]);
    if (!url || originalUrls.has(url)) continue;
    const file = await imageSourceToFile(url, `${namePrefix}-${idx + 1}`);
    if (file) files.push(file);
    else failedUrls.push(url);
  }

  return { files, failedUrls };
}

export const keptImageAssets = (
  images: Array<string | ProductImageAsset>,
  originalAssets: ProductImageAsset[]
): { kept: ProductImageAsset[]; missingPublicId: boolean } => {
  const kept: ProductImageAsset[] = [];
  let missingPublicId = false;

  images.forEach((image, idx) => {
    const url = imageUrlOf(image);
    const original = originalAssets.find((asset) => asset.url === url);
    if (!original) return;
    if (!original.publicId) missingPublicId = true;
    kept.push({
      url,
      publicId: original.publicId,
      altText: original.altText,
      order: idx,
    });
  });

  return { kept, missingPublicId };
};
