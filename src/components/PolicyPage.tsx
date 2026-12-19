import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react";
import { ANNOUNCEMENT_DATA } from "../data/storeData";

export type PolicyType =
  | "return-refund"
  | "cancellation"
  | "privacy"
  | "shipping"
  | "terms";

interface PolicyPageProps {
  policyType: PolicyType;
  onBack: () => void;
  onSelectPolicy?: (type: PolicyType) => void;
}

interface PolicyBlock {
  type: "paragraph" | "subheading" | "bullets";
  text?: string;
  items?: string[];
}

interface PolicySection {
  id: string;
  heading: string;
  blocks: PolicyBlock[];
}

interface PolicyConfig {
  badge: string;
  title: string;
  shortLabel: string;
  updatedAt: string;
  sections: PolicySection[];
}

const SUPPORT_EMAIL = ANNOUNCEMENT_DATA.email;

const POLICIES: Record<PolicyType, PolicyConfig> = {
  "return-refund": {
    badge: "RETURNS & REFUNDS",
    title: "Return & Refund",
    shortLabel: "Return & Refund",
    updatedAt: "December 2026",
    sections: [
      {
        id: "eligible-reasons",
        heading: "Eligible Return Reasons",
        blocks: [
          {
            type: "paragraph",
            text: "Returns are accepted only for the following reasons:",
          },
          {
            type: "bullets",
            items: ["Damaged item received", "Wrong item delivered"],
          },
          {
            type: "paragraph",
            text: "Returns for other reasons (including change of mind) are not covered under this policy unless explicitly approved by Mehta Mart.",
          },
        ],
      },
      {
        id: "request-window",
        heading: "Return Request Window & Mandatory Proofs",
        blocks: [
          {
            type: "paragraph",
            text: "Return requests must be raised within 24 hours from the date and time of delivery. Requests raised after this period may be rejected.",
          },
          { type: "subheading", text: "Required evidence:" },
          {
            type: "bullets",
            items: [
              "Unboxing video (mandatory): required for every return request",
              "Start with the sealed / packed parcel as received",
              "Record continuously start → end (no cuts or edits)",
              "Clearly show the damaged or wrong item",
              "Random, edited, partial, or unrelated videos are not accepted",
              "Image proofs (mandatory): 1 to 3 clear photos of the issue",
              "Issue message: briefly describe what is damaged or wrong",
            ],
          },
          {
            type: "paragraph",
            text: "If sufficient or valid proof is not provided, the request may be rejected.",
          },
        ],
      },
      {
        id: "review-process",
        heading: "Review Process & Reverse Pickup",
        blocks: [
          {
            type: "paragraph",
            text: "Every return request is reviewed by our support/admin team. After review, the request will be either approved or rejected (with a rejection reason). Mehta Mart reserves the right to request additional information before a final decision.",
          },
          {
            type: "paragraph",
            text: "Once approved, a reverse pickup is initiated through our courier partner. Customer must ensure the product is packed securely and ready for pickup. Pickup timelines depend on courier serviceability and local operations.",
          },
        ],
      },
      {
        id: "refund-eligibility",
        heading: "Refund Eligibility & Processing",
        blocks: [
          {
            type: "paragraph",
            text: "A return is considered completed only when the item is received back at our warehouse and verified. If the returned item does not match the approved return condition/reason, Mehta Mart may partially or fully deny refund.",
          },
          {
            type: "paragraph",
            text: "For Online-Paid Orders: Refund is processed via original payment gateway/method (Razorpay-supported flow). Once initiated, credit timeline depends on the customer's bank/payment provider (typically 5–10 business days).",
          },
          {
            type: "paragraph",
            text: "For COD Orders: Refunds are not auto-processed through payment gateway. Refund for COD orders, where applicable, is handled via separate support-assisted method (e.g., bank transfer/UPI after verification).",
          },
        ],
      },
      {
        id: "rto-failed-delivery",
        heading: "RTO / Failed Delivery (Non-Delivery)",
        blocks: [
          {
            type: "paragraph",
            text: "If an order cannot be delivered and is returned to our warehouse (RTO — Return to Origin), it is treated differently from a customer return request.",
          },
          {
            type: "subheading",
            text: "RTO may occur in cases including but not limited to:",
          },
          {
            type: "bullets",
            items: [
              "Customer unavailable at delivery address",
              "Customer refused to accept the shipment at delivery",
              "Incorrect or incomplete delivery address",
              "Multiple failed delivery attempts by the courier partner",
            ],
          },
          {
            type: "paragraph",
            text: "Important: RTO is not the same as a return request for damaged or wrong items. RTO applies when delivery itself could not be completed.",
          },
          { type: "subheading", text: "Refund Rules for RTO Orders:" },
          {
            type: "bullets",
            items: [
              "Partial Prepaid + COD Balance Orders: If the order was placed with a partial online payment and the remaining amount as Cash on Delivery (COD), and the order is marked RTO (including customer refusal at delivery), no refund will be issued against the online part-payment. The collected advance may be used to recover forward shipping, RTO handling, and related operational costs.",
              "Full COD Orders (no online amount collected): No online refund is applicable, as no online payment was collected for the order.",
              "Minimum Order Value for RTO Refund (₹100): RTO refunds are not applicable when the order value is below ₹100. For this rule, order value means the payable order amount used for RTO assessment (item/cart value plus applicable forward shipping charges). This minimum applies to fully online prepaid orders as well. If the order value is below ₹100, no Razorpay RTO refund will be issued.",
              "100% Online Prepaid Orders (eligible only when the ₹100 minimum is met): Refund may be processed only after the product is received back at our warehouse and verified. The refund amount will be calculated after deducting applicable charges, including: Original forward shipping charges, Return to Origin (RTO) / reverse logistics charges, and Applicable platform/payment handling fees.",
              "Minimum Net Refund after Deductions (₹20): After the deductions above, if the remaining net refundable amount is below ₹20, no refund will be issued. If deductions exceed or equal the refundable amount, no refund will be issued. Any remaining eligible amount of ₹20 or more will be refunded via the original online payment method (Razorpay-supported flow). Credit timeline depends on the customer's bank/payment provider (typically 5–10 business days).",
            ],
          },
          {
            type: "paragraph",
            text: "For RTO-related assistance, contact support with your Order ID.",
          },
        ],
      },
      {
        id: "non-returnable",
        heading: "Non-Returnable / Rejection Conditions",
        blocks: [
          {
            type: "subheading",
            text: "Return request may be rejected in cases including but not limited to:",
          },
          {
            type: "bullets",
            items: [
              "Incorrect or insufficient proof",
              "Video is not a complete start-to-end unboxing of the delivered sealed parcel",
              "Damage or wrong item is not clearly visible in the unboxing video",
              "Random, edited, partial, or unrelated video submitted as proof",
              "Request outside allowed return window (24 hours from delivery)",
              "Product tampered/misused after delivery",
              "Reason not covered under eligible return reasons",
              "Item not matching the originally delivered product",
            ],
          },
          {
            type: "paragraph",
            text: "For approved damaged/wrong-item cases, reverse pickup is arranged by Mehta Mart. Any exceptional charges (if applicable) will be communicated at the time of resolution.",
          },
          {
            type: "paragraph",
            text: "Failed delivery / RTO cases are not processed under the customer return flow and are handled as per the RTO / Failed Delivery section above.",
          },
        ],
      },
      {
        id: "cancellation-vs-return",
        heading: "Cancellation vs Return vs RTO & Policy Updates",
        blocks: [
          {
            type: "bullets",
            items: [
              "Cancellation applies before dispatch (as per order status and eligibility).",
              "Return applies after successful delivery for eligible damaged/wrong-item cases and follows this policy.",
              "RTO / failed delivery applies when the order could not be delivered and is returned to our warehouse. RTO refund rules are defined separately in this policy and are not treated as order cancellation or product return.",
            ],
          },
          {
            type: "paragraph",
            text: "Mehta Mart may update this policy from time to time to reflect operational or platform changes. Updated versions will be posted on the website with revised date.",
          },
          {
            type: "paragraph",
            text: `For return/refund assistance, contact us with your Order ID: Email: ${SUPPORT_EMAIL}`,
          },
        ],
      },
    ],
  },

  cancellation: {
    badge: "CANCELLATION",
    title: "Order Cancellation",
    shortLabel: "Order Cancellation",
    updatedAt: "December 2026",
    sections: [
      {
        id: "when-you-can-cancel",
        heading: "1) When You Can Cancel an Order",
        blocks: [
          {
            type: "paragraph",
            text: "You can request cancellation only while the order is in a cancellable stage, generally before shipment processing is completed.",
          },
          { type: "subheading", text: "Typical cancellable statuses:" },
          {
            type: "bullets",
            items: [
              "pending",
              "confirmed (before shipment handover)",
              "processing (only if not already packed/assigned for dispatch)",
            ],
          },
          {
            type: "paragraph",
            text: "Once shipment is created/handover starts, cancellation may not be possible.",
          },
        ],
      },
      {
        id: "when-not-possible",
        heading: "2) When Cancellation May Not Be Possible",
        blocks: [
          {
            type: "subheading",
            text: "Cancellation requests may be rejected if:",
          },
          {
            type: "bullets",
            items: [
              "Order is already shipped / out for delivery / delivered",
              "Shipment label/AWB has been generated and courier movement has started",
              "Product is made-to-order, personalized, or explicitly marked non-cancellable",
              "There is suspected abuse/fraud or repeated misuse of cancellation flow",
            ],
          },
          {
            type: "paragraph",
            text: "In such cases, customer may use Return & Refund Policy (if eligible after delivery).",
          },
        ],
      },
      {
        id: "how-to-request",
        heading: "3) How to Request Cancellation",
        blocks: [
          { type: "subheading", text: "Cancellation can be requested by:" },
          {
            type: "bullets",
            items: [
              "Account order section (if cancellation action is available), or",
              "Contacting support with Order ID",
            ],
          },
          { type: "subheading", text: "Required details:" },
          {
            type: "bullets",
            items: [
              "Order ID",
              "Registered phone/email",
              "Reason for cancellation (optional but recommended)",
            ],
          },
        ],
      },
      {
        id: "auto-cancellation",
        heading: "4) Auto-Cancellation Scenarios",
        blocks: [
          {
            type: "paragraph",
            text: "Mehta Mart may auto-cancel orders in cases such as:",
          },
          {
            type: "bullets",
            items: [
              "Payment not completed within allowed hold time",
              "Payment authorization failure",
              "Inventory unavailability",
              "Address/serviceability failure",
              "Compliance/risk checks failure",
              "Technical or operational issues",
            ],
          },
          {
            type: "paragraph",
            text: "Customer will be notified on registered contact details.",
          },
        ],
      },
      {
        id: "refund-rules",
        heading: "5) Refund Rules After Cancellation",
        blocks: [
          { type: "subheading", text: "A) Fully Online Paid Orders:" },
          {
            type: "paragraph",
            text: "If cancellation is approved, refund is initiated to original payment source. Settlement timeline depends on bank/payment provider (typically 5–10 business days after initiation).",
          },
          { type: "subheading", text: "B) Partial Payment + COD Orders:" },
          {
            type: "paragraph",
            text: "If only advance was paid online and order is cancelled before dispatch, paid advance is refunded as per applicable checks. COD balance is not charged if order is cancelled before delivery.",
          },
          { type: "subheading", text: "C) Full COD Orders:" },
          {
            type: "paragraph",
            text: "No payment refund applicable if no online amount was collected. If any prepaid fee was collected (if applicable), it is handled as per communicated terms.",
          },
        ],
      },
      {
        id: "failed-duplicate",
        heading: "6) Failed / Duplicate Payments",
        blocks: [
          {
            type: "paragraph",
            text: "If amount is debited but order is not confirmed due to payment failure/timeout:",
          },
          {
            type: "bullets",
            items: [
              "Payment status is reconciled automatically or via support.",
              "Eligible amount is reversed/refunded to original payment method as per gateway/bank timelines.",
            ],
          },
        ],
      },
      {
        id: "cancellation-charges",
        heading: "7) Cancellation Charges",
        blocks: [
          {
            type: "paragraph",
            text: "Usually no cancellation charge before dispatch.",
          },
          {
            type: "paragraph",
            text: "In exceptional cases (special handling/packaging/logistics already incurred), charges may apply if disclosed at order time or by policy update.",
          },
        ],
      },
      {
        id: "offer-coupon-impact",
        heading: "8) Offer/Coupon Impact on Cancellation",
        blocks: [
          {
            type: "bullets",
            items: [
              "On cancellation, applied discounts/coupons may lapse or may not be reinstated automatically.",
              "First-order or one-time promotional benefits may be revoked if misuse/fraud is detected.",
              "Coupon reusability is subject to campaign rules.",
            ],
          },
        ],
      },
      {
        id: "bulk-fraud",
        heading: "9) Bulk/Fraud/Abuse Protection",
        blocks: [
          { type: "subheading", text: "Mehta Mart reserves the right to:" },
          {
            type: "bullets",
            items: [
              "Limit or block cancellations from accounts showing suspicious patterns",
              "Cancel risky orders proactively",
              "Restrict COD/partial payment options for repeated non-serious ordering behavior",
            ],
          },
        ],
      },
      {
        id: "important-clarification",
        heading: "10) Important Clarification",
        blocks: [
          {
            type: "bullets",
            items: [
              "Cancellation = before delivery (order stopped)",
              "Return = after delivery (item sent back under Return & Refund Policy)",
            ],
          },
        ],
      },
      {
        id: "contact-cancellation",
        heading: "11) Contact for Cancellation Support",
        blocks: [
          {
            type: "paragraph",
            text: `For help with cancellation: Email: ${SUPPORT_EMAIL}`,
          },
          {
            type: "paragraph",
            text: "Please keep your Order ID ready for faster assistance.",
          },
        ],
      },
      {
        id: "policy-changes",
        heading: "12) Policy Changes",
        blocks: [
          {
            type: "paragraph",
            text: "Mehta Mart may update this policy at any time for operational reasons.",
          },
        ],
      },
    ],
  },

  privacy: {
    badge: "PRIVACY",
    title: "Privacy Policy",
    shortLabel: "Privacy Policy",
    updatedAt: "December 2026",
    sections: [
      {
        id: "info-collected",
        heading: "Information We Collect",
        blocks: [
          {
            type: "paragraph",
            text: "We collect information you provide directly to us such as your name, email address, shipping address, phone number, and payment details when you place an order or create an account.",
          },
          {
            type: "paragraph",
            text: "We also collect information automatically when you use our platform, including your IP address, browser type, pages visited, and purchase history. This helps us understand how you use our services and improve your experience.",
          },
        ],
      },
      {
        id: "how-we-use",
        heading: "How We Use Your Information",
        blocks: [
          {
            type: "paragraph",
            text: "Your information is used to process and deliver your orders, send order confirmations and shipping updates, provide customer support, and personalise your shopping experience.",
          },
          {
            type: "paragraph",
            text: "We may also use your data to send promotional communications if you have opted in. We do not sell, rent, or trade your personal information to third parties for their marketing purposes.",
          },
        ],
      },
      {
        id: "data-security",
        heading: "Data Security",
        blocks: [
          {
            type: "paragraph",
            text: "We implement industry-standard SSL encryption and secure payment gateways to protect your data during transmission and storage. All payment transactions are processed through certified third-party gateways.",
          },
          {
            type: "paragraph",
            text: "Mehta Mart does not store your credit or debit card details on our servers. Our systems are regularly audited and tested to ensure your information remains protected against unauthorized access.",
          },
        ],
      },
      {
        id: "cookies",
        heading: "Cookies & Tracking",
        blocks: [
          {
            type: "paragraph",
            text: "We use cookies and similar tracking technologies to personalize your shopping experience, analyze website traffic, and improve platform performance. Cookies help us remember your preferences and keep you logged in.",
          },
          {
            type: "paragraph",
            text: "You may disable cookies through your browser settings at any time, though some features of our website may become unavailable or function differently as a result.",
          },
        ],
      },
      {
        id: "your-rights",
        heading: "Your Rights",
        blocks: [
          {
            type: "paragraph",
            text: "You have the right to access, correct, or request deletion of your personal data at any time. To exercise these rights, contact our support team with a clear description of your request.",
          },
          {
            type: "paragraph",
            text: "We will respond to all privacy-related requests within 7 business days. If you believe your data has been handled improperly, you also have the right to raise a complaint with the relevant data protection authority.",
          },
        ],
      },
      {
        id: "contact-us",
        heading: "Contact Us",
        blocks: [
          {
            type: "paragraph",
            text: `For privacy-related concerns or questions about your data: Email: ${SUPPORT_EMAIL}`,
          },
        ],
      },
    ],
  },

  shipping: {
    badge: "DELIVERY",
    title: "Shipping Policy",
    shortLabel: "Shipping Policy",
    updatedAt: "December 2026",
    sections: [
      {
        id: "order-processing",
        heading: "1) Order Processing",
        blocks: [
          {
            type: "paragraph",
            text: "Orders are processed after successful order confirmation.",
          },
          {
            type: "subheading",
            text: "Depending on selected payment mode, confirmation may happen:",
          },
          {
            type: "bullets",
            items: [
              "Immediately (e.g., eligible COD flow), or",
              "After payment verification (online/advance payment flows).",
            ],
          },
          {
            type: "paragraph",
            text: "Once confirmed, shipment is initiated through our courier partner, subject to serviceability and operational checks.",
          },
        ],
      },
      {
        id: "coverage",
        heading: "2) Shipping Coverage & Serviceability",
        blocks: [
          {
            type: "bullets",
            items: [
              "Delivery availability depends on courier serviceability for the destination PIN code.",
              "If a location is not serviceable, order may be cancelled and applicable refund rules will apply.",
              "Delivery timelines may vary by city, PIN code, weather, holidays, and courier network performance.",
            ],
          },
        ],
      },
      {
        id: "charges",
        heading: "3) Shipping Charges",
        blocks: [
          {
            type: "bullets",
            items: [
              "Shipping charges (if applicable) are shown during checkout before final order placement.",
              "Charges may vary based on order value, package weight/size, destination, and ongoing offers.",
              "Any promotional free-shipping conditions (if active) are applied at checkout as per campaign rules.",
            ],
          },
        ],
      },
      {
        id: "payment-modes",
        heading: "4) Payment Modes and Shipping Impact",
        blocks: [
          { type: "subheading", text: "Mehta Mart may support:" },
          {
            type: "bullets",
            items: [
              "Full COD",
              "Full Online Payment",
              "Partial Online Advance + Remaining COD",
            ],
          },
          { type: "subheading", text: "For partial-payment orders:" },
          {
            type: "bullets",
            items: [
              "Advance amount is collected online at checkout.",
              "Remaining balance is collected as COD at delivery, as configured under current business policy.",
            ],
          },
        ],
      },
      {
        id: "dispatch-workflow",
        heading: "5) Shipment Creation and Dispatch Workflow",
        blocks: [
          { type: "subheading", text: "After order confirmation:" },
          {
            type: "bullets",
            items: [
              "Shipment request is created in logistics system.",
              "AWB/tracking details are generated when accepted by courier pipeline.",
              "Order status progression is managed through shipment updates/webhooks/tracking sync.",
            ],
          },
          { type: "subheading", text: "Typical status flow:" },
          {
            type: "paragraph",
            text: "Confirmed → Shipped → Out for Delivery → Delivered",
          },
          {
            type: "paragraph",
            text: "Additional states like cancellation/RTO may apply based on courier outcomes.",
          },
        ],
      },
      {
        id: "tracking",
        heading: "6) Tracking Your Order",
        blocks: [
          {
            type: "paragraph",
            text: "Customers can track orders from the account/order section where available. Tracking information may include:",
          },
          {
            type: "bullets",
            items: [
              "Tracking number/AWB",
              "Courier name",
              "Current shipment status",
              "Timeline updates (where available)",
            ],
          },
          {
            type: "paragraph",
            text: "Tracking events are dependent on courier scans and may not update in real-time in some regions.",
          },
        ],
      },
      {
        id: "delivery-attempts",
        heading: "7) Delivery Attempts",
        blocks: [
          {
            type: "bullets",
            items: [
              "Courier partners may make one or more delivery attempts as per their policy.",
              "Customer must provide accurate delivery address and reachable phone number.",
              "Failed delivery due to unavailable recipient, incorrect address, or unreachable contact may result in return/RTO handling.",
            ],
          },
        ],
      },
      {
        id: "delays",
        heading: "8) Delays",
        blocks: [
          {
            type: "paragraph",
            text: "Estimated delivery timelines are not guaranteed. Delays may occur due to:",
          },
          {
            type: "bullets",
            items: [
              "High order volume",
              "Remote location constraints",
              "Weather/natural events",
              "Transport disruptions/strikes",
              "Regulatory restrictions",
              "Courier operational constraints",
            ],
          },
          {
            type: "paragraph",
            text: "Mehta Mart is not liable for delays caused by third-party courier/network factors beyond reasonable control.",
          },
        ],
      },
      {
        id: "address-accuracy",
        heading: "9) Address and Contact Accuracy",
        blocks: [
          {
            type: "subheading",
            text: "Customer is responsible for providing correct:",
          },
          {
            type: "bullets",
            items: [
              "Full name",
              "Mobile number",
              "Complete address with landmark and PIN code",
            ],
          },
          {
            type: "paragraph",
            text: "Incorrect or incomplete information may cause delay, failed delivery, or cancellation.",
          },
        ],
      },
      {
        id: "undelivered-rto",
        heading: "10) Undelivered / RTO (Return to Origin)",
        blocks: [
          {
            type: "subheading",
            text: "Orders may be marked undelivered/RTO in cases such as:",
          },
          {
            type: "bullets",
            items: [
              "Customer unavailable despite attempts",
              "Refusal at doorstep",
              "Address issues",
              "Courier operational failure",
            ],
          },
          {
            type: "paragraph",
            text: "In such cases, refund/settlement (if applicable) follows our Cancellation/Refund policy and payment-mode rules.",
          },
        ],
      },
      {
        id: "exceptions",
        heading: "11) Shipment Exceptions",
        blocks: [
          {
            type: "paragraph",
            text: "In case of shipment exceptions (lost/damaged in transit, operational mismatch), Mehta Mart will investigate with logistics partners before final resolution. Resolution timeline may vary based on courier response cycle.",
          },
        ],
      },
      {
        id: "damaged-wrong",
        heading: "12) Damaged/Wrong Item on Delivery",
        blocks: [
          {
            type: "bullets",
            items: [
              "Customer should raise a return request as per Return & Refund Policy.",
              "Required proof (start-to-end sealed-parcel unboxing video + images) and timeline conditions apply.",
            ],
          },
        ],
      },
      {
        id: "policy-updates",
        heading: "13) Policy Updates",
        blocks: [
          {
            type: "paragraph",
            text: "Mehta Mart reserves the right to update this Shipping Policy from time to time. Revised policy becomes effective upon posting with updated date.",
          },
        ],
      },
      {
        id: "contact-shipping",
        heading: "14) Contact Us",
        blocks: [
          {
            type: "paragraph",
            text: `For shipping-related support, contact: Email: ${SUPPORT_EMAIL}`,
          },
          {
            type: "paragraph",
            text: "Please share your Order ID for quicker assistance.",
          },
        ],
      },
    ],
  },

  terms: {
    badge: "TERMS",
    title: "Terms & Conditions",
    shortLabel: "Terms & Conditions",
    updatedAt: "December 2026",
    sections: [
      {
        id: "eligibility",
        heading: "1) Eligibility and Account",
        blocks: [
          {
            type: "bullets",
            items: [
              "You must provide accurate information during registration and checkout.",
              "You are responsible for maintaining account confidentiality and all activity under your account.",
              "We may suspend or terminate accounts involved in fraud, abuse, or policy violations.",
            ],
          },
        ],
      },
      {
        id: "product-pricing",
        heading: "2) Product Information and Pricing",
        blocks: [
          {
            type: "bullets",
            items: [
              "We aim to provide accurate product descriptions, images, pricing, and stock data.",
              "Minor visual variation may occur due to lighting/display settings.",
              "Prices, discounts, and offers may change without prior notice.",
              "Orders may be cancelled/refused in case of pricing error, stock unavailability, or suspicious activity.",
            ],
          },
        ],
      },
      {
        id: "orders-acceptance",
        heading: "3) Orders and Acceptance",
        blocks: [
          {
            type: "bullets",
            items: [
              "Placing an order is a purchase request, not an automatic acceptance.",
              "Order confirmation may be subject to payment verification, address validation, and serviceability checks.",
              "We reserve the right to cancel or limit any order for operational/compliance reasons.",
            ],
          },
        ],
      },
      {
        id: "payment-methods",
        heading: "4) Payment Methods",
        blocks: [
          { type: "subheading", text: "Mehta Mart may support:" },
          {
            type: "bullets",
            items: [
              "Full online payment",
              "Full COD",
              "Partial online advance + COD balance at delivery (where enabled)",
            ],
          },
          { type: "subheading", text: "Additional terms:" },
          {
            type: "bullets",
            items: [
              "Partial payment percentages and eligibility may be configured by admin/business rules.",
              "For hybrid/partial payment orders, remaining amount is collected as COD through delivery workflow.",
              "Payment failures may lead to cancellation or pending state as per system rules.",
            ],
          },
        ],
      },
      {
        id: "shipping-delivery",
        heading: "5) Shipping and Delivery",
        blocks: [
          {
            type: "bullets",
            items: [
              "Delivery timelines are estimated and may vary by location/courier.",
              "Shipment tracking status is provided on best-effort basis from logistics partners.",
              "Delays due to courier, weather, strike, regulatory restrictions, or force majeure are beyond direct control.",
            ],
          },
        ],
      },
      {
        id: "returns-refunds",
        heading: "6) Returns and Refunds",
        blocks: [
          {
            type: "bullets",
            items: [
              "Returns are accepted only as per the posted Return & Refund Policy.",
              "Approved returns may require reverse pickup and verification.",
              "Refund initiation and settlement timelines depend on payment mode and banking rails.",
              "COD refunds are handled via designated support-assisted channels where applicable.",
            ],
          },
        ],
      },
      {
        id: "coupons-promotions",
        heading: "7) Coupons, Promotions, and Abuse Prevention",
        blocks: [
          {
            type: "bullets",
            items: [
              "Coupons are subject to eligibility criteria, expiry, usage caps, minimum order value, and account type rules.",
              "First-order offers are valid only for genuinely eligible users as per platform checks.",
              "We reserve the right to revoke discounts or block accounts in case of misuse, fraud, or technical exploitation.",
            ],
          },
        ],
      },
      {
        id: "user-conduct",
        heading: "8) User Conduct",
        blocks: [
          { type: "subheading", text: "Users must not:" },
          {
            type: "bullets",
            items: [
              "Provide false identity or payment details",
              "Abuse return/refund or promotional systems",
              "Attempt unauthorized access, scraping, reverse engineering, or service disruption",
              "Upload unlawful, infringing, or harmful content",
            ],
          },
          {
            type: "paragraph",
            text: "Violations may result in account restriction, order cancellation, reporting, and claim recovery.",
          },
        ],
      },
      {
        id: "ip",
        heading: "9) Intellectual Property",
        blocks: [
          {
            type: "paragraph",
            text: "All content on Mehta Mart (logo, text, design, images, software, branding) is owned/licensed by us and protected by applicable IP laws. Unauthorized reproduction or commercial use is prohibited.",
          },
        ],
      },
      {
        id: "force-majeure",
        heading: "10) Force Majeure",
        blocks: [
          {
            type: "paragraph",
            text: "We are not liable for delay/failure caused by events beyond reasonable control, including natural disasters, internet outages, government restrictions, pandemics, labor disruptions, or courier network failures.",
          },
        ],
      },
      {
        id: "changes-terms",
        heading: "11) Changes to Terms",
        blocks: [
          {
            type: "paragraph",
            text: "We may modify these Terms at any time. Revised Terms become effective upon publication. Continued platform use indicates acceptance of updated Terms.",
          },
        ],
      },
      {
        id: "contact-terms",
        heading: "12) Contact Information",
        blocks: [
          {
            type: "paragraph",
            text: `For support/queries: Email: ${SUPPORT_EMAIL}`,
          },
        ],
      },
    ],
  },
};

export const PolicyPage: React.FC<PolicyPageProps> = ({
  policyType,
  onBack,
  onSelectPolicy,
}) => {
  const policy = POLICIES[policyType] || POLICIES.shipping;
  const [activeSectionId, setActiveSectionId] = useState<string>(
    policy.sections[0]?.id || "",
  );

  useEffect(() => {
    setActiveSectionId(policy.sections[0]?.id || "");
  }, [policyType, policy.sections]);

  useEffect(() => {
    const handleScroll = () => {
      let current = policy.sections[0]?.id || "";
      for (const sec of policy.sections) {
        const el = document.getElementById(`policy-section-${sec.id}`);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 160) {
            current = sec.id;
          }
        }
      }
      setActiveSectionId(current);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [policy.sections]);

  const navigatePolicy = (key: PolicyType) => {
    if (onSelectPolicy) {
      onSelectPolicy(key);
    } else {
      window.history.pushState(null, "", `/policy/${key}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  const navigateContact = () => {
    window.history.pushState(null, "", "/contact");
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const scrollToSection = (id: string) => {
    setActiveSectionId(id);
    const el = document.getElementById(`policy-section-${id}`);
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 100;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  };

  const otherPolicies = (Object.keys(POLICIES) as PolicyType[]).filter(
    (k) => k !== policyType,
  );

  return (
    <div className="min-h-screen bg-white">
      {/* 1. Dark Warm Hero Banner with Subtle Grid + Bottom Wave Divider */}
      <section className="relative bg-[#140c06] text-white overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 60% 80% at 50% 45%, rgba(164, 65, 1, 0.38) 0%, rgba(74, 34, 8, 0.18) 45%, rgba(18, 11, 6, 0.96) 100%)",
          }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
          aria-hidden="true"
        />

        {/* Top Bar */}
        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-100/80 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(POLICIES) as PolicyType[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => navigatePolicy(key)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer border ${
                  key === policyType
                    ? "bg-amber-500/20 text-amber-200 border-amber-400/50"
                    : "bg-white/5 text-white/70 border-white/10 hover:text-white hover:bg-white/10"
                }`}
              >
                {POLICIES[key].shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Centered Badge & Title */}
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 pt-12 pb-24 sm:pt-16 sm:pb-32 text-center">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-amber-500/40 bg-amber-950/50 text-amber-400 text-[11px] font-bold tracking-[0.18em] uppercase mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            {policy.badge}
          </span>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-white">
            {policy.title}
          </h1>
        </div>

        {/* Wave Transition */}
        <div
          className="absolute bottom-0 left-0 right-0 leading-none pointer-events-none"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 1440 90"
            preserveAspectRatio="none"
            className="w-full h-10 sm:h-16 md:h-20 block"
          >
            <path
              d="M0,45 C240,85 480,10 720,42 C960,74 1200,14 1440,48 L1440,90 L0,90 Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      </section>

      {/* 2. Two-Column Layout: Sticky Left TOC + Right Content */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] lg:grid-cols-[280px_1fr] gap-10 lg:gap-16 items-start">
          {/* Sticky Left TOC + Other Policies */}
          <aside className="md:sticky md:top-24 space-y-8">
            <nav
              aria-label="Policy sections"
              className="divide-y divide-slate-200/80 border-b border-slate-200/80"
            >
              {policy.sections.map((section) => {
                const isActive = activeSectionId === section.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => scrollToSection(section.id)}
                    className={`relative w-full text-left py-3 text-xs sm:text-[13px] transition-colors cursor-pointer ${
                      isActive
                        ? "text-[#A1722A] font-semibold"
                        : "text-slate-700 hover:text-[#A44101] font-medium"
                    }`}
                  >
                    {section.heading}
                    {isActive && (
                      <span
                        className="absolute bottom-0 left-0 h-[2px] w-2/3 bg-[#B6883A] transition-all"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Other Policies */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                Other Policies
              </p>
              <div className="flex flex-col space-y-1.5">
                {otherPolicies.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => navigatePolicy(key)}
                    className="group inline-flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-[#A44101] py-1 transition-colors cursor-pointer text-left"
                  >
                    <span>{POLICIES[key].shortLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#A44101] group-hover:translate-x-0.5 transition-all" />
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-slate-400">
              Last updated: {policy.updatedAt}
            </p>
          </aside>

          {/* Right Content Sections */}
          <div className="space-y-12 sm:space-y-16">
            {policy.sections.map((section) => (
              <article
                key={section.id}
                id={`policy-section-${section.id}`}
                className="scroll-mt-28 space-y-4"
              >
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                    {section.heading}
                  </h2>
                  <div
                    className="w-10 h-[2px] bg-[#B6883A] mt-3.5"
                    aria-hidden="true"
                  />
                </div>

                {section.blocks.map((block, bIdx) => {
                  if (block.type === "paragraph") {
                    return (
                      <p
                        key={bIdx}
                        className="text-sm sm:text-[15px] text-slate-600 leading-relaxed"
                      >
                        {block.text}
                      </p>
                    );
                  }
                  if (block.type === "subheading") {
                    return (
                      <p
                        key={bIdx}
                        className="text-sm font-bold text-slate-900 pt-1"
                      >
                        {block.text}
                      </p>
                    );
                  }
                  return (
                    <ul
                      key={bIdx}
                      className="space-y-2.5 text-sm sm:text-[15px] text-slate-700"
                    >
                      {(block.items || []).map((item, idx) => (
                        <li key={idx} className="flex items-start gap-3">
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[#B6883A] mt-2 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="leading-relaxed">{item}</span>
                        </li>
                      ))}
                    </ul>
                  );
                })}
              </article>
            ))}

            {/* Support CTA Block */}
            <div className="mt-10 rounded-3xl bg-[#140c06] text-white p-6 sm:p-10 space-y-4 border border-amber-500/20">
              <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                Support
              </span>
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                We&apos;re here to help.
              </h3>
              <p className="text-xs sm:text-sm text-amber-100/75 max-w-xl leading-relaxed">
                Have questions regarding this policy, your order, or refunds?
                Our support team is available to assist you anytime.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={navigateContact}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#A44101] hover:bg-[#8C3701] text-white text-xs font-bold transition-all cursor-pointer"
                >
                  <span>Contact Support</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 text-xs font-bold transition-all cursor-pointer"
                >
                  <span>Back To Home</span>
                </button>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200 hover:underline sm:ml-auto"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{SUPPORT_EMAIL}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default PolicyPage;
