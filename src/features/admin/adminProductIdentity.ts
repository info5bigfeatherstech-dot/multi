type ProductIdentity = {
  name?: string | null;
  title?: string | null;
};

const trimmed = (value?: string | null): string => String(value || '').trim();

export const adminProductDisplayName = (product?: ProductIdentity | null): string => {
  const name = trimmed(product?.name);
  if (name) return name;
  const title = trimmed(product?.title);
  if (title) return title;
  return 'Product';
};

export const adminProductIdentitySearchText = (product?: ProductIdentity | null): string =>
  [trimmed(product?.name), trimmed(product?.title)].filter(Boolean).join(' ').toLowerCase();
