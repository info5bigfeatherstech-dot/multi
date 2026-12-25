import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { 
  AdminProduct, 
  AdminCategory, 
  setProductsFromApi, 
  setCategoriesFromApi 
} from '../../../store/adminProductsSlice';
import { adminCategoriesApi } from '../../../api/adminIndex';
import { fetchAllAdminProducts, mapAdminProductFromApi } from '../adminCatalogLoader';
import toast from 'react-hot-toast';

// Sub-Tab Components
import { AllProductsTab } from './products/AllProductsTab';
import { AddProductTab } from './products/AddProductTab';
import { CategoriesTab } from './products/CategoriesTab';
import { InventoryTab } from './products/InventoryTab';
import { LabelsBadgesTab } from './products/LabelsBadgesTab';
import { BulkUploadTab } from './products/BulkUploadTab';
import { ArchivedProductsTab } from './products/ArchivedProductsTab';

// Modals
import { ProductEditModal } from './products/modals/ProductEditModal';
import { ArchiveConfirmDialog } from './products/modals/ArchiveConfirmDialog';
import { StockAdjustmentModal } from './products/modals/StockAdjustmentModal';
import { QuickCategoryModal } from './products/modals/QuickCategoryModal';
import { BulkUploadModal } from './products/modals/BulkUploadModal';

export type ProductSubTab = 'all' | 'add' | 'categories' | 'inventory' | 'labels' | 'bulk-upload' | 'archived';

export interface AdminProductsViewProps {
  initialSubTab?: ProductSubTab;
  onOpenArchived?: () => void;
}

export const AdminProductsView: React.FC<AdminProductsViewProps> = ({
  initialSubTab = 'all',
  onOpenArchived,
}) => {
  const dispatch = useAppDispatch();
  const catalogProductCount = useAppSelector((state) => state.adminProducts.products.length);

  // Active Sub-Tab
  const [activeTab, setActiveTab] = useState<ProductSubTab>(initialSubTab);

  useEffect(() => {
    if (initialSubTab) {
      setActiveTab(initialSubTab);
    }
  }, [initialSubTab]);

  // Modal States
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState<AdminProduct | null>(null);
  const [stockAdjustProduct, setStockAdjustProduct] = useState<AdminProduct | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [categoryToEdit, setCategoryToEdit] = useState<AdminCategory | null>(null);
  const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = useState(false);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [loadedCatalogCount, setLoadedCatalogCount] = useState(0);
  const [catalogReady, setCatalogReady] = useState(false);
  const catalogRequestId = useRef(0);

  const fetchCatalog = useCallback(async (force = false) => {
    const requestId = ++catalogRequestId.current;
    setIsCatalogLoading(true);
    setCatalogError('');
    try {
      const [prodRes, catRes] = await Promise.allSettled([
        fetchAllAdminProducts({ force }),
        adminCategoriesApi.getAll(),
      ]);

      if (requestId !== catalogRequestId.current) return;

      if (prodRes.status === 'fulfilled') {
        const mappedProds = prodRes.value.products.map(mapAdminProductFromApi);
        dispatch(setProductsFromApi(mappedProds));
        setLoadedCatalogCount(mappedProds.length);
        setCatalogReady(true);
      } else {
        const message = prodRes.reason?.message || 'Could not load the full product catalog';
        setCatalogError(message);
        toast.error(message);
      }

      if (catRes.status === 'fulfilled' && catRes.value) {
        const rawCats = catRes.value.categories || catRes.value.data || (Array.isArray(catRes.value) ? catRes.value : []);
        if (Array.isArray(rawCats) && rawCats.length > 0) {
          const parentCats = rawCats.filter((c: any) => !c.parent || c.level === 0);
          const childCats = rawCats.filter((c: any) => c.parent && c.level > 0);
          const roots = parentCats.length > 0 ? parentCats : rawCats;

          const mappedCats: AdminCategory[] = roots.map((c: any) => {
            const childrenOfCat = childCats.filter(
              (ch: any) => String(ch.parent?._id || ch.parent) === String(c._id || c.id)
            );
            const embeddedSubs = Array.isArray(c.children)
              ? c.children.map((ch: any) => ch.name || ch)
              : (c.subcategories || []);
            const directSubNames = childrenOfCat.map((ch: any) => ch.name);
            const allSubs = Array.from(new Set([...embeddedSubs, ...directSubNames]));

            return {
              id: c._id || c.slug || c.id,
              name: c.name,
              description: c.description || '',
              subcategories: allSubs,
              imageUrl: c.image?.url || c.imageUrl,
              bannerImageUrl: c.bannerImage?.url,
              status: c.status ? (c.status.charAt(0).toUpperCase() + c.status.slice(1)) : 'Active',
              order: c.order ?? 0,
              badge: c.showInMovingFast ? 'Moving Fast' : undefined,
            };
          });
          dispatch(setCategoriesFromApi(mappedCats));
        }
      }
    } catch (err: any) {
      if (requestId !== catalogRequestId.current) return;
      const message = err?.message || 'Could not load the full product catalog';
      setCatalogError(message);
      toast.error(message);
    } finally {
      if (requestId === catalogRequestId.current) {
        setIsCatalogLoading(false);
      }
    }
  }, [dispatch]);

  useEffect(() => {
    fetchCatalog();
    return () => {
      catalogRequestId.current += 1;
    };
  }, [fetchCatalog]);

  // Handlers for Quick Category Modal
  const handleOpenAddCategory = () => {
    setCategoryToEdit(null);
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (cat: AdminCategory) => {
    setCategoryToEdit(cat);
    setIsCategoryModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {isCatalogLoading ? (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-[#A44101]" />
          Loading full product catalog...
        </div>
      ) : catalogError ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <span>{catalogError}. {catalogProductCount > 0 ? 'Existing products were kept. ' : ''}Retry to load the full catalog.</span>
          <button
            type="button"
            onClick={() => fetchCatalog(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-bold text-rose-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      ) : loadedCatalogCount > 0 ? (
        <div className="sr-only" aria-live="polite">
          Loaded {loadedCatalogCount} products
        </div>
      ) : null}

      {/* Main Tab Content */}
      <main className="animate-fade-in">
        {activeTab === 'all' && (
          <AllProductsTab
            onEditProduct={(p) => setEditingProduct(p)}
            onArchiveProduct={(p) => setProductToDelete(p)}
            onStockAdjust={(p) => setStockAdjustProduct(p)}
            onOpenAddProduct={() => setIsAddProductModalOpen(true)}
            onOpenBulkUpload={() => setIsBulkUploadModalOpen(true)}
            onOpenQuickCategory={handleOpenAddCategory}
            catalogReady={catalogReady}
            onOpenArchived={onOpenArchived || (() => setActiveTab('archived'))}
          />
        )}

        {activeTab === 'add' && (
          <AddProductTab
            onSuccess={() => setActiveTab('all')}
            onOpenQuickCategory={handleOpenAddCategory}
          />
        )}

        {activeTab === 'categories' && (
          <CategoriesTab
            onOpenAddCategory={handleOpenAddCategory}
            onEditCategory={handleOpenEditCategory}
            onSelectCategoryFilter={(_categoryName) => {
              setActiveTab('all');
            }}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryTab
            onQuickAdjust={(p) => setStockAdjustProduct(p)}
          />
        )}

        {activeTab === 'labels' && (
          <LabelsBadgesTab />
        )}

        {activeTab === 'bulk-upload' && (
          <BulkUploadTab
            onSuccess={() => {
              void fetchCatalog(true);
            }}
          />
        )}

        {activeTab === 'archived' && (
          <ArchivedProductsTab />
        )}
      </main>

      {/* 1. Product Edit Modal */}
      {editingProduct && (
        <ProductEditModal
          mode="edit"
          product={editingProduct}
          onClose={() => setEditingProduct(null)}
          onSuccess={() => { void fetchCatalog(true); }}
        />
      )}

      {/* 1b. Product Add Modal */}
      {isAddProductModalOpen && (
        <ProductEditModal
          mode="add"
          onClose={() => setIsAddProductModalOpen(false)}
          onSuccess={() => {
            setIsAddProductModalOpen(false);
            void fetchCatalog(true);
          }}
        />
      )}

      {/* 2. Archive / Delete Confirmation Dialog */}
      {productToDelete && (
        <ArchiveConfirmDialog
          product={productToDelete}
          onClose={() => setProductToDelete(null)}
        />
      )}

      {/* 3. Stock Adjustment Modal */}
      {stockAdjustProduct && (
        <StockAdjustmentModal
          product={stockAdjustProduct}
          onClose={() => setStockAdjustProduct(null)}
        />
      )}

      {/* 4. Quick Category Modal */}
      {isCategoryModalOpen && (
        <QuickCategoryModal
          categoryToEdit={categoryToEdit}
          onClose={() => {
            setIsCategoryModalOpen(false);
            setCategoryToEdit(null);
          }}
        />
      )}

      {/* 5. Bulk Upload Modal */}
      <BulkUploadModal
        isOpen={isBulkUploadModalOpen}
        onClose={() => setIsBulkUploadModalOpen(false)}
        onImported={() => { void fetchCatalog(true); }}
      />
    </div>
  );
};
