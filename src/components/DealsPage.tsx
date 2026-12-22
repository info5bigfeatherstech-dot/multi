import React, { useState, useEffect, useMemo } from 'react';
import { 
  Flame, 
  Sparkles, 
  Search, 
  ArrowUpDown, 
  Heart, 
  CheckCircle2, 
  Clock, 
  ChevronRight,
  RotateCcw,
  SlidersHorizontal
} from 'lucide-react';
import { ProductItem } from '../data/storeData';
import { apiClient } from '../api';
import { useCart } from '../context/CartContext';
import { getWishlistIds, toggleWishlistItem } from '../utils/wishlistStorage';
import { getPublishedProductRating, isProductActive } from '../utils/productUtils';
import { productNeedsOptionChoice, storefrontCardVariantFields } from '../utils/storefrontVariants';
import { toast } from 'react-hot-toast';

interface DealsPageProps {
  dealType: string; // 'today-deals' | 'on-sale' | 'today-arrival' | tag slug
  onSelectProduct: (product: ProductItem) => void;
  onBackToHome?: () => void;
  onGoToCheckout?: () => void;
}

type SortOption = 'discount' | 'price-low' | 'price-high' | 'rating' | 'popular';
type PriceFilter = 'all' | 'under-99' | '100-249' | '250-499' | '500-above';

export const DealsPage: React.FC<DealsPageProps> = ({
  dealType,
  onSelectProduct,
  onBackToHome,
}) => {
  const { addToCart } = useCart();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPriceFilter, setSelectedPriceFilter] = useState<PriceFilter>('all');
  const [selectedSort, setSelectedSort] = useState<SortOption>('discount');
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(() => new Set(getWishlistIds()));
  const [addedItemIds, setAddedItemIds] = useState<Set<string>>(new Set());
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState<boolean>(false);

  useEffect(() => {
    const handleSyncWishlist = () => {
      setWishlistIds(new Set(getWishlistIds()));
    };
    window.addEventListener('abb_wishlist_change', handleSyncWishlist);
    return () => window.removeEventListener('abb_wishlist_change', handleSyncWishlist);
  }, []);

  // Countdown timer for deals urgency (counts down to midnight)
  const [timeLeft, setTimeLeft] = useState<{ hours: number; minutes: number; seconds: number }>({
    hours: 7,
    minutes: 42,
    seconds: 15,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const endOfDay = new Date();
      endOfDay.setHours(23, 59, 59, 999);
      const diff = Math.max(0, endOfDay.getTime() - now.getTime());
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeLeft({ hours, minutes, seconds });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Compute page title and details according to dealType
  const pageMeta = useMemo(() => {
    const type = (dealType || '').toLowerCase();
    if (type.includes('sale')) {
      return {
        title: 'On Sale - Mega Clearance Deals',
        badge: 'SALE • UP TO 80% OFF',
        icon: Flame,
        badgeBg: 'bg-[#A44101]',
        description: 'Exclusive factory direct markdowns, end of season wholesale pricing, and limited-stock clearance items.',
      };
    }
    if (type.includes('today') || type.includes('arrival')) {
      return {
        title: "Today's Flash Deals & New Arrivals",
        badge: "TODAY'S SPECIAL • 24H DISPATCH",
        icon: Flame,
        badgeBg: 'bg-[#A44101]',
        description: 'Verified top deals refreshed daily. High demand items ready for immediate 24-hour factory dispatch.',
      };
    }
    // Custom Tag/Campaign
    const readable = type.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      title: `${readable} Special Collection`,
      badge: 'LIMITED FESTIVE DEAL',
      icon: Sparkles,
      badgeBg: 'bg-[#A44101]',
      description: `Curated deals and wholesale discounts for ${readable}. Hand-selected top sellers at best direct prices.`,
    };
  }, [dealType]);

  // Load products from API and local database
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    const loadDeals = async () => {
      try {
        const type = (dealType || '').toLowerCase().trim();
        const tagParam = type.includes('sale')
          ? 'on_sale'
          : (type.includes('today') || type.includes('arrival'))
          ? 'today-arrival'
          : type;

        let apiProducts: ProductItem[] = [];
        try {
          const res = await apiClient.get('/products/all', {
            params: { tags: tagParam, page: 1, limit: 100 },
          });
          const raw = res.data?.products || res.data?.data || (Array.isArray(res.data) ? res.data : []);
          if (Array.isArray(raw) && raw.length > 0) {
            apiProducts = raw
              .filter((p: any) => isProductActive(p))
              .map((p: any) => {
                const img =
                  p.variants?.[0]?.images?.[0]?.url ||
                  (typeof p.variants?.[0]?.images?.[0] === 'string' ? p.variants?.[0]?.images?.[0] : null) ||
                  p.cardImage?.url ||
                  (Array.isArray(p.images) && p.images[0]?.url) ||
                  (typeof p.thumbnail === 'string' && p.thumbnail.startsWith('http') ? p.thumbnail : null);

                if (!img) return null;

                const currentPrice = Number(
                  p.minPrice ||
                  p.variants?.[0]?.finalPrice ||
                  p.variants?.[0]?.price?.current ||
                  p.variants?.[0]?.price?.sale ||
                  p.price ||
                  99
                );
                const originalPrice = Number(
                  p.variants?.[0]?.price?.base ||
                  p.originalPrice ||
                  Math.round(currentPrice * 1.6)
                );
                const discountPercentage = Number(
                  p.maxDiscountPercentage ||
                  p.variants?.[0]?.discountPercentage ||
                  Math.max(10, Math.round(((originalPrice - currentPrice) / (originalPrice || 1)) * 100))
                );

                const catName = p.category
                  ? typeof p.category === 'string'
                    ? p.category
                    : p.category.name || p.category.slug || ''
                  : 'General';

                const totalStock = Array.isArray(p.variants) && p.variants.length > 0
                  ? p.variants.reduce((sum: number, v: any) => {
                      const q = v.inventory?.quantity ?? v.stock ?? v.availability?.ecomm?.quantity;
                      return typeof q === 'number' ? sum + q : (v.inStock === false ? sum : sum + (typeof p.stock === 'number' ? p.stock : 1));
                    }, 0)
                  : (typeof p.stock === 'number' ? p.stock : undefined);
                const isOutOfStockItem = p.inStock === false || (typeof totalStock === 'number' && totalStock <= 0) || p.availability?.ecomm?.inStock === false || p.status === 'out_of_stock' || p.status === 'OutOfStock';

                return {
                  id: p._id || p.id,
                  slug: p.slug,
                  title: p.title || p.name || 'Product',
                  category: catName || 'General',
                  currentPrice,
                  originalPrice,
                  discountPercentage,
                  image: img,
                  rating: getPublishedProductRating(p).rating,
                  reviews: getPublishedProductRating(p).reviews,
                  inStock: !isOutOfStockItem,
                  stock: typeof p.stock === 'number' ? p.stock : totalStock,
                  isTopDeal: discountPercentage >= 40,
                  tag: p.appliedTags?.[0] || (discountPercentage >= 50 ? 'MEGA DEAL' : undefined),
                  ...storefrontCardVariantFields(p),
                };
              })
              .filter(Boolean) as ProductItem[];
          }
        } catch (err) {
          console.warn('Could not fetch tagged products from API for deals page:', err);
        }

        if (isMounted) {
          setProducts(apiProducts);
          setIsLoading(false);
        }
      } catch (e) {
        console.warn('Deals loading error:', e);
        if (isMounted) {
          setProducts([]);
          setIsLoading(false);
        }
      }
    };

    loadDeals();

    return () => {
      isMounted = false;
    };
  }, [dealType]);

  // Wishlist handler
  const handleToggleWishlist = async (prod: ProductItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const slug = prod.slug || prod.title?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || prod.id;
    const isNowWishlisted = toggleWishlistItem(prod.id, slug);
    const next = new Set(wishlistIds);
    if (isNowWishlisted) {
      next.add(prod.id);
      toast.success(`"${prod.title.slice(0, 28)}..." added to wishlist!`, {
        icon: '❤️',
        duration: 2500,
      });
    } else {
      next.delete(prod.id);
      toast('Removed from wishlist', { icon: '🤍' });
    }
    setWishlistIds(next);
  };

  // Add to cart handler
  const handleAddToCart = (prod: ProductItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (productNeedsOptionChoice(prod)) {
      onSelectProduct(prod);
      return;
    }
    addToCart(prod, 1);
    setAddedItemIds((prev) => new Set(prev).add(prod.id));
    setTimeout(() => {
      setAddedItemIds((prev) => {
        const next = new Set(prev);
        next.delete(prod.id);
        return next;
      });
    }, 2000);
  };

  // Extract unique categories available in these deals
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  // Filter and sort products
  const displayedProducts = useMemo(() => {
    let result = [...products];

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (p) => p.title.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
      );
    }

    // Category filter
    if (selectedCategory !== 'all') {
      result = result.filter((p) => p.category === selectedCategory);
    }

    // Price range filter
    if (selectedPriceFilter === 'under-99') {
      result = result.filter((p) => p.currentPrice < 99);
    } else if (selectedPriceFilter === '100-249') {
      result = result.filter((p) => p.currentPrice >= 99 && p.currentPrice <= 249);
    } else if (selectedPriceFilter === '250-499') {
      result = result.filter((p) => p.currentPrice >= 250 && p.currentPrice <= 499);
    } else if (selectedPriceFilter === '500-above') {
      result = result.filter((p) => p.currentPrice >= 500);
    }

    // Sort order
    if (selectedSort === 'discount') {
      result.sort((a, b) => b.discountPercentage - a.discountPercentage);
    } else if (selectedSort === 'price-low') {
      result.sort((a, b) => a.currentPrice - b.currentPrice);
    } else if (selectedSort === 'price-high') {
      result.sort((a, b) => b.currentPrice - a.currentPrice);
    } else if (selectedSort === 'rating') {
      result.sort((a, b) => b.rating - a.rating);
    } else if (selectedSort === 'popular') {
      result.sort((a, b) => b.reviews - a.reviews);
    }

    return result;
  }, [products, searchQuery, selectedCategory, selectedPriceFilter, selectedSort]);

  const IconComponent = pageMeta.icon;

  return (
    <div className="bg-[#F8FAFC] min-h-screen py-5 sm:py-8 font-sans animate-fadeIn">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={onBackToHome}
            className="hover:text-[#A44101] font-semibold transition-colors cursor-pointer"
          >
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
          <span className="font-bold text-navy truncate">{pageMeta.title}</span>
        </div>

        {/* Hero Deal Banner */}
        <div className="relative rounded-2xl bg-gradient-to-r from-[#A44101] via-[#8C3701] to-navy p-6 sm:p-8 text-white overflow-hidden shadow-sm">
          {/* Subtle Background Glow Circles */}
          <div className="absolute -right-12 -top-12 w-64 h-64 bg-amber-400/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute right-1/3 -bottom-12 w-48 h-48 bg-orange-500/10 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs border border-white/20 text-xs font-black tracking-wide uppercase">
                <IconComponent className="w-4 h-4 text-amber-300 fill-amber-300" />
                <span>{pageMeta.badge}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight leading-tight">
                {pageMeta.title}
              </h1>
              <p className="text-xs sm:text-sm text-amber-100/90 leading-relaxed">
                {pageMeta.description}
              </p>
            </div>

            {/* Urgency Countdown Card */}
            <div className="shrink-0 bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20 text-center min-w-[240px]">
              <div className="flex items-center justify-center gap-1.5 text-amber-200 text-xs font-bold uppercase tracking-wider mb-2">
                <Clock className="w-3.5 h-3.5" />
                <span>Today's Deal Ends In</span>
              </div>
              <div className="flex items-center justify-center gap-2 text-white">
                <div className="bg-black/30 rounded-lg px-2.5 py-1.5">
                  <span className="text-lg font-black font-mono">
                    {String(timeLeft.hours).padStart(2, '0')}
                  </span>
                  <span className="block text-[9px] uppercase tracking-wider text-slate-300">Hours</span>
                </div>
                <span className="text-lg font-black text-amber-300">:</span>
                <div className="bg-black/30 rounded-lg px-2.5 py-1.5">
                  <span className="text-lg font-black font-mono">
                    {String(timeLeft.minutes).padStart(2, '0')}
                  </span>
                  <span className="block text-[9px] uppercase tracking-wider text-slate-300">Mins</span>
                </div>
                <span className="text-lg font-black text-amber-300">:</span>
                <div className="bg-black/30 rounded-lg px-2.5 py-1.5">
                  <span className="text-lg font-black font-mono">
                    {String(timeLeft.seconds).padStart(2, '0')}
                  </span>
                  <span className="block text-[9px] uppercase tracking-wider text-slate-300">Secs</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Main 2-Column Layout: Left Filter Sidebar + Right Product Grid */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* LEFT SIDEBAR: Price & Department Filters (Desktop) */}
          <aside className="hidden lg:block w-[260px] shrink-0 lg:sticky lg:top-24 space-y-4">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-navy">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#A44101]" />
                <span>Refine Deals</span>
              </div>
              {(selectedCategory !== 'all' || selectedPriceFilter !== 'all' || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSelectedPriceFilter('all');
                    setSearchQuery('');
                  }}
                  className="text-xs font-bold text-[#A44101] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {/* Price Range Filter Card */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-navy">Price Range</h3>
              <div className="space-y-1.5">
                {[
                  { id: 'all', label: 'All Prices' },
                  { id: 'under-99', label: 'Under ₹99' },
                  { id: '100-249', label: '₹99 - ₹249' },
                  { id: '250-499', label: '₹250 - ₹499' },
                  { id: '500-above', label: '₹500+' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPriceFilter(p.id as PriceFilter)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-between ${
                      selectedPriceFilter === p.id
                        ? 'bg-[#A44101] text-white shadow-2xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Departments Filter Card */}
            {availableCategories.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-navy">Departments</h3>
                <div className="space-y-1 max-h-[340px] overflow-y-auto pr-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-between ${
                      selectedCategory === 'all'
                        ? 'bg-navy text-white'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <span>All Departments</span>
                    <span className={`text-[11px] ${selectedCategory === 'all' ? 'text-slate-200' : 'text-slate-400'}`}>
                      {products.length}
                    </span>
                  </button>
                  {availableCategories.map((cat) => {
                    const count = products.filter((p) => p.category === cat).length;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          selectedCategory === cat
                            ? 'bg-navy text-white'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <span className="truncate">{cat}</span>
                        <span className={`text-[11px] shrink-0 ${selectedCategory === cat ? 'text-slate-200' : 'text-slate-400'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>

          {/* RIGHT CONTENT: Search + Sort + Grid */}
          <div className="flex-1 min-w-0 w-full space-y-4">
            {/* Search & Sort Row + Inline Mobile Filters */}
            <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* Search Input */}
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search deals by product name or keyword..."
                    className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-[#A44101] bg-slate-50/50"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy text-xs font-bold"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Sort Selection + Mobile Filter Toggle */}
                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsMobileFilterOpen((v) => !v)}
                    className={`lg:hidden flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      isMobileFilterOpen
                        ? 'border-[#A44101] bg-[#A44101]/10 text-[#A44101]'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-navy'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#A44101]" />
                    <span>Filters</span>
                    {(selectedCategory !== 'all' || selectedPriceFilter !== 'all') && (
                      <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#A44101] text-white text-[10px] font-black leading-none">
                        {(selectedCategory !== 'all' ? 1 : 0) + (selectedPriceFilter !== 'all' ? 1 : 0)}
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 font-semibold hidden sm:flex items-center gap-1">
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                      <span>Sort by:</span>
                    </span>
                    <select
                      value={selectedSort}
                      onChange={(e) => setSelectedSort(e.target.value as SortOption)}
                      className="text-xs font-bold text-navy bg-white border border-slate-200 rounded-lg px-3 py-2 cursor-pointer focus:outline-none focus:border-[#A44101]"
                    >
                      <option value="discount">Highest Discount %</option>
                      <option value="price-low">Price: Low to High</option>
                      <option value="price-high">Price: High to Low</option>
                      <option value="rating">Top Customer Rated</option>
                      <option value="popular">Most Popular</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Inline Collapsible Mobile Filters (no drawer) */}
              {isMobileFilterOpen && (
                <div className="lg:hidden pt-3 border-t border-slate-100 space-y-3">
                  {/* Price Range */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-navy">
                        Price Range
                      </span>
                      {(selectedCategory !== 'all' || selectedPriceFilter !== 'all' || searchQuery) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCategory('all');
                            setSelectedPriceFilter('all');
                            setSearchQuery('');
                          }}
                          className="text-[11px] font-bold text-[#A44101] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: 'All Prices' },
                        { id: 'under-99', label: 'Under ₹99' },
                        { id: '100-249', label: '₹99 - ₹249' },
                        { id: '250-499', label: '₹250 - ₹499' },
                        { id: '500-above', label: '₹500+' },
                      ].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPriceFilter(p.id as PriceFilter)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            selectedPriceFilter === p.id
                              ? 'bg-[#A44101] text-white shadow-2xs'
                              : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Departments */}
                  {availableCategories.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      <span className="text-[11px] font-black uppercase tracking-wider text-navy block">
                        Departments
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCategory('all')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            selectedCategory === 'all'
                              ? 'bg-navy text-white'
                              : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                          }`}
                        >
                          All ({products.length})
                        </button>
                        {availableCategories.map((cat) => {
                          const count = products.filter((p) => p.category === cat).length;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setSelectedCategory(cat)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                selectedCategory === cat
                                  ? 'bg-navy text-white'
                                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                              }`}
                            >
                              {cat} ({count})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Results Header */}
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold px-1">
              <span>
                Showing <strong className="text-navy">{displayedProducts.length}</strong> verified deal products
              </span>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1 text-emerald-700 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Direct Factory Wholesale Pricing</span>
                </span>
              </div>
            </div>

            {/* Products Grid */}
            {isLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs animate-pulse space-y-3">
                <div className="aspect-square rounded-xl bg-slate-100" />
                <div className="h-4 bg-slate-100 rounded w-3/4" />
                <div className="h-4 bg-slate-100 rounded w-1/2" />
                <div className="h-9 bg-slate-100 rounded-xl" />
              </div>
            ))}
          </div>
        ) : displayedProducts.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
            {displayedProducts.map((prod) => {
              const isWish = wishlistIds.has(prod.id);
              const isAdded = addedItemIds.has(prod.id);
              const isOutOfStock = prod.inStock === false || (typeof (prod as any).stock === 'number' && (prod as any).stock <= 0);

              return (
                <div
                  key={prod.id}
                  onClick={() => onSelectProduct(prod)}
                  className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-3.5 shadow-2xs hover:border-[#A44101] hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                >
                  {/* Top Image Box */}
                  <div>
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-slate-50 flex items-center justify-center mb-3">
                      {isOutOfStock && (
                        <div className="absolute inset-0 z-20 bg-slate-950/45 backdrop-blur-[0.5px] flex items-center justify-center pointer-events-none">
                          <span className="px-2.5 py-1 rounded-full bg-navy text-white text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-md border border-white/20">
                            Out of Stock
                          </span>
                        </div>
                      )}
                      {/* Discount Badge */}
                      <span className="absolute top-2 left-2 z-10 bg-[#A44101] text-white text-[10px] sm:text-xs font-black px-2 py-0.5 rounded-md shadow-xs">
                        {prod.discountPercentage}% OFF
                      </span>

                      {/* Wishlist Button */}
                      <button
                        type="button"
                        onClick={(e) => handleToggleWishlist(prod, e)}
                        className={`absolute top-2 right-2 z-10 w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                          isWish
                            ? 'bg-rose-50 border-rose-300 text-rose-500 shadow-xs'
                            : 'bg-white/90 border-slate-200 text-slate-400 hover:text-rose-500 hover:bg-white'
                        }`}
                        aria-label="Wishlist"
                      >
                        <Heart className={`w-4 h-4 ${isWish ? 'fill-rose-500' : ''}`} />
                      </button>

                      <img
                        src={prod.image}
                        alt={prod.title}
                        className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    </div>

                    {/* Category Label */}
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block truncate">
                      {prod.category}
                    </span>

                    {/* Product Title */}
                    <h3 className="text-xs sm:text-sm font-bold text-navy line-clamp-2 leading-snug group-hover:text-[#A44101] transition-colors mt-0.5">
                      {prod.title}
                    </h3>

                    {/* Pricing */}
                    <div className="flex items-baseline gap-2 mt-2">
                      <span className="text-base sm:text-lg font-black text-navy">
                        ₹{prod.currentPrice}
                      </span>
                      <span className="text-xs text-slate-400 line-through">
                        ₹{prod.originalPrice}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-auto">
                        Save ₹{prod.originalPrice - prod.currentPrice}
                      </span>
                    </div>
                  </div>

                  {/* Add to Cart Button */}
                  <div className="pt-3 mt-2 border-t border-slate-100">
                    {isOutOfStock ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled
                          className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed flex items-center justify-center gap-1.5 select-none"
                        >
                          <span>Out of Stock</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleAddToCart(prod, e)}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-98 ${
                          isAdded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#A44101] hover:bg-[#8C3701] text-white'
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Added to Cart!</span>
                          </>
                        ) : (
                          <>
                            <span>{productNeedsOptionChoice(prod) ? 'Choose options' : 'Add to Cart'}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 space-y-4">
            <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-xl font-bold">
              🔍
            </div>
            <h3 className="text-base font-bold text-navy">No Deals Found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              We couldn't find any deals matching your selected filters. Try searching for other terms or reset your filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setSelectedPriceFilter('all');
                setSearchQuery('');
              }}
              className="px-4 py-2 bg-[#A44101] text-white text-xs font-bold rounded-xl cursor-pointer hover:bg-[#8C3701] transition-colors"
            >
              Show All Available Deals
            </button>
          </div>
        )}
          </div>
        </div>

        {/* Wholesale Inquiry Strip */}
        <div className="rounded-2xl p-5 bg-amber-50/90 border border-amber-200/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="space-y-1 text-center sm:text-left">
            <span className="font-extrabold text-sm text-[#A44101] flex items-center justify-center sm:justify-start gap-1.5">
              <span>Ordering in Bulk for Business or Reselling?</span>
            </span>
            <p className="text-slate-600">
              Get special tier discounts on orders above ₹3,000 with GST invoice and pan-India subsidized freight.
            </p>
          </div>
          <a
            href="/bulk-orders"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState(null, '', '/bulk-orders');
              window.dispatchEvent(new PopStateEvent('popstate'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="px-5 py-2.5 bg-[#A44101] hover:bg-[#8C3701] text-white font-bold rounded-xl shrink-0 cursor-pointer transition-colors shadow-2xs"
          >
            Send Bulk Inquiry →
          </a>
        </div>

      </div>
    </div>
  );
};
