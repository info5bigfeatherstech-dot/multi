import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { 
  ArrowRight, 
  Star, 
  ShoppingCart, 
  Check, 
  Zap, 
  Minus,
  Plus,
  Smartphone, 
  Gift, 
  Sparkles, 
  ChefHat, 
  BookOpen, 
  Plane, 
  Dumbbell, 
  Package,
  Baby,
  Droplets,
  Shirt,
  Wrench,
  Car,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { ProductItem } from '../data/storeData';
import { useCart } from '../context/CartContext';
import { storefrontProductsApi } from '../api';
import { isProductActive, getDeterministicRating } from '../utils/productUtils';
import { sortCategoriesByCanonicalSequence } from '../utils/categorySequence';

export interface CategorySectionDefinition {
  id: string;
  name: string;
  headline?: string;
  tagline?: string;
  defaultImage: string;
  slugs: string[];
  keywords: string[];
}

export const CANONICAL_13_CATEGORIES: CategorySectionDefinition[] = [
  {
    id: 'home-and-kitchen',
    name: 'Home & Kitchen',
    defaultImage: '',
    slugs: ['home-and-kitchen', 'home-kitchen'],
    keywords: [],
  },
  {
    id: 'smart-life-gadgets',
    name: 'Smart Life Gadgets',
    defaultImage: '',
    slugs: ['smart-life-gadgets', 'smartlife-gadgets'],
    keywords: [],
  },
  {
    id: 'baby-items',
    name: 'Baby Items',
    defaultImage: '',
    slugs: ['baby-items', 'kids-items', 'kids-item'],
    keywords: [],
  },
  {
    id: 'stationary',
    name: 'Stationary',
    defaultImage: '',
    slugs: ['stationary', 'stationery'],
    keywords: [],
  },
  {
    id: 'cleaning-and-housekeeping-supplies',
    name: 'Cleaning & Housekeeping Supplies',
    defaultImage: '',
    slugs: ['cleaning-and-housekeeping-supplies', 'cleaning-housekeeping-supplies'],
    keywords: [],
  },
  {
    id: 'sports-and-fitness',
    name: 'Sports & Fitness',
    defaultImage: '',
    slugs: ['sports-and-fitness', 'sports-fitness'],
    keywords: [],
  },
  {
    id: 'tours-and-travels',
    name: 'Tours & Travels',
    defaultImage: '',
    slugs: ['tours-and-travels', 'tours-travels'],
    keywords: [],
  },
  {
    id: 'fashion-world',
    name: 'Fashion World',
    defaultImage: '',
    slugs: ['fashion-world'],
    keywords: [],
  },
  {
    id: 'gifts',
    name: 'Gifts',
    defaultImage: '',
    slugs: ['gifts', 'gift'],
    keywords: [],
  },
  {
    id: 'beauty-and-personal-care',
    name: 'Beauty & Personal Care',
    defaultImage: '',
    slugs: ['beauty-and-personal-care', 'beauty-personal-care'],
    keywords: [],
  },
  {
    id: 'home-improvement',
    name: 'Home Improvement',
    defaultImage: '',
    slugs: ['home-improvement'],
    keywords: [],
  },
  {
    id: 'car-accessories',
    name: 'Car Accessories',
    defaultImage: '',
    slugs: ['car-accessories'],
    keywords: [],
  },
  {
    id: 'mix-items',
    name: 'Mix Items',
    defaultImage: '',
    slugs: ['mix-items'],
    keywords: [],
  },
];

interface CategoryShowcaseSectionsProps {
  onProductClick?: (product: ProductItem) => void;
  onCategoryClick?: (categoryId: string, subcategory?: string) => void;
  insertElement?: React.ReactNode;
  insertAfterIndex?: number;
  isDiwali?: boolean;
}

export const CategoryShowcaseSections: React.FC<CategoryShowcaseSectionsProps> = ({ 
  onProductClick,
  onCategoryClick,
  isDiwali = false,
}) => {
  const { addToCart } = useCart();
  const [addedItemIds, setAddedItemIds] = useState<{ [key: string]: boolean }>({});
  const shouldReduceMotion = useReducedMotion();
  const [categoryProductsMap, setCategoryProductsMap] = useState<Record<string, { products: ProductItem[]; total: number }>>(() => {
    try {
      const cached = sessionStorage.getItem('mm_home_cat_products');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  });
  const [categoryInfoMap, setCategoryInfoMap] = useState<Record<string, { slug?: string; image?: string; description?: string; order?: number }>>(() => {
    try {
      const cached = sessionStorage.getItem('mm_home_cat_info');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  });

  const handleAddToCart = (product: ProductItem) => {
    addToCart(product);
    setAddedItemIds((prev) => ({ ...prev, [product.id]: true }));
    setTimeout(() => {
      setAddedItemIds((prev) => ({ ...prev, [product.id]: false }));
    }, 2000);
  };

  // Fetch real backend categories & per-category products via /products/category/:slug
  useEffect(() => {
    let isMounted = true;

    const mapBackendProduct = (p: any): ProductItem | null => {
      if (!isProductActive(p)) return null;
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

      const catName = p.category ? (typeof p.category === 'string' ? p.category : p.category.name || p.category.slug || '') : '';
      const rInfo = getDeterministicRating(p._id || p.id || p.title || p.name || '');
      const rawRating = typeof p.rating?.value === 'number' && p.rating.value > 0
        ? p.rating.value
        : (typeof p.rating === 'number' && p.rating > 0
            ? p.rating
            : (p.reviewSummary?.average && p.reviewSummary.average > 0 ? p.reviewSummary.average : rInfo.rating));
      const ratingVal = Number(rawRating.toFixed(1));
      const reviewsCount = Number(
        (typeof p.rating?.count === 'number' && p.rating.count > 0 ? p.rating.count : undefined) ??
        (typeof p.reviews === 'number' && p.reviews > 0 ? p.reviews : undefined) ??
        (typeof p.reviewSummary?.count === 'number' && p.reviewSummary.count > 0 ? p.reviewSummary.count : undefined) ??
        rInfo.reviews
      );

      return {
        id: p._id || p.id,
        slug: p.slug,
        title: p.title || p.name || 'Product',
        category: catName || 'General',
        currentPrice,
        originalPrice,
        discountPercentage,
        image: img,
        rating: ratingVal,
        reviews: reviewsCount,
        inStock: (() => {
          const totalStock = Array.isArray(p.variants) && p.variants.length > 0
            ? p.variants.reduce((sum: number, v: any) => {
                const q = v.inventory?.quantity ?? v.stock ?? v.availability?.ecomm?.quantity;
                return typeof q === 'number' ? sum + q : (v.inStock === false ? sum : sum + (typeof p.stock === 'number' ? p.stock : 1));
              }, 0)
            : (typeof p.stock === 'number' ? p.stock : undefined);
          const out = p.inStock === false || (typeof totalStock === 'number' && totalStock <= 0) || p.availability?.ecomm?.inStock === false || p.status === 'out_of_stock' || p.status === 'OutOfStock';
          return !out;
        })(),
        stock: typeof p.stock === 'number' ? p.stock : (Array.isArray(p.variants) && p.variants.length > 0 ? p.variants.reduce((s: number, v: any) => s + Number(v.inventory?.quantity ?? v.stock ?? 0), 0) : undefined),
        tag: p.appliedTags?.[0] || p.tag,
        isTopDeal: discountPercentage >= 50,
      };
    };

    const loadShowcase = async () => {
      const infoMap: Record<string, { slug?: string; image?: string; description?: string; order?: number }> = {};

      // Start categories metadata fetch in parallel (don't block product sections on it)
      const categoriesPromise = storefrontProductsApi.getCategories()
        .then((list) => {
          if (!isMounted || !Array.isArray(list)) return;
          const extractApiImage = (c: any): string | undefined => {
            if (!c) return undefined;
            const direct =
              (typeof c.cardImage === 'string' && c.cardImage.trim() ? c.cardImage.trim() : c.cardImage?.url?.trim()) ||
              (typeof c.bannerImage === 'string' && c.bannerImage.trim() ? c.bannerImage.trim() : c.bannerImage?.url?.trim()) ||
              (typeof c.image === 'string' && c.image.trim() ? c.image.trim() : c.image?.url?.trim()) ||
              (typeof c.bannerImageUrl === 'string' && c.bannerImageUrl.trim() ? c.bannerImageUrl.trim() : undefined) ||
              (typeof c.imageUrl === 'string' && c.imageUrl.trim() ? c.imageUrl.trim() : undefined);

            if (direct) return direct;

            if (Array.isArray(c.children) && c.children.length > 0) {
              for (const child of c.children) {
                const childImg = extractApiImage(child);
                if (childImg) return childImg;
              }
            }
            return undefined;
          };

          const indexCategory = (c: any, inheritedImg?: string) => {
            const img = extractApiImage(c) || inheritedImg;
            const desc = c.description || c.headline;
            const ord = typeof c.order === 'number' ? c.order : undefined;
            const slug = typeof c.slug === 'string' && c.slug.trim() ? c.slug.trim() : undefined;

            const keys = [
              c._id,
              c.id,
              c.slug,
              c.slug?.toLowerCase(),
              c.name,
              c.name?.toLowerCase(),
              c.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
              c.name?.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-'),
            ].filter(Boolean);

            keys.forEach((k) => {
              infoMap[k] = {
                slug: slug || infoMap[k]?.slug,
                image: img || infoMap[k]?.image,
                description: desc || infoMap[k]?.description,
                order: ord ?? infoMap[k]?.order,
              };
            });

            if (Array.isArray(c.children)) {
              c.children.forEach((child: any) => indexCategory(child, img));
            }
          };

          list.forEach((c: any) => indexCategory(c));
          setCategoryInfoMap({ ...infoMap });
          try {
            sessionStorage.setItem('mm_home_cat_info', JSON.stringify(infoMap));
          } catch {}
        })
        .catch((err) => {
          console.warn('Failed to load categories for showcase:', err);
        });

      const fetchSingleCategory = async (def: (typeof CANONICAL_13_CATEGORIES)[number]) => {
        const catInfo =
          infoMap[def.id] ||
          def.slugs.map((s) => infoMap[s] || infoMap[s.toLowerCase()]).find(Boolean) ||
          infoMap[def.name.toLowerCase()] ||
          infoMap[def.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')] ||
          infoMap[def.name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-')];

        const targetSlug = catInfo?.slug || def.slugs[0] || def.id;
        const res = await storefrontProductsApi.getByCategory(targetSlug, { page: 1, limit: 12 });
        const rawList = Array.isArray(res?.products)
          ? res.products
          : Array.isArray(res?.data?.products)
          ? res.data.products
          : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res)
          ? res
          : [];
        const mapped = rawList.map(mapBackendProduct).filter(Boolean) as ProductItem[];
        const total = Number(res?.pagination?.total ?? res?.total ?? res?.data?.total ?? mapped.length);
        return { defId: def.id, products: mapped, total };
      };

      // Fetch in progressive batches of 3 so top sections appear immediately without saturating connections
      const BATCH_SIZE = 3;
      for (let i = 0; i < CANONICAL_13_CATEGORIES.length; i += BATCH_SIZE) {
        if (!isMounted) break;
        const batch = CANONICAL_13_CATEGORIES.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(batch.map(fetchSingleCategory));
        if (!isMounted) break;

        setCategoryProductsMap((prev) => {
          const next = { ...prev };
          let changed = false;
          results.forEach((r) => {
            if (r.status === 'fulfilled' && r.value.products.length > 0) {
              next[r.value.defId] = {
                products: r.value.products,
                total: Math.max(r.value.total, r.value.products.length),
              };
              changed = true;
            }
          });
          if (changed) {
            try {
              sessionStorage.setItem('mm_home_cat_products', JSON.stringify(next));
            } catch {}
            return next;
          }
          return prev;
        });
      }

      await categoriesPromise;
    };

    loadShowcase();

    return () => {
      isMounted = false;
    };
  }, []);

  // Organize products strictly into the 13 categories from backend /products/category/:slug
  const sectionsData = useMemo(() => {
    const rawSections = CANONICAL_13_CATEGORIES.map((def) => {
      const catBucket = categoryProductsMap[def.id];
      const matched = catBucket?.products || [];
      const totalCount = catBucket?.total ?? matched.length;

      // Look up category info by def.id, all category slugs, and sanitized name variations
      const catInfo =
        categoryInfoMap[def.id] ||
        def.slugs.map((s) => categoryInfoMap[s] || categoryInfoMap[s.toLowerCase()]).find(Boolean) ||
        categoryInfoMap[def.name.toLowerCase()] ||
        categoryInfoMap[def.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')] ||
        categoryInfoMap[def.name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-')];

      const categoryCardImage = catInfo?.image || '';
      const categoryDescription = catInfo?.description || def.tagline || `Discover curated ${def.name} directly from verified manufacturers.`;

      const maxDiscount = matched.reduce((max, p) => Math.max(max, p.discountPercentage || 0), 0);
      const bannerDiscount = maxDiscount > 0 ? `UP TO ${maxDiscount}% OFF` : '';

      return {
        ...def,
        order: catInfo?.order,
        tagline: categoryDescription,
        badge: `${totalCount} ${totalCount === 1 ? 'PRODUCT' : 'PRODUCTS'}`,
        bannerDiscount,
        image: categoryCardImage,
        products: matched,
      };
    }).filter((s) => s.products.length > 0);

    return sortCategoriesByCanonicalSequence(rawSections);
  }, [categoryProductsMap, categoryInfoMap]);

  const getCategoryIcon = (id: string) => {
    switch (id) {
      case 'home-and-kitchen':
        return <ChefHat className="w-5 h-5 text-[#A44101]" />;
      case 'smart-life-gadgets':
        return <Smartphone className="w-5 h-5 text-[#A44101]" />;
      case 'baby-items':
        return <Baby className="w-5 h-5 text-[#A44101]" />;
      case 'stationary':
        return <BookOpen className="w-5 h-5 text-[#A44101]" />;
      case 'cleaning-and-housekeeping-supplies':
        return <Droplets className="w-5 h-5 text-[#A44101]" />;
      case 'sports-and-fitness':
        return <Dumbbell className="w-5 h-5 text-[#A44101]" />;
      case 'tours-and-travels':
        return <Plane className="w-5 h-5 text-[#A44101]" />;
      case 'fashion-world':
        return <Shirt className="w-5 h-5 text-[#A44101]" />;
      case 'gifts':
        return <Gift className="w-5 h-5 text-[#A44101]" />;
      case 'beauty-and-personal-care':
        return <Sparkles className="w-5 h-5 text-[#A44101]" />;
      case 'home-improvement':
        return <Wrench className="w-5 h-5 text-[#A44101]" />;
      case 'car-accessories':
        return <Car className="w-5 h-5 text-[#A44101]" />;
      case 'mix-items':
        return <Package className="w-5 h-5 text-[#A44101]" />;
      default:
        return <Package className="w-5 h-5 text-[#A44101]" />;
    }
  };

  return (
    <div className="space-y-12 sm:space-y-16 py-4 sm:py-6">
      {sectionsData.map((section) => (
        <CategoryShowcaseRow
          key={section.id}
          section={section}
          onProductClick={onProductClick}
          onCategoryClick={onCategoryClick}
          addedItemIds={addedItemIds}
          onAddToCart={handleAddToCart}
          getCategoryIcon={getCategoryIcon}
          shouldReduceMotion={shouldReduceMotion}
          isDiwali={isDiwali}
        />
      ))}
    </div>
  );
};

interface CategoryShowcaseRowProps {
  section: {
    id: string;
    name: string;
    headline?: string;
    tagline: string;
    badge: string;
    bannerDiscount: string;
    image: string;
    products: ProductItem[];
  };
  onProductClick?: (product: ProductItem) => void;
  onCategoryClick?: (categoryId: string, subcategory?: string) => void;
  addedItemIds: { [key: string]: boolean };
  onAddToCart: (product: ProductItem) => void;
  getCategoryIcon: (id: string) => React.ReactNode;
  shouldReduceMotion: boolean | null;
  isDiwali?: boolean;
}

const CategoryShowcaseRow: React.FC<CategoryShowcaseRowProps> = ({
  section,
  onProductClick,
  onCategoryClick,
  addedItemIds,
  onAddToCart,
  getCategoryIcon,
  shouldReduceMotion,
  isDiwali = false,
}) => {
  const { cartItems, updateQty, removeFromCart } = useCart();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [, setCanScrollLeft] = useState(false);
  const [, setCanScrollRight] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  const checkScroll = () => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    setCanScrollLeft(scrollLeft > 10);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 10);
  };

  useEffect(() => {
    checkScroll();
    const handleResize = () => checkScroll();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [section.products]);

  // Compute exact width of a single product card + gap
  const getSingleProductWidth = () => {
    if (!scrollRef.current) return 260;
    const firstCard = scrollRef.current.firstElementChild as HTMLElement | null;
    if (firstCard) {
      const cardRect = firstCard.getBoundingClientRect();
      const gap = window.innerWidth >= 640 ? 16 : 12;
      return Math.round(cardRect.width + gap);
    }
    return 260;
  };

  // Scroll exactly one product to left or right with wrap-around
  const scrollOneProduct = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    const cardStep = getSingleProductWidth();
    const maxScroll = scrollWidth - clientWidth;

    if (maxScroll <= 0) return;

    if (direction === 'right') {
      if (scrollLeft >= maxScroll - 15) {
        scrollRef.current.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        scrollRef.current.scrollBy({ left: cardStep, behavior: 'smooth' });
      }
    } else {
      if (scrollLeft <= 15) {
        scrollRef.current.scrollTo({ left: maxScroll, behavior: 'smooth' });
      } else {
        scrollRef.current.scrollBy({ left: -cardStep, behavior: 'smooth' });
      }
    }
    setTimeout(checkScroll, 350);
  };

  // Automatically scroll 1 product to the right every 3.2 seconds
  useEffect(() => {
    if (shouldReduceMotion || isHovered) return;

    const timer = setInterval(() => {
      if (!scrollRef.current) return;
      const { scrollWidth, clientWidth } = scrollRef.current;
      if (scrollWidth <= clientWidth + 10) return;

      scrollOneProduct('right');
    }, 3200);

    return () => clearInterval(timer);
  }, [isHovered, shouldReduceMotion, section.products]);

  return (
    <section
      className={`section-${section.id} py-8 sm:py-10 border-b border-slate-200 bg-white transition-colors`}
      aria-labelledby={`heading-${section.id}`}
    >
      <div className="w-full max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Category Header Row with Controls */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
          <div>
            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold mb-2 border ${
              isDiwali 
                ? 'bg-[#FF8A00]/15 text-[#7A0C1E] border-[#D4AF37]/50'
                : 'bg-slate-100 text-navy border-slate-200'
            }`}>
              {getCategoryIcon(section.id)}
              <span className="uppercase tracking-wider">{isDiwali ? `DIWALI • ${section.badge}` : section.badge}</span>
            </div>
            <h2
              id={`heading-${section.id}`}
              className={`text-2xl sm:text-3xl lg:text-3xl font-medium tracking-tight ${
                isDiwali ? 'font-serif text-[#7A0C1E] font-bold' : 'text-navy font-roboto'
              }`}
            >
              {section.name}: <span className={isDiwali ? 'text-[#FF8A00] font-semibold' : 'text-[#A44101] font-semibold'}>Products</span>
            </h2>
            <p className="text-xs sm:text-sm text-mutedGray mt-1 max-w-2xl font-normal">
              {section.tagline}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onCategoryClick?.(section.id)}
            className={`self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-extrabold transition-all shadow-2xs hover:shadow-xs cursor-pointer group shrink-0 ${
              isDiwali
                ? 'border-[#D4AF37] bg-white hover:bg-[#7A0C1E] text-[#7A0C1E] hover:text-[#FFE082]'
                : 'border-slate-300 hover:border-[#A44101] bg-white hover:bg-[#A44101] text-navy hover:text-white'
            }`}
          >
            <span>Explore All {section.name} Products</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>

        {/* Showcase Container: Category Spotlight Card on LEFT + Products Scroll Slider on RIGHT */}
        <div className="flex flex-col lg:flex-row gap-4 sm:gap-5 items-stretch">
          
          {/* LEFT: Category Banner / Spotlight Card */}
          <div className="w-full lg:w-72 xl:w-80 shrink-0 flex">
            <motion.div
              initial={{ opacity: 0, x: shouldReduceMotion ? 0 : -14 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.3 }}
              className="relative w-full h-full min-h-[170px] sm:min-h-[240px] lg:min-h-full rounded-theme overflow-hidden border border-slate-200/90 shadow-soft group flex flex-col justify-between p-4 sm:p-6 text-white"
            >
              {/* Category Image (only if coming from backend) */}
              {section.image ? (
                <>
                  <img
                    src={section.image}
                    alt={section.name}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  {/* High contrast gradient overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-900/60 to-slate-900/30 group-hover:from-slate-950 transition-colors" />
                </>
              ) : (
                /* Subtle texture / ambient glow for text-only showcase card */
                <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950" />
              )}

              {/* Top Badges */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white text-navy text-[10px] font-extrabold uppercase tracking-wider shadow-sm whitespace-nowrap">
                  {getCategoryIcon(section.id)}
                  <span>{section.badge}</span>
                </span>
                {section.bannerDiscount ? (
                  <span className="bg-[#A44101] text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm whitespace-nowrap">
                    {section.bannerDiscount}
                  </span>
                ) : null}
              </div>

              {/* Bottom Details & Button */}
              <div className="relative z-10 space-y-2 mt-auto pt-12">
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400/20 backdrop-blur-xs border border-amber-400/30">
                  <span className="text-amber-300 text-[10px] font-black tracking-widest uppercase">
                    Explore Category
                  </span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight font-roboto">
                  {section.name}
                </h3>
                <p className="text-xs text-slate-200/90 line-clamp-2 leading-relaxed">
                  {section.tagline}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    if (onCategoryClick) {
                      onCategoryClick(section.id);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 mt-2.5 px-4 py-2.5 rounded-theme bg-[#A44101] hover:bg-[#8C3701] text-white text-xs font-extrabold transition-all shadow-md group/btn w-full justify-center active:scale-98 cursor-pointer"
                >
                  <span>Explore All {section.name} Products</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover/btn:translate-x-1 transition-transform" />
                </button>
              </div>
            </motion.div>
          </div>

          {/* RIGHT: Products Carousel with Floating Left & Right Arrows */}
          <div 
            className="flex-1 relative flex items-center min-w-0"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            onTouchStart={() => setIsHovered(true)}
            onTouchEnd={() => setIsHovered(false)}
          >
            
            {/* Floating Left Arrow */}
            <button
              type="button"
              onClick={() => scrollOneProduct('left')}
              className="hidden sm:flex absolute -left-2.5 sm:-left-3.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white hover:bg-[#A44101] text-navy hover:text-white border border-slate-300 shadow-md items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 cursor-pointer backdrop-blur-xs"
              aria-label={`Scroll ${section.name} products left`}
              title="Previous product"
            >
              <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
            </button>

            {/* Horizontally Scrollable Products Row */}
            <div
              ref={scrollRef}
              onScroll={checkScroll}
              className="w-full flex overflow-x-auto scroll-smooth snap-x snap-mandatory gap-3 sm:gap-4 py-1 scrollbar-none"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {section.products.map((product: ProductItem) => {
                const isAdded = !!addedItemIds[product.id];
                const isOutOfStock = product.inStock === false || (typeof (product as any).stock === 'number' && (product as any).stock <= 0);
                const matchedCartItem = cartItems.find(
                  (ci) =>
                    ci.id === product.id ||
                    ci.productId === product.id ||
                    (product.slug && ci.slug === product.slug)
                );
                const cartQty = matchedCartItem?.qty ?? 0;
                const isInCart = cartQty > 0;

                return (
                  <article
                    key={product.id}
                    onClick={() => onProductClick?.(product)}
                    className={`snap-start w-[165px] sm:w-[210px] md:w-[calc((100%-32px)/3)] lg:w-[calc((100%-32px)/3)] xl:w-[calc((100%-48px)/4)] 2xl:w-[calc((100%-64px)/5)] min-w-[155px] sm:min-w-[190px] md:min-w-0 shrink-0 rounded-theme transition-all duration-200 flex flex-col justify-between overflow-hidden group cursor-pointer ${
                      isInCart
                        ? 'bg-orange-50/20 border-2 border-[#A44101] ring-2 ring-[#A44101]/15 shadow-md'
                        : 'bg-white border border-slate-200 shadow-soft hover:shadow-soft-hover hover:border-[#A44101]/40'
                    }`}
                  >
                    {/* Product Visual */}
                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                      {isOutOfStock && (
                        <div className="absolute inset-0 z-20 bg-slate-950/45 backdrop-blur-[0.5px] flex items-center justify-center pointer-events-none">
                          <span className="px-3 py-1 rounded-full bg-navy text-white text-[11px] sm:text-xs font-black uppercase tracking-wider shadow-md border border-white/20">
                            Out of Stock
                          </span>
                        </div>
                      )}
                      
                      {/* Discount Sticker */}
                      {product.discountPercentage > 0 && product.originalPrice > product.currentPrice && (
                        <div className={`absolute top-2 left-2 z-10 text-white text-[10px] sm:text-[11px] font-black px-1.5 sm:px-2 py-0.5 rounded shadow-sm flex items-center gap-1 ${
                          isDiwali
                            ? 'bg-gradient-to-r from-[#FF8A00] to-[#7A0C1E] border border-[#D4AF37]/50'
                            : 'bg-[#A44101]'
                        }`}>
                          <Zap className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-white text-white" />
                          <span>{isDiwali ? `DIWALI ${product.discountPercentage}% OFF` : `${product.discountPercentage}% OFF`}</span>
                        </div>
                      )}

                      {/* Tag */}
                      {product.tag && (
                        <div className="hidden 2xl:block absolute top-2 right-2 z-10 bg-navy text-white text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded shadow-sm">
                          {product.tag}
                        </div>
                      )}

                      <img
                        src={product.image}
                        alt={product.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        decoding="async"
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>

                    {/* Content */}
                    <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-1">
                          <span className="font-extrabold text-[#A44101] uppercase tracking-wider text-[9px] sm:text-[10px] truncate max-w-[110px]">
                            {product.category}
                          </span>
                          {product.reviews && product.reviews > 0 ? (
                            <div className="flex items-center gap-1 text-navy font-bold">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                              <span>{product.rating}</span>
                              <span className="text-slate-400 font-normal">({product.reviews})</span>
                            </div>
                          ) : null}
                        </div>

                        <h3 className="text-xs sm:text-sm font-bold text-charcoal line-clamp-2 leading-snug group-hover:text-[#A44101] transition-colors">
                          {product.title}
                        </h3>
                      </div>

                      {/* Price & Action */}
                      <div className="pt-2.5 mt-2.5 border-t border-slate-100">
                        <div className="flex items-baseline justify-between mb-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-base sm:text-lg font-black text-navy">
                              ₹{product.currentPrice}
                            </span>
                            {product.originalPrice > product.currentPrice && (
                              <span className="text-xs text-slate-400 line-through">
                                ₹{product.originalPrice}
                              </span>
                            )}
                          </div>
                          {product.originalPrice > product.currentPrice && (
                            <span className="text-[9px] sm:text-[10px] font-bold text-[#A44101] bg-[#A44101]/10 px-1.5 py-0.5 rounded">
                              Save ₹{product.originalPrice - product.currentPrice}
                            </span>
                          )}
                        </div>

                        {isOutOfStock ? (
                          <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              disabled
                              className="w-full py-1.5 px-2 rounded-theme text-[11px] sm:text-xs font-bold bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed flex items-center justify-center gap-1.5 select-none"
                            >
                              <span>Out of Stock</span>
                            </button>
                          </div>
                        ) : isInCart && matchedCartItem ? (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="w-full flex items-center justify-between rounded-theme border border-navy bg-navy text-white overflow-hidden shadow-xs"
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
                            <span className="text-xs font-black px-2 select-none">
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
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToCart(product);
                            }}
                            className={`w-full py-2 px-3 rounded-theme text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-98 ${
                              isAdded
                                ? 'bg-navy text-white'
                                : 'bg-[#A44101] hover:bg-[#8C3701] text-white'
                            }`}
                            aria-label={`Add ${product.title} to cart`}
                          >
                            {isAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-white" />
                                <span>Added</span>
                              </>
                            ) : (
                              <>
                                <ShoppingCart className="w-3.5 h-3.5 text-white" />
                                <span>Add to Cart</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}

              {/* Explore All Products Card for this specific category */}
              <div
                onClick={() => onCategoryClick?.(section.id)}
                className="w-[160px] sm:w-[210px] min-w-[155px] sm:min-w-[180px] shrink-0 rounded-theme border-2 border-dashed border-[#A44101]/40 bg-gradient-to-b from-[#A44101]/5 via-white to-[#A44101]/10 hover:border-[#A44101] transition-all p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3 cursor-pointer group shadow-2xs hover:shadow-md"
              >
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#A44101]/10 group-hover:bg-[#A44101] text-[#A44101] group-hover:text-white flex items-center justify-center transition-all duration-300 group-hover:scale-110 shadow-xs">
                  <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
                </div>
                <div>
                  <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-[#A44101] block mb-0.5 sm:mb-1">
                    Complete Collection
                  </span>
                  <h4 className="text-xs sm:text-sm font-extrabold text-navy group-hover:text-[#A44101] transition-colors leading-tight">
                    Explore All {section.name} Products
                  </h4>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 mt-1">
                    View all items &amp; deals
                  </p>
                </div>
              </div>
            </div>

            {/* Floating Right Arrow */}
            <button
              type="button"
              onClick={() => scrollOneProduct('right')}
              className="hidden sm:flex absolute -right-2.5 sm:-right-3.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white hover:bg-[#A44101] text-navy hover:text-white border border-slate-300 shadow-md items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 cursor-pointer backdrop-blur-xs"
              aria-label={`Scroll ${section.name} products right`}
              title="Next product"
            >
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
            </button>

          </div>
        </div>

      </div>
    </section>
  );
};
