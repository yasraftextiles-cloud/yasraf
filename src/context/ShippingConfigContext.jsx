import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { normalizeShippingConfig } from '../utils/shippingConfig.js';

const defaults = normalizeShippingConfig();
const ShippingConfigContext = createContext(defaults);
const CHANGE_EVENT = 'yasraf:shipping-config-changed';
const STORAGE_KEY = 'yasraf-shipping-config-revision';

export function notifyShippingConfigChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(CHANGE_EVENT));
  try { localStorage.setItem(STORAGE_KEY, String(Date.now())); } catch { /* storage may be unavailable */ }
}

export function ShippingConfigProvider({ children }) {
  const [config, setConfig] = useState(defaults);
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let disposed = false;
    let sequence = 0;
    const refresh = async () => {
      const request = ++sequence;
      try {
        // Only the public shipping row is needed; do not retrieve private admin settings.
        const { data, error } = await supabase.from('store_settings')
          .select('value').eq('key', 'shipping_config').maybeSingle();
        if (!disposed && request === sequence && !error && data?.value) {
          setConfig(normalizeShippingConfig(data.value));
        }
      } catch {
        // Keep the last good configuration if the network is temporarily down.
      }
    };
    const onStorage = event => { if (event.key === STORAGE_KEY) void refresh(); };
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener(CHANGE_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      disposed = true;
      window.removeEventListener('focus', refresh);
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return <ShippingConfigContext.Provider value={config}>{children}</ShippingConfigContext.Provider>;
}

export function useShippingConfig() {
  return useContext(ShippingConfigContext);
}
