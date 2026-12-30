import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase.js';
import { getAdminProducts, checkIsAdmin } from '../services/supabaseService.js';
import AdminLogin from './AdminLogin.jsx';
import AdminLayout from './AdminLayout.jsx';
import AdminDashboard from './AdminDashboard.jsx';
import ProductEditor from './ProductEditor.jsx';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import StoreSettingsTab from './StoreSettingsTab.jsx';
import CollectionsTab from './CollectionsTab.jsx';
import OrdersTab from './OrdersTab.jsx';
import BlogTab from './blog/BlogTab.jsx';
import { Loader2 } from 'lucide-react';

const ADMIN_ROUTES = {
  products: '/admin/products',
  orders: '/admin/orders',
  collections: '/admin/collections',
  blog: '/admin/blog',
  settings: '/admin/settings',
};

function readAdminRoute() {
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/admin';
  const tab = Object.keys(ADMIN_ROUTES).find(key => path === ADMIN_ROUTES[key] || path.startsWith(ADMIN_ROUTES[key] + '/')) || 'products';
  return {
    tab,
    productView: path === '/admin/products/new' ? 'new' : 'list',
    blogSubView: path === '/admin/blog/new' ? 'new' : 'list',
  };
}

export default function AdminPage({ onBackToStore }) {
  // Session & Auth State
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  // View state: 'products' | 'orders' | 'collections' | 'blog' | 'settings'
  const [currentTab, setCurrentTab] = useState(() => readAdminRoute().tab);
  const [productView, setProductView] = useState(() => readAdminRoute().productView); // 'list' | 'new' | 'edit'
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [blogSubView, setBlogSubView] = useState(() => readAdminRoute().blogSubView); // 'list' | 'new'
  const [targetOrderId, setTargetOrderId] = useState(null);
  const clearTargetOrder = useCallback(() => setTargetOrderId(null), []);

  // Keep admin URLs in sync with tabs, including browser back/forward.
  useEffect(() => {
    const syncFromUrl = () => {
      const route = readAdminRoute();
      setCurrentTab(route.tab);
      setProductView(route.productView);
      setBlogSubView(route.blogSubView);
      setSelectedProduct(null);
    };
    if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
      window.history.replaceState({ page: 'admin' }, '', ADMIN_ROUTES.products);
    }
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const navigateAdmin = (tab, view = 'list') => {
    const path = tab === 'blog' && view === 'new'
      ? '/admin/blog/new'
      : tab === 'products' && view === 'new'
        ? '/admin/products/new'
        : ADMIN_ROUTES[tab] || ADMIN_ROUTES.products;
    if (window.location.pathname !== path) {
      window.history.pushState({ page: 'admin', tab }, '', path);
    }
    setCurrentTab(tab);
    setProductView(tab === 'products' && view === 'new' ? 'new' : 'list');
    setBlogSubView(tab === 'blog' && view === 'new' ? 'new' : 'list');
    setSelectedProduct(null);
  };

  const handleOpenOrder = (orderIdentifier) => {
    setTargetOrderId(orderIdentifier);
    navigateAdmin('orders');
  };

  // Data state
  const [products, setProducts] = useState([]);
  const [isProductsLoading, setIsProductsLoading] = useState(false);

  // 1. Initial Auth & Admin Check
  const authCheckSequence = useRef(0);
  const verifiedUserId = useRef(null);
  const verifySession = useCallback(async (showLoading = true) => {
    const sequence = ++authCheckSequence.current;
    if (showLoading) setIsAuthLoading(true);
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (sequence !== authCheckSequence.current) return;
      if (!session?.user) {
        verifiedUserId.current = null;
        setUser(null);
        setIsAdmin(false);
        return;
      }
      const adminVerified = await checkIsAdmin();
      if (sequence !== authCheckSequence.current) return;
      verifiedUserId.current = adminVerified ? session.user.id : null;
      setUser(session.user);
      setIsAdmin(adminVerified);
    } catch (err) {
      if (sequence !== authCheckSequence.current) return;
      console.warn('Session verification notice:', err);
      verifiedUserId.current = null;
      setUser(null);
      setIsAdmin(false);
    } finally {
      if (sequence === authCheckSequence.current) setIsAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    let timer;
    verifySession();

    // Supabase holds an auth lock while dispatching events. Never await a
    // Supabase call inside this callback (including on window refocus).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      clearTimeout(timer);
      ++authCheckSequence.current;
      if (event === 'SIGNED_OUT' || !session?.user) {
        verifiedUserId.current = null;
        setUser(null);
        setIsAdmin(false);
        setIsAuthLoading(false);
        return;
      }
      const sameVerifiedAdmin = verifiedUserId.current === session.user.id;
      if (!sameVerifiedAdmin) {
        verifiedUserId.current = null;
        setUser(null);
        setIsAdmin(false);
        setIsAuthLoading(true);
      }
      // Keep an already verified editor mounted during same-user auth events.
      // Recheck permissions only after the auth callback has returned.
      timer = setTimeout(() => { void verifySession(!sameVerifiedAdmin); }, 0);
    });

    return () => {
      clearTimeout(timer);
      ++authCheckSequence.current;
      subscription?.unsubscribe();
    };
  }, [verifySession]);

  // 2. Fetch Live Products for Admin
  const productRequest = useRef(0);
  const loadAdminProducts = useCallback(async (quiet = false) => {
    if (!isAdmin) return;
    const request = ++productRequest.current;
    if (quiet !== true) setIsProductsLoading(true);
    try {
      const data = await getAdminProducts();
      if (request === productRequest.current) setProducts(data || []);
    } catch (err) {
      console.warn('Failed to fetch admin products from Supabase:', err);
    } finally {
      if (request === productRequest.current) setIsProductsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      loadAdminProducts();
    }
  }, [isAdmin, loadAdminProducts]);

  useEffect(() => {
    if (!isAdmin || currentTab !== 'products' || productView !== 'list') return;
    const refresh = () => {
      if (!document.hidden && navigator.onLine) void loadAdminProducts(true);
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [isAdmin, currentTab, productView, loadAdminProducts]);

  // 3. Logout Handler
  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('Logout error:', err);
    } finally {
      ++authCheckSequence.current;
      verifiedUserId.current = null;
      setUser(null);
      setIsAdmin(false);
      setIsAuthLoading(false);
      setProductView('list');
      setCurrentTab('products');
      setSelectedProduct(null);
    }
  };

  // 4. Loading Splash Screen
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#faf8f6] flex flex-col items-center justify-center text-[#8c867f] gap-3">
        <Loader2 size={28} className="animate-spin text-[#c5a880]" />
        <span className="text-[12px] uppercase tracking-[0.2em] font-medium text-[#1a1814]">
          Verifying Atelier Access...
        </span>
      </div>
    );
  }

  // 5. Unauthenticated or Non-Admin -> Render AdminLogin
  if (!user || !isAdmin) {
    return (
      <AdminLogin 
        onLoginSuccess={() => verifySession()}
        onBackToStore={onBackToStore}
      />
    );
  }

  // 6. Authenticated Admin -> Render AdminLayout with Sub-view
  return (
    <AdminLayout
      currentTab={currentTab}
      workspaceKey={currentTab === 'products' ? `products:${productView}:${selectedProduct?.id ?? ''}` : currentTab === 'blog' ? `blog:${blogSubView}` : currentTab}
      onSelectTab={(tab) => {
        if (tab === 'blog' || tab === 'blog-list') navigateAdmin('blog');
        else if (tab === 'blog-new') navigateAdmin('blog', 'new');
        else navigateAdmin(tab);
      }}
      user={user}
      onLogout={handleLogout}
      onViewStore={onBackToStore}
      onOpenOrder={handleOpenOrder}
    >
      {/* Tab: Products */}
      {currentTab === 'products' && (
        <>
          {productView === 'list' && (
            <AdminDashboard
              products={products}
              isLoading={isProductsLoading}
              onRefresh={loadAdminProducts}
              onAddNewProduct={() => {
                navigateAdmin('products', 'new');
              }}
              onEditProduct={(prod) => {
                setSelectedProduct(prod);
                setProductView('edit');
              }}
            />
          )}

          {(productView === 'new' || productView === 'edit') && (
            <ErrorBoundary
              title="Product editor encountered an error"
              message="The editor hit an unexpected error. Your saved products are safe; please reopen the product."
              showErrorDetails
            >
              <ProductEditor
                key={productView === 'edit' ? (selectedProduct?.id || 'edit-product') : 'new-product'}
                product={productView === 'edit' ? selectedProduct : null}
                allProducts={products}
                onSaveSuccess={() => {
                  navigateAdmin('products');
                  loadAdminProducts();
                }}
                onCancel={() => {
                  navigateAdmin('products');
                }}
              />
            </ErrorBoundary>
          )}
        </>
      )}

      {/* Tab: Orders */}
      {currentTab === 'orders' && (
        <OrdersTab 
          initialOrderId={targetOrderId} 
          onClearInitialOrder={clearTargetOrder}
          currentUser={user}
        />
      )}

      {/* Tab: Collections */}
      {currentTab === 'collections' && (
        <CollectionsTab />
      )}

      {/* Tab: Blog & Editorial */}
      {currentTab === 'blog' && (
        <BlogTab key={blogSubView} initialSubView={blogSubView} />
      )}

      {/* Tab: Store Settings */}
      {currentTab === 'settings' && (
        <StoreSettingsTab />
      )}
    </AdminLayout>
  );
}
