// Queue only catalogue fields. Checkout objects also contain private address and order data.
export function trackShopEvent(event, lines, order = null) {
  if (typeof window === 'undefined' || !lines.length) return;
  try {
    const items = lines.map(line => ({
      item_id: String(line.variantId || line.id),
      item_name: line.title,
      item_variant: [line.packageCode, line.selectedSize].filter(Boolean).join(' / '),
      price: Number(line.price),
      quantity: Number(line.quantity) || 1
    }));
    if (items.some(item => !(item.price > 0))) return;
    const ecommerce = {
      currency: 'PKR', items,
      value: items.reduce((sum, item) => sum + item.price * item.quantity, 0)
    };
    if (order) {
      ecommerce.transaction_id = String(order.id);
      ecommerce.shipping = order.shipping;
      ecommerce.value = Math.max(0, order.total - order.shipping);
    }
    const queue = window.dataLayer ||= [];
    queue.push({ ecommerce: null });
    queue.push({ event, ecommerce });
  } catch {
    // A tag failure must never interrupt checkout.
  }
}
