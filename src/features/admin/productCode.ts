const SUFFIXED_PRODUCT_CODE_REGEX = /^([A-Z0-9]+)-(\d+)$/;
const BARE_PRODUCT_CODE_REGEX = /^[A-Z0-9]+$/;

export const normalizeProductCodeInput = (raw?: string | null): string => {
  const value = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/^SKU-/, '');
  const suffixed = value.match(SUFFIXED_PRODUCT_CODE_REGEX);
  if (suffixed) {
    const sequence = Number(suffixed[2]);
    if (Number.isInteger(sequence) && sequence >= 1) {
      return `${suffixed[1]}-${sequence}`;
    }
  }
  return value;
};

export const productCodeBase = (raw?: string | null): string => {
  const normalized = normalizeProductCodeInput(raw);
  const suffixed = normalized.match(SUFFIXED_PRODUCT_CODE_REGEX);
  if (suffixed) return suffixed[1];
  return normalized;
};

export const isValidProductCodeBase = (raw?: string | null): boolean => {
  const base = productCodeBase(raw);
  return BARE_PRODUCT_CODE_REGEX.test(base);
};

export const seriesProductCode = (rawBaseOrCode: string | null | undefined, sequence: number): string => {
  const base = productCodeBase(rawBaseOrCode);
  if (!base || !Number.isInteger(sequence) || sequence < 1) return '';
  return `${base}-${sequence}`;
};

export const displayProductCode = (variantOrProduct?: {
  productCode?: string | null;
  sku?: string | null;
} | null): string => {
  const fromCode = normalizeProductCodeInput(variantOrProduct?.productCode);
  if (fromCode) return fromCode;
  return normalizeProductCodeInput(variantOrProduct?.sku);
};
