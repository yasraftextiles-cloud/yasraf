import React from 'react';
import { BRAND_CONFIG } from '../data/brandConfig';
import { WhatsAppIcon } from './SocialIcons';

// A single direct support action: no auto-opening coupon/voucher tooltip.
export default function WhatsAppFloat() {
  return (
    <div className="fixed bottom-4 right-4 sm:bottom-7 sm:right-7 z-[9000] flex flex-col items-end gap-2">
      <a
        href={BRAND_CONFIG.getWhatsAppSupportUrl('Hello YASRAF Clothing! I would like assistance with your women\'s collection.')}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="w-14 h-14 rounded-full bg-[#25D366] text-white flex items-center justify-center shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all duration-300 cursor-pointer"
      >
        <WhatsAppIcon size={30} color="#ffffff" className="w-[30px] h-[30px] fill-white" />
      </a>
    </div>
  );
}

export { WhatsAppFloat as WhatsAppButton, WhatsAppFloat as FloatingWhatsApp };
