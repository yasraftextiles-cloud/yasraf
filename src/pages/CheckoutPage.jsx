import './shopping.css';
import { trackShopEvent } from '../utils/storeEvents.js';
import ExchangeNote from '../components/ExchangeNote.jsx';
import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft,
  CheckCircle, 
  ShieldCheck, 
  Truck, 
  Banknote, 
  MapPin, 
  AlertCircle, 
  MessageCircle, 
  Copy, 
  Check, 
  ShoppingBag,
  ArrowRight
} from 'lucide-react';
import { CURRENCIES } from '../data/products';
import { BRAND_CONFIG } from '../data/brandConfig';
import { createOrder } from '../services/supabaseService';
import { inferProvince } from '../utils/location';
import { useAuth } from '../context/AuthContext';
import { useShippingConfig } from '../context/ShippingConfigContext.jsx';
import { shippingForSubtotal } from '../utils/shippingConfig.js';
import { packageLabel } from '../utils/packagePricing.js';

export default function CheckoutPage({
  cartItems = [],
  buyNowItem = null,
  cartCheckoutMeta = null,
  currency = 'PKR',
  onBackToStore,
  onNavigateCollections,
  onNavigateAccount,
  onNavigateLogin,
  onOrderPlaced
}) {
  const { user, profile, addresses, defaultAddress } = useAuth();
  const shippingConfig = useShippingConfig();

  // Active items being checked out
  const isBuyNow = !!buyNowItem;
  const itemsToCheckout = isBuyNow 
    ? [buyNowItem] 
    : (Array.isArray(cartItems) ? cartItems.filter(Boolean) : []);

  // Form Fields: Full Name, Mobile / WhatsApp, Delivery Address, City, Delivery Notes (optional)
  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    address: '',
    city: '',
    email: null,
    notes: ''
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const idempotencyKeyRef = useRef(null);

  const edited = useRef(new Set());
  // Pre-fill from user profile and default saved address if authenticated
  useEffect(() => {
    if (edited.current.size) return;
    idempotencyKeyRef.current = null;
    if (defaultAddress) {
      setSelectedAddressId(defaultAddress.id);
      setFormData((prev) => ({
        ...prev,
        fullName: defaultAddress.full_name || prev.fullName,
        phone: defaultAddress.phone || prev.phone,
        address: defaultAddress.address_line1 + (defaultAddress.address_line2 ? `, ${defaultAddress.address_line2}` : '') || prev.address,
        city: defaultAddress.city || prev.city
      }));
    } else if (user) {
      setFormData((prev) => ({
        ...prev,
        fullName: profile?.full_name || user?.user_metadata?.full_name || prev.fullName,
        phone: profile?.phone || user?.user_metadata?.phone || prev.phone
      }));
    }
  }, [defaultAddress, user, profile]);

  const curr = CURRENCIES[currency] || CURRENCIES.PKR || { symbol: 'Rs.', rate: 1 };
  const currRate = Number(curr?.rate) || 1;
  const currSymbol = curr?.symbol || 'Rs.';

  // Calculations
  const subtotalPKR = isBuyNow
    ? Math.round((Number(buyNowItem?.price) || 0) * Math.max(1, parseInt(buyNowItem?.quantity, 10) || 1))
    : itemsToCheckout.reduce((acc, item) => {
        const p = Number(item?.price) || 0;
        const q = Math.max(1, parseInt(item?.quantity, 10) || 1);
        return acc + (p * q);
      }, 0);

  const checkoutStarted = useRef(false);
  useEffect(() => {
    if (checkoutStarted.current || !itemsToCheckout.length || completedOrder) return;
    checkoutStarted.current = true;
    trackShopEvent('begin_checkout', itemsToCheckout);
  }, [itemsToCheckout, completedOrder]);

  const shippingFeePKR = shippingForSubtotal(subtotalPKR, itemsToCheckout.length, shippingConfig);
  
  const discountAmountPKR = isBuyNow ? 0 : (Number(cartCheckoutMeta?.discount) || 0);
  const giftWrapFeePKR = isBuyNow ? 0 : (Number(cartCheckoutMeta?.giftWrap) || 0);
  const grandTotalPKR = Math.max(0, subtotalPKR - discountAmountPKR + shippingFeePKR + giftWrapFeePKR);

  const totalItemCount = itemsToCheckout.reduce((acc, i) => acc + Math.max(1, parseInt(i?.quantity, 10) || 1), 0);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    edited.current.add(name);
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: null }));
    }
    idempotencyKeyRef.current = null;
    if (errorMessage) setErrorMessage(null);
  };

  const handleSelectSavedAddress = (addr) => {
    edited.current.add("address");
    setSelectedAddressId(addr.id);
    idempotencyKeyRef.current = null;
    setFormData((prev) => ({
      ...prev,
      fullName: addr.full_name || prev.fullName,
      phone: addr.phone || prev.phone,
      address: addr.address_line1 + (addr.address_line2 ? `, ${addr.address_line2}` : ''),
      city: addr.city || prev.city
    }));
    setFieldErrors({});
    if (errorMessage) setErrorMessage(null);
  };

  const handleCopyTrackingToken = () => {
    if (completedOrder?.trackingToken) {
      navigator.clipboard?.writeText(completedOrder.trackingToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.fullName.trim()) {
      errors.fullName = 'Please enter your full name';
    }
    if (!formData.phone.trim()) {
      errors.phone = 'Please enter your mobile or WhatsApp number';
    } else if (formData.phone.trim().replace(/\D/g, '').length < 8) {
      errors.phone = 'Please enter a valid contact number';
    }
    const email = (formData.email ?? user?.email ?? '').trim();
    if (email && (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email))) {
      errors.email = 'Enter a valid email address or leave it blank.';
    }
    if (!formData.address.trim()) {
      errors.address = 'Please enter your delivery street address';
    }
    if (!formData.city.trim()) {
      errors.city = 'Please enter your destination city';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    if (isProcessing || completedOrder) return;
    if (itemsToCheckout.length === 0) {
      setErrorMessage('Your bag is currently empty.');
      return;
    }
    if (itemsToCheckout.some(item => item.isUnavailable || item.isOutOfStock || !item.variantId)) {
      setErrorMessage('An item or selected package is no longer available. Please update your bag before checkout.');
      return;
    }

    if (!validateForm()) {
      setErrorMessage('Please complete all required delivery fields.');
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    // High-entropy idempotency key (>= 32 chars)
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `ord_${Date.now()}_${Math.random().toString(36).substring(2)}${Math.random().toString(36).substring(2)}`;
    }
    const idempotencyKey = idempotencyKeyRef.current;

    try {
      const provinceInferred = inferProvince(formData.city);
      const customerPayload = {
        fullName: formData.fullName.trim(),
        phone: formData.phone.trim(),
        address: formData.address.trim(),
        city: formData.city.trim(),
        province: provinceInferred,
        notes: formData.notes?.trim() || null,
        email: (formData.email ?? user?.email ?? '').trim() || null
      };

      const result = await createOrder({
        customer: customerPayload,
        items: itemsToCheckout,
        paymentMethod: 'cod',
        isBuyNow,
        idempotencyKey
      });

      if (!result.success) {
        setErrorMessage(result.error || 'Unable to place order. Please review your details and try again.');
        setIsProcessing(false);
        return;
      }

      idempotencyKeyRef.current = null;

      const order = {
        orderId: result.order_number || result.order_id,
        rawOrderId: result.order_id,
        trackingToken: result.tracking_token,
        date: new Date().toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }),
        items: Array.isArray(result.items) ? result.items.map(item => ({ ...item, packageCode: item.package_code, selectedSize: item.size })) : itemsToCheckout,
        total: result.total || grandTotalPKR,
        customer: {
          ...customerPayload,
          province: provinceInferred
        },
        estDelivery: result.estimated_delivery || shippingConfig.deliveryTimeline
      };

      // Persist order details locally for immediate tracking on this device
      if (result.tracking_token) {
        try {
          localStorage.setItem('yasraf_last_order', JSON.stringify({
            orderId: result.order_number || result.order_id,
            rawOrderId: result.order_id,
            trackingToken: result.tracking_token,
            phone: formData.phone.trim()
          }));
        } catch {}
      }

      trackShopEvent('purchase', itemsToCheckout, {
        id: order.rawOrderId || order.orderId, total: Number(order.total), shipping: Number(result.shipping_fee ?? shippingFeePKR)
      });
      setCompletedOrder(order);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (onOrderPlaced) {
        onOrderPlaced({ isBuyNow, order });
      }
    } catch (err) {
      console.error('Order submission error:', err);
      setErrorMessage(err.message || 'An unexpected error occurred during checkout.');
    } finally {
      setIsProcessing(false);
    }
  };

  const money = amount => currSymbol+' '+Math.round(amount*currRate).toLocaleString('en-PK');
  useEffect(()=>{
    if (!errorMessage) return;
    const target = document.querySelector('.shop-checkout [aria-invalid="true"], .shop-checkout .order-error');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center', behavior: 'instant' });
  },[errorMessage,fieldErrors]);
  return (
    <div className="shop-checkout">
      <div className="shop-shell">
        <nav><button onClick={onBackToStore}><ArrowLeft size={16}/> Back to store</button>
          <span><ShieldCheck size={16}/> Secure checkout</span></nav>

        {/* ORDER SUCCESS SCREEN */}
        {completedOrder ? (
          <div className="max-w-2xl mx-auto [overflow-wrap:anywhere] py-4 sm:py-10 text-center animate-fadeIn">
            {/* Success Icon */}
            <div className="w-16 h-16 rounded-full bg-[#eaf4ee] text-[#1d4838] flex items-center justify-center mx-auto mb-4 shadow-xs">
              <CheckCircle size={36} />
            </div>

            <span className="text-[11px] font-semibold text-[#c5a880] tracking-[0.25em] uppercase block mb-1">
              Order Received
            </span>
            <h1 
              className="text-2xl sm:text-3xl lg:text-4xl font-normal text-[#1a1814] mb-3"
              style={{ fontFamily: 'var(--font-family-editorial)' }}
            >
              Thank you, {completedOrder.customer.fullName || 'Valued Patron'}!
            </h1>
            <p className="text-[#6e6b66] text-sm sm:text-base max-w-lg mx-auto mb-8 font-light leading-relaxed">
              Your order has been confirmed with <strong>Cash on Delivery (COD)</strong>. Keep your order number for tracking. No advance payment is needed.
            </p>

            {/* Receipt Summary Card */}
            <div className="bg-[#ffffff] border border-[#ede7df] text-left p-6 sm:p-9 mb-8">
              
              {/* Order Reference & Date */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#ede7df] gap-1">
                <div>
                  <span className="text-[10.5px] text-[#8c867f] uppercase tracking-wider block">Order Reference</span>
                  <span className="text-base sm:text-lg font-bold text-[#1a1814] tracking-wide">{completedOrder.orderId}</span>
                </div>
                <div className="sm:text-right">
                  <span className="text-[10.5px] text-[#8c867f] uppercase tracking-wider block">Date</span>
                  <span className="text-xs text-[#6e6b66] font-medium">{completedOrder.date}</span>
                </div>
              </div>

              {/* Private Tracking Token */}
              {completedOrder.trackingToken && (
                <div className="py-4 border-b border-[#ede7df]">
                  <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <span className="text-[10.5px] text-[#8c867f] uppercase tracking-wider block">Private Tracking Token</span>
                      <span className="font-mono block break-all text-xs sm:text-sm font-semibold text-[#a4574b] tracking-wider">
                        {completedOrder.trackingToken}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyTrackingToken}
                      className="shrink-0 whitespace-nowrap px-3.5 py-2.5 text-xs border border-[#e2ded7] bg-[#faf8f5] hover:bg-[#ede7df] text-[#1a1814] flex items-center gap-1.5 transition-all duration-200 cursor-pointer"
                    >
                      {copiedToken ? (
                        <>
                          <Check size={13} className="text-[#2d6a4f]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy size={13} /> Copy Token
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#8c867f] mt-1.5 font-light">
                    Saved to this browser session. You can track this shipment anytime using this token.
                  </p>
                </div>
              )}

              {/* Delivery Destination */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-b border-[#ede7df] text-xs">
                <div>
                  <span className="text-[10.5px] text-[#8c867f] uppercase tracking-wider block mb-1">Recipient</span>
                  <p className="font-medium text-[#1a1814]">{completedOrder.customer.fullName}</p>
                  <p className="text-[#6e6b66]">{completedOrder.customer.phone}</p>
                </div>
                <div>
                  <span className="text-[10.5px] text-[#8c867f] uppercase tracking-wider block mb-1">Destination</span>
                  <p className="text-[#1a1814] font-medium leading-relaxed">{completedOrder.customer.address}</p>
                  <p className="text-[#6e6b66]">{completedOrder.customer.city}</p>
                </div>
              </div>

              {/* Payment & Logistics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-b border-[#ede7df] text-xs">
                <div>
                  <span className="text-[10.5px] text-[#8c867f] uppercase tracking-wider block mb-1">Payment Method</span>
                  <div className="flex items-center gap-1.5 text-[#1d4838] font-semibold">
                    <Banknote size={14} /> Cash on Delivery (COD)
                  </div>
                </div>
                <div>
                  <span className="text-[10.5px] text-[#8c867f] uppercase tracking-wider block mb-1">Estimated Delivery</span>
                  <div className="flex items-center gap-1.5 text-[#1a1814] font-medium">
                    <Truck size={14} className="text-[#c5a880]" /> {completedOrder.estDelivery}
                  </div>
                </div>
              </div>

              {/* Purchased Items List */}
              <div className="py-4 border-b border-[#ede7df]">
                <span className="text-[10.5px] text-[#8c867f] uppercase tracking-wider block mb-3 font-semibold">
                  Purchased Items ({completedOrder.items.length})
                </span>
                <div className="space-y-3">
                  {completedOrder.items.map((item, idx) => {
                    const itemQty = parseInt(item.quantity, 10) || 1;
                    const linePrice = Math.round((Number(item.price) || 0) * itemQty * currRate);
                    const colorDisplay = item.selectedColor?.name || (typeof item.selectedColor === 'string' ? item.selectedColor : (item.color || ''));
                    return (
                      <div key={idx} className="flex items-start justify-between gap-3 text-xs">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-[#1a1814] leading-relaxed">{item.title}</p>
                          {item.sku && (
                            <p className="text-[10px] text-[#8c867f] uppercase tracking-wider mt-0.5">
                              SKU: {item.sku}
                            </p>
                          )}
                          <p className="text-[#6e6b66] text-[11px] mt-0.5">
                            {packageLabel(item.packageCode || item.package_code) && `${packageLabel(item.packageCode || item.package_code)} • `}
                            Size: {item.selectedSize || item.size || 'Standard'}
                            {colorDisplay ? ` • ${colorDisplay}` : ''} • Qty: {itemQty}
                          </p>
                        </div>
                        <span className="font-semibold text-[#1a1814] shrink-0">
                          {currSymbol} {linePrice.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Total Payable */}
              <div className="flex flex-wrap gap-2 items-center justify-between pt-5 text-base sm:text-lg font-bold">
                <span className="text-[#1a1814]">Total Payable at Doorstep:</span>
                <span className="text-[#1a1814]">
                  {currSymbol} {Math.round(completedOrder.total * currRate).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Success Actions */}
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center sm:justify-center gap-3 [&>*]:justify-center [&>*]:rounded-xl max-sm:[&>*]:w-full max-sm:[&>*]:px-3">
              <button
                type="button"
                onClick={onBackToStore}
                className="py-4 px-8 border border-[#1a1814] bg-white text-[#1a1814] text-xs font-semibold uppercase tracking-[0.18em] hover:bg-[#1a1814] hover:text-white transition-all duration-250 ease-out cursor-pointer"
              >
                Continue Shopping
              </button>

              {user && onNavigateAccount && (
                <button
                  type="button"
                  onClick={() => onNavigateAccount('orders', completedOrder.orderId)}
                  className="group py-4 px-8 bg-[#1a1814] hover:bg-[#2c2824] text-white text-xs font-semibold uppercase tracking-[0.18em] transition-all duration-250 ease-out cursor-pointer flex items-center gap-2"
                >
                  <span>View in My Account</span>
                  <ArrowRight size={14} className="transition-transform duration-250 group-hover:translate-x-1" />
                </button>
              )}

              <a
                href={BRAND_CONFIG.getWhatsAppSupportUrl(
                  `Assalam-o-Alaikum YASRAF Clothing! I just placed an order. Order Reference: ${completedOrder.orderId}. Customer: ${completedOrder.customer.fullName}. Total: Rs. ${completedOrder.total}.`
                )}
                target="_blank"
                rel="noreferrer"
                className="py-4 px-8 bg-[#1d4838] hover:bg-[#153e2f] text-white text-xs font-semibold uppercase tracking-[0.18em] flex items-center gap-2.5 transition-all duration-250 ease-out cursor-pointer shadow-xs"
              >
                <MessageCircle size={15} /> Ask about my order
              </a>
            </div>
          </div>
        ) : itemsToCheckout.length === 0 ? (
          /* EMPTY CHECKOUT STATE */
          <div className="max-w-md mx-auto py-20 text-center">
            <div className="w-16 h-16 rounded-full bg-[#f4eee6] text-[#8c867f] flex items-center justify-center mx-auto mb-4">
              <ShoppingBag size={28} />
            </div>
            <h2 
              className="text-2xl font-normal text-[#1a1814] mb-2"
              style={{ fontFamily: 'var(--font-family-editorial)' }}
            >
              Your Shopping Bag is Empty
            </h2>
            <p className="text-xs text-[#6e6b66] mb-8 leading-relaxed font-light">
              Explore our handcrafted luxury collections to select your timeless Pakistani ensemble.
            </p>
            <button
              type="button"
              onClick={onNavigateCollections}
              className="py-4 px-8 bg-[#1a1814] hover:bg-[#2c2824] text-white text-xs font-semibold uppercase tracking-[0.18em] transition-all duration-250 ease-out cursor-pointer"
            >
              Explore Collections
            </button>
          </div>
        ) : (
          /* ACTIVE CHECKOUT FORM & SUMMARY */

          <form onSubmit={handleSubmitOrder} noValidate>
            <div className="shop-heading"><h1>Checkout</h1>
              {!user && onNavigateLogin && <button type="button" onClick={()=>onNavigateLogin('checkout')}>Sign in for saved details</button>}
            </div>
            <div className="shop-grid">
              <section className="shop-form">
                <h2><MapPin/>Delivery details</h2>
                  {user && addresses && addresses.length > 0 && (
                    <div className="p-4 sm:p-5 bg-[#faf8f5] border border-[#e8e2d9] space-y-3">
                      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#1a1814]">
                        <MapPin size={13} className="text-[#c5a880]" /> Quick Select Saved Address:
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        {addresses.map((addr) => {
                          const isSelected = selectedAddressId === addr.id || 
                            (formData.city.toLowerCase() === addr.city?.toLowerCase() && formData.address.includes(addr.address_line1));
                          return (
                            <button
                              key={addr.id}
                              type="button"
                              onClick={() => handleSelectSavedAddress(addr)}
                              className={`px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider cursor-pointer border transition-all duration-200 ease-out ${
                                isSelected 
                                  ? 'bg-[#1a1814] text-white border-[#1a1814]' 
                                  : 'bg-white text-[#4a4642] border-[#e2ded7] hover:border-[#1a1814] hover:bg-white'
                              }`}
                            >
                              {addr.label} ({addr.city}) {addr.is_default ? '★' : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                <div className="shop-fields">
                  {[
                    ['fullName','Full name','name'],
                    ['phone','Mobile or WhatsApp number','tel'],
                    ['email','Email for order confirmation (optional)','email'],
                    ['address','House no., street and area','street-address'],
                    ['city','City','address-level2']
                  ].map(([key,label,auto])=>
                    <div key={key}>
                      <input name={key} required={key!=='email'} aria-label={label} placeholder={label} autoComplete={auto}
                        type={key==='phone'?'tel':key==='email'?'email':'text'} value={formData[key] ?? user?.email ?? ''} onChange={handleInputChange}
                        aria-invalid={!!fieldErrors[key]} aria-describedby={fieldErrors[key]?key+'-error':undefined}/>
                      {fieldErrors[key] && <small id={key+'-error'}>{fieldErrors[key]}</small>}
                    </div>)}
                </div>
                <details><summary>Delivery notes (optional)</summary>
                  <textarea rows={2} name="notes" placeholder="Landmark or delivery instructions" aria-label="Delivery notes" value={formData.notes} onChange={handleInputChange}/>
                </details>
                <div className="shop-cod"><Banknote/><div><b>Cash on delivery</b><p>Pay the courier when your parcel arrives.</p></div><CheckCircle size={18}/></div>
                <div className="shop-time"><Truck size={17}/>{shippingConfig.deliveryTimeline}</div>
              </section>
              <section className="shop-summary">
                <h2><ShoppingBag/>Your order ({totalItemCount})</h2>
                    <div className="divide-y divide-[#f2ede4] max-h-[360px] overflow-y-auto pr-1 mb-3">
                      {itemsToCheckout.map((item, idx) => {
                        const itemQty = parseInt(item.quantity, 10) || 1;
                        const linePrice = Math.round((Number(item.price) || 0) * itemQty * currRate);
                        const colorDisplay = item.selectedColor?.name || (typeof item.selectedColor === 'string' ? item.selectedColor : (item.color || ''));
                        const itemImg = item.image || item.images?.[0] || '/products/yasraf-meerab-black-1.png';

                        return (
                          <div key={idx} className="py-4 flex items-start gap-3.5 text-xs">
                            {/* Product Thumbnail */}
                            <div className="w-16 h-22 sm:w-18 sm:h-24 bg-[#f8f6f2] shrink-0 overflow-hidden border border-[#ede7df] relative">
                              <img 
                                src={itemImg} 
                                alt={item.title} 
                                className="w-full h-full object-cover object-[center_20%]"
                              />
                              <span className="absolute bottom-1 right-1 bg-[#1a1814]/90 text-white text-[9.5px] px-1.5 py-0.5 font-medium tracking-wider">
                                x{itemQty}
                              </span>
                            </div>

                            {/* Details */}
                            <div className="flex-1 min-w-0 pt-0.5">
                              <h4 className="font-medium text-[#1a1814] text-[13.5px] leading-snug line-clamp-2">
                                {item.title}
                              </h4>
                              {item.sku && (
                                <p className="text-[10px] text-[#9c9589] uppercase tracking-wider mt-1">
                                  SKU: {item.sku}
                                </p>
                              )}
                              <p className="text-[11.5px] text-[#8c867f] mt-1">
                                {packageLabel(item.packageCode || item.package_code) && `${packageLabel(item.packageCode || item.package_code)} • `}
                                Size: {item.selectedSize || item.size || 'Standard'}
                                {colorDisplay ? ` • ${colorDisplay}` : ''}
                              </p>
                              <p className="font-semibold text-[#1a1814] text-[13px] mt-1.5">
                                {currSymbol} {linePrice.toLocaleString()}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Price Breakdown */}
                    <div className="space-y-3.5 pt-5 border-t border-[#ede7df] text-[13px]">
                      <div className="flex justify-between text-[#6e6b66]">
                        <span>Subtotal</span>
                        <span className="font-medium text-[#1a1814]">
                          {currSymbol} {Math.round(subtotalPKR * currRate).toLocaleString()}
                        </span>
                      </div>

                      {discountAmountPKR > 0 && (
                        <div className="flex justify-between text-[#1d4838]">
                          <span>Voucher Discount</span>
                          <span className="font-medium">
                            -{currSymbol} {Math.round(discountAmountPKR * currRate).toLocaleString()}
                          </span>
                        </div>
                      )}

                      <div className="flex justify-between text-[#6e6b66]">
                        <span>Nationwide Shipping</span>
                        <span className="font-medium text-[#1a1814]">
                          {shippingFeePKR === 0 ? (
                            <span className="text-[#1d4838] font-semibold">FREE</span>
                          ) : (
                            `${currSymbol} ${Math.round(shippingFeePKR * currRate)}`
                          )}
                        </span>
                      </div>

                      {giftWrapFeePKR > 0 && (
                        <div className="flex justify-between text-[#6e6b66]">
                          <span>Luxury Gift Box</span>
                          <span className="font-medium text-[#1a1814]">
                            {currSymbol} {Math.round(giftWrapFeePKR * currRate)}
                          </span>
                        </div>
                      )}

                      {/* Grand Total */}
                      <div className="flex justify-between items-baseline pt-5 mt-3 border-t border-[#ede7df] text-[#1a1814]">
                        <span className="text-xs uppercase tracking-[0.16em] font-semibold">
                          Total due on delivery
                        </span>
                        <span className="text-xl sm:text-2xl font-normal tracking-tight" style={{ fontFamily: 'var(--font-family-editorial)' }}>
                          {currSymbol} {Math.round(grandTotalPKR * currRate).toLocaleString()}
                        </span>
                      </div>
                    </div>

                {errorMessage && <p className="order-error" tabIndex={-1} role="alert">{errorMessage}</p>}
                <button className="place-order" disabled={isProcessing} type="submit">
                  {isProcessing?'Placing order…':<>Confirm order · {money(grandTotalPKR)} <ArrowRight size={18}/></>}
                </button>
                <details><summary>7-day exchange policy</summary><ExchangeNote/></details>
              </section>
            </div>
          </form>
        )}

      </div>
    </div>
  );
}
