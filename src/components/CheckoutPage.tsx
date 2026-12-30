import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Truck,
  CreditCard,
  Check,
  Trash2,
  Plus,
  Minus,
  Gift,
  Tag,
  QrCode,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Pencil,
  ArrowLeft,
  ArrowRight,
  Receipt,
} from 'lucide-react';

import { useCart } from '../context/CartContext';
import { AddAddressModal, NewAddressData } from './AddAddressModal';
import { storefrontCheckoutApi, storefrontAddressApi, storefrontSameDayDeliveryApi } from '../api';
import { isAuthenticated, requireAuth } from '../utils/authGuard';
import { buildAddressCreatePayload } from '../utils/splitCheckoutAddress';
import { StorefrontProductImage } from './StorefrontProductImage';
import toast from 'react-hot-toast';
import { resolveCustomerCheckoutState } from '../utils/customerCheckoutPayment';
import {
  clearPendingOnlineCheckout,
  pendingOrderIdFromApiError,
  readPendingOnlineCheckout,
  writePendingOnlineCheckout,
} from '../utils/pendingOnlineCheckout';

type CheckoutSavedAddress = {
  id: string;
  name: string;
  type: string;
  phone: string;
  address: string;
  city: string;
  pincode: string;
  isDefault?: boolean;
  houseNumber?: string;
  area?: string;
  addressLine1?: string;
  addressLine2?: string;
  building?: string;
  floor?: string;
  landmark?: string;
  state?: string;
};

function mapSavedAddress(a: any): CheckoutSavedAddress {
  return {
    id: String(a?.id || a?._id || `addr-${Date.now()}`),
    name: a?.name || a?.fullName || 'Valued Customer',
    type: a?.type || a?.addressType || 'Home',
    phone: a?.phone || '',
    address: a?.addressLine || a?.address || a?.street || a?.addressLine1 || a?.fullAddressString || '',
    city: a?.city || '',
    pincode: a?.pincode || a?.postalCode || '',
    isDefault: Boolean(a?.isDefault),
    houseNumber: a?.houseNumber || a?.houseFlat || '',
    area: a?.area || a?.areaLocality || '',
    addressLine1: a?.addressLine1 || a?.streetLine1 || '',
    addressLine2: a?.addressLine2 || a?.streetLine2 || '',
    building: a?.building || a?.buildingNo || '',
    floor: a?.floor || a?.floorNo || '',
    landmark: a?.landmark || '',
    state: a?.state || '',
  };
}
import { CheckoutShippingSpeedCards } from '../features/sameDayDelivery/CheckoutShippingSpeedCards';
import {
  DEFAULT_SAME_DAY_OPTION,
  DeliveryMode,
  SameDayOption,
  isSameDayOrderRecord,
} from '../features/sameDayDelivery/types';

interface CheckoutPageProps {
  onBackToHome?: () => void;
  onGoToWishlist?: () => void;
  onViewOrders?: (orderId?: string) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  onBackToHome,
  onGoToWishlist,
  onViewOrders,
}) => {
  const { cartItems, updateQty, removeFromCart, clearCart, restoreCartItems } = useCart();

  // --------------------------------------------------------------------------
  // Step Navigation Wizard State: 1 = Order Review, 2 = Address & Delivery, 3 = Payment
  // --------------------------------------------------------------------------
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [pendingOnlineOrderId, setPendingOnlineOrderId] = useState('');
  const [pendingCheckoutReady, setPendingCheckoutReady] = useState(false);
  const pendingOnlineOrderIdRef = useRef(pendingOnlineOrderId);
  pendingOnlineOrderIdRef.current = pendingOnlineOrderId;

  const rememberPendingOnlineOrder = (nextOrderId: string) => {
    const normalized = String(nextOrderId || '').trim();
    if (!normalized) return;
    writePendingOnlineCheckout(normalized);
    setPendingOnlineOrderId(normalized);
  };

  const forgetPendingOnlineOrder = () => {
    clearPendingOnlineCheckout();
    setPendingOnlineOrderId('');
    setPendingSameDayOrder(false);
  };

  const handleProceedToStep2 = () => {
    if (cartItems.length === 0) return;
    setCurrentStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProceedToStep3 = () => {
    if (pendingOnlineOrderId) {
      setCurrentStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!selectedAddressId || addresses.length === 0) {
      setIsAddressModalOpen(true);
      return;
    }
    const isBlockedByDelivery = serverQuote?.isDeliverable === false && !/same day/i.test(serverQuote?.message || '');
    if (isBlockedByDelivery) {
      return;
    }
    if (!isQuoteFreshForAddress) {
      alert(checkoutQuoteFailureMessage(quoteError || (isQuoteLoading ? 'Updating quote for this address…' : null)));
      return;
    }
    setCurrentStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleHeaderBack = () => {
    if (currentStep === 1) {
      onBackToHome?.();
    } else if (currentStep === 2) {
      setCurrentStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (currentStep === 3) {
      setCurrentStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  // Phase 1: Store Checkout Settings & Delivery State
  // --------------------------------------------------------------------------
  const [checkoutSettings, setCheckoutSettings] = useState<{
    storefront: string;
    codEnabled: boolean;
    partialPaymentEnabled: boolean;
    partialPaymentPercent: number;
    standardDeliveryEnabled: boolean | null;
  }>({
    storefront: 'ecomm',
    codEnabled: true,
    partialPaymentEnabled: true,
    partialPaymentPercent: 25,
    standardDeliveryEnabled: null,
  });

  const [deliveryInfo, setDeliveryInfo] = useState<{
    isDeliverable: boolean;
    estimatedDays?: string;
    courierName?: string;
    message?: string;
  } | null>(null);
  const [isDeliveryChecking, setIsDeliveryChecking] = useState(false);

  // Available Promotional Coupons from Backend
  const [availableCoupons, setAvailableCoupons] = useState<any[]>([]);

  // --------------------------------------------------------------------------
  // Address Book State
  // --------------------------------------------------------------------------
  const isValidObjectId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

  const [addresses, setAddresses] = useState<CheckoutSavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<any | null>(null);

  // --------------------------------------------------------------------------
  // Payment Method & Plan Selection
  // --------------------------------------------------------------------------
  // paymentMode: 'online' | 'advance' | 'cod'
  const [paymentMode, setPaymentMode] = useState<'online' | 'advance' | 'cod'>('online');

  // Gift Intent Feature
  const [isGift, setIsGift] = useState(false);
  const [giftRecipient, setGiftRecipient] = useState('');
  const [giftMessage, setGiftMessage] = useState('');
  const [giftOccasion, setGiftOccasion] = useState('Birthday');

  // Coupons
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponDiscount, setCouponDiscount] = useState(0);

  // --------------------------------------------------------------------------
  // Phase 1: Authoritative Server Quote
  // --------------------------------------------------------------------------
  const [serverQuote, setServerQuote] = useState<{
    quoteId?: string;
    quoteExpiresAt?: string;
    itemsSubtotal?: number;
    deliveryCharges?: number;
    taxes?: number;
    promotionDiscount?: number;
    amountPayable?: number;
    codAvailable?: boolean;
    advanceAvailable?: boolean;
    fullCodAvailable?: boolean;
    partialBalanceCodAvailable?: boolean;
    deliveryMode?: DeliveryMode | null;
    sameDayOption?: SameDayOption;
    isDeliverable?: boolean;
    standardDeliveryEnabled?: boolean;
    message?: string;
  } | null>(null);
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quotedFingerprint, setQuotedFingerprint] = useState<string | null>(null);

  const effectiveSelectedAddress =
    addresses.find((a) => a.id === (selectedAddressId || addresses[0]?.id)) ?? null;
  const addressQuoteFingerprint = effectiveSelectedAddress
    ? `${effectiveSelectedAddress.id}:${effectiveSelectedAddress.pincode}`
    : '';
  const isQuoteFreshForAddress =
    Boolean(serverQuote?.quoteId) &&
    quotedFingerprint === addressQuoteFingerprint &&
    Boolean(addressQuoteFingerprint) &&
    !isQuoteLoading;

  const addressQuoteFingerprintRef = useRef(addressQuoteFingerprint);
  addressQuoteFingerprintRef.current = addressQuoteFingerprint;

  const checkoutQuoteFailureMessage = (raw?: string | null) => {
    const msg = (raw || '').trim();
    if (/cart is empty/i.test(msg)) {
      return 'Your cart is not synced with the server. Go back, remove the item, add it again from the product page, then return to checkout.';
    }
    if (/pincode changed|regenerate quote/i.test(msg)) {
      return 'Delivery pincode changed. Wait for the updated quote and delivery check, then proceed to payment.';
    }
    if (/quote not found or inactive/i.test(msg)) {
      return 'Checkout totals need to be refreshed. Wait a moment, then proceed to payment.';
    }
    if (msg) return msg;
    return 'Could not generate a checkout quote. Check your delivery address or try again.';
  };

  const handleSelectAddress = (id: string) => {
    setSelectedAddressId(id);
    setCurrentStep((step) => (step === 3 ? 2 : step));
  };
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('standard');
  const [sameDayEligible, setSameDayEligible] = useState(false);
  const [sameDayOption, setSameDayOption] = useState<SameDayOption>(DEFAULT_SAME_DAY_OPTION);
  const [isEligibilityChecking, setIsEligibilityChecking] = useState(false);
  const [standardDeliveryCharges, setStandardDeliveryCharges] = useState<number | null>(null);
  const isSameDayCheckout = deliveryMode === 'same_day';
  const [pendingSameDayOrder, setPendingSameDayOrder] = useState(false);
  const hideCourierEtaOnSuccess = isSameDayCheckout || pendingSameDayOrder;

  // --------------------------------------------------------------------------
  // Order Placement & Post-Order Lifecycle State
  // --------------------------------------------------------------------------
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [placedOrderSummary, setPlacedOrderSummary] = useState<any | null>(null);

  // --------------------------------------------------------------------------
  // Synchronous Calculations & Authoritative Price Breakdown
  // --------------------------------------------------------------------------
  const totalItemCount = cartItems.reduce((acc, item) => acc + item.qty, 0);
  const totalMRP = cartItems.reduce((acc, item) => {
    const orig = item.originalPrice && item.originalPrice > item.price ? item.originalPrice : item.price;
    return acc + orig * item.qty;
  }, 0);
  const subtotalCurrent = cartItems.reduce((acc, item) => acc + item.price * item.qty, 0);
  const retailDiscount = Math.max(0, totalMRP - subtotalCurrent);

  // Authoritative API quote values (or local fallbacks before quote is generated)
  const apiPromotionDiscount = serverQuote?.promotionDiscount != null 
    ? Number(serverQuote.promotionDiscount) 
    : couponDiscount;
  const apiDeliveryCharges = serverQuote?.deliveryCharges != null 
    ? Number(serverQuote.deliveryCharges) 
    : (standardDeliveryCharges != null ? Number(standardDeliveryCharges) : null);
  const apiTaxes = serverQuote?.taxes != null && Number(serverQuote.taxes) > 0 
    ? Number(serverQuote.taxes) 
    : null;

  // Helper for 2-decimal rounded money computation matching backend roundMoney2
  const roundMoney = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

  // Format currency with standard 2 decimal places if paise exist, or integer if whole rupees
  const formatCurrency = (val: number) => {
    const num = Number(val) || 0;
    const hasDecimals = num % 1 !== 0;
    return num.toLocaleString('en-IN', {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    });
  };

  // Total payable: strictly from serverQuote when available, else local sum
  const fallbackFinalTotal = Math.max(0, subtotalCurrent - apiPromotionDiscount + (apiDeliveryCharges ?? 0) + (apiTaxes ?? 0));
  const displayTotalPayable = roundMoney(
    serverQuote?.amountPayable != null 
      ? Number(serverQuote.amountPayable) 
      : fallbackFinalTotal
  );

  // Total savings across retail discount and promotional coupon
  const totalSavingsOverall = retailDiscount + apiPromotionDiscount;

  // Partial Payment breakdown (matches backend order.controller.js computation)
  const advancePercent = checkoutSettings.partialPaymentPercent || 25;
  const balancePercent = Math.max(0, 100 - advancePercent);
  const rawAdvance = roundMoney((displayTotalPayable * advancePercent) / 100);
  const advancePayableNow = Math.max(1, Math.min(roundMoney(displayTotalPayable - 0.01), rawAdvance));
  const balancePayableOnDelivery = roundMoney(displayTotalPayable - advancePayableNow);

  // Reusable Transparent Product Price Calculation Block
  const renderPriceCalculation = () => (
    <div className="pt-4 border-t border-slate-200 space-y-3">
      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
        <h3 className="text-xs sm:text-sm font-bold text-navy flex items-center gap-2">
          <Receipt className="w-4 h-4 text-[#A44101]" />
          <span>Price Details ({totalItemCount} {totalItemCount === 1 ? 'item' : 'items'})</span>
        </h3>
        {totalSavingsOverall > 0 && (
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/60">
            You Save ₹{totalSavingsOverall.toLocaleString()}
          </span>
        )}
      </div>

      <div className="space-y-2 text-xs">
        {/* Total MRP Value */}
        <div className="flex justify-between text-slate-500">
          <span>Total MRP</span>
          <span>₹{totalMRP.toLocaleString()}</span>
        </div>

        {/* Product / Retail Discount */}
        {retailDiscount > 0 && (
          <div className="flex justify-between text-emerald-700 font-medium">
            <span>Product Discount</span>
            <span>- ₹{retailDiscount.toLocaleString()}</span>
          </div>
        )}

        {/* Selling Subtotal */}
        <div className="flex justify-between text-slate-700 font-semibold pt-1 border-t border-slate-100">
          <span>Items Subtotal</span>
          <span className="text-navy">₹{subtotalCurrent.toLocaleString()}</span>
        </div>

        {/* Coupon Discount */}
        {apiPromotionDiscount > 0 && (
          <div className="flex justify-between text-emerald-700 font-bold">
            <span>Coupon Discount {appliedCoupon ? `(${appliedCoupon})` : ''}</span>
            <span>- ₹{apiPromotionDiscount.toLocaleString()}</span>
          </div>
        )}

        {/* Delivery Charges: hidden fee line for Same Day (always free) */}
        {!isSameDayCheckout && apiDeliveryCharges !== null && (
          <div className="flex justify-between items-center text-slate-700 pt-1 border-t border-slate-100">
            <span>Delivery Fee</span>
            <span className={apiDeliveryCharges === 0 ? "font-bold text-emerald-700" : "font-bold text-navy"}>
              {apiDeliveryCharges === 0 ? "FREE" : `₹${apiDeliveryCharges.toLocaleString()}`}
            </span>
          </div>
        )}
        {isSameDayCheckout && (
          <div className="flex justify-between items-center text-emerald-700 pt-1 border-t border-slate-100 font-bold">
            <span>Same Day Delivery</span>
            <span>Devlivery charge pay to the rider at delivery</span>
          </div>
        )}

        {/* Taxes: ONLY shown if returned by API */}
        {apiTaxes !== null && apiTaxes > 0 && (
          <div className="flex justify-between text-slate-500">
            <span>Taxes &amp; Fees</span>
            <span>₹{apiTaxes.toLocaleString()}</span>
          </div>
        )}

        {/* Final Total Payable */}
        <div className="pt-2.5 border-t border-slate-200 flex justify-between items-baseline">
          <div>
            <span className="text-sm font-bold text-navy block">Total Amount Payable</span>
            <span className="text-[10px] text-slate-400">
              {isSameDayCheckout
                ? 'Same Day · online full payment · no shipping fee'
                : apiDeliveryCharges !== null
                  ? 'Includes applicable taxes & delivery'
                  : 'Delivery calculated after address selection'}
            </span>
          </div>
          <span className="text-xl sm:text-2xl font-black text-[#A44101]">
            ₹{formatCurrency(displayTotalPayable)}
          </span>
        </div>

        {/* Partial Advance Split Breakdown when advance mode is selected */}
        {paymentMode === 'advance' && (
          <div className="p-2.5 rounded-xl bg-orange-50/60 border border-orange-200/70 space-y-1.5 text-xs">
            <div className="flex justify-between items-center text-[#A44101] font-bold">
              <span>Pay Now ({advancePercent}% Advance)</span>
              <span>₹{formatCurrency(advancePayableNow)}</span>
            </div>
            <div className="flex justify-between items-center text-slate-600 font-medium">
              <span>Balance on Delivery ({balancePercent}% COD)</span>
              <span>₹{formatCurrency(balancePayableOnDelivery)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // --------------------------------------------------------------------------
  // Mount: Auth guard — redirect to home if not logged in
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!isAuthenticated()) {
      requireAuth({ message: 'Please log in or register to proceed to checkout' });
      onBackToHome?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;

    const hydratePendingCheckout = async () => {
      if (!isAuthenticated()) {
        if (!cancelled) setPendingCheckoutReady(true);
        return;
      }

      const storedOrderId = readPendingOnlineCheckout()?.orderId || '';
      const applyRetryableOrder = (nextOrderId: string, sameDay = false) => {
        rememberPendingOnlineOrder(nextOrderId);
        setPendingSameDayOrder(sameDay);
        if (sameDay) setDeliveryMode('same_day');
        setCurrentStep(3);
      };

      try {
        if (storedOrderId) {
          const detail = await storefrontCheckoutApi.getOrderDetails(storedOrderId);
          const order = detail?.order || detail;
          const checkout = resolveCustomerCheckoutState(order);
          if (checkout.canRetryPayment) {
            if (!cancelled) applyRetryableOrder(storedOrderId, isSameDayOrderRecord(order));
            return;
          }
          clearPendingOnlineCheckout();
        }

        const list = await storefrontCheckoutApi.getMyOrders(1, 20);
        const orders = Array.isArray(list?.orders) ? list.orders : [];
        const openOrder = orders.find((order: any) => resolveCustomerCheckoutState(order).canRetryPayment);
        const openOrderId = String(openOrder?.orderId || '').trim();
        if (openOrderId && !cancelled) {
          applyRetryableOrder(openOrderId, isSameDayOrderRecord(openOrder));
        }
      } catch {
        if (storedOrderId && !cancelled) {
          rememberPendingOnlineOrder(storedOrderId);
          setCurrentStep(3);
        }
      } finally {
        if (!cancelled) setPendingCheckoutReady(true);
      }
    };

    hydratePendingCheckout();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --------------------------------------------------------------------------
  // Mount: Load Checkout Settings, Available Coupons & Customer Addresses
  // --------------------------------------------------------------------------
  useEffect(() => {
    // 1. Store Checkout Settings
    storefrontCheckoutApi.getSettings()
      .then((settings) => {
        if (settings) {
          setCheckoutSettings({
            storefront: settings.storefront || 'ecomm',
            codEnabled: settings.codEnabled !== false,
            partialPaymentEnabled: settings.partialPaymentEnabled !== false,
            partialPaymentPercent: Number(settings.partialPaymentPercent) || 25,
            standardDeliveryEnabled: settings.standardDeliveryEnabled !== false,
          });
        }
      })
      .catch(() => { });

    // 2. Available Promotional Coupons
    storefrontCheckoutApi.getAvailableCoupons()
      .then((coupons) => {
        if (Array.isArray(coupons) && coupons.length > 0) {
          setAvailableCoupons(coupons);
        }
      })
      .catch(() => { });

    // 3. Address Book Sync (strictly from API)
    storefrontAddressApi.list()
      .then((res) => {
        if (Array.isArray(res)) {
          const apiAddrs = res
            .map((a: any) => mapSavedAddress({
              ...a,
              id: String(a._id || a.id || ''),
            }));

          setAddresses(apiAddrs);

          // Auto-select default or first address if current selection is empty or not in list
          setSelectedAddressId((prev) => {
            if (prev) {
              const exists = apiAddrs.some(a => a.id === prev);
              if (exists) return prev;
            }
            const def = apiAddrs.find(a => a.isDefault) || apiAddrs[0];
            return def ? def.id : '';
          });
        } else {
          setAddresses([]);
        }
      })
      .catch(() => {
        setAddresses([]);
      });

  }, []);

  // --------------------------------------------------------------------------
  // Delivery Pincode Verification on Address Change
  // --------------------------------------------------------------------------
  const standardDeliveryOff = false;
  const standardDeliveryOn = true;

  useEffect(() => {
    if (standardDeliveryOff) {
      setDeliveryInfo(null);
      setIsDeliveryChecking(false);
      return;
    }
    const selected = addresses.find(a => a.id === selectedAddressId);
    if (selected && selected.pincode) {
      setIsDeliveryChecking(true);
      storefrontCheckoutApi.checkDelivery(selected.pincode)
        .then((result) => {
          if (result && result.isDeliverable !== false) {
            setDeliveryInfo({
              isDeliverable: true,
              estimatedDays: result.estimatedDays ? String(result.estimatedDays) : undefined,
              courierName: result.courierName ? String(result.courierName) : undefined,
              message: result.message || 'Delivery serviceable',
            });
          } else {
            setDeliveryInfo({
              isDeliverable: false,
              message: result?.message || 'Delivery unavailable for this pincode',
            });
          }
        })
        .catch(() => {
          // Do not fabricate fake estimates if API fails
          setDeliveryInfo(null);
        })
        .finally(() => {
          setIsDeliveryChecking(false);
        });
    } else {
      setDeliveryInfo(null);
    }
  }, [selectedAddressId, addresses, standardDeliveryOff]);

  // --------------------------------------------------------------------------
  // --------------------------------------------------------------------------
  // Auto-sync address to backend if stored with a temporary client ID
  // --------------------------------------------------------------------------
  const ensureAddressSavedOnServer = async (addr: CheckoutSavedAddress): Promise<string> => {
    if (isValidObjectId(addr.id)) {
      return addr.id;
    }

    const payload = buildAddressCreatePayload(addr);
    if (payload.phone.length !== 10 || payload.postalCode.length !== 6 || !payload.city || !payload.state) {
      console.warn('Auto-sync address skipped: incomplete recipient or location fields');
      return addr.id;
    }

    try {
      const serverRes = await storefrontAddressApi.create({
        ...payload,
        name: payload.fullName,
        pincode: payload.postalCode,
      });

      const realId = String(
        serverRes?._id ||
        serverRes?.id ||
        serverRes?.address?._id ||
        serverRes?.address?.id ||
        serverRes?.data?._id ||
        serverRes?.data?.id ||
        ''
      );

      if (realId && isValidObjectId(realId)) {
        setAddresses((prev) => {
          const updated = prev.map((a) => (a.id === addr.id ? { ...a, id: realId } : a));
          return updated;
        });
        setSelectedAddressId(realId);
        return realId;
      }
    } catch (err: any) {
      console.warn('Auto-sync address to backend error:', err?.message);
    }

    return addr.id;
  };

  // --------------------------------------------------------------------------
  // Same Day eligibility (after address selected)
  // --------------------------------------------------------------------------
  const resolveAddressId = async (): Promise<string | null> => {
    const selectionId = selectedAddressId || addresses[0]?.id || '';
    if (!selectionId) return null;
    let addrIdToUse = selectionId;
    if (!isValidObjectId(addrIdToUse)) {
      const addrObj = addresses.find((a) => a.id === selectionId);
      if (addrObj) {
        addrIdToUse = await ensureAddressSavedOnServer(addrObj);
      }
    }
    return isValidObjectId(addrIdToUse) ? addrIdToUse : null;
  };

  const checkSameDayEligibility = async () => {
    if (!selectedAddressId || cartItems.length === 0) {
      setSameDayEligible(false);
      setSameDayOption(DEFAULT_SAME_DAY_OPTION);
      if (deliveryMode === 'same_day') setDeliveryMode('standard');
      return;
    }

    setIsEligibilityChecking(true);
    try {
      const addrId = await resolveAddressId();
      const selectedAddr = addresses.find((a) => a.id === selectedAddressId);
      const pin = selectedAddr?.pincode || '';
      const res = await storefrontSameDayDeliveryApi.getEligibility({
        addressId: addrId || undefined,
        pincode: pin || undefined,
      });
      const eligible = Boolean(res?.eligible);
      setSameDayEligible(eligible);
      setSameDayOption(
        eligible
          ? {
              available: true,
              deliveryCharges: 0,
              etaLabel: 'Same day',
              reason: null,
            }
          : {
              available: false,
              deliveryCharges: null,
              etaLabel: null,
              reason: res?.reason || null,
            }
      );
      if (!eligible && deliveryMode === 'same_day') {
        setDeliveryMode('standard');
      }
    } catch (err: any) {
      console.warn('SDD eligibility notice:', err?.message);
      setSameDayEligible(false);
      setSameDayOption(DEFAULT_SAME_DAY_OPTION);
      if (deliveryMode === 'same_day') setDeliveryMode('standard');
    } finally {
      setIsEligibilityChecking(false);
    }
  };

  useEffect(() => {
    checkSameDayEligibility();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAddressId, addressQuoteFingerprint, cartItems.length]);

  // Same Day forces online full payment
  useEffect(() => {
    if (isSameDayCheckout && paymentMode !== 'online') {
      setPaymentMode('online');
    }
  }, [isSameDayCheckout, paymentMode]);

  // --------------------------------------------------------------------------
  // Phase 1: Two-Phase Commit - Fetch Server Authoritative Quote
  // --------------------------------------------------------------------------
  const fetchAuthoritativeQuote = async () => {
    if (pendingOnlineOrderIdRef.current) {
      setIsQuoteLoading(false);
      return;
    }
    const selectionId = selectedAddressId || addresses[0]?.id || '';
    if (!selectionId || cartItems.length === 0) {
      setIsQuoteLoading(false);
      return;
    }

    const addrIdToUse = await resolveAddressId();
    if (!addrIdToUse) {
      setIsQuoteLoading(false);
      return;
    }

    const quoteKeyAtFetch = addressQuoteFingerprint;
    setIsQuoteLoading(true);
    setQuoteError(null);

    try {
      await restoreCartItems([...cartItems]);

      if (deliveryMode === 'same_day') {
        const qRes = await storefrontSameDayDeliveryApi.quote({
          addressId: addrIdToUse,
          couponCode: appliedCoupon || undefined,
        });
        if (qRes && (qRes.quoteId || qRes.amountPayable !== undefined) && quoteKeyAtFetch === addressQuoteFingerprintRef.current) {
          setServerQuote({
            ...qRes,
            deliveryMode: 'same_day',
            deliveryCharges: 0,
            codAvailable: false,
            advanceAvailable: false,
            isDeliverable: qRes.isDeliverable !== false,
          });
          setQuotedFingerprint(quoteKeyAtFetch);
          setPaymentMode('online');
        } else if (!qRes?.quoteId) {
          setServerQuote(null);
          setQuotedFingerprint(null);
        }
      } else {
        const hint = paymentMode === 'cod' ? 'cod' : 'online';
        const plan = paymentMode === 'advance' ? 'advance' : 'full';
        const balanceColl = paymentMode === 'online' ? 'online' : 'cod';

        const qRes = await storefrontCheckoutApi.getQuote({
          addressId: addrIdToUse,
          paymentMethodHint: hint,
          paymentPlan: plan,
          paymentAdvancePercent: plan === 'advance' ? advancePercent : undefined,
          balanceCollection: balanceColl,
          couponCode: appliedCoupon || undefined,
          deliveryMode: 'standard',
        });

        if (qRes && (qRes.quoteId || qRes.amountPayable !== undefined || qRes.isDeliverable === false) && quoteKeyAtFetch === addressQuoteFingerprintRef.current) {
          const standardOn = qRes.standardDeliveryEnabled !== false;
          if (standardOn && qRes.deliveryCharges != null) {
            setStandardDeliveryCharges(Number(qRes.deliveryCharges));
          }
          setServerQuote({ ...qRes, deliveryMode: 'standard' });
          if (qRes.quoteId) setQuotedFingerprint(quoteKeyAtFetch);
          setCheckoutSettings((prev) => ({
            ...prev,
            standardDeliveryEnabled: qRes.standardDeliveryEnabled !== false,
            ...(qRes.checkoutPolicy
              ? {
                  codEnabled: qRes.checkoutPolicy.codEnabled !== false,
                  partialPaymentEnabled: qRes.checkoutPolicy.partialPaymentEnabled !== false,
                  partialPaymentPercent: Number(qRes.checkoutPolicy.partialPaymentPercent) || 25,
                }
              : {}),
          }));
        } else if (!qRes?.quoteId && qRes?.isDeliverable !== false) {
          setServerQuote(null);
          setQuotedFingerprint(null);
        }
      }
    } catch (err: any) {
      const msg = err?.message || 'Quote fetch failed';
      if (/cart is empty/i.test(msg) && cartItems.length > 0) {
        try {
          await restoreCartItems([...cartItems], true);
          if (deliveryMode === 'standard') {
            const hint = paymentMode === 'cod' ? 'cod' : 'online';
            const plan = paymentMode === 'advance' ? 'advance' : 'full';
            const balanceColl = paymentMode === 'online' ? 'online' : 'cod';
            const retryRes = await storefrontCheckoutApi.getQuote({
              addressId: addrIdToUse,
              paymentMethodHint: hint,
              paymentPlan: plan,
              paymentAdvancePercent: plan === 'advance' ? advancePercent : undefined,
              balanceCollection: balanceColl,
              couponCode: appliedCoupon || undefined,
              deliveryMode: 'standard',
            });
            if (retryRes && (retryRes.quoteId || retryRes.amountPayable !== undefined || retryRes.isDeliverable === false)) {
              setServerQuote({ ...retryRes, deliveryMode: 'standard' });
              if (retryRes.quoteId) setQuotedFingerprint(quoteKeyAtFetch);
              setQuoteError(null);
              return;
            }
          }
        } catch {
          // fall through to normal error handling
        }
      }
      setQuoteError(msg);
      setServerQuote(null);
      setQuotedFingerprint(null);
      console.warn('Quote fetch notice:', msg);
      if (deliveryMode === 'same_day') {
        setDeliveryMode('standard');
      }
    } finally {
      setIsQuoteLoading(false);
    }
  };

  useEffect(() => {
    setServerQuote(null);
    setQuotedFingerprint(null);
    setQuoteError(null);
  }, [addressQuoteFingerprint]);

  useEffect(() => {
    if (!pendingCheckoutReady) return;
    if (pendingOnlineOrderId) {
      setIsQuoteLoading(false);
      setQuoteError(null);
      return;
    }
    fetchAuthoritativeQuote();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressQuoteFingerprint, paymentMode, appliedCoupon, cartItems.length, deliveryMode, pendingCheckoutReady, pendingOnlineOrderId]);

  // Fallback to online payment if COD is disabled by backend policy
  useEffect(() => {
    if (!checkoutSettings.codEnabled && paymentMode === 'cod') {
      setPaymentMode('online');
    }
  }, [checkoutSettings.codEnabled, paymentMode]);

  // --------------------------------------------------------------------------
  // Address Handler
  // --------------------------------------------------------------------------
  const handleSaveNewAddress = async (newAddr: NewAddressData) => {
    const payload = buildAddressCreatePayload({
      name: newAddr.name,
      phone: newAddr.phone,
      address: newAddr.fullAddressString,
      city: newAddr.city,
      pincode: newAddr.pincode,
      type: newAddr.type,
      houseFlat: newAddr.houseFlat,
      areaLocality: newAddr.areaLocality,
      streetLine1: newAddr.streetLine1,
      streetLine2: newAddr.streetLine2,
      buildingNo: newAddr.buildingNo,
      floorNo: newAddr.floorNo,
      landmark: newAddr.landmark,
      state: newAddr.state,
    });

    const toLocalAddr = (id: string, isDefault = true): CheckoutSavedAddress => ({
      id,
      name: payload.fullName,
      type: payload.type,
      phone: payload.phone,
      address: newAddr.fullAddressString,
      city: payload.city,
      pincode: payload.postalCode,
      isDefault,
      houseNumber: payload.houseNumber,
      area: payload.area,
      addressLine1: payload.addressLine1,
      addressLine2: payload.addressLine2,
      building: payload.building,
      floor: payload.floor,
      landmark: payload.landmark,
      state: payload.state,
    });

    if (editingAddress) {
      const updatedAddr = toLocalAddr(editingAddress.id, editingAddress.isDefault);

      setAddresses((prev) => {
        const next = prev.map((a) => (a.id === editingAddress.id ? updatedAddr : a));
        return next;
      });

      try {
        await storefrontAddressApi.update(editingAddress.id, {
          ...payload,
          name: payload.fullName,
          pincode: payload.postalCode,
          isDefault: Boolean(editingAddress.isDefault),
        });
      } catch (err: any) {
        console.warn('Backend address update note:', err?.message);
      }

      setEditingAddress(null);
      setIsAddressModalOpen(false);
      setCurrentStep((step) => (step === 3 ? 2 : step));
      return;
    }

    const tempId = `addr-${Date.now()}`;
    const formatted = toLocalAddr(tempId, true);
    setAddresses((prev) => {
      const next = [formatted, ...prev.map((a) => ({ ...a, isDefault: false }))];
      return next;
    });
    setSelectedAddressId(tempId);
    setIsAddressModalOpen(false);

    try {
      const serverRes = await storefrontAddressApi.create({
        ...payload,
        name: payload.fullName,
        pincode: payload.postalCode,
      });

      const realId = String(
        serverRes?._id ||
        serverRes?.id ||
        serverRes?.address?._id ||
        serverRes?.address?.id ||
        serverRes?.data?._id ||
        serverRes?.data?.id ||
        ''
      );

      if (realId && isValidObjectId(realId)) {
        const realAddr = { ...formatted, id: realId };
        setAddresses((prev) => {
          const updated = prev.map((a) => (a.id === tempId ? realAddr : a));
          return updated;
        });
        setSelectedAddressId(realId);
      }
    } catch (err: any) {
      console.warn('Backend address save note:', err?.message);
    }
  };

  const handleQuantity = (id: string, delta: number) => {
    updateQty(id, delta);
  };

  const handleRemoveItem = (id: string) => {
    removeFromCart(id);
  };

  // --------------------------------------------------------------------------
  // Coupon Validation Handler
  // --------------------------------------------------------------------------
  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = couponCode.trim().toUpperCase();
    if (!cleanCode) return;

    try {
      const result = await storefrontCheckoutApi.validateCoupon({
        couponCode: cleanCode,
        useServercart: true,
        subtotal: subtotalCurrent,
      });

      if (result && (result.valid || result.discountAmount || result.discountValue)) {
        const disc = Number(result.discountAmount || result.discountValue || result.discount || 0);
        setAppliedCoupon(cleanCode);
        setCouponDiscount(disc);
        return;
      }
    } catch (err: any) {
      alert(err?.message || 'Invalid coupon code. Please try another code.');
      return;
    }

    alert('Invalid coupon code. Please try another code.');
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponDiscount(0);
    try {
      sessionStorage.removeItem('abb_applied_coupon');
      localStorage.removeItem('cart_coupon');
    } catch {}
  };

  const savePlacedOrder = (newOrder: any) => {
    try {
      const existing = JSON.parse(localStorage.getItem('abb_user_orders_v1') || '[]');
      localStorage.setItem('abb_user_orders_v1', JSON.stringify([newOrder, ...existing]));
    } catch (e) {
      console.warn(e);
    }
  };

  const recoverCheckoutQuote = async () => {
    setServerQuote(null);
    setQuotedFingerprint(null);
    setQuoteError(null);
    if (cartItems.length > 0) {
      await restoreCartItems([...cartItems], true);
    }
    await fetchAuthoritativeQuote();
  };

  const finishPaidOnlineOrder = (
    finalId: string,
    amountToPayInRupees: number,
    plan: 'full' | 'advance'
  ) => {
    forgetPendingOnlineOrder();
    const orderSummary = {
      id: finalId,
      date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      status: plan === 'advance' ? 'Partial Advance Paid' : 'Confirmed & Paid',
      statusColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      eta: hideCourierEtaOnSuccess
        ? undefined
        : deliveryInfo?.estimatedDays
          ? `Delivery in ${deliveryInfo.estimatedDays} Days`
          : undefined,
      isSameDay: hideCourierEtaOnSuccess,
      total: serverQuote?.amountPayable ?? displayTotalPayable,
      advancePaid: amountToPayInRupees,
      balanceDue: plan === 'advance' ? balancePayableOnDelivery : 0,
      itemCount: cartItems.length,
      trackingStep: 1,
      paymentMethod: plan === 'advance'
        ? `Advance Paid (${advancePercent}% via Razorpay, ₹${formatCurrency(balancePayableOnDelivery)} COD Balance)`
        : 'Razorpay Online (UPI / Card / Netbanking Verified)',
      items: cartItems.map((item) => ({
        title: item.title,
        image: item.image,
        price: item.price,
        qty: item.qty,
      })),
    };

    savePlacedOrder(orderSummary);
    setPlacedOrderSummary(orderSummary);
    setOrderId(finalId);
    setOrderPlaced(true);
    clearCart();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resumePendingOnlinePayment = async (
    resumeOrderId: string,
    customer: { name: string; email: string; phone: string }
  ) => {
    rememberPendingOnlineOrder(resumeOrderId);
    setCurrentStep(3);
    setQuoteError(null);

    try {
      const init = await storefrontCheckoutApi.retryPendingPayment(resumeOrderId);
      const razorpayOrder = init?.razorpayOrder;
      if (!razorpayOrder?.id) {
        throw new Error(init?.message || 'Could not start payment.');
      }
      const amountToPayInRupees =
        Number(razorpayOrder.amount) > 0
          ? roundMoney(Number(razorpayOrder.amount) / 100)
          : displayTotalPayable;
      const plan = String(init?.paymentSplitMode || '').toLowerCase() === 'advance' ? 'advance' : 'full';

      await storefrontCheckoutApi.processRazorpayPayment({
        orderId: resumeOrderId,
        razorpayOrder,
        amount: amountToPayInRupees,
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        onSuccess: (verifiedRes) => {
          finishPaidOnlineOrder(verifiedRes?.order?.orderId || resumeOrderId, amountToPayInRupees, plan);
        },
        onFailure: (err) => {
          toast.error(
            err?.message ||
              `Payment was not completed. You can retry payment for order #${resumeOrderId}.`,
            {
              id: `rzp-fail-${resumeOrderId}`,
              position: 'top-center',
              duration: 6000,
            }
          );
        },
        onDismiss: () => {
          toast(
            `Payment pending for order #${resumeOrderId}. You can complete payment here before the payment window ends.`,
            {
              id: `rzp-dismiss-${resumeOrderId}`,
              position: 'top-center',
              icon: 'ℹ️',
              duration: 7000,
            }
          );
        },
      });
    } catch (err: any) {
      const code = String(err?.code || '');
      const msg = String(err?.message || '');
      if (code === 'PAYMENT_WINDOW_EXPIRED' || /payment window/i.test(msg)) {
        forgetPendingOnlineOrder();
        await recoverCheckoutQuote();
        toast.error('The payment window for the previous order has ended. Review checkout and place the order again.');
        setCurrentStep(2);
        return;
      }
      toast.error(msg || 'Could not resume payment. Please try again.');
    }
  };

  // --------------------------------------------------------------------------
  // Phase 2, 3 & 4: Place Order Execution (Two-Phase Commit + Razorpay)
  // --------------------------------------------------------------------------
  const handlePlaceOrder = async () => {
    const resumeOrderId = pendingOnlineOrderIdRef.current;
    if (!resumeOrderId && cartItems.length === 0) return;
    if (!resumeOrderId && (addresses.length === 0 || !selectedAddressId)) {
      setIsAddressModalOpen(true);
      return;
    }

    const selectedAddr = addresses.find((a) => a.id === selectedAddressId);
    const customer = {
      name: selectedAddr?.name || 'Customer',
      email: localStorage.getItem('abb_user_profile_email') || 'customer@store.com',
      phone: selectedAddr?.phone || '9876543210',
    };

    setIsPlacingOrder(true);

    try {
      if (resumeOrderId) {
        await resumePendingOnlinePayment(resumeOrderId, customer);
        return;
      }
      const usingSameDay = deliveryMode === 'same_day';
      const plan = usingSameDay ? 'full' : paymentMode === 'advance' ? 'advance' : 'full';
      const paymentMethod = usingSameDay ? 'online' : paymentMode === 'cod' ? 'cod' : 'online';
      const balanceCollection = usingSameDay ? 'online' : paymentMode === 'online' ? 'online' : 'cod';

      // Step A: Ensure we have a valid MongoDB Address ID
      let effectiveAddressId = selectedAddressId;
      if (!isValidObjectId(effectiveAddressId) && selectedAddr) {
        effectiveAddressId = await ensureAddressSavedOnServer(selectedAddr);
      }

      if (!isValidObjectId(effectiveAddressId)) {
        alert('Please select or add a valid delivery address to proceed.');
        setIsPlacingOrder(false);
        setIsAddressModalOpen(true);
        return;
      }

      // Step B: Ensure we have a valid Quote
      let activeQuote = serverQuote;
      let lastQuoteErr: string | null = null;
      if (!activeQuote?.quoteId) {
        try {
          await restoreCartItems([...cartItems]);
          if (usingSameDay) {
            activeQuote = await storefrontSameDayDeliveryApi.quote({
              addressId: effectiveAddressId,
              couponCode: appliedCoupon || undefined,
            });
            if (activeQuote?.quoteId) {
              setServerQuote({
                ...activeQuote,
                deliveryMode: 'same_day',
                deliveryCharges: 0,
                codAvailable: false,
                advanceAvailable: false,
              });
            }
          } else {
            activeQuote = await storefrontCheckoutApi.getQuote({
              addressId: effectiveAddressId,
              paymentMethodHint: paymentMethod,
              paymentPlan: plan,
              paymentAdvancePercent: plan === 'advance' ? advancePercent : undefined,
              balanceCollection,
              couponCode: appliedCoupon || undefined,
              deliveryMode: 'standard',
            });
            if (activeQuote?.quoteId || activeQuote?.isDeliverable === false) {
              setServerQuote({ ...activeQuote, deliveryMode: 'standard' });
            }
          }
        } catch (quoteErr: any) {
          const qMsg = quoteErr?.message || '';
          if (/cart is empty/i.test(qMsg) && cartItems.length > 0 && !usingSameDay) {
            try {
              await restoreCartItems([...cartItems], true);
              activeQuote = await storefrontCheckoutApi.getQuote({
                addressId: effectiveAddressId,
                paymentMethodHint: paymentMethod,
                paymentPlan: plan,
                paymentAdvancePercent: plan === 'advance' ? advancePercent : undefined,
                balanceCollection,
                couponCode: appliedCoupon || undefined,
                deliveryMode: 'standard',
              });
              if (activeQuote?.quoteId || activeQuote?.isDeliverable === false) {
                setServerQuote({ ...activeQuote, deliveryMode: 'standard' });
              }
            } catch (retryErr: any) {
              lastQuoteErr = retryErr?.message || qMsg;
              setQuoteError(lastQuoteErr);
            }
          } else {
            lastQuoteErr = qMsg || null;
            setQuoteError(lastQuoteErr);
          }
          console.warn('Quote generation error:', lastQuoteErr);
        }
      }

      const isBlocked = activeQuote?.isDeliverable === false && !/same day/i.test(activeQuote?.message || '');
      if (isBlocked) {
        alert(activeQuote?.message || 'Delivery is not available for this address.');
        setIsPlacingOrder(false);
        return;
      }

      if (!activeQuote?.quoteId || quotedFingerprint !== addressQuoteFingerprint) {
        alert(checkoutQuoteFailureMessage(lastQuoteErr || quoteError));
        setIsPlacingOrder(false);
        return;
      }

      // Step C: Confirm quote (SDD or standard)
      let sddCreatePayload: Record<string, unknown> | null = null;
      try {
        if (usingSameDay) {
          const confirmed = await storefrontSameDayDeliveryApi.confirm({
            quoteId: activeQuote.quoteId,
          });
          sddCreatePayload = (confirmed?.next?.payload as Record<string, unknown>) || null;
        } else {
          await storefrontCheckoutApi.confirmQuote({
            quoteId: activeQuote.quoteId,
            paymentMethod,
            paymentPlan: plan,
            paymentAdvancePercent: plan === 'advance' ? advancePercent : undefined,
            balanceCollection,
          });
        }
      } catch (confirmErr: any) {
        const pendingFromConfirm = pendingOrderIdFromApiError(confirmErr);
        if (confirmErr?.code === 'PENDING_ONLINE_CHECKOUT' && pendingFromConfirm) {
          await resumePendingOnlinePayment(pendingFromConfirm, customer);
          return;
        }
        const confirmMsg = confirmErr?.message || '';
        if (/quote not found or inactive|quote expired|quote is stale|already used/i.test(confirmMsg)) {
          await recoverCheckoutQuote();
          setCurrentStep(2);
          toast.error('Checkout totals were refreshed. Please review and continue.');
          return;
        }
        setServerQuote(null);
        setQuotedFingerprint(null);
        setQuoteError(confirmMsg);
        setCurrentStep(2);
        alert(checkoutQuoteFailureMessage(confirmMsg));
        return;
      }

      // Step D: Place Order (POST /api/orders/items with Idempotency-Key & x-storefront)
      const orderIntentPayload = isGift ? {
        isGift: true,
        recipientName: giftRecipient.trim() || 'Gift Recipient',
        recipientPhone: selectedAddr?.phone || '9876543210',
        deliveryAddress: selectedAddr?.address || 'Pan-India',
        giftMessage: giftMessage.trim() || 'Best wishes from Mehta Mart!',
        occasion: giftOccasion,
        includeCard: true,
        packagingTheme: 'Classic Saffron Gold'
      } : undefined;

      const orderPayload = usingSameDay
        ? {
            addressId: String(
              (sddCreatePayload?.addressId as string) || effectiveAddressId
            ),
            paymentMethod: String(
              (sddCreatePayload?.paymentMethod as string) || 'online'
            ),
            onlinePaymentMode: String(
              (sddCreatePayload?.onlinePaymentMode as string) || 'full'
            ),
            quoteId: String((sddCreatePayload?.quoteId as string) || activeQuote.quoteId),
            deliveryMode: 'same_day' as const,
            couponCode:
              (sddCreatePayload?.couponCode as string | undefined) ||
              appliedCoupon ||
              undefined,
            orderIntent: orderIntentPayload,
          }
        : {
            addressId: effectiveAddressId,
            paymentMethod,
            onlinePaymentMode: plan === 'advance' ? 'advance' : 'full',
            balanceCollection,
            paymentAdvancePercent: plan === 'advance' ? advancePercent : undefined,
            quoteId: activeQuote.quoteId,
            couponCode: appliedCoupon || undefined,
            orderIntent: orderIntentPayload,
          };

      const orderRes = await storefrontCheckoutApi.createOrder(orderPayload);

      const orderData = orderRes?.order || orderRes;
      const createdOrderId = orderRes?.orderId || orderData?.orderId || orderData?.orderNumber;
      if (!createdOrderId) {
        alert('Order could not be created. Please try again.');
        setIsPlacingOrder(false);
        return;
      }
      const razorpayOrder = orderRes?.razorpayOrder || orderData?.razorpayOrder;
      if (paymentMode !== 'cod') {
        rememberPendingOnlineOrder(createdOrderId);
      }
      if (orderRes?.razorpayError) {
        if (paymentMode !== 'cod') {
          await resumePendingOnlinePayment(createdOrderId, customer);
          return;
        }
        alert('Payment initiation: ' + (orderRes?.razorpayErrorDetail?.description || orderRes?.message || 'Could not initiate Razorpay payment.'));
        setIsPlacingOrder(false);
        return;
      }

      // ----------------------------------------------------------------------
      // Scenario 1: Cash on Delivery (cod)
      // ----------------------------------------------------------------------
      if (paymentMode === 'cod') {
        const orderSummary = {
          id: createdOrderId,
          date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          status: 'Confirmed (COD)',
          statusColor: 'text-amber-700 bg-amber-50 border-amber-200',
          eta: hideCourierEtaOnSuccess
            ? undefined
            : deliveryInfo?.estimatedDays
              ? `Delivery in ${deliveryInfo.estimatedDays} Days`
              : undefined,
          isSameDay: hideCourierEtaOnSuccess,
          total: activeQuote?.amountPayable ?? displayTotalPayable,
          balanceDue: activeQuote?.amountPayable ?? displayTotalPayable,
          itemCount: cartItems.length,
          trackingStep: 1,
          paymentMethod: 'Cash on Delivery (Pay at doorstep)',
          items: cartItems.map((item) => ({
            title: item.title,
            image: item.image,
            price: item.price,
            qty: item.qty,
          })),
        };

        savePlacedOrder(orderSummary);
        setPlacedOrderSummary(orderSummary);
        setOrderId(createdOrderId);
        setOrderPlaced(true);
        clearCart();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // ----------------------------------------------------------------------
      // Scenario 2: Online Payment via Razorpay Modal & Verification
      // ----------------------------------------------------------------------
      const amountToPayInRupees = plan === 'advance'
        ? (razorpayOrder?.amount ? roundMoney(Number(razorpayOrder.amount) / 100) : advancePayableNow)
        : (activeQuote?.amountPayable != null ? roundMoney(Number(activeQuote.amountPayable)) : displayTotalPayable);

      if (!razorpayOrder?.id) {
        await resumePendingOnlinePayment(createdOrderId, customer);
        return;
      }

      await storefrontCheckoutApi.processRazorpayPayment({
        orderId: createdOrderId,
        razorpayOrder,
        amount: amountToPayInRupees,
        customerName: customer.name,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        onSuccess: (verifiedRes) => {
          finishPaidOnlineOrder(
            verifiedRes?.order?.orderId || createdOrderId,
            amountToPayInRupees,
            plan === 'advance' ? 'advance' : 'full'
          );
        },
        onFailure: (err) => {
          toast.error(
            err?.message ||
              `Payment was not completed. You can retry payment for order #${createdOrderId}.`,
            {
              id: `rzp-fail-${createdOrderId}`,
              position: 'top-center',
              duration: 6000,
            }
          );
        },
        onDismiss: () => {
          toast(
            `Payment pending for order #${createdOrderId}. You can complete payment here before the payment window ends.`,
            {
              id: `rzp-dismiss-${createdOrderId}`,
              position: 'top-center',
              icon: 'ℹ️',
              duration: 7000,
            }
          );
        },
      });

    } catch (error: any) {
      const pendingFromError = pendingOrderIdFromApiError(error);
      if (error?.code === 'PENDING_ONLINE_CHECKOUT' && pendingFromError) {
        await resumePendingOnlinePayment(pendingFromError, customer);
        return;
      }
      const msg = String(error?.message || '');
      if (/same_day_unavailable|same day delivery is no longer available|SAME_DAY/i.test(msg)) {
        setDeliveryMode('standard');
        alert('Same day delivery is no longer available. Standard delivery has been selected — please review charges and try again.');
      } else if (/quote not found or inactive|quote expired|already used/i.test(msg)) {
        await recoverCheckoutQuote();
        setCurrentStep(2);
        toast.error('Checkout totals were refreshed. Please review and continue.');
      } else {
        alert('Checkout error: ' + (msg || 'Failed to place order. Please try again.'));
      }
    } finally {
      setIsPlacingOrder(false);
    }
  };

  // --------------------------------------------------------------------------
  // Post-Order Lifecycle Actions: Navigation & Balance Payment
  // --------------------------------------------------------------------------
  const handleTrackShipment = () => {
    if (onViewOrders) {
      onViewOrders(orderId);
    } else if (typeof window !== 'undefined') {
      window.location.href = orderId ? `/order?order=${encodeURIComponent(orderId)}` : '/orders';
    }
  };

  return (
    <div className="bg-stone-50/50 min-h-screen py-6 sm:py-10 animate-fadeIn">
      <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 space-y-6">

        {/* ------------------------------------------------------------------ */}
        {/* TOP BAR & STEP PROGRESS WIZARD (Visible when cart has items)       */}
        {/* ------------------------------------------------------------------ */}
        {!orderPlaced && (cartItems.length > 0 || Boolean(pendingOnlineOrderId)) && (
          <div className="space-y-6">
            {/* Header: Back button, Store branding, Items count & total */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-200/80">
              <button
                type="button"
                onClick={handleHeaderBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 hover:text-navy transition-all shadow-2xs cursor-pointer active:scale-98"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{currentStep === 1 ? 'Back to Store' : currentStep === 2 ? 'Back to Order' : 'Back to Address'}</span>
              </button>

              <div className="text-center">
                <h1 className="text-base sm:text-lg font-black text-navy tracking-tight">
                  Mehta Mart
                </h1>
                <p className="text-[11px] font-semibold text-slate-500">
                  {cartItems.reduce((acc, i) => acc + i.qty, 0)} {cartItems.reduce((acc, i) => acc + i.qty, 0) === 1 ? 'item' : 'items'} • ₹{displayTotalPayable}
                </p>
              </div>

              <div className="w-24 sm:w-28 flex justify-end" />
            </div>

            {/* Step Wizard Bar (Step 1 ORDER, Step 2 DELIVERY, Step 3 PAYMENT) */}
            <div className="max-w-xl mx-auto px-4 py-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between relative">
                {/* Connecting Line Track */}
                <div className="absolute top-[18px] left-10 right-10 h-0.5 bg-slate-200 -z-0" />
                {/* Active Progress Line */}
                <div
                  className="absolute top-[18px] left-10 h-0.5 bg-[#A44101] transition-all duration-300 -z-0"
                  style={{
                    width: currentStep === 1 ? '0%' : currentStep === 2 ? '50%' : 'calc(100% - 5rem)',
                  }}
                />

                {[
                  { step: 1, label: 'ORDER' },
                  { step: 2, label: 'DELIVERY' },
                  { step: 3, label: 'PAYMENT' },
                ].map((s) => {
                  const isActive = currentStep === s.step;
                  const isCompleted = currentStep > s.step;
                  return (
                    <button
                      key={s.step}
                      type="button"
                      onClick={() => {
                        if (s.step < currentStep) {
                          setCurrentStep(s.step as 1 | 2 | 3);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        } else if (s.step === 2 && currentStep === 1) {
                          handleProceedToStep2();
                        } else if (s.step === 3 && currentStep === 2) {
                          handleProceedToStep3();
                        }
                      }}
                      className="flex flex-col items-center gap-1.5 relative z-10 bg-white px-3 cursor-pointer group focus:outline-none"
                    >
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs transition-all ${isActive
                          ? 'bg-[#A44101] text-white ring-4 ring-[#A44101]/20 shadow-md scale-105'
                          : isCompleted
                            ? 'bg-[#A44101] text-white'
                            : 'bg-slate-100 text-slate-400 group-hover:bg-slate-200'
                          }`}
                      >
                        {isCompleted ? <Check className="w-4 h-4 stroke-[3]" /> : s.step}
                      </div>
                      <span
                        className={`text-[10px] sm:text-[11px] font-extrabold tracking-wider uppercase transition-colors ${isActive
                          ? 'text-[#A44101]'
                          : isCompleted
                            ? 'text-navy font-bold'
                            : 'text-slate-400'
                          }`}
                      >
                        {s.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}


        {/* ------------------------------------------------------------------ */}
        {/* VIEW A: ORDER CONFIRMATION & POST-ORDER LIFECYCLE                   */}
        {/* ------------------------------------------------------------------ */}
        {orderPlaced ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-2xl mx-auto bg-white rounded-3xl p-6 sm:p-10 border border-slate-200 shadow-xl text-center space-y-6"
          >
            <div className="w-20 h-20 rounded-full bg-[#A44101]/10 border-4 border-[#A44101]/20 flex items-center justify-center text-[#A44101] mx-auto shadow-sm">
              <CheckCircle2 className="w-12 h-12" />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-black uppercase tracking-wider text-[#A44101] bg-[#A44101]/10 px-3 py-1 rounded-full">
                {placedOrderSummary?.status || 'Order Confirmed'}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-navy">
                Thank You for Your Order!
              </h1>
              <p className="text-sm text-slate-500">
                Authoritative Order ID: <span className="font-bold text-navy">{orderId}</span>
              </p>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                {placedOrderSummary?.isSameDay || hideCourierEtaOnSuccess
                  ? 'Payment verified. Your same day order is confirmed.'
                  : 'Payment and quote commitment verified. Confirmation SMS and tracking details have been generated for your order.'}
              </p>
            </div>

            {/* Breakdown card */}
            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 text-left space-y-2.5 text-xs">
              {placedOrderSummary?.eta && !placedOrderSummary?.isSameDay && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Estimated Delivery:</span>
                  <span className="font-bold text-navy">{placedOrderSummary.eta}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Status:</span>
                <span className="font-bold text-[#A44101]">
                  {placedOrderSummary?.paymentMethod || 'Paid Online (Razorpay Verified)'}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-2">
                <span className="text-slate-500">Total Order Value:</span>
                <span className="font-black text-navy text-sm">₹{placedOrderSummary?.total || displayTotalPayable}</span>
              </div>

              {placedOrderSummary?.balanceDue > 0 && (
                <div className="flex justify-between items-center p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 mt-2">
                  <div>
                    <span className="font-bold block">Remaining Balance Due on Delivery:</span>
                    <span className="text-[11px] text-amber-700">Collect via Cash or QR at doorstep</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black">₹{placedOrderSummary.balanceDue}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Post-Order Lifecycle Action Bar */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleTrackShipment}
                className="w-full py-3 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-navy font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-98"
              >
                <Truck className="w-4 h-4 text-[#A44101]" />
                <span>Track Live Courier</span>
              </button>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (onViewOrders) {
                    onViewOrders(orderId);
                  } else if (typeof window !== 'undefined') {
                    window.location.href = orderId ? `/order?order=${encodeURIComponent(orderId)}` : '/orders';
                  } else {
                    onBackToHome?.();
                  }
                }}
                className="w-full sm:w-auto px-8 py-3 rounded-xl bg-navy hover:bg-navy-light text-white font-bold text-xs uppercase tracking-wider transition-colors shadow-md cursor-pointer"
              >
                View in My Orders
              </button>
              <button
                type="button"
                onClick={onBackToHome}
                className="w-full sm:w-auto px-6 py-3 rounded-xl border border-slate-300 hover:bg-stone-50 text-navy font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                Back to Store
              </button>
            </div>
          </motion.div>
        ) : cartItems.length === 0 && !pendingOnlineOrderId ? (
          /* Empty Cart State */
          <div className="text-center py-16 px-4 bg-white rounded-3xl border border-slate-200 max-w-md mx-auto shadow-soft">
            <h2 className="text-xl font-bold text-navy">Your Cart is Empty</h2>
            <p className="text-xs text-mutedGray mt-2">Add items to proceed to checkout</p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={onBackToHome}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-navy text-white text-xs font-bold uppercase tracking-wider hover:bg-navy-light cursor-pointer"
              >
                Start Shopping
              </button>
              {onGoToWishlist && (
                <button
                  type="button"
                  onClick={onGoToWishlist}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl border border-slate-300 text-navy text-xs font-bold hover:bg-stone-50 cursor-pointer"
                >
                  View Saved Wishlist
                </button>
              )}
            </div>
          </div>
        ) : (
          /* ---------------------------------------------------------------- */
          /* VIEW B: 3-STEP CHECKOUT WIZARD & AUTHORITATIVE PRICE DETAILS     */
          /* ---------------------------------------------------------------- */
          <div className="w-full space-y-6">

              {/* ============================================================ */}
              {/* STEP 1: REVIEW ORDER (Products, Quantities, Coupons, Coins)   */}
              {/* ============================================================ */}
              {currentStep === 1 && (
                <motion.div
                  key="step1"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-soft space-y-5">
                    {/* Header */}
                    <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#A44101] text-white flex items-center justify-center font-black text-xs shadow-xs">
                          1
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-navy">Review Order</h2>
                          <p className="text-xs text-slate-500">
                            Adjust quantities or remove items, then apply a coupon if you have one.
                          </p>
                        </div>
                      </div>
                      <span className="hidden sm:inline-flex text-xs font-bold text-[#A44101] bg-[#A44101]/10 px-2.5 py-0.5 rounded-full border border-[#A44101]/25">
                        {cartItems.length} {cartItems.length === 1 ? 'Item' : 'Items'} in Bag
                      </span>
                    </div>

                    {/* Cart Items List */}
                    <div className="divide-y divide-slate-100">
                      {cartItems.map((item) => (
                        <div key={item.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                            <StorefrontProductImage
                              src={item.image}
                              alt={item.title}
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-slate-200 shrink-0 overflow-hidden"
                              imgClassName="w-full h-full object-cover"
                            />
                            <div className="min-w-0">
                              <span className="text-[9px] font-bold text-[#A44101] uppercase tracking-wider block truncate">
                                {item.category && !/^[0-9a-fA-F]{24}$/.test(item.category) ? item.category : 'Electronics & Audio'}
                              </span>
                              <h4 className="text-xs sm:text-sm font-bold text-navy line-clamp-1">
                                {item.title}
                              </h4>
                              {item.productCode && (
                                <p className="text-[11px] font-mono text-slate-400 mt-0.5">{item.productCode}</p>
                              )}
                              {item.variantLabel && (
                                <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.variantLabel}</p>
                              )}
                              <div className="flex items-baseline gap-2 mt-1">
                                <span className="text-sm sm:text-base font-black text-navy">
                                  ₹{item.price * item.qty}
                                </span>
                                {item.originalPrice > item.price && (
                                  <span className="text-xs text-slate-400 line-through">
                                    ₹{item.originalPrice * item.qty}
                                  </span>
                                )}
                                {item.qty > 1 && (
                                  <span className="text-[10px] text-slate-500 font-semibold">
                                    (₹{item.price} each)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Quantity Controls & Delete Button */}
                          <div className="flex items-center gap-3.5 self-end sm:self-center shrink-0">
                            <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden bg-stone-50">
                              <button
                                type="button"
                                onClick={() => handleQuantity(item.id, -1)}
                                className="p-1.5 sm:p-2 hover:bg-stone-200 text-slate-700 cursor-pointer transition-colors"
                                title="Decrease Quantity"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-3 sm:px-3.5 text-xs font-bold text-navy">
                                {item.qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleQuantity(item.id, 1)}
                                className="p-1.5 sm:p-2 hover:bg-stone-200 text-slate-700 cursor-pointer transition-colors"
                                title="Increase Quantity"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer"
                              title="Remove Item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Coupons & Loyalty Baba Coins */}
                    <div className="pt-4 border-t border-slate-100 space-y-4">
                      {/* Coupon Code Input */}
                      <form onSubmit={handleApplyCoupon} className="space-y-2">
                        <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-[#A44101]" />
                          <span>Have a Coupon or Promo Code?</span>
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={couponCode}
                            onChange={(e) => setCouponCode(e.target.value)}
                            placeholder={availableCoupons.length > 0 ? `e.g. ${availableCoupons.map((c: any) => c.code).slice(0, 3).join(', ')}` : "Enter coupon code"}
                            className="flex-1 px-3.5 py-2 text-xs uppercase font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-[#A44101] bg-white"
                          />
                          {appliedCoupon ? (
                            <button
                              type="button"
                              onClick={handleRemoveCoupon}
                              className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors shadow-2xs"
                            >
                              Remove
                            </button>
                          ) : (
                            <button
                              type="submit"
                              className="px-5 py-2 bg-navy hover:bg-navy-light text-white font-bold text-xs rounded-xl cursor-pointer transition-colors shadow-2xs"
                            >
                              Apply
                            </button>
                          )}
                        </div>

                        {appliedCoupon && (
                          <span className="block text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Coupon code "{appliedCoupon}" applied! Saved ₹{couponDiscount}.</span>
                          </span>
                        )}

                        {/* Available Coupon Chips */}
                        {availableCoupons.length > 0 && !appliedCoupon && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="text-[11px] text-slate-500 font-semibold">Available offers:</span>
                            {availableCoupons.slice(0, 4).map((cp: any) => (
                              <button
                                key={cp.code || cp.id}
                                type="button"
                                onClick={() => {
                                  setCouponCode(cp.code);
                                  setAppliedCoupon(cp.code);
                                  setCouponDiscount(cp.discountValue || 100);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#A44101] text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                Use {cp.code}
                              </button>
                            ))}
                          </div>
                        )}
                      </form>

                      {/* Proper Product Price Calculation & Authoritative Breakdown */}
                      {renderPriceCalculation()}

                    </div>

                    {/* Step 1 Footer CTA */}
                    <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={onBackToHome}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-stone-50 text-slate-600 font-bold text-xs transition-colors cursor-pointer"
                      >
                        ← Continue Shopping
                      </button>
                      <button
                        type="button"
                        onClick={handleProceedToStep2}
                        className="w-full sm:w-auto px-7 py-3 rounded-xl bg-[#A44101] hover:bg-[#8C3701] text-white font-extrabold text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer flex items-center justify-center gap-2 active:scale-98"
                      >
                        <span>Proceed to Delivery Address</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* ============================================================ */}
              {/* STEP 2: CONFIRMING DELIVERY ADDRESS                          */}
              {/* ============================================================ */}
              {currentStep === 2 && (
                <motion.div
                  key="step2"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-soft space-y-5">
                    {/* Header */}
                    <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#A44101] text-white flex items-center justify-center font-black text-xs shadow-xs">
                          2
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-navy">Confirm Delivery Address</h2>
                          <p className="text-xs text-slate-500">
                            Where should we deliver your order? Select or add a delivery location.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAddress(null);
                          setIsAddressModalOpen(true);
                        }}
                        className="text-xs font-bold text-[#A44101] hover:text-[#8C3701] flex items-center gap-1.5 cursor-pointer bg-[#A44101]/10 hover:bg-[#A44101]/15 px-3 py-1.5 rounded-xl transition-all active:scale-98"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add New Address</span>
                      </button>
                    </div>

                    {/* Address List */}
                    {addresses.length === 0 ? (
                      <div className="py-8 px-4 border-2 border-dashed border-stone-200 rounded-2xl bg-stone-50/70 text-center flex flex-col items-center justify-center space-y-3">
                        <div className="w-12 h-12 rounded-full bg-[#A44101]/10 text-[#A44101] flex items-center justify-center">
                          <MapPin className="w-6 h-6 stroke-[2.2]" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-navy">No Delivery Address Added</h4>
                          <p className="text-xs text-slate-500 mt-1 max-w-sm">
                            Please add your delivery address so we can check courier turnaround and calculate authoritative quotes.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAddress(null);
                            setIsAddressModalOpen(true);
                          }}
                          className="px-5 py-2.5 rounded-xl bg-[#A44101] hover:bg-[#8C3701] text-white text-xs font-bold transition-all shadow-sm flex items-center gap-2 cursor-pointer active:scale-98"
                        >
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                          <span>Add Delivery Address</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5 w-full">
                        {addresses.map((addr) => {
                          const isSelected = addr.id === (selectedAddressId || addresses[0]?.id);

                          return (
                            <div
                              key={addr.id}
                              onClick={() => handleSelectAddress(addr.id)}
                              className={`w-full px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl border-2 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 relative group ${
                                isSelected
                                  ? 'border-[#A44101] bg-orange-50/25 shadow-xs ring-1 ring-[#A44101]/20'
                                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                              }`}
                            >
                              {/* Left Side: Radio Selector + Name, Badges & Compact Address */}
                              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 transition-colors ${
                                  isSelected ? 'border-[#A44101] bg-[#A44101]' : 'border-slate-300 bg-white group-hover:border-slate-400'
                                }`}>
                                  {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs sm:text-sm font-bold text-navy truncate">
                                      {addr.name}
                                    </span>
                                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-stone-100 text-slate-700">
                                      {addr.type || 'Home'}
                                    </span>
                                    {addr.isDefault && (
                                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                                        Default
                                      </span>
                                    )}
                                  </div>

                                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-1 sm:line-clamp-2 leading-snug">
                                    {addr.address}, {addr.city} - <strong className="text-navy font-semibold">{addr.pincode}</strong>
                                  </p>
                                </div>
                              </div>

                              {/* Right Side: Phone & Edit Button */}
                              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                                <div className="text-[11px] sm:text-xs text-slate-500 font-medium">
                                  <span>Phone: <strong className="text-slate-800">{addr.phone}</strong></span>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingAddress(addr);
                                    setIsAddressModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#A44101] hover:bg-orange-50 border border-slate-200 transition-colors cursor-pointer"
                                  title="Edit Address"
                                  aria-label="Edit Address"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Same Day vs Standard (when pincode eligible) */}
                    {selectedAddressId && (isEligibilityChecking || sameDayEligible) && (
                      <div className="pt-1">
                        {isEligibilityChecking ? (
                          <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs font-semibold">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#A44101]" />
                            <span>Checking same day eligibility for this pincode…</span>
                          </div>
                        ) : (
                          <CheckoutShippingSpeedCards
                            selected={deliveryMode}
                            standardCharges={standardDeliveryCharges}
                            sameDayOption={sameDayOption}
                            standardEnabled={checkoutSettings.standardDeliveryEnabled !== false}
                            disabled={isQuoteLoading}
                            onSelect={(mode) => setDeliveryMode(mode)}
                          />
                        )}
                      </div>
                    )}

                    {/* Courier Serviceability Banner (standard only) */}
                    {!isSameDayCheckout && (isDeliveryChecking ? (
                      <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs font-semibold">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#A44101]" />
                        <span>Verifying pincode courier serviceability &amp; delivery speed...</span>
                      </div>
                    ) : standardDeliveryOn && deliveryInfo && deliveryInfo.isDeliverable !== false && (
                      <div className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                        <div className="flex items-center gap-2.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>
                            {deliveryInfo.message || 'Delivery Serviceable'}
                            {deliveryInfo.estimatedDays ? ` (${deliveryInfo.estimatedDays} business days)` : ''}
                          </span>
                        </div>
                        <span className="text-[10px] bg-emerald-200/60 text-emerald-900 px-2.5 py-0.5 rounded-full uppercase font-bold">
                          Serviceable
                        </span>
                      </div>
                    ))}

                    {pendingOnlineOrderId && (
                      <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 text-xs font-semibold">
                        Payment is pending for order #{pendingOnlineOrderId}. Complete payment to continue. A second order will not be created.
                      </div>
                    )}

                    {quoteError && selectedAddressId && !pendingOnlineOrderId && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                        {checkoutQuoteFailureMessage(quoteError)}
                      </div>
                    )}

                    {/* Proper Product Price Calculation & Authoritative Breakdown */}
                    {renderPriceCalculation()}

                    {/* Step 2 Footer Navigation */}
                    <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentStep(1);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-stone-50 text-slate-600 font-bold text-xs transition-colors cursor-pointer"
                      >
                        ← Back to Order Review
                      </button>
                      <button
                        type="button"
                        onClick={handleProceedToStep3}
                        disabled={
                          !pendingCheckoutReady ||
                          isQuoteLoading ||
                          (!pendingOnlineOrderId && !isQuoteFreshForAddress) ||
                          (!pendingOnlineOrderId && serverQuote?.isDeliverable === false && !/same day/i.test(serverQuote?.message || ''))
                        }
                        className="w-full sm:w-auto px-7 py-3 rounded-xl bg-[#A44101] hover:bg-[#8C3701] text-white font-extrabold text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer flex items-center justify-center gap-2 active:scale-98 disabled:opacity-50 disabled:pointer-events-none"
                      >
                        <span>Proceed to Payment Method</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* ============================================================ */}
              {/* STEP 3: MODE OF PAYMENT (Razorpay, Partial Advance, COD)     */}
              {/* ============================================================ */}
              {currentStep === 3 && (
                <motion.div
                  key="step3"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  {/* Selected Address Summary Pill */}
                  {selectedAddressId && (
                    <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 text-[#A44101] flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Delivering to
                          </span>
                          <p className="font-bold text-navy truncate">
                            {addresses.find(a => a.id === selectedAddressId)?.name} • {addresses.find(a => a.id === selectedAddressId)?.city} ({addresses.find(a => a.id === selectedAddressId)?.pincode})
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentStep(2);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#A44101] font-bold text-xs transition-colors cursor-pointer shrink-0"
                      >
                        Change Address
                      </button>
                    </div>
                  )}

                  <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-soft space-y-5">
                    {/* Header */}
                    <div className="flex items-center gap-3 pb-3.5 border-b border-slate-100">
                      <div className="w-8 h-8 rounded-full bg-[#A44101] text-white flex items-center justify-center font-black text-xs shadow-xs">
                        3
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-navy">Select Mode of Payment</h2>
                        <p className="text-xs text-slate-500">
                          {isSameDayCheckout
                            ? 'Same Day requires full online payment (no COD or advance).'
                            : 'Instant Razorpay UPI, Advance Split, or Cash on Delivery.'}
                        </p>
                      </div>
                    </div>

                    {pendingOnlineOrderId && (
                      <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 text-xs font-semibold">
                        Payment is pending for order #{pendingOnlineOrderId}. Pay now to complete this order. Closing Razorpay will keep the same order available for retry.
                      </div>
                    )}

                    {isSameDayCheckout && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                        Same Day delivery selected — pay the full amount online. Shipping fee is free.
                      </div>
                    )}

                    <div className="space-y-3">
                      {/* OPTION 1: Full Online Payment via Razorpay */}
                      <label className={`p-4 rounded-xl border-2 flex flex-col gap-3 cursor-pointer transition-all ${paymentMode === 'online' ? 'border-[#A44101] bg-orange-50/20 shadow-2xs' : 'border-slate-200 hover:border-slate-300'
                        }`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="paymentMode"
                              checked={paymentMode === 'online'}
                              onChange={() => setPaymentMode('online')}
                              className="text-[#A44101] focus:ring-[#A44101] accent-[#A44101]"
                            />
                            <div className="flex items-center gap-2">
                              <QrCode className="w-5 h-5 text-[#A44101]" />
                              <span className="text-xs font-bold text-navy">Instant UPI &amp; Cards (Razorpay Gateway)</span>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                            100% Instant Confirmation
                          </span>
                        </div>

                        {paymentMode === 'online' && (
                          <div className="pl-6 pt-1 text-[11px] text-slate-500 space-y-1">
                            <p>Supports Google Pay, PhonePe, Paytm, BHIM, Visa, RuPay, MasterCard, and NetBanking.</p>
                          </div>
                        )}
                      </label>

                      {/* OPTION 2: Partial Payment — hidden for Same Day */}
                      {!isSameDayCheckout && checkoutSettings.partialPaymentEnabled && (
                        <label className={`p-4 rounded-xl border-2 flex items-center justify-between cursor-pointer transition-all ${paymentMode === 'advance' ? 'border-[#A44101] bg-orange-50/20 shadow-2xs' : 'border-slate-200 hover:border-slate-300'
                          }`}>
                          <div className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="paymentMode"
                              checked={paymentMode === 'advance'}
                              onChange={() => setPaymentMode('advance')}
                              className="text-[#A44101] focus:ring-[#A44101] accent-[#A44101]"
                            />
                            <div className="w-9 h-9 rounded-lg bg-[#A44101]/10 flex items-center justify-center shrink-0">
                              <CreditCard className="w-5 h-5 text-[#A44101]" />
                            </div>
                            <div>
                              <span className="text-xs font-bold text-navy block">
                                Pay {advancePercent}% Online Now
                              </span>
                              <span className="text-[11px] text-slate-500">
                                Pay ₹{formatCurrency(advancePayableNow)} now • Balance ₹{formatCurrency(balancePayableOnDelivery)} COD on delivery
                              </span>
                            </div>
                          </div>
                        </label>
                      )}

                      {/* OPTION 3: Full COD — hidden for Same Day (online full only) */}
                      {!isSameDayCheckout && checkoutSettings.codEnabled && (
                        <label className={`p-4 rounded-xl border-2 flex items-center justify-between cursor-pointer transition-all ${paymentMode === 'cod' ? 'border-[#A44101] bg-orange-50/20 shadow-2xs' : 'border-slate-200 hover:border-slate-300'
                          }`}>
                          <div className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="paymentMode"
                              checked={paymentMode === 'cod'}
                              onChange={() => setPaymentMode('cod')}
                              className="text-[#A44101] focus:ring-[#A44101] accent-[#A44101]"
                            />
                            <div className="flex items-center gap-2">
                              <Truck className="w-5 h-5 text-[#A44101]" />
                              <div>
                                <span className="text-xs font-bold text-navy block">Cash on Delivery (Full COD)</span>
                                <span className="text-[10px] text-slate-500">Pay 100% cash when order arrives at doorstep</span>
                              </div>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500">
                            ₹0 Extra Fee
                          </span>
                        </label>
                      )}
                    </div>

                    {/* Gift Intent Feature */}
                    <div className="pt-4 border-t border-slate-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <Gift className="w-4 h-4 text-[#A44101]" />
                          <div>
                            <span className="text-xs font-bold text-navy block">Send as a Gift?</span>
                            <span className="text-[11px] text-slate-500 capitalize">Add personal greeting message &amp; gift note</span>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={isGift}
                          onChange={(e) => setIsGift(e.target.checked)}
                          className="w-4 h-4 text-[#A44101] rounded cursor-pointer accent-[#A44101]"
                        />
                      </div>

                      {isGift && (
                        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs animate-fadeIn">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-bold mb-1 text-slate-700">Recipient Name</label>
                              <input
                                type="text"
                                value={giftRecipient}
                                onChange={(e) => setGiftRecipient(e.target.value)}
                                placeholder="e.g. Priya Sharma"
                                className="w-full p-2 bg-white rounded-lg border border-slate-300 focus:border-[#A44101] focus:outline-none text-xs"
                              />
                            </div>
                            <div>
                              <label className="block font-bold mb-1 text-slate-700">Occasion</label>
                              <select
                                value={giftOccasion}
                                onChange={(e) => setGiftOccasion(e.target.value)}
                                className="w-full p-2 bg-white rounded-lg border border-slate-300 focus:border-[#A44101] focus:outline-none text-xs"
                              >
                                <option>Birthday</option>
                                <option>Anniversary</option>
                                <option>Diwali / Festival</option>
                                <option>Wedding</option>
                                <option>Thank You</option>
                              </select>
                            </div>
                          </div>
                          <div>
                            <label className="block font-bold mb-1 text-slate-700">Gift Card Message</label>
                            <textarea
                              rows={2}
                              value={giftMessage}
                              onChange={(e) => setGiftMessage(e.target.value)}
                              placeholder="Write your wishes here..."
                              className="w-full p-2 bg-white rounded-lg border border-slate-300 focus:border-[#A44101] focus:outline-none text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Proper Product Price Calculation & Authoritative Breakdown */}
                    {renderPriceCalculation()}

                    {/* Step 3 Footer Navigation & Order Placement */}
                    <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentStep(2);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-stone-50 text-slate-600 font-bold text-xs transition-colors cursor-pointer"
                      >
                        ← Back to Address
                      </button>

                      <button
                        type="button"
                        onClick={handlePlaceOrder}
                        disabled={isPlacingOrder || (!pendingOnlineOrderId && isQuoteLoading)}
                        className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-[#A44101] hover:bg-[#8C3701] text-white font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer active:scale-98 disabled:opacity-75"
                      >
                        {isPlacingOrder ? (
                          <span className="flex items-center gap-2">
                            <RefreshCw className="w-4 h-4 animate-spin text-white" />
                            <span>Confirming Order...</span>
                          </span>
                        ) : pendingOnlineOrderId ? (
                          <>
                            <CreditCard className="w-4 h-4 text-white" />
                            <span>Complete payment • Order #{pendingOnlineOrderId}</span>
                          </>
                        ) : paymentMode === 'cod' ? (
                          <>
                            <ShieldCheck className="w-4 h-4 text-white" />
                            <span>Place Order (Cash on Delivery) • ₹{formatCurrency(displayTotalPayable)}</span>
                          </>
                        ) : paymentMode === 'advance' ? (
                          <>
                            <CreditCard className="w-4 h-4 text-white" />
                            <span>Pay Advance via Razorpay • ₹{formatCurrency(advancePayableNow)}</span>
                          </>
                        ) : (
                          <>
                            <CreditCard className="w-4 h-4 text-white" />
                            <span>Pay with Razorpay • ₹{formatCurrency(displayTotalPayable)}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

          </div>
        )}

      </div>

      {/* 2-Step Add Address Modal Popup */}
      <AddAddressModal
        isOpen={isAddressModalOpen}
        onClose={() => {
          setIsAddressModalOpen(false);
          setEditingAddress(null);
        }}
        onSaveAddress={handleSaveNewAddress}
        initialValues={editingAddress ? {
          name: editingAddress.name,
          phone: editingAddress.phone,
          pincode: editingAddress.pincode,
          city: editingAddress.city,
          state: editingAddress.state,
          type: editingAddress.type,
          houseFlat: editingAddress.houseNumber,
          areaLocality: editingAddress.area,
          streetLine1: editingAddress.addressLine1 || editingAddress.address,
          streetLine2: editingAddress.addressLine2,
          buildingNo: editingAddress.building,
          floorNo: editingAddress.floor,
          landmark: editingAddress.landmark,
        } : undefined}
      />
    </div>
  );
};
