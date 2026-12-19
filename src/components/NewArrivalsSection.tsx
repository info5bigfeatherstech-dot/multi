import React, { useState, useRef, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { 
  Sparkles, 
  ShoppingCart, 
  Check, 
  Heart, 
  Star, 
  ChevronLeft, 
  ChevronRight, 
  Zap, 
  ArrowRight,
  Minus,
  Plus
} from 'lucide-react';
import { ProductItem } from '../data/storeData';
import { useCart } from '../context/CartContext';
import { getWishlistIds, toggleWishlistItem } from '../utils/wishlistStorage';
import { apiClient } from '../api';
import { toast } from 'react-hot-toast';
import { getDeterministicRating } from '../utils/productUtils';
import { DiyaGlow } from './diwali/DiyaGlow';

interface NewArrivalsSectionProps {
  onProductClick?: (product: ProductItem) => void;
  onExploreAll?: () => void;
  isDiwali?: boolean;
}

export const NewArrivalsSection: React.FC<NewArrivalsSectionProps> = ({
  onProductClick,
  onExploreAll,
  isDiwali = false,
}) => {
  const { cartItems, addToCart, updateQty, removeFromCart } = useCart();
  const shouldReduceMotion = useReducedMotion();
  const [addedItemIds, setAddedItemIds] = useState<{ [id: string]: boolean }>({});
  const [wishlistIds, setWishlistIds] = useState<{ [id: string]: boolean }>(() => {
    const ids = getWishlistIds();
    const map: { [id: string]: boolean } = {};
    ids.forEach((id) => { map[id] = true; });
    return map;
  });
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [products, setProducts] = useState<ProductItem[]>(() => {
    try {
      const cached = sessionStorage.getItem('mm_home_new_arrivals');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    const handleSyncWishlist = () => {
      const ids = getWishlistIds();
      const map: { [id: string]: boolean } = {};
      ids.forEach((id) => { map[id] = true; });
      setWishlistIds(map);
    };
    window.addEventListener('abb_wishlist_change', handleSyncWishlist);
    return () => window.removeEventListener('abb_wishlist_change', handleSyncWishlist);
  }, []);

  useEffect(() => {
    let isMounted = true;
    apiClient.get('/products/all', {
      params: { tags: 'today-arrival', sort: 'newest', page: 1, limit: 15 },
    })
      .then((res: any) => {
        if (!isMounted) return;
        const list = res.data?.products || res.data?.data || (Array.isArray(res.data) ? res.data : []);
        if (Array.isArray(list) && list.length > 0) {
          const valid: ProductItem[] = [];
          list.forEach((p: any) => {
            const img = p.variants?.[0]?.images?.[0]?.url ||
              (typeof p.variants?.[0]?.images?.[0] === 'string' ? p.variants?.[0]?.images?.[0] : null) ||
              p.cardImage?.url ||
              (Array.isArray(p.images) && p.images[0]?.url) ||
              (typeof p.thumbnail === 'string' && p.thumbnail.startsWith('http') ? p.thumbnail : null);

            if (!img) return;

            const currentPrice = Number(
              p.minPrice || 
              p.variants?.[0]?.finalPrice || 
              p.variants?.[0]?.price?.current || 
              p.variants?.[0]?.price?.sale || 
              p.price || 
              0
            );
            const originalPrice = Number(
              p.variants?.[0]?.price?.base || 
              p.originalPrice || 
              currentPrice
            );
            const discountPercentage = Number(
              p.maxDiscountPercentage || 
              p.variants?.[0]?.discountPercentage || 
              (originalPrice > currentPrice ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100) : 0)
            );

            const rInfo = getDeterministicRating(p._id || p.id || p.title || p.name || '');
            const rawRating = typeof p.rating?.value === 'number' && p.rating.value > 0 
              ? p.rating.value 
              : (typeof p.rating === 'number' && p.rating > 0 
                  ? p.rating 
                  : (p.reviewSummary?.average && p.reviewSummary.average > 0 ? p.reviewSummary.average : rInfo.rating));
            const rating = Number(rawRating.toFixed(1));
            const reviews = Number(
              (typeof p.rating?.count === 'number' && p.rating.count > 0 ? p.rating.count : undefined) ??
              (typeof p.reviews === 'number' && p.reviews > 0 ? p.reviews : undefined) ??
              (typeof p.reviewSummary?.count === 'number' && p.reviewSummary.count > 0 ? p.reviewSummary.count : undefined) ??
              rInfo.reviews
            );

            const totalStock = Array.isArray(p.variants) && p.variants.length > 0
              ? p.variants.reduce((sum: number, v: any) => {
                  const q = v.inventory?.quantity ?? v.stock ?? v.availability?.ecomm?.quantity;
                  return typeof q === 'number' ? sum + q : (v.inStock === false ? sum : sum + (typeof p.stock === 'number' ? p.stock : 1));
                }, 0)
              : (typeof p.stock === 'number' ? p.stock : undefined);
            const isOutOfStockItem = p.inStock === false || (typeof totalStock === 'number' && totalStock <= 0) || p.availability?.ecomm?.inStock === false || p.status === 'out_of_stock' || p.status === 'OutOfStock';

            valid.push({
              id: p._id || p.id,
              slug: p.slug,
              title: p.title || p.name || 'Product',
              category: p.category?.name || 'New Arrival',
              currentPrice,
              originalPrice,
              discountPercentage,
              image: img,
              rating,
              reviews,
              inStock: !isOutOfStockItem,
              stock: typeof p.stock === 'number' ? p.stock : totalStock,
              tag: p.appliedTags?.[0] || p.tag,
            });
          });

          if (valid.length > 0) {
            const top10 = valid.slice(0, 10);
            setProducts(top10);
            try {
              sessionStorage.setItem('mm_home_new_arrivals', JSON.stringify(top10));
            } catch {}
          }
        }
      })
      .catch(() => {
        /* ignore error */
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleAddToCart = (product: ProductItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    addToCart(product);
    setAddedItemIds((prev) => ({ ...prev, [product.id]: true }));
    setTimeout(() => {
      setAddedItemIds((prev) => ({ ...prev, [product.id]: false }));
    }, 1800);
  };

  const handleToggleWishlist = (productId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const prod = products.find((p) => p.id === productId);
    const isAdding = toggleWishlistItem(productId, prod?.slug);
    setWishlistIds((prev) => ({
      ...prev,
      [productId]: isAdding,
    }));
    const prodTitle = prod?.title && prod.title.length > 32 
      ? `${prod.title.slice(0, 32)}...` 
      : (prod?.title || 'Product');
    if (isAdding) {
      toast.success(`${prodTitle} added to wishlist!`, {
        id: `wishlist-${productId}`,
        icon: '❤️',
      });
    } else {
      toast(`${prodTitle} removed from wishlist`, {
        id: `wishlist-${productId}`,
        icon: '🤍',
      });
    }
  };

  const handleScroll = (direction: 'left' | 'right') => {
    if (!scrollContainerRef.current) return;
    const scrollAmount = 320;
    scrollContainerRef.current.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  };

  const handleViewAll = () => {
    if (onExploreAll) {
      onExploreAll();
    } else {
      const topCat = document.querySelector('.section-top-categories');
      if (topCat) {
        topCat.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  if (products.length === 0) {
    return null;
  }

  return (
    <section 
      className="section-new-arrivals py-8 sm:py-12 bg-gradient-to-b from-stone-50/60 via-white to-stone-50/40 border-b border-slate-200/80 relative overflow-hidden"
      aria-labelledby="new-arrivals-heading"
    >
      <div className="w-full max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider mb-2 ${
              isDiwali ? 'bg-[#FF8A00]/15 text-[#7A0C1E] border border-[#D4AF37]/50' : 'bg-[#A44101]/10 text-[#A44101]'
            }`}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isDiwali ? 'Diwali Festive Launch' : 'Just Launched'}</span>
            </div>
            
            <div className="flex items-center gap-3">
              {isDiwali && <DiyaGlow size="sm" />}
              <h2 
                id="new-arrivals-heading"
                className={`text-2xl sm:text-3xl font-medium tracking-tight ${
                  isDiwali ? 'text-[#7A0C1E] font-serif font-bold' : 'text-navy font-roboto'
                }`}
              >
                {isDiwali ? 'Diwali Special Arrivals' : 'New Arrivals'}
              </h2>
              <span className={`text-xs font-bold text-white px-2.5 py-0.5 rounded-full shadow-2xs ${
                isDiwali ? 'bg-gradient-to-r from-[#FF8A00] to-[#7A0C1E]' : 'bg-[#A44101]'
              }`}>
                {products.length} Fresh Picks
              </span>
            </div>
            
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl capitalize">
              {isDiwali 
                ? 'Handpicked celebratory additions, pooja essentials & seasonal hampers at introductory festive rates.' 
                : 'Discover our latest direct-import catalog additions at introductory factory rates.'}
            </p>
          </div>

          {/* Controls: Nav arrows + View All */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleViewAll}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-navy hover:text-[#A44101] transition-colors cursor-pointer mr-2 group"
            >
              <span>Explore all</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform text-[#A44101]" />
            </button>

            <button
              type="button"
              onClick={() => handleScroll('left')}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center transition-all shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
              aria-label="Previous product"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => handleScroll('right')}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center transition-all shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
              aria-label="Next product"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Products Grid / Horizontal Scroll */}
        <div 
          ref={scrollContainerRef}
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 lg:gap-5 overflow-x-auto pb-2 scrollbar-none snap-x snap-mandatory"
        >
          {products.slice(0, 5).map((product, idx) => {
            const isAdded = addedItemIds[product.id];
            const isWishlisted = wishlistIds[product.id];
            const isOutOfStock = product.inStock === false || (typeof (product as any).stock === 'number' && (product as any).stock <= 0);
            const savings = product.originalPrice - product.currentPrice;
            const matchedCartItem = cartItems.find(
              (ci) =>
                ci.id === product.id ||
                ci.productId === product.id ||
                (product.slug && ci.slug === product.slug)
            );
            const cartQty = matchedCartItem?.qty ?? 0;
            const isInCart = cartQty > 0;

            return (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.3, delay: idx * 0.05 }}
                onClick={() => onProductClick && onProductClick(product)}
                className={`group rounded-2xl transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer snap-start min-w-[140px] sm:min-w-0 ${
                  isInCart
                    ? 'bg-orange-50/20 border-2 border-[#A44101] ring-2 ring-[#A44101]/15 shadow-md'
                    : 'bg-white border border-slate-200/90 hover:border-[#A44101]/40 shadow-2xs hover:shadow-md'
                }`}
              >
                {/* Top Image Container */}
                <div className="relative aspect-square w-full bg-slate-50 overflow-hidden">
                  {isOutOfStock && (
                    <div className="absolute inset-0 z-20 bg-slate-950/45 backdrop-blur-[0.5px] flex items-center justify-center pointer-events-none">
                      <span className="px-3 py-1 rounded-full bg-navy text-white text-[11px] sm:text-xs font-black uppercase tracking-wider shadow-md border border-white/20">
                        Out of Stock
                      </span>
                    </div>
                  )}
                  <img
                    src={product.image}
                    alt={product.title}
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                    }}
                    className="w-full h-full object-cover object-center group-hover:scale-106 transition-transform duration-500"
                  />

                  {/* Badges: NEW / DIWALI & Discount */}
                  <div className="absolute top-2 left-2 flex flex-col gap-1 items-start">
                    <span className={`inline-flex items-center gap-1 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded-md shadow-xs tracking-wider ${
                      isDiwali
                        ? 'bg-gradient-to-r from-[#FF8A00] to-[#7A0C1E] border border-[#D4AF37]/60'
                        : 'bg-gradient-to-r from-[#A44101] to-[#8C3701]'
                    }`}>
                      <Zap className="w-2.5 h-2.5 fill-amber-300 text-amber-300" />
                      {isDiwali ? 'DIWALI SPECIAL' : 'NEW'}
                    </span>
                    {product.discountPercentage > 0 && product.originalPrice > product.currentPrice && (
                      <span className="bg-[#A44101] text-white text-[10px] font-bold px-1.5 py-0.5 rounded shadow-2xs">
                        {product.discountPercentage}% OFF
                      </span>
                    )}
                  </div>

                  {/* Wishlist Button */}
                  <button
                    type="button"
                    onClick={(e) => handleToggleWishlist(product.id, e)}
                    className="absolute top-2 right-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/90 backdrop-blur-xs hover:bg-white text-slate-600 hover:text-rose-500 flex items-center justify-center transition-all shadow-2xs cursor-pointer active:scale-90"
                    aria-label="Add to wishlist"
                  >
                    <Heart 
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-colors ${
                        isWishlisted ? 'fill-rose-500 text-rose-500' : ''
                      }`} 
                    />
                  </button>
                </div>

                {/* Content Body */}
                <div className="p-3 sm:p-3.5 flex flex-col flex-1 justify-between gap-2.5">
                  <div>
                    {/* Category & Rating */}
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-400 font-bold uppercase tracking-wider text-[9px] sm:text-[10px] truncate max-w-[85px] sm:max-w-[100px]">
                        {product.category}
                      </span>
                      {product.reviews && product.reviews > 0 ? (
                        <div className="flex items-center gap-1 text-amber-500 font-bold text-[10px] shrink-0">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                          <span className="text-navy">{product.rating}</span>
                          <span className="text-slate-400 font-normal">({product.reviews})</span>
                        </div>
                      ) : null}
                    </div>

                    {/* Product Title */}
                    <h3 
                      className="text-xs sm:text-sm font-semibold text-navy group-hover:text-[#A44101] transition-colors line-clamp-2 leading-snug"
                      title={product.title}
                    >
                      {product.title}
                    </h3>
                  </div>

                  {/* Price & Action Area */}
                  <div className="pt-1.5 border-t border-slate-100 space-y-2">
                    <div className="flex items-baseline justify-between gap-1 flex-wrap">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-base sm:text-lg font-black text-navy font-roboto">
                          ₹{product.currentPrice}
                        </span>
                        {product.originalPrice > product.currentPrice && (
                          <span className="text-xs text-slate-400 line-through">
                            ₹{product.originalPrice}
                          </span>
                        )}
                      </div>
                      {savings > 0 && product.originalPrice > product.currentPrice && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/60">
                          Save ₹{savings}
                        </span>
                      )}
                    </div>

                    {/* Add to Cart / Out of Stock Button */}
                    {isOutOfStock ? (
                      <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled
                          className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed flex items-center justify-center gap-1.5 select-none"
                        >
                          <span>Out of Stock</span>
                        </button>
                      </div>
                    ) : isInCart && matchedCartItem ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full flex items-center justify-between rounded-xl border border-navy bg-navy text-white overflow-hidden shadow-xs"
                        aria-label={`Quantity in cart for ${product.title}`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (cartQty <= 1) {
                              removeFromCart(matchedCartItem.id);
                            } else {
                              updateQty(matchedCartItem.id, -1);
                            }
                          }}
                          className="px-4 py-2 hover:bg-white/15 active:bg-white/25 transition-colors cursor-pointer flex items-center justify-center"
                          aria-label={`Decrease quantity of ${product.title}`}
                        >
                          <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                        <span className="text-xs font-black select-none">
                          {cartQty}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateQty(matchedCartItem.id, 1);
                          }}
                          className="px-4 py-2 hover:bg-white/15 active:bg-white/25 transition-colors cursor-pointer flex items-center justify-center"
                          aria-label={`Increase quantity of ${product.title}`}
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleAddToCart(product, e)}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all duration-200 shadow-2xs cursor-pointer active:scale-97 ${
                          isAdded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#A44101] hover:bg-[#8C3701] text-white hover:shadow-xs'
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            <span>Added!</span>
                          </>
                        ) : (
                          <>
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>Add to Cart</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

      </div>
    </section>
  );
};
