import SizeGuideModal from './components/SizeGuideModal';
import { trackShopEvent } from './utils/storeEvents.js';
import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import './App.css';
import { PRODUCTS as DEFAULT_PRODUCTS } from './data/products';
import { getStorefrontNav, getShoppingNav, getMarkdownPercent, matchesCategory, collectionHasIndexableInventory } from './data/categories';
import { getProducts, isSupabaseConfigured } from './services/supabaseService';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ShippingConfigProvider, useShippingConfig } from './context/ShippingConfigContext.jsx';
import { 
  fetchCustomerCart, 
  syncCustomerCart, 
  mergeGuestCart, 
  clearCustomerCart, 
  revalidateCartItems,
  getCartItemKey
} from './services/customerCartService';
import { getProductSelection } from './utils/packagePricing.js';

import Header from './components/Header';
import NewArrivals from './components/NewArrivals';
import EditorialBanner from './components/EditorialBanner';
import SignatureEdit from './components/SignatureEdit';
import TrustBar from './components/TrustBar';
import Footer from './components/Footer';
import WhatsAppFloat from './components/WhatsAppFloat';

// Code-split Secondary Storefront Pages & Admin
const AdminPage = lazy(async () => {
  // A tab open across a deployment can still request the previous admin bundle.
  const retryKey = 'yasraf:admin-import-retry';
  try {
    const page = await import('./admin/AdminPage');
    try { sessionStorage.removeItem(retryKey); } catch { /* Storage may be blocked. */ }
    return page;
  } catch (error) {
    const loadFailed = /dynamically imported module|importing a module script failed|unable to preload css|loading chunk/i.test(error?.message);
    if (loadFailed && navigator.onLine && /^\/admin(?:\/|$)/.test(window.location.pathname)) {
      try {
        if (!sessionStorage.getItem(retryKey)) {
          sessionStorage.setItem(retryKey, '1');
          window.location.reload();
        }
      } catch { /* Fall back to manual retry if storage is blocked. */ }
    }
    throw error;
  }
});
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));
const CollectionsPage = lazy(() => import('./pages/CollectionsPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const ShippingPolicyPage = lazy(() => import('./pages/ShippingPolicyPage'));
const FAQPage = lazy(() => import('./pages/FAQPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const BlogPage = lazy(() => import('./pages/BlogPage'));
const BlogPostPage = lazy(() => import('./pages/BlogPostPage'));

import { getBlogPostBySlug } from './services/blogService';

// Code-split Customer Auth & Account Pages
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const AuthCallbackPage = lazy(() => import('./pages/auth/AuthCallbackPage'));
const AccountPage = lazy(() => import('./pages/account/AccountPage'));

import { updateDocumentSeo, findProductBySlug, getProductSlug, normalizeCollectionSlug, isValidSeoSlug, COLLECTION_SEO_DATA } from './utils/seo';

import CartDrawer from './components/CartDrawer';
import ErrorBoundary from './components/ErrorBoundary';

// Keep checkout available even when a deployment replaces lazy assets mid-session.
import CheckoutPage from './pages/CheckoutPage';

// Code-split Heavy Modals (Loaded on-demand when activated)
const QuickViewModal = lazy(() => import('./components/QuickViewModal'));
const SearchModal = lazy(() => import('./components/SearchModal'));
const TrackOrderModal = lazy(() => import('./components/TrackOrderModal'));
const StoryModal = lazy(() => import('./components/StoryModal'));
const WishlistModal = lazy(() => import('./components/WishlistModal'));
const ImageManagerModal = lazy(() => import('./components/ImageManagerModal'));
const WhatsAppChannelModal = lazy(() => import('./components/WhatsAppChannelModal'));

import { Check } from 'lucide-react';

function AppContent() {
  const shippingConfig = useShippingConfig();
  const { user, profile, lastMergedUserIdRef } = useAuth();

  // Support custom product images updated by user
  const [products, setProducts] = useState(() => {
    if (isSupabaseConfigured) return [];
    try {
      const savedCustomImages = localStorage.getItem('yasraf_custom_images');
      if (savedCustomImages) {
        const imageMap = JSON.parse(savedCustomImages);
        return DEFAULT_PRODUCTS.map((p) => {
          const custom = imageMap[p.id];
          return {
            ...p,
            image: (custom && custom.startsWith('data:image')) ? custom : p.image
          };
        });
      }
      return DEFAULT_PRODUCTS;
    } catch {
      return DEFAULT_PRODUCTS;
    }
  });

  // Persistence for Cart & Wishlist
  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = localStorage.getItem('yasraf_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [wishlistIds, setWishlistIds] = useState(() => {
    try {
      const saved = localStorage.getItem('yasraf_wishlist');
      return saved ? JSON.parse(saved) : ['yas-001', 'yas-002'];
    } catch {
      return ['yas-001', 'yas-002'];
    }
  });

  const [currency, setCurrency] = useState('PKR');
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Page Routing State ('home' | 'product' | 'collections' | 'about' | 'contact' | 'shipping' | 'login' | 'register' | 'forgot-password' | 'reset-password' | 'auth-callback' | 'account' | 'admin' | 'blog' | 'blog-post')
  const [currentPage, setCurrentPage] = useState(() =>
    typeof window !== 'undefined' && (window.location.pathname !== '/' || window.location.hash)
      ? 'catalog-loading' : 'home');
  const [routeReady, setRouteReady] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedBlogSlug, setSelectedBlogSlug] = useState(null);
  const [selectedBlogPost, setSelectedBlogPost] = useState(null);
  const handleBlogNotFound = useCallback(() => setCurrentPage('404'), []);
  const [accountParams, setAccountParams] = useState({ tab: 'overview', orderId: null });
  const [redirectAfterLogin, setRedirectAfterLogin] = useState(null);

  // Modals state
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [sizeGuide, setSizeGuide] = useState(null);
  const [isTrackOrderOpen, setIsTrackOrderOpen] = useState(false);
  const [isImageManagerOpen, setIsImageManagerOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [buyNowItem, setBuyNowItem] = useState(() => {
    try {
      const saved = sessionStorage.getItem('yasraf_buy_now');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [cartCheckoutMeta, setCartCheckoutMeta] = useState(null);
  const [storyIndex, setStoryIndex] = useState(null);
  const [isWhatsAppChannelOpen, setIsWhatsAppChannelOpen] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const [catalogPending, setCatalogPending] = useState(isSupabaseConfigured);
  const [slowCatalog, setSlowCatalog] = useState(false);
  useEffect(() => {
    if (!catalogPending) return;
    const timer = setTimeout(() => setSlowCatalog(true), 4000);
    return () => clearTimeout(timer);
  }, [catalogPending]);
  const navItems = getStorefrontNav(products);
  const maxDiscount = products.reduce((max, product) => Math.max(max, getMarkdownPercent(product)), 0);

  // Live catalog synchronization with Supabase
  const refreshCatalog = useCallback(async () => {
    try {
      const res = await getProducts();
      if (res.data && !res.error) {
        setProducts(res.data);
      }
    } catch (err) {
      console.warn('Failed to load live catalog from Supabase:', err);
    } finally {
      setCatalogPending(false);
    }
  }, []);

  useEffect(() => {
    refreshCatalog();
  }, [refreshCatalog]);

  // Handle Cart Merging & Account Cart Restoration on Authentication State Change
  const prevUserRef = useRef(null);
  const cartSyncSeqRef = useRef(0);
  const isCheckoutActiveRef = useRef(false);

  useEffect(() => {
    const handleAuthCartSync = async () => {
      // 1. User Just Logged In (or session restored)
      if (user && user.id) {
        // Only merge guest cart once per distinct user login
        if (lastMergedUserIdRef.current !== user.id) {
          lastMergedUserIdRef.current = user.id;

          let guestItems = [];
          try {
            const raw = localStorage.getItem('yasraf_cart');
            guestItems = raw ? JSON.parse(raw) : [];
          } catch {
            guestItems = [];
          }

          if (guestItems.length > 0) {
            try {
              const mergeResult = await mergeGuestCart(user.id, guestItems, products);
              if (mergeResult.success && Array.isArray(mergeResult.mergedItems)) {
                setCartItems(mergeResult.mergedItems);
                if (mergeResult.notices?.length > 0) {
                  showToast(mergeResult.notices[0]);
                }
              }
            } catch (mergeErr) {
              console.warn('[App] Guest cart merge warning:', mergeErr);
            }
          } else {
            // Restore customer cart from Supabase with strict error verification
            try {
              const fetchResult = await fetchCustomerCart(user.id, products);
              // A failed fetch must NOT be treated as an empty cart that gets saved!
              if (fetchResult.success && Array.isArray(fetchResult.items)) {
                setCartItems(fetchResult.items);
                if (fetchResult.notices?.length > 0) {
                  showToast(fetchResult.notices[0]);
                }
              }
            } catch (fetchErr) {
              console.warn('[App] Customer cart fetch warning:', fetchErr);
            }
          }
        }
      } 
      // 2. User Just Logged Out
      else if (prevUserRef.current && !user) {
        // Clear private account cart state to ensure no data bleed
        setCartItems([]);
        try {
          localStorage.removeItem('yasraf_cart');
          localStorage.removeItem('yasraf_last_order');
        } catch {}
        showToast('You have been signed out.');
        if (currentPage === 'account') {
          setCurrentPage('home');
          window.history.pushState({ page: 'home' }, '', '/');
        }
      }

      prevUserRef.current = user;
    };

    handleAuthCartSync();
  }, [user, products, showToast, lastMergedUserIdRef, currentPage]);

  // Persist cart changes safely without race conditions or overwriting post-checkout
  const persistCart = useCallback((nextCart) => {
    if (isCheckoutActiveRef.current) return;

    if (user) {
      const seq = ++cartSyncSeqRef.current;
      syncCustomerCart(user.id, nextCart, products).then(res => {
        if (seq !== cartSyncSeqRef.current || isCheckoutActiveRef.current) return;
        if (res?.reconciledItems) {
          setCartItems(res.reconciledItems);
        }
      }).catch(err => {
        console.warn('[App] Cart sync error:', err);
      });
    } else {
      try {
        localStorage.setItem('yasraf_cart', JSON.stringify(nextCart));
      } catch {}
    }
  }, [user, products]);

  // Cart operations
  const handleAddToCart = (productToAdd) => {
    // Resolve existing catalog SKU if not directly attached, without generating any new SKU
    const catalogItem = products.find((p) => p.id === productToAdd.id);
    const existingSku = (productToAdd.sku || catalogItem?.sku)?.trim() || null;
    const candidate = {
      ...productToAdd,
      sku: existingSku || undefined
    };
    const resolvedProduct = revalidateCartItems([candidate], products).validatedItems[0];
    if (!resolvedProduct || resolvedProduct.isUnavailable || resolvedProduct.isOutOfStock) {
      showToast('This selection is no longer available. Please choose another size or package.');
      return;
    }

    setCartItems((prev) => {
      const existingIndex = prev.findIndex(item => getCartItemKey(item) === getCartItemKey(resolvedProduct));
      const alreadyInBag = prev.filter(item => item.variantId && item.variantId === resolvedProduct.variantId)
        .reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
      const addedQuantity = Math.min(resolvedProduct.quantity || 1, Math.max(0, resolvedProduct.availableStock - alreadyInBag));
      if (addedQuantity < 1) {
        showToast('Available stock for this size is already in your bag.');
        return prev;
      }

      let nextCart;
      if (existingIndex > -1) {
        nextCart = [...prev];
        nextCart[existingIndex] = { ...resolvedProduct, quantity: (Number(prev[existingIndex].quantity) || 1) + addedQuantity };
      } else {
        nextCart = [...prev, { ...resolvedProduct, quantity: addedQuantity }];
      }

      persistCart(nextCart);
      trackShopEvent('add_to_cart', [{ ...resolvedProduct, quantity: addedQuantity }]);
      showToast(`Added "${productToAdd.title}" to bag!`);
      return nextCart;
    });
  };

  const handleUpdateQuantity = (itemToUpdate, newQuantity) => {
    if (newQuantity <= 0) {
      handleRemoveFromCart(itemToUpdate);
      return;
    }

    setCartItems((prev) => {
      const nextCart = prev.map((item) => {
        if (getCartItemKey(item) === getCartItemKey(itemToUpdate)) {
          const otherQty = prev.filter(other => other.variantId && other.variantId === item.variantId && getCartItemKey(other) !== getCartItemKey(item))
            .reduce((sum, other) => sum + (Number(other.quantity) || 1), 0);
          const max = Math.max(1, (Number(item.availableStock) || Number(item.quantity) || 1) - otherQty);
          return { ...item, quantity: Math.min(newQuantity, max) };
        }
        return item;
      });

      persistCart(nextCart);
      return nextCart;
    });
  };

  const handleRemoveFromCart = (itemToRemove) => {
    setCartItems((prev) => {
      const nextCart = prev.filter(item => getCartItemKey(item) !== getCartItemKey(itemToRemove));

      persistCart(nextCart);
      return nextCart;
    });
  };

  // Wishlist operations
  const handleToggleWishlist = (product) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(product.id);
      if (exists) {
        showToast(`Removed from wishlist`);
        return prev.filter((id) => id !== product.id);
      } else {
        showToast(`Saved to your wishlist!`);
        return [...prev, product.id];
      }
    });
  };

  const handleRemoveWishlistId = (id) => {
    setWishlistIds((prev) => prev.filter((item) => item !== id));
  };

  // Revalidate cart items when catalog products update
  useEffect(() => {
    if (products.length > 0 && cartItems.length > 0) {
      const { validatedItems } = revalidateCartItems(cartItems, products);
      setCartItems(validatedItems);
    }
  }, [products]);

  // Save wishlist locally
  useEffect(() => {
    try {
      localStorage.setItem('yasraf_wishlist', JSON.stringify(wishlistIds));
    } catch (e) {
      console.error(e);
    }
  }, [wishlistIds]);

  // Handle custom image updates
  const handleUpdateProductImage = (productId, newImageDataUrl) => {
    setProducts((prev) => {
      const updated = prev.map((p) => (p.id === productId ? { ...p, image: newImageDataUrl } : p));
      try {
        const imageMap = {};
        updated.forEach((p) => {
          imageMap[p.id] = p.image;
        });
        localStorage.setItem('yasraf_custom_images', JSON.stringify(imageMap));
      } catch (err) {
        console.error(err);
      }
      return updated;
    });
    showToast('Product photo updated successfully!');
  };

  // Navigation Controller with History API & Dynamic SEO Routing
  const navigateTo = (page, param = null) => {
    // Protected Account Route: Prompt Login if Unauthenticated
    if (page === 'account' && !user) {
      setRedirectAfterLogin('account');
      setCurrentPage('login');
      window.history.pushState({ page: 'login' }, '', '/login');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setCurrentPage(page);

    if (page === 'admin') {
      window.history.pushState({ page: 'admin' }, '', '/admin');
    } else if (page === 'product') {
      const prod = param || products[0];
      setSelectedProduct(prod);
      const slug = getProductSlug(prod);
      window.history.pushState({ page: 'product', id: prod.id, slug }, '', `/products/${slug}`);
    } else if (page === 'collections') {
      const cat = normalizeCollectionSlug(param || 'all');
      setActiveCategory(cat);
      const path = cat === 'all' ? '/collections' : `/collections/${cat}`;
      window.history.pushState({ page: 'collections', category: cat }, '', path);
    } else if (page === 'account') {
      const tab = typeof param === 'string' ? param : (param?.tab || 'overview');
      const orderId = param?.orderId || null;
      setAccountParams({ tab, orderId });
      const query = orderId ? `&order=${orderId}` : '';
      window.history.pushState({ page: 'account', tab, orderId }, '', `/account?tab=${tab}${query}`);
    } else if (page === 'home') {
      window.history.pushState({ page: 'home' }, '', '/');
    } else if (page === 'about') {
      window.history.pushState({ page: 'about' }, '', '/about');
    } else if (page === 'contact') {
      window.history.pushState({ page: 'contact' }, '', '/contact');
    } else if (page === 'shipping') {
      window.history.pushState({ page: 'shipping' }, '', '/shipping');
    } else if (page === 'faq') {
      window.history.pushState({ page: 'faq' }, '', '/faq');
    } else if (page === 'blog') {
      setSelectedBlogSlug(null);
      setSelectedBlogPost(null);
      window.history.pushState({ page: 'blog' }, '', '/blog');
    } else if (page === 'blog-post') {
      const slug = typeof param === 'string' ? param : param?.slug;
      setSelectedBlogSlug(slug);
      if (param && typeof param === 'object') {
        setSelectedBlogPost(param);
      } else {
        setSelectedBlogPost(null);
      }
      window.history.pushState({ page: 'blog-post', slug }, '', `/blog/${slug}`);
    } else if (page === 'login') {
      window.history.pushState({ page: 'login' }, '', '/login');
    } else if (page === 'register') {
      window.history.pushState({ page: 'register' }, '', '/register');
    } else if (page === 'forgot-password') {
      window.history.pushState({ page: 'forgot-password' }, '', '/forgot-password');
    } else if (page === 'reset-password') {
      window.history.pushState({ page: 'reset-password' }, '', '/reset-password');
    } else if (page === 'checkout') {
      window.history.pushState({ page: 'checkout' }, '', '/checkout');
    } else {
      window.history.pushState({ page }, '', `/${page}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle URL Synchronization for Clean Canonical URLs, History API, and legacy hashes
  useEffect(() => {
    const handleUrlChange = () => {
      const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
      const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
      const hash = rawHash.toLowerCase();

      // 1. Admin
      if (pathname === '/admin' || pathname.startsWith('/admin/') || hash === 'admin' || hash.startsWith('admin/')) {
        setCurrentPage('admin');
        return;
      }

      // 2. Auth & Utility Pages (Pathname or Hash)
      if (pathname === '/login' || hash === 'login') {
        setCurrentPage('login');
        return;
      }
      if (pathname === '/register' || hash === 'register') {
        setCurrentPage('register');
        return;
      }
      if (pathname === '/forgot-password' || hash === 'forgot-password') {
        setCurrentPage('forgot-password');
        return;
      }
      if (pathname === '/reset-password' || hash.startsWith('reset-password') || hash.includes('type=recovery')) {
        setCurrentPage('reset-password');
        return;
      }
      if (pathname === '/auth-callback' || pathname === '/auth/callback' || hash.startsWith('auth-callback') || hash.includes('access_token=') || hash.includes('error=')) {
        setCurrentPage('auth-callback');
        return;
      }
      if (pathname === '/account' || hash.startsWith('account')) {
        const searchParams = new URLSearchParams(window.location.search || (rawHash.includes('?') ? rawHash.slice(rawHash.indexOf('?')) : ''));
        const tab = searchParams.get('tab') || 'overview';
        const orderId = searchParams.get('order') || null;
        setAccountParams({ tab, orderId });
        setCurrentPage('account');
        return;
      }

      // 3. Products: /products/:slug or /product/:id or hash #product/...
      if (pathname.startsWith('/products/') || pathname.startsWith('/product/') || hash.startsWith('product/')) {
        const slugOrId = pathname.startsWith('/products/') 
          ? pathname.replace(/^\/products\//, '')
          : pathname.startsWith('/product/')
            ? pathname.replace(/^\/product\//, '')
            : rawHash.replace(/^product\//i, '');
        
        const found = findProductBySlug(products, slugOrId);
        if (found) {
          setSelectedProduct(found);
          setCurrentPage('product');
          return;
        } else {
          setCurrentPage(catalogPending ? 'catalog-loading' : '404');
          return;
        }
      }

      // 4. Collections: /collections or /collections/:category or hash #collections/...
      if (pathname === '/collections' || pathname.startsWith('/collections/') || hash === 'collections' || hash.startsWith('collections/')) {
        let cat = 'all';
        try {
          if (pathname.startsWith('/collections/')) {
            cat = decodeURIComponent(pathname.replace(/^\/collections\//, ''));
          } else if (hash.startsWith('collections/')) {
            cat = decodeURIComponent(rawHash.replace(/^collections\//i, ''));
          }
        } catch {
          setCurrentPage('404');
          return;
        }
        cat = normalizeCollectionSlug(cat);
        if (!isValidSeoSlug(cat) || (!catalogPending && !Object.hasOwn(COLLECTION_SEO_DATA, cat) &&
            !products.some(product => matchesCategory(product, cat)))) {
          setCurrentPage('404');
          return;
        }
        setActiveCategory(cat || 'all');
        setCurrentPage('collections');
        return;
      }

      // 5. Static Public Pages
      if (pathname === '/about' || hash === 'about') {
        setCurrentPage('about');
        return;
      }
      if (pathname === '/contact' || hash === 'contact') {
        setCurrentPage('contact');
        return;
      }
      if (pathname === '/shipping' || hash === 'shipping') {
        setCurrentPage('shipping');
        return;
      }
      if (pathname === '/faq' || hash === 'faq') {
        setCurrentPage('faq');
        return;
      }
      if (pathname === '/checkout' || hash === 'checkout') {
        setCurrentPage('checkout');
        return;
      }

      // 6. Blog Routes: /blog or /blog/:slug or hash #blog/...
      if (pathname === '/blog' || hash === 'blog') {
        setCurrentPage('blog');
        setSelectedBlogSlug(null);
        setSelectedBlogPost(null);
        return;
      }
      if (pathname.startsWith('/blog/') || hash.startsWith('blog/')) {
        const slug = pathname.startsWith('/blog/')
          ? pathname.replace(/^\/blog\//, '').trim()
          : rawHash.replace(/^blog\//i, '').trim();
        if (slug) {
          setSelectedBlogSlug(slug);
          setCurrentPage('blog-post');
          return;
        } else {
          setCurrentPage('blog');
          return;
        }
      }

      // 7. Homepage
      if (pathname === '/' && (!rawHash || rawHash === '')) {
        setCurrentPage('home');
        return;
      }

      // 8. Unknown route -> 404
      if (pathname !== '/') {
        setCurrentPage('404');
        return;
      }

      setCurrentPage('home');
    };

    handleUrlChange();
    setRouteReady(true);
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, [products, catalogPending]);

  // Synchronize blog post data for SEO and sharing
  useEffect(() => {
    if (currentPage === 'blog-post' && selectedBlogSlug) {
      let isMounted = true;
      getBlogPostBySlug(selectedBlogSlug, true).then((p) => {
        if (isMounted && p) {
          setSelectedBlogPost(p);
        }
      });
      return () => { isMounted = false; };
    } else if (currentPage !== 'blog-post') {
      setSelectedBlogPost(null);
    }
  }, [currentPage, selectedBlogSlug]);

  // Synchronize dynamic SEO metadata, canonicals, robots, and JSON-LD on route changes
  useEffect(() => {
    // Preserve the correct initial server metadata until the live client
    // route and its data have been resolved. Never apply the home canonical
    // temporarily to a product or journal URL.
    if (!routeReady || currentPage === 'catalog-loading' ||
        (currentPage === 'blog-post' && selectedBlogPost?.slug !== selectedBlogSlug) ||
        (currentPage === 'collections' && catalogPending)) return;
    updateDocumentSeo({
      page: currentPage,
      product: selectedProduct,
      selection: selectedProduct ? getProductSelection(selectedProduct, window.location.search) : undefined,
      category: activeCategory,
      currency,
      blogPost: selectedBlogPost,
      shippingConfig,
      collectionIndexable: currentPage !== 'collections' ||
        collectionHasIndexableInventory(products, activeCategory)
    });
  }, [routeReady, currentPage, selectedProduct, activeCategory, currency, selectedBlogPost, selectedBlogSlug, catalogPending, products, shippingConfig]);

  // Login Success Callback preserving destination
  const handleLoginSuccess = (targetOverride = null, authUser = null) => {
    const destination = targetOverride || redirectAfterLogin;
    setRedirectAfterLogin(null);

    const activeUser = authUser || user;
    const clientName = profile?.full_name 
      || activeUser?.user_metadata?.full_name 
      || activeUser?.email?.split('@')[0] 
      || 'Client';

    showToast(`Welcome back, ${clientName}!`);

    if (destination === 'checkout') {
      navigateTo('checkout');
    } else {
      // Automatically open the storefront homepage using the existing navigation system
      navigateTo('home');
    }
  };

  // Trigger Buy Now direct single-item checkout without modifying cart
  const handleBuyNow = useCallback((productToBuy) => {
    const item = revalidateCartItems([productToBuy], products).validatedItems[0];
    if (!item || item.isUnavailable || item.isOutOfStock) {
      showToast('This selection is no longer available. Please choose another size or package.');
      return;
    }
    setBuyNowItem(item);
    try {
      sessionStorage.setItem('yasraf_buy_now', JSON.stringify(item));
    } catch {}
    navigateTo('checkout');
  }, [products, showToast]);

  // Trigger standard full-cart checkout from Cart Drawer
  const handleOpenCartCheckout = useCallback((meta = null) => {
    setBuyNowItem(null);
    try {
      sessionStorage.removeItem('yasraf_buy_now');
    } catch {}
    setCartCheckoutMeta(meta);
    navigateTo('checkout');
  }, []);

  const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));
  const totalCartCount = cartItems.reduce((acc, item) => acc + (parseInt(item.quantity, 10) || 1), 0);

  // Do not paint the empty-catalog campaign or a partial menu during startup.
  if (!routeReady || (catalogPending && ['home', 'collections', 'catalog-loading'].includes(currentPage))) {
    return (
      <div role="status" aria-label="Loading Yasraf" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'white' }}>
        <div className="text-center">
          <img src="/yasraf-logo.svg" alt="Yasraf" width="136" className="mx-auto" />
          {slowCatalog && <p className="mt-4 text-sm">Still loading… <button className="underline" onClick={() => window.location.reload()}>Retry</button></p>}
        </div>
      </div>
    );
  }

  if (currentPage === 'admin') return <AdminWorkspace />;

  return (
    <div className="yasraf-app" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="toast-luxury">
          <Check size={16} style={{ color: '#c5a880' }} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Single-Line Header & Navbar with Adaptive Theme */}
      <Header
        navItems={navItems}
        cartCount={totalCartCount}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenVIPChannel={() => setIsWhatsAppChannelOpen(true)}
        onNavigateHome={() => navigateTo('home')}
        onNavigateCollections={(cat) => navigateTo('collections', cat)}
        onNavigatePage={(page, param) => navigateTo(page, param)}
      />

      {/* Main Page Rendering */}
      <main className="flex-1 w-full">
        <Suspense fallback={<div className="min-h-[40vh] flex items-center justify-center text-[#c5a880]"><div className="w-6 h-6 border-2 border-[#c5a880] border-t-transparent rounded-full animate-spin" /></div>}>
          {currentPage === 'home' && (
            <>
              <EditorialBanner
                discount={maxDiscount}
                featuredProducts={['emerald-noor-embroidered-3-piece', 'celestial-ice-blue']
                  .map((slug) => products.find((product) => product.slug === slug))
                  .filter((product) => product?.image && product.inStock)}
                onSelectProduct={(product) => navigateTo('product', product)}
                onShopSale={() => navigateTo('collections', 'sale')}
                onShopCollections={() => navigateTo('collections', 'all')}
              />
              <NewArrivals
                products={products}
                currency={currency}
                onQuickView={(prod) => navigateTo('product', prod)}
                wishlistIds={wishlistIds}
                onToggleWishlist={handleToggleWishlist}
                onSelectCategory={(cat) => navigateTo('collections', cat)}
              />
              <SignatureEdit
                products={products}
                currency={currency}
                onQuickView={(prod) => navigateTo('product', prod)}
                wishlistIds={wishlistIds}
                onToggleWishlist={handleToggleWishlist}
                onDiscover={() => navigateTo('collections', 'all')}
              />
              <TrustBar />
            </>
          )}

          {currentPage === 'catalog-loading' && (
            <p role="status" className="px-6 pb-12 pt-36 text-center">Loading product…</p>
          )}

          {/* Dedicated Product Detail Page */}
          {currentPage === 'product' && (
            <ProductDetailPage
              product={selectedProduct || products[0]}
              allProducts={products}
              currency={currency}
              onAddToCart={handleAddToCart}
              onBuyNow={handleBuyNow}
              onBackToHome={() => navigateTo('home')}
              onSelectProduct={(prod) => navigateTo('product', prod)}
              onOpenSizeGuide={(sizes) => setSizeGuide({ sizes, slug: (selectedProduct || products[0])?.slug })}
              isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
              onToggleWishlist={handleToggleWishlist}
              onOpenCart={() => setIsCartOpen(true)}
            />
          )}

          {/* Collections Catalog Page */}
          {currentPage === 'collections' && (
            <CollectionsPage
              products={products}
              currency={currency}
              activeCategory={activeCategory}
              onSelectCategory={(cat) => {
                setActiveCategory(cat);
                const path = cat === 'all' ? '/collections' : `/collections/${cat}`;
                window.history.pushState({ page: 'collections', category: cat }, '', path);
              }}
              onSelectProduct={(prod) => navigateTo('product', prod)}
              onBackToHome={() => navigateTo('home')}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
            />
          )}

          {/* Customer Auth Pages */}
          {currentPage === 'login' && (
            <LoginPage
              onLoginSuccess={handleLoginSuccess}
              onNavigateRegister={() => navigateTo('register')}
              onNavigateForgotPassword={() => navigateTo('forgot-password')}
              onBackToStore={() => navigateTo('home')}
              redirectTarget={redirectAfterLogin}
            />
          )}

          {currentPage === 'register' && (
            <RegisterPage
              onRegisterSuccess={handleLoginSuccess}
              onNavigateLogin={() => navigateTo('login')}
              onBackToStore={() => navigateTo('home')}
              redirectTarget={redirectAfterLogin}
            />
          )}

          {currentPage === 'forgot-password' && (
            <ForgotPasswordPage
              onNavigateLogin={() => navigateTo('login')}
              onBackToStore={() => navigateTo('home')}
            />
          )}

          {currentPage === 'reset-password' && (
            <ResetPasswordPage
              onResetSuccess={() => navigateTo('account')}
              onBackToStore={() => navigateTo('home')}
            />
          )}

          {currentPage === 'auth-callback' && (
            <AuthCallbackPage
              onNavigateLogin={() => navigateTo('login')}
              onNavigateResetPassword={() => navigateTo('reset-password')}
              onNavigateAccount={() => navigateTo('account')}
              onBackToStore={() => navigateTo('home')}
            />
          )}

          {/* Customer Account Area */}
          {currentPage === 'account' && (
            user ? (
              <AccountPage
                onNavigateHome={() => navigateTo('home')}
                onNavigateCollections={() => navigateTo('collections', 'all')}
                onAddToCart={handleAddToCart}
                onOpenCart={() => setIsCartOpen(true)}
                catalogProducts={products}
                initialTab={accountParams.tab || 'overview'}
                initialOrderId={accountParams.orderId}
                showToast={showToast}
              />
            ) : (
              <LoginPage
                onLoginSuccess={handleLoginSuccess}
                onNavigateRegister={() => navigateTo('register')}
                onNavigateForgotPassword={() => navigateTo('forgot-password')}
                onBackToStore={() => navigateTo('home')}
                redirectTarget={null}
              />
            )
          )}

          {/* About The Atelier Page */}
          {currentPage === 'about' && (
            <AboutPage
              onBackToHome={() => navigateTo('home')}
              onExploreCollections={() => navigateTo('collections', 'all')}
            />
          )}

          {/* Client Concierge & Contact Page */}
          {currentPage === 'contact' && (
            <ContactPage
              onBackToHome={() => navigateTo('home')}
            />
          )}

          {/* Dedicated Checkout Page */}
          {currentPage === 'checkout' && (
            <ErrorBoundary fallback={
              <section role="alert" className="min-h-screen pt-44 px-6 text-center">
                <h1 className="text-2xl">Checkout couldn’t open</h1>
                <p className="my-4">If you already confirmed, check your orders before trying again.</p>
                <button type="button" className="rounded-xl bg-[#19362e] px-6 py-3 text-white" onClick={() => window.location.reload()}>
                  Reload checkout
                </button>
              </section>
            }>
            <CheckoutPage
              cartItems={cartItems}
              buyNowItem={buyNowItem && products.length > 0 ? revalidateCartItems([buyNowItem], products).validatedItems[0] : buyNowItem}
              cartCheckoutMeta={cartCheckoutMeta}
              currency={currency}
              onBackToStore={() => navigateTo('home')}
              onNavigateCollections={() => navigateTo('collections', 'all')}
              onNavigateAccount={(tab, orderId) => navigateTo('account', { tab, orderId })}
              onNavigateLogin={(target) => {
                setRedirectAfterLogin(target || 'checkout');
                navigateTo('login');
              }}
              onOrderPlaced={async ({ isBuyNow }) => {
                setBuyNowItem(null);
                try {
                  sessionStorage.removeItem('yasraf_buy_now');
                } catch {}

                // Only clear the cart if standard cart checkout was completed
                if (!isBuyNow) {
                  cartSyncSeqRef.current++;
                  isCheckoutActiveRef.current = true;

                  setCartItems([]);
                  try {
                    localStorage.removeItem('yasraf_cart');
                  } catch {}

                  if (user) {
                    try {
                      await clearCustomerCart(user.id);
                      const { items: reloadedItems } = await fetchCustomerCart(user.id, products);
                      setCartItems(reloadedItems || []);
                    } catch (reloadErr) {
                      console.warn('[App] Post-checkout cart reload warning:', reloadErr);
                    }
                  }

                  setTimeout(() => {
                    isCheckoutActiveRef.current = false;
                  }, 1500);
                }
              }}
            />
            </ErrorBoundary>
          )}

          {/* Nationwide Shipping & Exchange Policy Page */}
          {currentPage === 'shipping' && (
            <ShippingPolicyPage
              onBackToHome={() => navigateTo('home')}
              onOpenConcierge={() => navigateTo('contact')}
            />
          )}

          {currentPage === 'faq' && <FAQPage />}

          {/* Dedicated Atelier Blog Overview Page */}
          {currentPage === 'blog' && (
            <BlogPage
              onNavigateHome={() => navigateTo('home')}
              onNavigatePost={(slug) => navigateTo('blog-post', slug)}
            />
          )}

          {/* Dedicated Atelier Blog Post Detail Page */}
          {currentPage === 'blog-post' && (
            <BlogPostPage
              slug={selectedBlogSlug}
              onNavigateHome={() => navigateTo('home')}
              onNavigateBlog={() => navigateTo('blog')}
              onNavigatePost={(slug) => navigateTo('blog-post', slug)}
              onNotFound={handleBlogNotFound}
            />
          )}

          {/* Atelier 404 Error Page */}
          {currentPage === '404' && (
            <NotFoundPage
              onBackToHome={() => navigateTo('home')}
              onExploreCollections={(cat) => navigateTo('collections', cat || 'all')}
            />
          )}
        </Suspense>
      </main>

      {/* Luxury Footer with Customer Account Integration */}
      <Footer
        navItems={[...navItems, ...getShoppingNav(products)]}
        onOpenTrackOrder={() => setIsTrackOrderOpen(true)}
        onOpenSizeGuide={(sizes) => setSizeGuide({ sizes })}
        onSelectCategory={(cat) => navigateTo('collections', cat)}
        onNavigatePage={(page, param) => navigateTo(page, param)}
        onNavigateHome={() => navigateTo('home')}
      />

      {/* Floating VIP WhatsApp Assistance */}
      {!['checkout','product'].includes(currentPage) && <WhatsAppFloat />}

      {/* Modals & Slide Drawers (Lazy Loaded On-Demand) */}
      <ErrorBoundary fallback={null}>
        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          cartItems={cartItems}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveFromCart}
          onOpenCheckout={handleOpenCartCheckout}
          currency={currency}
        />
      </ErrorBoundary>

      <Suspense fallback={null}>
        {quickViewProduct && (
          <QuickViewModal
            product={quickViewProduct}
            isOpen={!!quickViewProduct}
            onClose={() => setQuickViewProduct(null)}
            currency={currency}
            onAddToCart={handleAddToCart}
            onOpenSizeGuide={(sizes) => setSizeGuide({ sizes, slug: (quickViewProduct)?.slug })}
            isWishlisted={quickViewProduct ? wishlistIds.includes(quickViewProduct.id) : false}
            onToggleWishlist={handleToggleWishlist}
            onDirectBuyNow={(prod) => {
              handleBuyNow(prod);
              setQuickViewProduct(null);
            }}
            allProducts={products}
            onSelectProduct={(p) => {
              setQuickViewProduct(null);
              navigateTo('product', p);
            }}
          />
        )}

        {sizeGuide && (
          <SizeGuideModal
            isOpen sizes={sizeGuide.sizes} slug={sizeGuide.slug}
            onClose={() => setSizeGuide(null)}
          />
        )}

        {isSearchOpen && (
          <SearchModal
            isOpen={isSearchOpen}
            onClose={() => setIsSearchOpen(false)}
            products={products}
            currency={currency}
            onSelectProduct={(prod) => {
              setIsSearchOpen(false);
              navigateTo('product', prod);
            }}
          />
        )}

        {isTrackOrderOpen && (
          <TrackOrderModal
            isOpen={isTrackOrderOpen}
            onClose={() => setIsTrackOrderOpen(false)}
          />
        )}

        {storyIndex !== null && (
          <StoryModal
            isOpen={storyIndex !== null}
            initialIndex={storyIndex || 0}
            onClose={() => setStoryIndex(null)}
            onSelectCategory={(cat) => {
              setStoryIndex(null);
              navigateTo('collections', cat);
            }}
          />
        )}

        {isWishlistOpen && (
          <WishlistModal
            isOpen={isWishlistOpen}
            onClose={() => setIsWishlistOpen(false)}
            wishlistProducts={wishlistedProducts}
            onRemoveWishlist={handleRemoveWishlistId}
            onAddToCart={handleAddToCart}
            currency={currency}
          />
        )}

        {isImageManagerOpen && (
          <ImageManagerModal
            isOpen={isImageManagerOpen}
            onClose={() => setIsImageManagerOpen(false)}
            products={products}
            onUpdateProductImage={handleUpdateProductImage}
          />
        )}

        {/* Outcome-Driven WhatsApp Channel VIP Popup Modal */}
        {isWhatsAppChannelOpen && (
          <WhatsAppChannelModal
            isOpen={isWhatsAppChannelOpen}
            onClose={() => {
              setIsWhatsAppChannelOpen(false);
              try {
                sessionStorage.setItem('yasraf_wa_channel_popup', 'dismissed');
              } catch {}
            }}
            onApplyVoucher={(code) => showToast(`Voucher "${code}" copied to clipboard!`)}
          />
        )}
      </Suspense>
    </div>
  );
}

function AdminWorkspace() {
  return (
    <ErrorBoundary title="YASRAF Admin could not be displayed" onReset={() => window.location.reload()}>
      <Suspense fallback={<div role="status" className="min-h-screen grid place-items-center bg-[#faf8f6]"><img src="/yasraf-logo.svg" width="136" alt="Opening Yasraf Admin" /></div>}>
        <AdminPage onBackToStore={() => window.location.assign('/')} />
      </Suspense>
    </ErrorBoundary>
  );
}

// Keep direct admin sessions independent of storefront auth, catalog and cart effects.
function isAdminPath() {
  return /^\/admin(?:\/|$)/i.test(window.location.pathname);
}

export default function App() {
  const [directAdmin, setDirectAdmin] = useState(isAdminPath);
  useEffect(() => {
    const sync = () => setDirectAdmin(isAdminPath());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  if (directAdmin) return <AdminWorkspace />;
  return (
    <AuthProvider>
      <ShippingConfigProvider>
        <AppContent />
      </ShippingConfigProvider>
    </AuthProvider>
  );
}
