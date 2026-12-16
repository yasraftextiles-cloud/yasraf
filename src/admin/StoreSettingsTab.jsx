import React, { useState, useEffect } from 'react';
import { 
  Save, AlertCircle, Check, Loader2, Phone, Truck, 
  RefreshCw, ShieldCheck, HelpCircle 
} from 'lucide-react';
import { getStoreSettings, updateStoreSetting } from '../services/supabaseService.js';
import { BRAND_CONFIG } from '../data/brandConfig.js';
import { DELIVERY_TIMELINE, deliveryTimeSchema } from '../utils/shippingConfig.js';
import { notifyShippingConfigChanged } from '../context/ShippingConfigContext.jsx';

export default function StoreSettingsTab() {
  const [whatsappNumber, setWhatsappNumber] = useState(BRAND_CONFIG.whatsappNumber);
  const [whatsappDisplay, setWhatsappDisplay] = useState(BRAND_CONFIG.whatsappDisplay);
  const [shippingFee, setShippingFee] = useState(BRAND_CONFIG.standardShippingFee);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(BRAND_CONFIG.freeShippingThreshold);
  const [deliveryTimeline, setDeliveryTimeline] = useState(DELIVERY_TIMELINE);
  const [shippingText, setShippingText] = useState('Complimentary nationwide shipping on orders of Rs. ' + BRAND_CONFIG.freeShippingThreshold.toLocaleString('en-PK') + ' or more. ' + DELIVERY_TIMELINE + '.');
  const [returnPolicyText, setReturnPolicyText] = useState('Request an exchange via WhatsApp within 7 days of delivery. The dress must be unworn and unwashed, with original tags and packaging. You pay the courier to send it back. YASRAF covers delivery of the replacement. No cash refunds.');

  // Status state
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  // Load live store settings on mount
  useEffect(() => {
    async function loadSettings() {
      setIsLoading(true);
      try {
        const settings = await getStoreSettings();
        if (settings) {
          if (settings.shipping_config) {
            if (settings.shipping_config.standard_fee != null) setShippingFee(settings.shipping_config.standard_fee);
            if (settings.shipping_config.free_shipping_threshold != null) setFreeShippingThreshold(settings.shipping_config.free_shipping_threshold);
            if (settings.shipping_config.delivery_timeline) setDeliveryTimeline(settings.shipping_config.delivery_timeline);
          }
          if (settings.general_settings) {
            if (settings.general_settings.whatsapp_number) setWhatsappNumber(settings.general_settings.whatsapp_number);
            if (settings.general_settings.whatsapp_display) setWhatsappDisplay(settings.general_settings.whatsapp_display);
            if (settings.general_settings.shipping_text) setShippingText(settings.general_settings.shipping_text);
            if (settings.general_settings.return_policy_text) setReturnPolicyText(settings.general_settings.return_policy_text);
          }
        }
      } catch (err) {
        console.warn('Could not load remote store settings:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMsg(null);
    setSaveSuccess(false);

    try {
      // 1. Update shipping_config in store_settings
      await updateStoreSetting('shipping_config', {
        standard_fee: Number(shippingFee),
        free_shipping_threshold: Number(freeShippingThreshold),
        delivery_timeline: deliveryTimeline.trim(),
        supported_provinces: [
          'Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan',
          'Islamabad Capital Territory', 'Azad Jammu & Kashmir', 'Gilgit-Baltistan'
        ]
      });
      notifyShippingConfigChanged();

      // 2. Update general_settings in store_settings
      await updateStoreSetting('general_settings', {
        whatsapp_number: whatsappNumber.trim(),
        whatsapp_display: whatsappDisplay.trim(),
        shipping_text: shippingText.trim(),
        return_policy_text: returnPolicyText.trim(),
        support_email: 'contact@yasrafclothing.com'
      });

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Settings save error:', err);
      setErrorMsg(err.message || 'Failed to update store settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6 sm:space-y-8 pb-6 text-left">
      
      {/* Header */}
      <div className="border-b border-[#ebe6e0] pb-4">
        <h1 
          className="text-2xl sm:text-3xl text-[#1a1814] font-normal tracking-wide"
          style={{ fontFamily: 'var(--font-family-editorial)' }}
        >
          Store Settings & Brand Rules
        </h1>
        <p className="text-[12px] text-[#67615c] mt-0.5">
          Centralized configuration shared between the storefront, checkout calculations, and concierge.
        </p>
      </div>

      {/* Alerts */}
      {errorMsg && (
        <div className="p-3.5 bg-[#fdf2f2] border border-[#f5c6cb] text-[#721c24] text-[12.5px] flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="p-3.5 bg-[#f0fdf4] border border-[#bbf7d0] text-[#166534] text-[12.5px] flex items-center gap-2">
          <Check size={16} className="shrink-0 text-[#2c6e56]" />
          <span>Store settings saved and updated across the platform!</span>
        </div>
      )}

      {/* Main Settings Form */}
      <form onSubmit={handleSave} className="space-y-6">
        
        {/* Section 1: WhatsApp Concierge */}
        <div className="min-w-0 bg-white border border-[#ebe6e0] p-4 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-[#ebe6e0] pb-3">
            <div className="flex min-w-0 items-start sm:items-center gap-2">
              <Phone size={17} className="text-[#25D366]" />
              <h2 className="text-[13px] uppercase tracking-[0.16em] font-semibold text-[#1a1814]">
                VIP WhatsApp Assistance
              </h2>
            </div>
            <span className="self-start shrink-0 text-[10px] uppercase tracking-[0.14em] bg-[#2c6e56]/10 text-[#2c6e56] px-2 py-0.5 font-medium">
              Confirmed Business Rule
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#1a1814] mb-1.5">
                WhatsApp Phone Number (International Format)
              </label>
              <input
                type="text"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="923024220514"
                className="min-w-0 w-full px-3.5 py-2.5 text-[13px] border border-[#ebe6e0] bg-[#faf8f6] font-mono focus:bg-white focus:outline-none focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 transition-all"
              />
              <span className="text-[10.5px] text-[#8c867f] mt-1 block">
                Digits only without + or spaces (e.g. 923024220514)
              </span>
            </div>

            <div>
              <label className="block text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#1a1814] mb-1.5">
                Display Format (Shown to Customers)
              </label>
              <input
                type="text"
                required
                value={whatsappDisplay}
                onChange={(e) => setWhatsappDisplay(e.target.value)}
                placeholder="+92 302 4220514"
                className="min-w-0 w-full px-3.5 py-2.5 text-[13px] border border-[#ebe6e0] bg-[#faf8f6] focus:bg-white focus:outline-none focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Nationwide Delivery & Charges */}
        <div className="min-w-0 bg-white border border-[#ebe6e0] p-4 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-[#ebe6e0] pb-3">
            <div className="flex min-w-0 items-start sm:items-center gap-2">
              <Truck size={17} className="text-[#c5a880]" />
              <h2 className="text-[13px] uppercase tracking-[0.16em] font-semibold text-[#1a1814]">
                Shipping Charges & Delivery Timeline
              </h2>
            </div>
            <span className="self-start shrink-0 text-[10px] uppercase tracking-[0.14em] bg-[#2c6e56]/10 text-[#2c6e56] px-2 py-0.5 font-medium">
              Confirmed Business Rule
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#1a1814] mb-1.5">
                Standard Shipping Fee (PKR)
              </label>
              <input
                type="number"
                min="0"
                required
                value={shippingFee}
                onChange={(e) => setShippingFee(e.target.value)}
                className="min-w-0 w-full px-3.5 py-2.5 text-[13px] border border-[#ebe6e0] bg-[#faf8f6] focus:bg-white focus:outline-none focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 transition-all"
              />
            </div>

            <div>
              <label className="block text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#1a1814] mb-1.5">
                Free Shipping Threshold (PKR)
              </label>
              <input
                type="number"
                min="0"
                required
                value={freeShippingThreshold}
                onChange={(e) => {
                  const value = e.target.value;
                  setFreeShippingThreshold(value);
                  if (value !== '' && Number.isFinite(Number(value))) {
                    setShippingText(previous => previous.replace(
                      /Complimentary nationwide shipping on orders (?:over|above|of) Rs\. [\d,]+(?: or more)?\./i,
                      'Complimentary nationwide shipping on orders of Rs. ' + Number(value).toLocaleString('en-PK') + ' or more.'
                    ));
                  }
                }}
                className="min-w-0 w-full px-3.5 py-2.5 text-[13px] border border-[#ebe6e0] bg-[#faf8f6] focus:bg-white focus:outline-none focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 transition-all"
              />
              <span className="text-[10.5px] text-[#8c867f] mt-1 block">
                Orders equal or exceeding this amount receive Rs. 0 shipping fee.
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#1a1814] mb-1.5">
              Promised Delivery Timeline
            </label>
            <input
              type="text"
              required
              aria-label="Delivery timeline"
              aria-describedby="delivery-schema-note"
              value={deliveryTimeline}
              onChange={(e) => setDeliveryTimeline(e.target.value)}
              className="min-w-0 w-full px-3.5 py-2.5 text-[13px] border border-[#ebe6e0] bg-[#faf8f6] focus:bg-white focus:outline-none focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 transition-all"
            />
            <p id="delivery-schema-note" className="mt-1 text-xs text-[#67615c]">
              {deliveryTimeSchema(deliveryTimeline)
                ? 'Google can read the dispatch and courier times separately.'
                : 'To show delivery times on Google, use this format with your own day ranges. ' + DELIVERY_TIMELINE + '.'}
            </p>
          </div>

          <div>
            <label className="block text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#1a1814] mb-1.5">
              Shipping Information Text (Storefront Display)
            </label>
            <textarea
              rows={2}
              value={shippingText}
              onChange={(e) => setShippingText(e.target.value)}
              className="min-w-0 w-full p-3 text-[13px] border border-[#ebe6e0] bg-[#faf8f6] focus:bg-white focus:outline-none focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 transition-all"
            />
          </div>
        </div>

        {/* Section 3: Returns Policy & Unconfirmed Business Rules */}
        <div className="min-w-0 bg-white border border-[#ebe6e0] p-4 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-[#ebe6e0] pb-3">
            <div className="flex min-w-0 items-start sm:items-center gap-2">
              <RefreshCw size={17} className="text-[#b46146]" />
              <h2 className="text-[13px] uppercase tracking-[0.16em] font-semibold text-[#1a1814]">
                Exchange & Returns Policy
              </h2>
            </div>
            <span className="self-start shrink-0 text-[10px] uppercase tracking-[0.14em] bg-[#b46146]/10 text-[#b46146] px-2 py-0.5 font-medium flex items-center gap-1">
              <HelpCircle size={10} /> Pending Store Owner Review
            </span>
          </div>

          <div>
            <label className="block text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#1a1814] mb-1.5">
              Exchange Policy Terms
            </label>
            <textarea
              rows={3}
              value={returnPolicyText}
              onChange={(e) => setReturnPolicyText(e.target.value)}
              className="min-w-0 w-full p-3 text-[13px] border border-[#ebe6e0] bg-[#faf8f6] focus:bg-white focus:outline-none focus:border-[#c5a880] focus:ring-1 focus:ring-[#c5a880]/30 transition-all"
            />
            <div className="p-2.5 bg-[#faf8f6] border border-[#ebe6e0] mt-2 text-[11.5px] text-[#67615c]">
              <strong>Review Note:</strong> Currently defaulted to a 7-day exchange window for unworn and unwashed items. Please review and confirm if this aligns with your store's exchange policy.
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-stretch sm:justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="admin-btn-primary inline-flex w-full sm:w-auto justify-center items-center gap-2 h-11 px-6 text-[12px] font-medium uppercase tracking-[0.16em] cursor-pointer"
          >
            {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>{isSaving ? 'Updating Settings...' : 'Save Store Settings'}</span>
          </button>
        </div>

      </form>

    </div>
  );
}
