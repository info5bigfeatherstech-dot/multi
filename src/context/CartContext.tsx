import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { toast } from 'react-hot-toast';
import { storefrontCartApi } from '../api';
import { isAuthenticated } from '../utils/authGuard';
import {
  cartLineId,
  isPlaceholderProductImage,
  isStorefrontPrimaryVariant,
  storefrontProductImage,
  storefrontVariantLabel,
} from '../utils/storefrontVariants';

export interface CartItem {
  id: string;
  cartItemId?: string;
  productId?: string;
  variantId?: string;
  variantLabel?: string;
  productCode?: string;
  slug?: string;
  title: string;
  price: number;
  originalPrice: number;
  image: string;
  qty: number;
  category: string;
}

interface AddProductInput {
  id: string;
  slug?: string;
  title: string;
  currentPrice?: number;
  price?: number;
  originalPrice?: number;
  image: string;
  category?: string;
  variantId?: string;
  variantLabel?: string;
  productCode?: string;
}

const sameCartLine = (
  item: { id?: string; productId?: string; slug?: string; variantId?: string },
  product: { id?: string; slug?: string; variantId?: string }
) => {
  const itemProduct = String(item.productId || item.id || '').split('::')[0];
  const productId = String(product.id || '');
  const sameProduct =
    (productId && (itemProduct === productId || item.id === productId || item.productId === productId)) ||
    Boolean(product.slug && item.slug && item.slug === product.slug);
  if (!sameProduct) return false;
  const itemVariant = String(item.variantId || '');
  const nextVariant = String(product.variantId || '');
  if (itemVariant && nextVariant) return itemVariant === nextVariant;
  if (!itemVariant && !nextVariant) return true;
  return false;
};

const mapApiCartItem = (i: any): CartItem | null => {
  const prod = i.product || (typeof i.productId === 'object' ? i.productId : null) || {};
  const cartItemId = String(i._id || '');
  const productId = String(i.productId?._id || i.productId || prod._id || '');
  const variants = Array.isArray(prod.variants) ? prod.variants : [];
  const requestedVariantId = String(i.variantId?._id || i.variantId || i.variant?._id || '');
  const variant =
    variants.find((entry: any) => String(entry?._id || entry?.id) === requestedVariantId) ||
    i.variant ||
    variants[0] ||
    {};
  const variantId = String(requestedVariantId || variant._id || variant.id || '');
  const slug = prod.slug || i.slug || '';
  const id = cartLineId(productId || slug || cartItemId || String(i.id || ''), variantId);
  if (!id) return null;
  const variantTitle = String(variant.title || '').trim();
  const title = variantTitle || prod.title || prod.name || i.title || 'Cart Item';
  const price = i.price?.current ?? i.price?.base ?? (typeof i.price === 'number' ? i.price : 0);
  const originalPrice = i.price?.base ?? (typeof i.originalPrice === 'number' ? i.originalPrice : price * 1.5);
  const rawImage = extractCartItemImage(i) || storefrontProductImage(prod, variant) || '';
  const image = isPlaceholderProductImage(rawImage) ? '' : rawImage;
  const qty = i.quantity || i.qty || 1;
  let category = prod.category?.name || prod.category || i.category || 'General';
  if (typeof category === 'string' && /^[0-9a-fA-F]{24}$/.test(category)) {
    category = 'Audio & Electronics';
  }
  const variantCode = String(variant.productCode || variant.sku || i.productCode || '').trim();
  const variantLabel = storefrontVariantLabel(
    variant,
    isStorefrontPrimaryVariant(variant) ? 0 : 1,
    prod.attributes
  ) || i.variantLabel || '';
  return { id, cartItemId, productId, variantId, variantLabel, productCode: variantCode || undefined, slug, title, price, originalPrice, image, qty, category };
};

interface CartContextType {
  cartItems: CartItem[];
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  addToCart: (product: AddProductInput, qty?: number, options?: { silent?: boolean }) => Promise<boolean>;
  removeFromCart: (id: string) => void;
  updateQty: (id: string, delta: number) => void;
  clearCart: () => void;
  restoreCartItems: (items: CartItem[], forceSync?: boolean) => Promise<void>;
  totalCount: number;
  subtotal: number;
  totalOriginal: number;
  totalSavings: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const extractCartItemImage = (i: any): string => {
  if (!i) return '';
  const prod = i.product || (typeof i.productId === 'object' ? i.productId : null) || {};
  const variantId = String(i.variantId?._id || i.variantId || '');

  // 1. Variant matching variantId inside product.variants
  const variants = Array.isArray(prod.variants) ? prod.variants : [];
  const matchedVariant = variants.find((v: any) => String(v._id || v.id) === variantId) || variants[0] || i.variant || {};

  if (Array.isArray(matchedVariant.images) && matchedVariant.images.length > 0) {
    const firstImg = matchedVariant.images[0];
    if (typeof firstImg === 'string' && firstImg.trim()) return firstImg.trim();
    if (firstImg?.url && typeof firstImg.url === 'string' && firstImg.url.trim()) return firstImg.url.trim();
  }

  // 2. First variant images
  if (variants[0] && Array.isArray(variants[0].images) && variants[0].images.length > 0) {
    const firstImg = variants[0].images[0];
    if (typeof firstImg === 'string' && firstImg.trim()) return firstImg.trim();
    if (firstImg?.url && typeof firstImg.url === 'string' && firstImg.url.trim()) return firstImg.url.trim();
  }

  // 3. Product SEO og_image
  if (prod.seo?.og_image && typeof prod.seo.og_image === 'string' && prod.seo.og_image.trim()) {
    return prod.seo.og_image.trim();
  }

  // 4. Product cardImage
  if (prod.cardImage?.url && typeof prod.cardImage.url === 'string') {
    return prod.cardImage.url.trim();
  }

  // 5. Product images array
  if (Array.isArray(prod.images) && prod.images.length > 0) {
    const firstImg = prod.images[0];
    if (typeof firstImg === 'string' && firstImg.trim()) return firstImg.trim();
    if (firstImg?.url && typeof firstImg.url === 'string' && firstImg.url.trim()) return firstImg.url.trim();
  }

  // 6. Direct image strings
  if (typeof prod.image === 'string' && prod.image.trim()) return prod.image.trim();
  if (typeof i.image === 'string' && i.image.trim()) return i.image.trim();

  return '';
};

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('apna_bharat_cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!Array.isArray(parsed)) return [];
        return parsed.map((item: CartItem) => ({
          ...item,
          image: isPlaceholderProductImage(item?.image) ? '' : item.image,
        }));
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const lastAddRef = useRef<{ id: string; time: number } | null>(null);
  const guestMergeDoneRef = useRef(false);

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('apna_bharat_cart', JSON.stringify(cartItems));
    } catch {
      // ignore
    }
  }, [cartItems]);

  // Sync with backend cart if authenticated
  useEffect(() => {
    const syncBackendCart = async (isAuthChange = false) => {
      const token = localStorage.getItem('user_access_token') || localStorage.getItem('user_refresh_token');
      if (!token) return;

      // When newly logging in, merge any guest cart items that were added while unauthenticated (guard against double-merge)
      if (isAuthChange && !guestMergeDoneRef.current) {
        try {
          const guestRaw = localStorage.getItem('apna_bharat_guest_cart');
          if (guestRaw) {
            guestMergeDoneRef.current = true;
            const guestList: Array<{ id: string; slug?: string; qty: number; variantId?: string }> = JSON.parse(guestRaw);
            localStorage.removeItem('apna_bharat_guest_cart');
            for (const g of guestList) {
              if (g?.id) {
                await storefrontCartApi.addItem(g.id, g.qty || 1, g.variantId || undefined, g.slug).catch(() => {});
              }
            }
          }
        } catch {
          // ignore
        } finally {
          guestMergeDoneRef.current = false;
        }
      }

      // Fetch official cart state from backend (Source of Truth)
      storefrontCartApi.getCart()
        .then((res) => {
          const rawItems = res?.cart?.items || res?.items || (Array.isArray(res) ? res : []);
          const apiItems: CartItem[] = Array.isArray(rawItems)
            ? rawItems.map(mapApiCartItem).filter((it): it is CartItem => Boolean(it))
            : [];

          setCartItems(apiItems);
          try {
            localStorage.setItem('apna_bharat_cart', JSON.stringify(apiItems));
          } catch {}
        })
        .catch(() => {
          // Fallback safely to existing local cart on offline/network errors
        });
    };

    syncBackendCart(false);

    const handleAuthChange = () => syncBackendCart(true);
    window.addEventListener('abb_auth_change', handleAuthChange);
    return () => {
      window.removeEventListener('abb_auth_change', handleAuthChange);
    };
  }, []);

  const openCart = () => setIsCartOpen(true);
  const closeCart = () => setIsCartOpen(false);
  const toggleCart = () => setIsCartOpen((prev) => !prev);

  const addToCart = (product: AddProductInput, qty = 1, options?: { silent?: boolean }): Promise<boolean> => {
    // Prevent accidental double-add (rapid double-click / duplicate event firing)
    const now = Date.now();
    const dedupeKey = `${product.slug || product.id}::${product.variantId || ''}`;
    if (
      lastAddRef.current &&
      lastAddRef.current.id === dedupeKey &&
      now - lastAddRef.current.time < 450
    ) {
      return Promise.resolve(true);
    }
    lastAddRef.current = { id: dedupeKey, time: now };

    const itemPrice = product.currentPrice ?? product.price ?? 0;
    const itemOriginalPrice = product.originalPrice ?? itemPrice * 1.5;

    let category = product.category || 'General';
    if (typeof category === 'string' && /^[0-9a-fA-F]{24}$/.test(category)) {
      category = 'Audio & Electronics';
    }

    const lineId = cartLineId(product.id, product.variantId);

    setCartItems((prev) => {
      const existing = prev.find((item) => sameCartLine(item, product));
      if (existing) {
        return prev.map((item) =>
          item.id === existing.id ? { ...item, qty: item.qty + qty } : item
        );
      }
      return [
        ...prev,
        {
          id: lineId,
          productId: /^[0-9a-fA-F]{24}$/.test(product.id) ? product.id : undefined,
          variantId: product.variantId,
          variantLabel: product.variantLabel,
          productCode: product.productCode,
          slug: product.slug,
          title: product.title,
          price: itemPrice,
          originalPrice: itemOriginalPrice,
          image: isPlaceholderProductImage(product.image) ? '' : product.image,
          qty,
          category,
        },
      ];
    });

    let syncPromise: Promise<boolean> = Promise.resolve(true);
    if (isAuthenticated()) {
      syncPromise = storefrontCartApi.addItem(product.id, qty, product.variantId || undefined, product.slug)
        .then((res) => {
          const rawItems = res?.cart?.items || res?.items;
          if (Array.isArray(rawItems) && rawItems.length > 0) {
            const apiItems: CartItem[] = rawItems.map(mapApiCartItem).filter((it): it is CartItem => Boolean(it));

            setCartItems(apiItems);
            try {
              localStorage.setItem('apna_bharat_cart', JSON.stringify(apiItems));
            } catch {}
          }
          return true;
        })
        .catch(() => false);
    } else {
      // Record unmerged guest item so it can merge on future login
      try {
        const guestSaved = localStorage.getItem('apna_bharat_guest_cart');
        const guestList: any[] = guestSaved ? JSON.parse(guestSaved) : [];
        const existingIdx = guestList.findIndex((g) =>
          (g.id === product.id || (product.slug && g.slug === product.slug)) &&
          String(g.variantId || '') === String(product.variantId || '')
        );
        if (existingIdx !== -1) {
          guestList[existingIdx].qty += qty;
        } else {
          guestList.push({ id: product.id, slug: product.slug, qty, variantId: product.variantId });
        }
        localStorage.setItem('apna_bharat_guest_cart', JSON.stringify(guestList));
      } catch {}
    }

    // Show toaster notification without opening the drawer
    if (!options?.silent) {
      const displayTitle = product.title 
        ? (product.title.length > 36 ? `${product.title.slice(0, 36)}...` : product.title)
        : 'Product';
      toast.success(`${displayTitle} added to cart!`, {
        id: `cart-add-${product.id}`,
        position: 'bottom-right',
      });
    }

    return syncPromise;
  };

  const removeFromCart = (id: string) => {
    let targetItem: CartItem | undefined;
    setCartItems((prev) => {
      targetItem = prev.find((item) => item.id === id || item.cartItemId === id);
      return prev.filter((item) => item.id !== id && item.cartItemId !== id);
    });

    try {
      const guestSaved = localStorage.getItem('apna_bharat_guest_cart');
      if (guestSaved) {
        const guestList: any[] = JSON.parse(guestSaved);
        const filtered = guestList.filter((g) => {
          const guestLineId = cartLineId(g.id, g.variantId);
          if (guestLineId === id || g.id === id) return false;
          if (
            targetItem &&
            (g.id === targetItem.productId || (g.slug && g.slug === targetItem.slug)) &&
            String(g.variantId || '') === String(targetItem.variantId || '')
          ) {
            return false;
          }
          return true;
        });
        localStorage.setItem('apna_bharat_guest_cart', JSON.stringify(filtered));
      }
    } catch {}

    if (isAuthenticated() && targetItem) {
      const prodId = targetItem.productId || String(targetItem.id || '').split('::')[0];
      const varId = targetItem.variantId;
      storefrontCartApi.removeItem({ productId: prodId, variantId: varId }).catch(() => {});
    }
  };

  const updateQty = (id: string, delta: number) => {
    let finalQty = 1;
    let targetItem: CartItem | undefined;

    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.id === id || item.cartItemId === id) {
            targetItem = item;
            const newQty = item.qty + delta;
            finalQty = newQty;
            return newQty > 0 ? { ...item, qty: newQty } : null;
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null)
    );

    if (isAuthenticated() && targetItem) {
      const prodId = targetItem.productId || String(targetItem.id || '').split('::')[0];
      const varId = targetItem.variantId;
      if (finalQty > 0) {
        storefrontCartApi.updateQuantity({
          productId: prodId,
          variantId: varId,
          quantity: finalQty
        }).catch(() => {});
      } else {
        storefrontCartApi.removeItem({
          productId: prodId,
          variantId: varId
        }).catch(() => {});
      }
    }
  };

  const clearCart = () => {
    setCartItems([]);
    setIsCartOpen(false);
    try {
      localStorage.removeItem('apna_bharat_guest_cart');
      localStorage.removeItem('apna_bharat_cart');
    } catch {}
    if (isAuthenticated()) {
      storefrontCartApi.clearCart().catch(() => {});
    }
  };

  const restoreCartItems = async (items: CartItem[], forceSync = false) => {
    if (!Array.isArray(items) || items.length === 0) return;
    setCartItems(items);
    try {
      localStorage.setItem('apna_bharat_cart', JSON.stringify(items));
    } catch {}

    if (!isAuthenticated()) return;
    try {
      if (!forceSync) {
        const res = await storefrontCartApi.getCart();
        const rawItems = res?.cart?.items || res?.items || (Array.isArray(res) ? res : []);
        if (Array.isArray(rawItems) && rawItems.length > 0) {
          return; // Backend still has the cart items — no need to re-add
        }
      }
      for (const it of items) {
        const targetId = it.productId || it.id;
        if (targetId) {
          await storefrontCartApi
            .addItem(targetId, it.qty || 1, it.variantId || undefined, it.slug || undefined)
            .catch(() => {});
        }
      }
      const after = await storefrontCartApi.getCart();
      const afterItems = after?.cart?.items || after?.items || [];
      if (Array.isArray(afterItems) && afterItems.length > 0) {
        const apiItems: CartItem[] = afterItems.map(mapApiCartItem).filter((it): it is CartItem => Boolean(it));
        setCartItems(apiItems);
        try {
          localStorage.setItem('apna_bharat_cart', JSON.stringify(apiItems));
        } catch {}
      }
    } catch {
      // Keep local snapshot intact even if backend check fails
    }
  };

  const totalCount = cartItems.reduce((acc, item) => acc + item.qty, 0);
  const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.qty, 0);
  const totalOriginal = cartItems.reduce(
    (acc, item) => acc + item.originalPrice * item.qty,
    0
  );
  const totalSavings = totalOriginal - subtotal;

  return (
    <CartContext.Provider
      value={{
        cartItems,
        isCartOpen,
        openCart,
        closeCart,
        toggleCart,
        addToCart,
        removeFromCart,
        updateQty,
        clearCart,
        restoreCartItems,
        totalCount,
        subtotal,
        totalOriginal,
        totalSavings,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
