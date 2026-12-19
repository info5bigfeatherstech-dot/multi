import React, { useState, useEffect } from "react";
import {
  PackageCheck,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Send,
  Upload,
  FileText,
  X,
} from "lucide-react";
import {
  apiClient,
  normalizeApiError,
  loadRazorpayScript,
} from "../api/client";

const MAX_KYC_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_KYC_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

interface BecomeDropshipperPageProps {
  onBackToStore?: () => void;
  onGoToContact?: () => void;
}

export const BecomeDropshipperPage: React.FC<BecomeDropshipperPageProps> = ({
  onBackToStore,
  onGoToContact,
}) => {
  const [subscriptionInfo, setSubscriptionInfo] = useState({
    amount: 800,
    years: 1,
  });
  const [showForm, setShowForm] = useState(() => {
    if (typeof window !== "undefined") {
      return window.location.pathname
        .toLowerCase()
        .includes("/become-dropshipper/apply");
    }
    return false;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRequestId, setSubmittedRequestId] = useState<string | null>(
    null,
  );

  // 1. Applicant Details
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  // 2. Business & Operations
  const [businessName, setBusinessName] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [monthlyEstimatedPurchase, setMonthlyEstimatedPurchase] = useState("");
  const [sellingPlaceFrom, setSellingPlaceFrom] = useState("");
  const [sellingZoneCity, setSellingZoneCity] = useState("");
  const [haveShop, setHaveShop] = useState(false);
  // 3. Address Verification
  const [permanentAddress, setPermanentAddress] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  // 4. Verification Documents (KYC)
  const [idProofFile, setIdProofFile] = useState<File | null>(null);
  const [businessProofFile, setBusinessProofFile] = useState<File | null>(null);

  useEffect(() => {
    let isMounted = true;
    apiClient
      .get("/dropshipper/auth/subscription-settings")
      .then((res) => {
        if (isMounted && res.data?.settings) {
          setSubscriptionInfo({
            amount: res.data.settings.subscriptionAmountInr || 800,
            years: res.data.settings.subscriptionYears || 1,
          });
        }
      })
      .catch(() => {
        // Fallback default is ₹800 / 1 year
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const onPop = () => {
      setShowForm(
        window.location.pathname
          .toLowerCase()
          .includes("/become-dropshipper/apply"),
      );
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const handleOpenForm = () => {
    setSubmitError(null);
    setShowForm(true);
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "/become-dropshipper/apply");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  void handleOpenForm;

  const handleBackToPlan = () => {
    setShowForm(false);
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "/become-dropshipper");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleKycFileSelect = (
    file: File | undefined,
    setter: React.Dispatch<React.SetStateAction<File | null>>,
  ) => {
    if (!file) return;
    if (!ALLOWED_KYC_TYPES.includes(file.type)) {
      setSubmitError(
        "Only JPG, PNG, WEBP, or PDF files are allowed for KYC documents.",
      );
      return;
    }
    if (file.size > MAX_KYC_FILE_BYTES) {
      setSubmitError("Each KYC document must be 5MB or smaller.");
      return;
    }
    setSubmitError(null);
    setter(file);
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const cleanPhone = phone.replace(/\D/g, "").slice(-10);
    const cleanWhatsapp = whatsappNumber.replace(/\D/g, "").slice(-10);
    if (
      !fullName.trim() ||
      !email.trim() ||
      cleanPhone.length !== 10 ||
      cleanWhatsapp.length !== 10
    ) {
      setSubmitError(
        "Please enter your full legal name, valid email, and 10-digit Mobile & WhatsApp numbers.",
      );
      return;
    }
    if (
      !productCategory.trim() ||
      !monthlyEstimatedPurchase.trim() ||
      !sellingPlaceFrom.trim() ||
      !sellingZoneCity.trim()
    ) {
      setSubmitError(
        "Please fill in all required Business & Operations fields.",
      );
      return;
    }
    if (
      !permanentAddress.trim() ||
      !businessAddress.trim() ||
      !deliveryAddress.trim()
    ) {
      setSubmitError("Please fill in all three Address Verification fields.");
      return;
    }
    if (!idProofFile || !businessProofFile) {
      setSubmitError(
        "Please upload both ID Proof (Aadhaar / PAN Card) and Business / Address Proof.",
      );
      return;
    }

    const basePayload = {
      kind: "registration" as const,
      fullName: fullName.trim(),
      email: email.trim(),
      phone: cleanPhone,
      whatsappNumber: cleanWhatsapp,
      businessName: businessName.trim() || undefined,
      productCategory: productCategory.trim(),
      monthlyEstimatedPurchase: Number(monthlyEstimatedPurchase) || 0,
      sellingPlaceFrom: sellingPlaceFrom.trim(),
      sellingZoneCity: sellingZoneCity.trim(),
      haveShop,
      permanentAddress: permanentAddress.trim(),
      businessAddress: businessAddress.trim(),
      deliveryAddress: deliveryAddress.trim(),
      subscriptionAmountInr: subscriptionInfo.amount,
      subscriptionYears: subscriptionInfo.years,
    };

    const formData = new FormData();
    Object.entries(basePayload).forEach(([key, val]) => {
      if (val !== undefined && val !== null) {
        formData.append(key, String(val));
      }
    });
    formData.append("idProof", idProofFile);
    formData.append("businessAddressProof", businessProofFile);

    setIsSubmitting(true);
    try {
      const startRes = await apiClient.post(
        "/dropshipper/auth/register/start",
        {
          fullName: basePayload.fullName,
          email: basePayload.email,
          phone: basePayload.phone,
          whatsappNumber: basePayload.whatsappNumber,
          businessName: basePayload.businessName,
          permanentAddress: basePayload.permanentAddress,
          haveShop: basePayload.haveShop,
          businessAddress: basePayload.businessAddress,
          deliveryAddress: basePayload.deliveryAddress,
          sellingPlaceFrom: basePayload.sellingPlaceFrom,
          sellingZoneCity: basePayload.sellingZoneCity,
          productCategory: basePayload.productCategory,
          monthlyEstimatedPurchase: basePayload.monthlyEstimatedPurchase,
        },
      );

      if (startRes.data?.alreadyPaid && startRes.data?.requestId) {
        setSubmittedRequestId(String(startRes.data.requestId));
        return;
      }

      const payRes = await apiClient.post(
        "/dropshipper/auth/register/create-payment",
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );
      const payData = payRes.data || {};
      const requestId = String(payData.requestId || payData.request?.id || "");
      const keyId = payData.razorpay?.keyId || payData.razorpayKeyId;
      const orderId = payData.razorpay?.orderId || payData.razorpayOrder?.id;
      const amount = payData.razorpay?.amount || payData.razorpayOrder?.amount;
      const currency =
        payData.razorpay?.currency || payData.razorpayOrder?.currency || "INR";

      if (!requestId || !keyId || !orderId) {
        throw new Error("Payment order configuration missing from server");
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !(window as any).Razorpay) {
        throw new Error("Could not load Razorpay Checkout script");
      }

      const verified = await new Promise<any>((resolve, reject) => {
        const rzp = new (window as any).Razorpay({
          key: keyId,
          amount,
          currency,
          name: "Mehta Mart Dropship",
          description: "Dropshipper registration payment",
          order_id: orderId,
          prefill: {
            name: basePayload.fullName,
            email: basePayload.email,
            contact: basePayload.phone,
          },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verifyRes = await apiClient.post(
                "/dropshipper/auth/register/verify-payment",
                {
                  requestId,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                },
              );
              resolve(verifyRes.data);
            } catch (verifyErr) {
              reject(verifyErr);
            }
          },
          modal: {
            ondismiss: () =>
              reject(new Error("Payment window closed before verification")),
          },
        });
        rzp.open();
      });

      const createdId =
        verified?.request?.id || verified?.requestId || requestId;
      setSubmittedRequestId(String(createdId));
    } catch (err: any) {
      setSubmitError(
        normalizeApiError(err) ||
          err?.message ||
          "Could not submit dropshipper application",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBack = (e: React.MouseEvent) => {
    e.preventDefault();
    if (onBackToStore) {
      onBackToStore();
    } else {
      window.history.pushState(null, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  const handleContact = (e: React.MouseEvent) => {
    e.preventDefault();
    if (onGoToContact) {
      onGoToContact();
    } else {
      window.history.pushState(null, "", "/contact");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  if (showForm) {
    return (
      <div className="min-h-[75vh] bg-slate-50/70 py-10 sm:py-14 px-4 sm:px-6 lg:px-8 font-sans antialiased selection:bg-[#A44101] selection:text-white">
        <div className="max-w-3xl mx-auto w-full">
          <div className="flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={handleBackToPlan}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A44101] hover:text-[#8C3701] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Dropshipper Overview</span>
            </button>
            <span className="text-[11px] font-bold text-slate-500">
              Plan: ₹{subscriptionInfo.amount} / {subscriptionInfo.years} year
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
            {submittedRequestId ? (
              <div className="py-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                    Application Submitted
                  </span>
                  <h2 className="text-xl font-black text-navy mt-2">
                    Your Dropshipper Request Has Been Sent!
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-md mx-auto">
                    Reference ID:{" "}
                    <strong className="font-mono text-navy">
                      {submittedRequestId}
                    </strong>
                    . Our admin team will review your details in the Dropshipper
                    KYC Requests panel and contact you shortly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBack}
                  className="px-5 py-2.5 rounded-xl bg-navy hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Back to Store
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitApplication} className="space-y-7">
                {submitError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    {submitError}
                  </div>
                )}

                {/* 1. Applicant Details */}
                <section className="space-y-4">
                  <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
                    <span className="w-7 h-7 rounded-full bg-[#A44101] text-white text-xs font-black flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div>
                      <h2 className="text-sm sm:text-base font-black text-navy">
                        Applicant Details
                      </h2>
                      <p className="text-xs text-slate-500">
                        Primary contact person and authorization credentials
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Full Legal Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Priya Sharma"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@business.com"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Mobile Number (10 digits) *
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="98765 43210"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        WhatsApp Number (10 digits) *
                      </label>
                      <input
                        type="tel"
                        required
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        placeholder="98765 43210"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                  </div>
                </section>

                {/* 2. Business & Operations */}
                <section className="space-y-4">
                  <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
                    <span className="w-7 h-7 rounded-full bg-[#A44101] text-white text-xs font-black flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div>
                      <h2 className="text-sm sm:text-base font-black text-navy">
                        Business &amp; Operations
                      </h2>
                      <p className="text-xs text-slate-500">
                        Your store channels, categories, and monthly sourcing
                        projections
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-navy mb-1">
                        Store / Brand / Firm Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g. Elegance Jewels or Instagram Page Name"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Target Jewelry Category *
                      </label>
                      <input
                        type="text"
                        required
                        value={productCategory}
                        onChange={(e) => setProductCategory(e.target.value)}
                        placeholder="e.g. Earrings, Necklaces, Kundan Sets"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Monthly Estimated Purchase (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        value={monthlyEstimatedPurchase}
                        onChange={(e) =>
                          setMonthlyEstimatedPurchase(e.target.value)
                        }
                        placeholder="e.g. 50000"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Selling Place From (State / City) *
                      </label>
                      <input
                        type="text"
                        required
                        value={sellingPlaceFrom}
                        onChange={(e) => setSellingPlaceFrom(e.target.value)}
                        placeholder="e.g. Gujarat / Surat"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Target Selling Zone / City *
                      </label>
                      <input
                        type="text"
                        required
                        value={sellingZoneCity}
                        onChange={(e) => setSellingZoneCity(e.target.value)}
                        placeholder="e.g. All India / Metro cities"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={haveShop}
                      onChange={(e) => setHaveShop(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#A44101] focus:ring-[#A44101]"
                    />
                    <div>
                      <span className="block text-xs font-bold text-navy">
                        I operate a physical retail shop or showroom
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        Check this if you have an offline showroom, boutique, or
                        commercial retail outlet.
                      </span>
                    </div>
                  </label>
                </section>

                {/* 3. Address Verification */}
                <section className="space-y-4">
                  <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
                    <span className="w-7 h-7 rounded-full bg-[#A44101] text-white text-xs font-black flex items-center justify-center shrink-0">
                      3
                    </span>
                    <div>
                      <h2 className="text-sm sm:text-base font-black text-navy">
                        Address Verification
                      </h2>
                      <p className="text-xs text-slate-500">
                        Locations for supplier verification, invoices, and
                        sample deliveries
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Permanent Residential Address *
                      </label>
                      <textarea
                        required
                        rows={2}
                        value={permanentAddress}
                        onChange={(e) => setPermanentAddress(e.target.value)}
                        placeholder="House / Flat No., Street, Landmark, City, State, PIN"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Business / Office Address *
                      </label>
                      <textarea
                        required
                        rows={2}
                        value={businessAddress}
                        onChange={(e) => setBusinessAddress(e.target.value)}
                        placeholder="Shop / Office / Commercial Address, City, State, PIN"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy mb-1">
                        Delivery / Return Warehouse Address *
                      </label>
                      <textarea
                        required
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Default address for returns, test sample units or exchanges"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-navy focus:border-[#A44101] focus:outline-none"
                      />
                    </div>
                  </div>
                </section>

                {/* 4. Verification Documents (KYC) */}
                <section className="space-y-4">
                  <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
                    <span className="w-7 h-7 rounded-full bg-[#A44101] text-white text-xs font-black flex items-center justify-center shrink-0">
                      4
                    </span>
                    <div>
                      <h2 className="text-sm sm:text-base font-black text-navy">
                        Verification Documents (KYC)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Upload government-issued identification &amp; proof of
                        address (JPG, PNG, PDF up to 5MB)
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* ID Proof */}
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-2">
                      <div className="text-xs font-bold text-navy">
                        ID Proof (Aadhaar / PAN Card) *
                      </div>
                      {idProofFile ? (
                        <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-navy font-semibold truncate">
                            <FileText className="w-3.5 h-3.5 text-[#A44101] shrink-0" />
                            <span className="truncate">{idProofFile.name}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setIdProofFile(null)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                            aria-label="Remove ID proof"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center py-4 px-3 rounded-lg bg-white border border-slate-200 hover:border-[#A44101] cursor-pointer transition-colors text-center">
                          <Upload className="w-5 h-5 text-[#A44101] mb-1.5" />
                          <span className="text-xs font-bold text-navy">
                            Upload Aadhaar or PAN Card
                          </span>
                          <span className="text-[11px] text-slate-400 mt-0.5">
                            JPG, PNG, WEBP or PDF (Max 5MB)
                          </span>
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,.pdf"
                            onChange={(e) =>
                              handleKycFileSelect(
                                e.target.files?.[0],
                                setIdProofFile,
                              )
                            }
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    {/* Business / Address Proof */}
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-2">
                      <div className="text-xs font-bold text-navy">
                        Business / Address Proof (GST / Utility Bill) *
                      </div>
                      {businessProofFile ? (
                        <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-navy font-semibold truncate">
                            <FileText className="w-3.5 h-3.5 text-[#A44101] shrink-0" />
                            <span className="truncate">
                              {businessProofFile.name}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setBusinessProofFile(null)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                            aria-label="Remove business proof"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center py-4 px-3 rounded-lg bg-white border border-slate-200 hover:border-[#A44101] cursor-pointer transition-colors text-center">
                          <Upload className="w-5 h-5 text-[#A44101] mb-1.5" />
                          <span className="text-xs font-bold text-navy">
                            Upload GST, Bill or Rent Agreement
                          </span>
                          <span className="text-[11px] text-slate-400 mt-0.5">
                            JPG, PNG, WEBP or PDF (Max 5MB)
                          </span>
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,.pdf"
                            onChange={(e) =>
                              handleKycFileSelect(
                                e.target.files?.[0],
                                setBusinessProofFile,
                              )
                            }
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </section>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 px-6 rounded-xl bg-[#A44101] hover:bg-[#8C3701] text-white text-xs sm:text-sm font-black transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Submitting Request...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Submit Dropshipper Request</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[65vh] bg-slate-50/70 flex flex-col justify-center px-4 sm:px-6 lg:px-8 py-12 sm:py-16 font-sans antialiased selection:bg-[#A44101] selection:text-white">
      <div className="max-w-xl mx-auto w-full">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-8 sm:p-10 shadow-sm text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#A44101] via-[#8C3701] to-[#A44101]" />

          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#A44101]/10 border border-[#A44101]/25 text-[11px] font-black tracking-wider text-[#A44101] uppercase mb-5">
            <PackageCheck className="w-3.5 h-3.5 text-[#A44101]" />
            <span>B2B Dropshipping · Launching Soon</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-navy tracking-tight mb-3">
            Dropshipper Program Launching Soon
          </h1>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto mb-6">
            We are putting the final touches on our B2B partner portal. Soon you
            can resell our trending catalog with zero inventory risk and direct
            Pan-India dispatch.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 mb-8">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] font-bold text-navy">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A44101]" />
              <span>10,000+ Ready SKUs</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] font-bold text-navy">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A44101]" />
              <span>Direct B2B Rates</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] font-bold text-navy">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A44101]" />
              <span>Pan-India Dispatch</span>
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-navy hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Store</span>
            </button>
            <button
              type="button"
              onClick={handleContact}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-[#A44101]/30 bg-[#A44101]/5 hover:bg-[#A44101]/10 text-[#A44101] text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <span>Contact Support</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
    // <div className="min-h-[60vh] bg-slate-50/70 flex flex-col justify-center px-4 sm:px-6 lg:px-8 py-12 sm:py-16 font-sans antialiased selection:bg-[#A44101] selection:text-white">
    //   <div className="max-w-2xl mx-auto w-full">
    //     {/* Brand Eyebrow */}
    //     <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A44101]/10 border border-[#A44101]/25 text-[11px] font-black tracking-wider text-[#A44101] uppercase mb-3">
    //       <PackageCheck className="w-3.5 h-3.5 text-[#A44101]" />
    //       <span>Mehta Mart · B2B DROPSHIP</span>
    //     </div>

    //     {/* Title */}
    //     <h1 className="text-3xl sm:text-4xl font-black text-navy tracking-tight mb-3">
    //       Become a Dropshipper
    //     </h1>

    //     {/* Description */}
    //     <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6 max-w-xl">
    //       Partner with Mehta Mart to sell our trending catalog with zero inventory risk.
    //       Open the official dropshipper portal to register, pay your annual partnership fee,
    //       and start fulfilling orders nationwide.
    //     </p>

    //     {/* Key Partner Benefits */}
    //     <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
    //       <div className="flex items-center gap-2 p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
    //         <CheckCircle2 className="w-4 h-4 text-[#A44101] shrink-0" />
    //         <span className="text-xs font-bold text-navy">10,000+ Ready SKUs</span>
    //       </div>
    //       <div className="flex items-center gap-2 p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
    //         <CheckCircle2 className="w-4 h-4 text-[#A44101] shrink-0" />
    //         <span className="text-xs font-bold text-navy">Pan-India Dispatch</span>
    //       </div>
    //       <div className="flex items-center gap-2 p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
    //         <CheckCircle2 className="w-4 h-4 text-[#A44101] shrink-0" />
    //         <span className="text-xs font-bold text-navy">Direct B2B Pricing</span>
    //       </div>
    //     </div>

    //     {/* Plan Subscription Card */}
    //     <div className="rounded-2xl border border-[#A44101]/20 bg-white p-6 sm:p-7 shadow-xs hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 relative overflow-hidden">
    //       <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#A44101] via-[#8C3701] to-[#A44101]" />

    //       <div className="space-y-1.5">
    //         <div className="flex items-center gap-2">
    //           <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
    //             Annual Partner Subscription
    //           </span>
    //           <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#A44101]/10 text-[#A44101] border border-[#A44101]/20">
    //             Official Access
    //           </span>
    //         </div>
    //         <div className="flex items-baseline gap-1.5 text-navy">
    //           <span className="text-3xl sm:text-4xl font-black tracking-tight text-[#A44101]">
    //             ₹{subscriptionInfo.amount}
    //           </span>
    //           <span className="text-sm font-bold text-slate-500">
    //             /{subscriptionInfo.years} year
    //           </span>
    //         </div>
    //         <p className="text-xs text-slate-500 pt-0.5">
    //           Continue on the dropshipper portal to complete onboarding and activate your partner account.
    //         </p>
    //       </div>

    //       <button
    //         type="button"
    //         onClick={handleOpenForm}
    //         className="px-6 py-3.5 rounded-xl bg-[#A44101] hover:bg-[#8C3701] text-white text-sm font-bold shadow-xs hover:shadow-md transition-all cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap active:scale-98"
    //       >
    //         <span>Become a Dropshipper</span>
    //         <ArrowRight className="w-4 h-4" />
    //       </button>
    //     </div>

    //     {/* Bottom Navigation Links */}
    //     <div className="mt-8 flex items-center gap-3 text-xs font-bold text-[#A44101]">
    //       <button
    //         type="button"
    //         onClick={handleBack}
    //         className="hover:text-[#8C3701] hover:underline cursor-pointer inline-flex items-center gap-1.5 transition-colors"
    //       >
    //         <ArrowLeft className="w-3.5 h-3.5" />
    //         <span>Back to shop</span>
    //       </button>
    //       <span className="text-slate-300">·</span>
    //       <button
    //         type="button"
    //         onClick={handleContact}
    //         className="hover:text-[#8C3701] hover:underline cursor-pointer transition-colors"
    //       >
    //         Contact support
    //       </button>
    //     </div>
    //   </div>
    // </div>
  );
};
