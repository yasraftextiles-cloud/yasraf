// Public, customer-facing copy shared by the React pages and SEO HTML renderer.
// Keep business promises here consistent with the actual catalogue and policy.
import { BRAND_CONFIG } from './brandConfig.js';
import { normalizeShippingConfig } from '../utils/shippingConfig.js';

export const BRAND_SUMMARY =
  "YASRAF Textiles is a Pakistani women's stitched clothing brand and manufacturer, offering ready-to-wear suits, luxury prêt, festive and seasonal outfits.";

export const EXCHANGE_COURIER =
  'You pay the courier to send the dress back to YASRAF. We cover delivery of the replacement.';

export const EXCHANGE_POLICY_SUMMARY =
  'YASRAF offers exchanges only within seven days of parcel receipt. Cash refunds are not offered under this store policy. This does not limit any rights under applicable law.';

export const ABOUT_SECTIONS = [
  {
    heading: 'From fabric to finished outfit',
    text: 'With our own manufacturing unit, YASRAF focuses on the details that make an outfit wearable: fabric selection, coordinated prints, the cut of the shirt and trousers, stitching and finishing. Every collection brings together traditional Pakistani dressing and contemporary style.'
  },
  {
    heading: 'Know what you are buying',
    text: 'Explore each article for its actual photographs, listed fabric, price, available sizes and garment details. Two-piece and three-piece designs are described individually so that you can choose the option that suits your wardrobe and budget.'
  },
  {
    heading: 'Fashion for real occasions',
    text: 'Our collection includes printed suits for daily wear as well as more detailed outfits for gatherings and festive occasions. The Atelier Journal shares practical guidance on fabric, sizing, styling and the care of Pakistani clothing.'
  }
];

export function getSiteFaqs(config) {
  const shipping = normalizeShippingConfig(config);
  return [
  {
    question: 'What is YASRAF Textiles?',
    answer: BRAND_SUMMARY + ' Shop our current collections online or read more about our approach to clothing on the About page.',
    links: [{ label: 'About YASRAF', href: '/about' }, { label: 'Browse collections', href: '/collections' }]
  },
  {
    question: 'Where can I buy ready-to-wear Pakistani dresses online?',
    answer: 'YASRAF offers coordinated ready-to-wear outfits in Pakistan. Browse the Ready to Wear collection for current designs, colours, prices and available sizes.',
    links: [{ label: 'Shop ready-to-wear', href: '/collections/ready-to-wear' }]
  },
  {
    question: 'Are all YASRAF dresses stitched?',
    answer: 'Yes. YASRAF sells stitched ready-to-wear dresses. Select an available garment size and check the product-specific measurements and package details before ordering.',
    links: [{ label: 'Browse stitched outfits', href: '/collections/ready-to-wear' }]
  },
  {
    question: 'What is the difference between a two-piece and three-piece suit?',
    answer: 'A YASRAF 2PC suit includes a stitched shirt and trousers; a 3PC suit adds a dupatta. Select your package on the product page to see its exact price before ordering. For suits with both options, 2PC is Rs. 200 less when the 3PC listed price is under Rs. 3,000, or Rs. 400 less when it is Rs. 3,000 and above.',
    links: [{ label: '2-piece vs 3-piece shopping guide', href: '/blog/2-piece-vs-3-piece-suits-in-pakistan' }]
  },
  {
    question: 'Which sizes are available?',
    answer: 'Our current ready-to-wear collection includes Small, Medium and Large. Available sizes vary by article. Check the size selector and individual size guide on its product page before ordering.',
    links: [{ label: 'See current dresses', href: '/collections/ready-to-wear' }]
  },
  {
    question: 'How should I choose the right dress size?',
    answer: 'Measure a well-fitting garment you already own and compare its chest, length, sleeves and trouser measurements with the product size guide. If you are unsure, our customer care team can help before you place an order.',
    links: [{ label: 'Contact us for sizing help', href: '/contact' }]
  },
  {
    question: 'Does YASRAF offer cash on delivery in Pakistan?',
    answer: 'Yes. Cash on delivery is available for eligible orders in Pakistan. Review your delivery information and the final amount shown at checkout before confirming your order.',
    links: [{ label: 'Delivery and payment policy', href: '/shipping' }]
  },
  {
    question: 'How long does delivery take and what are the shipping charges?',
    answer: shipping.deliveryTimeline + '. Orders of Rs. ' +
      shipping.freeShippingThreshold.toLocaleString('en-PK') + ' or more qualify for free standard delivery. For smaller orders, the standard fee is Rs. ' +
      shipping.standardShippingFee.toLocaleString('en-PK') + '. Confirm your delivery estimate and total at checkout.',
    links: [{ label: 'View current delivery policy', href: '/shipping' }]
  },
  {
    question: 'Can I exchange a dress if it does not fit?',
    answer: EXCHANGE_POLICY_SUMMARY + ' ' + EXCHANGE_COURIER + ' The garment should be unworn, unwashed and undamaged, with its original tags and packaging. Contact customer care with your order details to request an exchange.',
    links: [{ label: 'Read the exchange policy', href: '/shipping' }]
  },
  {
    question: 'Which fabrics are suitable for winter dressing in Pakistan?',
    answer: 'Choose a fabric weight and texture suited to your local weather. Khaddar-inspired fabrics, textured slub and coordinated printed suits can be styled with warmer layers. Check each dress’s actual fabric description and do not assume that the fabric name alone determines its warmth.',
    links: [{ label: 'Winter collection', href: '/collections/winter-collection' }, { label: 'Winter dress guide', href: '/blog/best-winter-dresses-for-women-in-pakistan-2026' }]
  },
  {
    question: 'How do I care for a YASRAF dress?',
    answer: 'Follow the garment-specific care instructions on its product page. Different fibres, prints and embellishments require different care. If professional cleaning is recommended, do not assume the dress is suitable for machine washing.',
    links: [{ label: 'Fabric and styling journal', href: '/blog' }]
  },
  {
    question: 'How can I contact YASRAF customer care?',
    answer: 'Contact our official customer care team on WhatsApp at ' + BRAND_CONFIG.whatsappDisplay + ' or through the Contact page for product, sizing, delivery and order enquiries.',
    links: [{ label: 'Contact YASRAF', href: '/contact' }]
  }
  ];
}
