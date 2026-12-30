import { trackShopEvent } from '../utils/storeEvents.js';
import './shopping.css';
import ExchangeNote from '../components/ExchangeNote.jsx';
import React, { useState, useEffect } from 'react';
import { 
  ChevronLeft, ChevronRight, Heart, ShoppingBag, Ruler, Check, ChevronDown,
  Truck, ShieldCheck, RefreshCw, ArrowLeft, ArrowRight, Share2, Sparkles,
  AlertCircle
} from 'lucide-react';
import { CURRENCIES } from '../data/products';
import { BRAND_CONFIG } from '../data/brandConfig';
import ProductCard from '../components/ProductCard';
import ProductVideo from '../components/ProductVideo.jsx';
import { WhatsAppIcon } from '../components/SocialIcons';
import { useShippingConfig } from '../context/ShippingConfigContext.jsx';
import { findCatalogVariant } from '../utils/variantPricing.js';
import { getPackageMode, getPackagePrice, getProductSelection, isDiscountedPackage, packageContents, productSelectionQuery, resolvePackageCode } from '../utils/packagePricing.js';
import PackageSelector from '../components/PackageSelector.jsx';
import { updateDocumentSeo } from '../utils/seo.js';
import { getPublicProductFacts, productImageAlt } from '../utils/publicProductFacts.js';
import { getRelatedStyles, getProductGuideLinks, hasMultiplePackageOptions, PACKAGE_PRICE_NOTICE } from '../utils/catalogDiscovery.js';

// Match stable upload names so rearranging the gallery cannot select a size chart.
const colourPhotos = {
  'ivory-roselle-3-piece-embroidered-suit': {
    'pearl ivory': ['1795699798710_', '1795699800478_'],
    black: ['1797940543123_'],
  },
  // The gallery shows both colours on a single garment.
  'noir-ivory-mosaic': {
    'jet black': ['1796377495507_'],
    'soft ivory': ['1796377496882_'],
  },
  'zarvella-noir': {
    black: ['1797838778574_', '1797838782292_'],
    red: ['1798551771807_', '1798551769881_', '1798551771138_'],
  },
};

function colourPhoto(product, colour) {
  if (product?.colors?.length !== 2) return -1;
  const key = colour?.name?.trim().toLowerCase();
  const names = colourPhotos[product?.slug]?.[key === 'maroon' ? 'red' : key];
  for (const prefix of names || []) {
    const index = product.gallery?.findIndex(url => url.split('/').pop().startsWith(prefix));
    if (index >= 0) return index;
  }
  return -1;
}

function colourLabel(product, colour) {
  return product.slug === 'zarvella-noir' && colour.name.toLowerCase() === 'red' ? 'Maroon' : colour.name;
}

export default function ProductDetailPage({
  product,
  allProducts = [],
  currency = 'PKR',
  onAddToCart,
  onBuyNow,
  onBackToHome,
  onSelectProduct,
  onOpenSizeGuide,
  isWishlisted = false,
  onToggleWishlist,
  onOpenCart
}) {
  const curr = CURRENCIES[currency] || CURRENCIES.PKR;
  const { freeShippingThreshold, standardShippingFee, deliveryTimeline } = useShippingConfig();
  const touch = React.useRef(null);
  const buyButton = React.useRef(null);
  const [buyVisible, setBuyVisible] = useState(false);
  useEffect(() => {
    if (!buyButton.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => setBuyVisible(entry.intersectionRatio >= 0.95), { threshold: 0.95 });
    observer.observe(buyButton.current);
    return () => observer.disconnect();
  }, [product?.id]);
  const galleryPhoto = React.useRef(null);
  const initialSelection = getProductSelection(product || {}, window.location.search);
  const [selectedSize, setSelectedSize] = useState(initialSelection.variant?.size || product?.sizes?.[0] || 'M');
  const colorForVariant = variant => product?.colors?.find(c => c.name?.toLowerCase() === variant?.color?.toLowerCase()) || product?.colors?.[0] || { name: 'Original', hex: '#d4c5b9' };
  const [selectedColor, setSelectedColor] = useState(colorForVariant(initialSelection.variant));
  const [selectedImage, setSelectedImage] = useState(() => Math.max(0, colourPhoto(product, selectedColor)));
  const [selectedPackage, setSelectedPackage] = useState(initialSelection.packageCode);
  const [quantity, setQuantity] = useState(1);
  const [openAccordion, setOpenAccordion] = useState('details');
  const [copiedLink, setCopiedLink] = useState(false);
  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (product) {

      const selection = getProductSelection(product, window.location.search);
      setSelectedSize(selection.variant?.size || product.sizes?.[0] || 'M');
      const colour = colorForVariant(selection.variant);
      setSelectedImage(Math.max(0, colourPhoto(product, colour)));
      setSelectedColor(colour);
      setSelectedPackage(selection.packageCode);
      setQuantity(1);
      setValidationError(null);
    }
  }, [product]);

  useEffect(() => {
    if (product?.colors?.length !== 2 || !colourPhotos[product?.slug] || navigator.connection?.saveData) return;
    for (const colour of product.colors || []) {
      const index = colourPhoto(product, colour);
      if (index >= 0 && index !== selectedImage) {
        const preview = new Image();
        preview.fetchPriority = 'low';
        preview.src = product.gallery[index];
      }
    }
  }, [product]);

  const matchedVariant = findCatalogVariant(product || {}, selectedSize, selectedColor || product?.colors?.[0]);
  const packageCode = resolvePackageCode(product || {}, selectedPackage) || resolvePackageCode(product || {});

  // Change the shareable selection only on customer input, not during
  // the initial catalogue load or a product-to-product navigation.
  const selectOption = (size, color, code) => {
    const variant = findCatalogVariant(product, size, color);
    const url = new URL(window.location.href);
    const next = new URLSearchParams(productSelectionQuery(variant, code));
    for (const [key,value] of url.searchParams) if (/^(utm_|fbclid$|gclid$|ttclid$)/i.test(key)) next.set(key,value);
    url.search = next;
    setQuantity(q=>Math.min(q,Math.max(1,Number(variant?.stock)||1)));
    window.history.replaceState(window.history.state, '', url);
    updateDocumentSeo({ page: 'product', product, shippingConfig: { freeShippingThreshold, standardShippingFee, deliveryTimeline }, selection: { variant, packageCode: code } });
    setValidationError(null);
  };

  const viewed = React.useRef(null);
  useEffect(() => {
    const price = getPackagePrice(product || {}, matchedVariant, packageCode);
    if (!product?.id || !price || viewed.current === product.id) return;
    viewed.current = product.id;
    trackShopEvent('view_item', [{ ...product, variantId: matchedVariant?.id, price, packageCode, selectedSize, quantity: 1 }]);
  }, [product, matchedVariant, packageCode, selectedSize]);

  const thumbnails = React.useRef(null);
  useEffect(() => {
    const rail = thumbnails.current;
    const active = rail?.children[selectedImage];
    if (!active || !rail.clientHeight) return;
    const top = active.offsetTop - 2;
    const bottom = active.offsetTop + active.offsetHeight + 2;
    if (top < rail.scrollTop) rail.scrollTop = top;
    else if (bottom > rail.scrollTop + rail.clientHeight) rail.scrollTop = bottom - rail.clientHeight;
  }, [selectedImage, product?.id]);

  if (!product) return null;

  const images = product.gallery && product.gallery.length > 0
    ? product.gallery
    : [product.image, product.secondaryImage].filter(Boolean);

  // Resolve existing product or variant SKU strictly without generating new ones
  const displayPrice = getPackagePrice(product, matchedVariant, packageCode) ?? 0;
  const inStock = Boolean(matchedVariant && Number(matchedVariant.stock)>0 && displayPrice);
  const convertedPrice = Math.round(displayPrice * curr.rate).toLocaleString();
  const convertedOriginal = !isDiscountedPackage(product, packageCode) && Number(product.originalPrice) > displayPrice
    ? Math.round(product.originalPrice * curr.rate).toLocaleString() : null;
  const discountPercent = convertedOriginal
    ? Math.round(((product.originalPrice - displayPrice) / product.originalPrice) * 100) : 0;
  const facts = getPublicProductFacts(product, packageCode);
  const guideLinks = getProductGuideLinks(product);
  const productSku = (matchedVariant?.sku || product.sku)?.trim() || null;

  const validateSelection = () => {
    if (product.sizes && product.sizes.length > 0 && !selectedSize) {
      setValidationError('Please select a size to continue.');
      return false;
    }
    if (product.colors && product.colors.length > 0 && !selectedColor) {
      setValidationError('Please select a color to continue.');
      return false;
    }
    if (!matchedVariant || Number(matchedVariant.stock) < quantity || !displayPrice) {
      setValidationError('This selection is unavailable in the requested quantity. Please choose an available size.');
      return false;
    }
    setValidationError(null);
    return true;
  };

  const handleAdd = () => {
    if (!validateSelection()) return;
    if (onAddToCart) {
      onAddToCart({
        ...product,
        price: displayPrice,
        packageCode,
        variantId: matchedVariant?.id || product.variantId || null,
        sku: productSku || undefined,
        selectedSize: selectedSize || 'Standard',
        selectedColor: selectedColor?.name || 'Standard',
        color: matchedVariant?.color || selectedColor?.name,
        quantity
      });
    }
  };

  const handleBuyNow = () => {
    if (!validateSelection()) return;
    if (onBuyNow) {
      onBuyNow({
        ...product,
        productId: product.id,
        packageCode,
        variantId: matchedVariant?.id || product.variantId || null,
        sku: productSku || undefined,
        selectedSize: selectedSize || 'Standard',
        selectedColor: selectedColor?.name || (typeof selectedColor === 'string' ? selectedColor : 'Standard'),
        color: matchedVariant?.color || selectedColor?.name || 'Standard',
        quantity: quantity || 1,
        price: displayPrice
      });
    }
  };

  const handleDirectWhatsAppOrder = () => {
    if (!validateSelection()) return;
    const url = BRAND_CONFIG.getWhatsAppOrderUrl({ ...product, price: displayPrice, packageCode }, selectedSize, selectedColor?.name || 'Original');
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: product.title,
        text: `Look at this luxury piece from Yasraf Clothing: ${product.title}`,
        url: window.location.href
      }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const [name,...description] = product.title.split(/\s+[–—]\s+/);
  const relatedProducts = getRelatedStyles(product, allProducts);

  return (
    <div className="shop-pdp w-full bg-[#ffffff] min-h-screen text-[#1a1814] pt-24 sm:pt-28 pb-20">
      
      {/* 1. Breadcrumbs & Back Navigation Bar */}
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12 py-3 border-b border-neutral-200/50 mb-6 sm:mb-10">
        <div className="flex items-center justify-between text-[11.5px] uppercase tracking-[0.14em] text-[#8c867f]">
          <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap">
            <a 
              href="/"
              onClick={(e) => {
                e.preventDefault();
                if (onBackToHome) onBackToHome();
              }}
              className="hover:text-[#1a1814] transition-colors cursor-pointer flex items-center gap-1"
            >
              <ArrowLeft size={13} /> Back to Store
            </a>
            <span>/</span>
            <a 
              href="/" 
              onClick={(e) => {
                e.preventDefault();
                if (onBackToHome) onBackToHome();
              }}
              className="hover:text-[#1a1814] transition-colors cursor-pointer"
            >
              Home
            </a>
            <span>/</span>
            <a
              href={`/collections/${product.category || 'all'}`}
              className="text-[#67615c] hover:text-[#1a1814] transition-colors"
            >
              {product.categoryLabel || 'Collections'}
            </a>
            <span>/</span>
            <span className="text-[#1a1814] font-medium truncate max-w-[180px] sm:max-w-none">
              {product.title}
            </span>
          </div>

          <button
            onClick={handleShare}
            className="hidden sm:flex items-center gap-1.5 text-[11px] tracking-[0.16em] uppercase hover:text-[#1a1814] transition-colors cursor-pointer"
          >
            <Share2 size={13} />
            <span>{copiedLink ? 'Link Copied!' : 'Share'}</span>
          </button>
        </div>
      </div>

      {/* 2. Main Two-Column Jahaan-Inspired PDP Stage */}
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 xl:gap-16 items-start">
          
          {/* Left Column: Edge-to-Edge Tall 2/3 Ratio Product Gallery */}
          <div className="shop-gallery lg:col-span-7 flex flex-col-reverse md:flex-row gap-4 items-start">
            
            {/* Scrollable desktop thumbnails */}
            {images.length > 1 && (
              <div ref={thumbnails} className="shop-thumbnails relative flex flex-col gap-3 shrink-0">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    aria-label={`Show photo ${idx + 1} of ${images.length}`}
                    aria-pressed={selectedImage === idx}
                    onClick={() => setSelectedImage(idx)}
                    className={`relative w-full aspect-[2/3] shrink-0 overflow-hidden bg-[#ebe6e0] transition-all cursor-pointer border ${
                      selectedImage === idx 
                        ? 'border-[#1a1814] ring-1 ring-[#1a1814]' 
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img 
                      src={img} 
                      alt={productImageAlt(product, idx)}
                      className="w-full h-full object-cover object-[center_18%]"
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Main Stage Large Image */}
            <div className="flex-1 w-full relative overflow-hidden bg-[#ebe6e0] group select-none">
              <div className="shop-photo w-full aspect-[2/3] relative overflow-hidden"
                onTouchStart={e=>{touch.current=e.touches.length===1?e.touches[0]:null}}
                onTouchEnd={e=>{
                  if(!touch.current || images.length<2) return;
                  const dx=e.changedTouches[0].clientX-touch.current.clientX;
                  const dy=e.changedTouches[0].clientY-touch.current.clientY;
                  touch.current=null;
                  if(Math.abs(dx)>Math.max(42,Math.abs(dy))) setSelectedImage(i=>(i+images.length-Math.sign(dx))%images.length);
                }}>
                {images.length>1 && <div className="photo-nav">
                  <button aria-label="Previous photo" onClick={()=>setSelectedImage(i=>(i+images.length-1)%images.length)}><ChevronLeft size={18}/></button>
                  <span aria-live="polite">{selectedImage+1} / {images.length}</span>
                  <button aria-label="Next photo" onClick={()=>setSelectedImage(i=>(i+1)%images.length)}><ChevronRight size={18}/></button>
                </div>}
                <img 
                  ref={galleryPhoto}
                  onLoad={event => {
                    if (product.colors?.length === 2 && colourPhotos[product.slug] && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                      event.currentTarget.animate?.([{opacity: 0.65}, {opacity: 1}], {duration: 260, easing: 'ease-out'});
                    }
                  }}
                  src={images[selectedImage] || product.image} 
                  alt={productImageAlt(product, selectedImage)}
                  className="w-full h-full object-cover object-[center_18%] transition-transform duration-700 ease-out group-hover:scale-105"
                  fetchPriority="high"
                />

                {/* Subtle Discount Pill */}
                {discountPercent > 0 && (
                  <span 
                    className="absolute top-4 left-4 z-10 px-2.5 py-1 bg-[#faf8f6]/95 text-[#1a1814] text-[10px] tracking-[0.16em] uppercase font-semibold border border-black/5"
                    style={{ fontFamily: 'var(--font-family-primary)' }}
                  >
                    {discountPercent}% OFF
                  </span>
                )}

                {/* Wishlist Button floating over image */}
                <button
                  onClick={() => onToggleWishlist && onToggleWishlist(product)}
                  className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center text-[#1a1814] hover:bg-white shadow-sm transition-all cursor-pointer"
                  aria-label="Save to Wishlist"
                >
                  <Heart 
                    size={17} 
                    fill={isWishlisted ? '#a4574b' : 'none'} 
                    stroke={isWishlisted ? '#a4574b' : '#1a1814'} 
                  />
                </button>
              </div>
            </div>

          </div>

          {/* Right Column: Sticky Haute Couture Purchasing Panel */}
          <div className="shop-info lg:col-span-5 lg:sticky lg:top-24 space-y-4 text-left">
            
            {/* Header / Category & Title */}
            <div>
              <span className="text-[10.5px] uppercase tracking-[0.24em] font-medium text-[#8c867f] block mb-2">
                {product.tag || product.categoryLabel || 'HAUTE COUTURE'}
              </span>
              <h1 
                className="text-3xl sm:text-4xl text-[#1a1814] font-normal leading-[1.15] tracking-tight mb-3"
                style={{ fontFamily: 'var(--font-family-editorial)' }}
              >
                {name}
              </h1>
              {description.length>0 && <p className="shop-subtitle">{description.join(' – ')}</p>}

              {/* Price Line matching Jahaan */}
              <div className="flex items-baseline gap-3 my-2" style={{ fontFamily: 'var(--font-family-primary)' }}>
                <span className="text-xl sm:text-2xl font-normal text-[#1a1814]">
                  {curr.symbol === 'Rs.' ? 'Rs. ' : curr.symbol}{convertedPrice}
                </span>
                {convertedOriginal && (
                  <span className="text-sm sm:text-base text-[#8c867f] line-through font-light">
                    {curr.symbol === 'Rs.' ? 'Rs. ' : curr.symbol}{convertedOriginal}
                  </span>
                )}
                {discountPercent > 0 && (
                  <span className="text-[11px] font-medium text-[#a4574b] tracking-[0.1em] uppercase">
                    ({discountPercent}% OFF)
                  </span>
                )}
              </div>

              <p className="text-[11px] text-[#8c867f] tracking-wide">
                Taxes included. {standardShippingFee && freeShippingThreshold ? (
                  <>Delivery Rs. {standardShippingFee.toLocaleString('en-PK')} · Free on orders of Rs. {freeShippingThreshold.toLocaleString('en-PK')}+</>
                ) : 'Free delivery.'}
              </p>
              {getPackageMode(product) === 'standard' && hasMultiplePackageOptions(product) && (
                <p className="text-[11.5px] leading-relaxed text-[#67615c] mt-2">
                  {PACKAGE_PRICE_NOTICE} <a className="underline underline-offset-2" href={BRAND_CONFIG.getWhatsAppSupportUrl('Hello YASRAF, please confirm 2-piece and 3-piece package prices for ' + product.title)} target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a>.
                </p>
              )}
            </div>

            <div id="shop-options">
            <PackageSelector product={product} variant={matchedVariant} value={packageCode} currency={curr}
              onChange={code => { setSelectedPackage(code); selectOption(selectedSize, selectedColor, code); }} />
            </div>
            {packageCode === '2pc' && <p className="text-[11.5px] text-[#67615c] -mt-3">2PC includes the shirt and trousers only; the dupatta is not included.</p>}



            {/* Color Option Selector */}
            {product.colors && product.colors.length > 0 && (
              <div>
                <div className="flex justify-between items-center text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#67615c] mb-2">
                  <span>Color: <strong className="text-[#1a1814]">{colourLabel(product, selectedColor || product.colors[0])}</strong></span>
                </div>
                <div className="flex gap-2.5">
                  {product.colors.map((c) => (
                    <button
                      key={c.name}
                      onClick={() => {
                        const photo = colourPhoto(product, c);
                        if (photo >= 0) {
                          setSelectedImage(photo);
                          const image = galleryPhoto.current;
                          if (image && image.getBoundingClientRect().bottom < 180) {
                            image.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
                          }
                        }
                        setSelectedColor(c);
                        selectOption(selectedSize, c, packageCode);
                      }}
                      className={`w-7 h-7 rounded-full border transition-all cursor-pointer relative ${
                        selectedColor?.name === c.name 
                          ? 'ring-2 ring-offset-2 ring-[#1a1814] border-transparent' 
                          : 'border-neutral-300 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={colourLabel(product, c)}
                      aria-label={colourLabel(product, c)}
                      aria-pressed={selectedColor?.name === c.name}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Size Selector */}
            <div>
              <div className="flex justify-between items-center text-[11.5px] uppercase tracking-[0.14em] font-medium text-[#67615c] mb-2">
                <span>Select Size: <strong className="text-[#1a1814]">{selectedSize}</strong></span>
                {onOpenSizeGuide && (
                  <button 
                    onClick={() => onOpenSizeGuide(product.sizes)}
                    className="flex items-center gap-1 text-[11px] underline underline-offset-2 hover:text-[#1a1814] transition-colors cursor-pointer"
                  >
                    <Ruler size={13} /> Size Guide
                  </button>
                )}
              </div>
              <div className="shop-sizes flex flex-wrap gap-2">
                {(product.sizes || []).map((sz) => (
                  <button
                    key={sz}
                    aria-pressed={selectedSize===sz}
                    disabled={Number(findCatalogVariant(product,sz,selectedColor)?.stock ?? 0)<=0}
                    type="button"
                    onClick={() => {
                      setSelectedSize(sz);
                      selectOption(sz, selectedColor, packageCode);
                    }}
                    className={`min-w-[46px] h-10 px-3.5 flex items-center justify-center text-[12px] uppercase tracking-[0.08em] border cursor-pointer select-none transition-all ${
                      selectedSize === sz
                        ? 'bg-black text-white font-medium shadow-sm ring-1 ring-black border-black'
                        : 'border-neutral-200 bg-[#faf8f6] text-[#67615c] hover:border-black hover:text-black hover:bg-white transition-all'
                    }`}
                    style={{ fontFamily: 'var(--font-family-primary)' }}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity Selector & Action Buttons */}
            <div className="shop-actions space-y-3 pt-2">
              <div className={`text-[11px] tracking-wider uppercase ${inStock ? 'text-[#1d4838]' : 'text-[#a4574b]'}`} role="status">{inStock ? 'In stock' : 'Selected size unavailable'}</div>
              <div className="flex items-stretch gap-3">
                {/* Quantity Counter */}
                <div className="flex items-center border border-neutral-200 bg-white px-1 shadow-2xs h-12">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-9 h-full flex items-center justify-center text-base text-[#67615c] hover:text-black hover:bg-neutral-100 active:scale-95 transition-all cursor-pointer rounded-none select-none"
                    aria-label="Decrease quantity"
                  >
                    -
                  </button>
                  <span className="text-[13px] font-medium w-8 text-center select-none text-black">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(q + 1, Math.max(1, Number(matchedVariant?.stock) || 1)))}
                    className="w-9 h-full flex items-center justify-center text-base text-[#67615c] hover:text-black hover:bg-neutral-100 active:scale-95 transition-all cursor-pointer rounded-none select-none"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                {/* Primary Add to Cart Button */}
                <button
                  type="button"
                  disabled={!inStock}
                  onClick={() => {
                    handleAdd();
                    if (onOpenCart) onOpenCart();
                  }}
                  className="flex-1 h-12 px-4 sm:px-6 border border-black bg-white text-black font-medium tracking-[0.16em] text-xs uppercase flex items-center justify-center gap-2 hover:bg-black hover:text-white transition-colors duration-200 cursor-pointer shadow-xs disabled:pointer-events-none disabled:opacity-50"
                  style={{ fontFamily: 'var(--font-family-primary)' }}
                >
                  <ShoppingBag size={15} strokeWidth={2} className="shrink-0 transition-colors duration-200" />
                  <span>Add to cart</span>
                </button>
              </div>

              {/* Buy Now Button (Direct checkout for this product only) */}
              <button
                type="button"
                ref={buyButton}
                onClick={handleBuyNow}
                disabled={!inStock}
                className="buy-now-btn disabled:opacity-50 disabled:pointer-events-none"
                aria-label="Buy now and proceed to express checkout"
              >
                <span className="buy-now-content">
                  <span>Buy now · {curr.symbol} {Math.round(displayPrice*quantity*curr.rate).toLocaleString('en-PK')}</span>
                  <ArrowRight size={14} strokeWidth={1.75} className="buy-now-icon shrink-0" aria-hidden="true" />
                </span>
              </button>

              {/* Validation Error Banner */}
              {validationError && (
                <div className="p-3 bg-[#fdf2f2] border border-[#f8b4b4] text-[#9b1c1c] text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              {/* Direct WhatsApp Ordering Button */}
              <button
                type="button"
                onClick={handleDirectWhatsAppOrder}
                className="w-full h-12 px-6 bg-[#25D366] text-white border-0 shadow-md font-medium tracking-[0.15em] text-xs uppercase flex items-center justify-center gap-2 hover:bg-[#20ba5a] active:scale-[0.99] transition-all duration-200 hover:shadow-lg cursor-pointer"
                style={{ fontFamily: 'var(--font-family-primary)' }}
              >
                <WhatsAppIcon size={18} color="#215442" className="shrink-0" />
                <span>Order via WhatsApp</span>
              </button>
            </div>

            {/* Cash on Delivery / Express Dispatch Trust Banner */}
            <div className="shop-delivery flex items-center gap-2.5 p-3 bg-[#faf8f6] border border-[#ebe6e0] text-[11.5px] text-[#67615c]">
              <Truck size={16} className="text-[#c5a880] shrink-0" />
              <span>
                {deliveryTimeline}. Cash on delivery.
              </span>
            </div>
            <ExchangeNote />
            <div className="shop-dock" style={buyVisible ? {display:"none"} : undefined}>
              <button type="button" onClick={()=>document.getElementById('shop-options')?.scrollIntoView({behavior:'smooth',block:'start'})}>
                <small>{packageCode==='standard'?'Size':packageCode?.toUpperCase()+' · Size'} {selectedSize}</small>
                <strong>{curr.symbol} {Math.round(displayPrice*quantity*curr.rate).toLocaleString('en-PK')}</strong>
              </button>
              <button type="button" onClick={()=>{const options=document.getElementById('shop-options');
                if(!inStock || options.getBoundingClientRect().top>window.innerHeight-240) options.scrollIntoView({behavior:'smooth',block:'start'});
                else handleBuyNow();
              }}>{inStock?'Buy now':'Choose size'} <ArrowRight size={18}/></button>
            </div>
            {/* Collapsible Accordions matching Jahaan "Product Details" */}
            <div className="pt-4 border-t border-neutral-200/60 divide-y divide-neutral-200/50">
              
              {/* 1. Product Details */}
              <div>
                <button
                  onClick={() => setOpenAccordion(openAccordion === 'details' ? '' : 'details')}
                  className="w-full py-3.5 flex items-center justify-between text-left text-[12px] uppercase tracking-[0.16em] font-medium text-[#1a1814] hover:text-[#67615c] transition-colors cursor-pointer"
                >
                  <span>Product Details</span>
                  <ChevronDown 
                    size={16} 
                    className={`transition-transform duration-300 ${openAccordion === 'details' ? 'rotate-180' : ''}`}
                  />
                </button>
                {openAccordion === 'details' && (
                  <div className="pb-4 text-[12.5px] text-[#67615c] font-light leading-relaxed space-y-2">
                    <p>{facts.description}</p>
                    {productSku && (
                      <p className="text-[12px] text-[#8c867f]">
                        <strong className="text-[#1a1814] font-medium">Product Code:</strong> {productSku}
                      </p>
                    )}
                    {facts.fabric && <p><strong>Fabric:</strong> {facts.fabric}</p>}
                    {product.type && <p><strong>Ensemble Type:</strong> {product.type}</p>}
                    {facts.details.length > 0 && <ul className="list-disc pl-4">{facts.details.map((detail, index) => <li key={index}>{detail}</li>)}</ul>}
                    {facts.care && <p><strong>Care instructions:</strong> {facts.care}</p>}
                  </div>
                )}
              </div>

              {/* 2. Inclusions */}
              <div>
                <button
                  onClick={() => setOpenAccordion(openAccordion === 'inclusions' ? '' : 'inclusions')}
                  className="w-full py-3.5 flex items-center justify-between text-left text-[12px] uppercase tracking-[0.16em] font-medium text-[#1a1814] hover:text-[#67615c] transition-colors cursor-pointer"
                >
                  <span>Package Inclusions</span>
                  <ChevronDown 
                    size={16} 
                    className={`transition-transform duration-300 ${openAccordion === 'inclusions' ? 'rotate-180' : ''}`}
                  />
                </button>
                {openAccordion === 'inclusions' && (
                  <div className="pb-4 text-[12.5px] text-[#67615c] font-light leading-relaxed">
                    {packageCode !== 'standard' && <p className="font-medium mb-1">{packageContents(packageCode)}{packageCode === '2pc' ? ' (dupatta not included).' : '.'}</p>}
                    {packageCode !== '2pc' && <p>{facts.includes || 'Check the product description for more details.'}</p>}
                  </div>
                )}
              </div>
            </div>

          </div>

        </div>
      </div>

      {product.product_video_path && (
        <ProductVideo
          key={`${product.id}:${product.product_video_path}`}
          path={product.product_video_path}
          poster={images[0]}
          title={product.title}
        />
      )}

      {guideLinks.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 mt-10 sm:mt-16">
          <div className="border-t border-[#e5dfd7] pt-5">
            <h2 className="text-lg font-medium mb-2 text-[#2c2824]" style={{ fontFamily: 'var(--font-family-editorial)' }}>Fabric & styling guides</h2>
            <p className="text-sm text-[#67615c] mb-3">Read more about the fabric, fit and styling of your outfit before ordering.</p>
            <div className="flex flex-wrap gap-x-6 gap-y-3 text-[12px] text-[#6f542c]">
              {guideLinks.map(item => <a key={item.href} href={item.href} className="underline underline-offset-4">{item.label} &rarr;</a>)}
            </div>
          </div>
        </section>
      )}

      {/* 3. "Complete The Look" / "You May Also Like" 4-Column Grid matching Jahaan */}
      {relatedProducts.length > 0 && (
        <section className="w-full max-w-[2000px] mx-auto px-2 sm:px-4 lg:px-8 mt-20 sm:mt-28 pt-12 border-t border-neutral-200/50">
          <div className="text-center mb-8 sm:mb-12">
            <h2 
              className="text-[28px] sm:text-[34px] lg:text-[38px] text-[#67615c] font-light tracking-tight mb-2"
              style={{ fontFamily: 'var(--font-family-editorial)' }}
            >
              Similar Suits
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 lg:gap-3.5">
            {relatedProducts.map((relProd) => (
              <ProductCard
                key={relProd.id}
                product={relProd}
                currency={currency}
                onQuickView={() => onSelectProduct && onSelectProduct(relProd)}
                isWishlisted={false}
              />
            ))}
          </div>
        </section>
      )}

    </div>
  );
}
