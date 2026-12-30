/**
 * Transactional Email Service for YASRAF Textiles
 */

const ADMIN_EMAIL = 'yasraftextiles@gmail.com';

/**
 * Format currency in Pakistani Rupees
 */
function formatPKR(num) {
  return 'Rs. ' + Number(num || 0).toLocaleString('en-PK');
}

/**
 * Build professional HTML email template for new order
 */
function generateOrderEmailHtml({ orderNumber, orderId, customer, items, subtotal, shippingFee, total, paymentMethod, orderDate }) {
  const formattedDate = orderDate ? new Date(orderDate).toLocaleString('en-PK', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Karachi'
  }) : new Date().toLocaleString('en-PK');

  const itemsHtml = (items || []).map(item => `
    <tr>
      <td style="padding: 12px 10px; border-bottom: 1px solid #eee; vertical-align: top;">
        <strong style="color: #1a1814; font-size: 13px;">${item.title || 'Product'}</strong>
        ${item.sku ? `<div style="font-family: monospace; font-size: 11px; color: #8c867f; margin-top: 2px;">SKU: ${item.sku}</div>` : ''}
        <div style="font-size: 11px; color: #67615c; margin-top: 2px;">
          ${['2pc', '3pc'].includes(item.package_code) ? `Package: ${item.package_code.toUpperCase()} · ` : ''}Size: ${item.size || 'Standard'} ${item.color ? `· Color: ${item.color}` : ''}
        </div>
      </td>
      <td style="padding: 12px 10px; border-bottom: 1px solid #eee; text-align: center; font-size: 13px; color: #1a1814;">
        ${item.quantity}
      </td>
      <td style="padding: 12px 10px; border-bottom: 1px solid #eee; text-align: right; font-size: 13px; color: #1a1814; font-weight: 600;">
        ${formatPKR(item.line_total ?? ((item.unit_price ?? item.price) * item.quantity))}
      </td>
    </tr>
  `).join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>New Order — ${orderNumber}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #f7f4ee; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1a1814; line-height: 1.5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f7f4ee; padding: 30px 15px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #ffffff; border: 1px solid #e5dfd7; border-collapse: separate;">
          
          <!-- Brand Header -->
          <tr>
            <td style="background-color: #141311; padding: 25px 30px; text-align: center; border-bottom: 2px solid #c5a880;">
              <h1 style="margin: 0; font-family: Georgia, serif; font-size: 24px; letter-spacing: 0.15em; color: #f7f4ee; font-weight: normal;">
                YASRAF
              </h1>
              <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 0.25em; color: #c5a880; margin-top: 4px; font-weight: 600;">
                New Order Received
              </div>
            </td>
          </tr>

          <!-- Order Highlight Banner -->
          <tr>
            <td style="padding: 24px 30px 12px; background-color: #ffffff;">
              <table width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.15em; color: #8c867f; font-weight: 600;">
                      Order Reference
                    </div>
                    <div style="font-family: monospace; font-size: 22px; font-weight: bold; color: #1a1814; margin-top: 2px;">
                      ${orderNumber}
                    </div>
                    ${orderId && orderId !== orderNumber ? `<div style="font-family: monospace; font-size: 11px; color: #8c867f;">ID: ${orderId}</div>` : ''}
                  </td>
                  <td align="right" style="vertical-align: top;">
                    <span style="display: inline-block; background-color: #faf4eb; border: 1px solid #e0d5c1; color: #8a6d3b; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; font-weight: bold; padding: 4px 8px;">
                      Pending Dispatch
                    </span>
                    <div style="font-size: 11px; color: #8c867f; margin-top: 4px;">
                      ${formattedDate}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Customer & Destination Details -->
          <tr>
            <td style="padding: 12px 30px 20px;">
              <table width="100%" cellspacing="0" cellpadding="0" style="background-color: #faf8f6; border: 1px solid #ebe5dc; padding: 15px;">
                <tr>
                  <td width="50%" style="vertical-align: top; padding-right: 10px;">
                    <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 0.18em; color: #8c867f; font-weight: bold; margin-bottom: 6px;">
                      Customer Details
                    </div>
                    <div style="font-weight: 600; font-size: 14px; color: #1a1814;">${customer.fullName || 'Customer'}</div>
                    <div style="font-size: 13px; color: #444; margin-top: 2px;">
                      <strong>Phone:</strong> <a href="tel:${customer.phone}" style="color: #1a1814; text-decoration: none;">${customer.phone}</a>
                    </div>
                    ${customer.email ? `<div style="font-size: 12px; color: #666; margin-top: 2px;">Email: ${customer.email}</div>` : ''}
                  </td>
                  <td width="50%" style="vertical-align: top; padding-left: 10px; border-left: 1px solid #ebe5dc;">
                    <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 0.18em; color: #8c867f; font-weight: bold; margin-bottom: 6px;">
                      Delivery Address
                    </div>
                    <div style="font-size: 13px; color: #333; line-height: 1.4;">
                      ${customer.address}<br />
                      <strong>${customer.city}</strong>, ${customer.province || ''} ${customer.postalCode || ''}
                    </div>
                    ${customer.notes ? `<div style="font-size: 11px; color: #8c867f; margin-top: 6px; font-style: italic;">Note: "${customer.notes}"</div>` : ''}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Order Items Table -->
          <tr>
            <td style="padding: 10px 30px 20px;">
              <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.16em; color: #1a1814; font-weight: bold; margin-bottom: 8px;">
                Ordered Items (${(items || []).length})
              </div>
              <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse: collapse;">
                <thead>
                  <tr style="background-color: #f5f1eb; font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em; color: #67615c;">
                    <th align="left" style="padding: 8px 10px;">Item</th>
                    <th align="center" style="padding: 8px 10px; width: 40px;">Qty</th>
                    <th align="right" style="padding: 8px 10px; width: 90px;">Total</th>
                  </tr>
                </thead>
                <tbody>
                  ${itemsHtml}
                </tbody>
              </table>
            </td>
          </tr>

          <!-- Financial Summary -->
          <tr>
            <td style="padding: 0 30px 25px;">
              <table width="100%" cellspacing="0" cellpadding="0" style="border-top: 2px solid #e5dfd7; padding-top: 15px;">
                <tr>
                  <td style="font-size: 12px; color: #666; padding: 3px 0;">Subtotal</td>
                  <td align="right" style="font-size: 12px; color: #1a1814; padding: 3px 0;">${formatPKR(subtotal)}</td>
                </tr>
                <tr>
                  <td style="font-size: 12px; color: #666; padding: 3px 0;">Shipping Delivery</td>
                  <td align="right" style="font-size: 12px; color: #1a1814; padding: 3px 0;">
                    ${shippingFee === 0 || !shippingFee ? 'FREE' : formatPKR(shippingFee)}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 12px; color: #666; padding: 3px 0;">Payment Method</td>
                  <td align="right" style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: #1a1814; font-weight: 600; padding: 3px 0;">
                    ${paymentMethod === 'cod' ? 'Cash on Delivery (COD)' : (paymentMethod || 'COD')}
                  </td>
                </tr>
                <tr>
                  <td style="font-size: 15px; font-weight: bold; color: #1a1814; padding: 10px 0 0; border-top: 1px solid #eee;">Grand Total</td>
                  <td align="right" style="font-size: 17px; font-weight: bold; color: #1a1814; padding: 10px 0 0; border-top: 1px solid #eee;">${formatPKR(total)}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #faf8f6; padding: 20px 30px; text-align: center; border-top: 1px solid #ebe5dc; font-size: 11px; color: #8c867f;">
              <div>This is an automated notification from your YASRAF Atelier store.</div>
              <div style="margin-top: 4px;">Log in to the Admin Dashboard to manage fulfillment and update customer status.</div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
}

function receipt(order) {
  const lines = order.items.map(item => {
    const details = [item.package_code?.toUpperCase(), item.size, item.color].filter(Boolean).join(' · ');
    return `<p style="border-bottom:1px solid #eee;padding:12px 0">${item.quantity} × ${item.title}<br>
      <small>${details}</small><br>${formatPKR(item.line_total ?? item.unit_price * item.quantity)}</p>`;
  }).join('');
  return `<div style="max-width:520px;margin:auto;font:16px/1.6 Arial,sans-serif;color:#19362e;padding:24px">
    <p style="letter-spacing:4px">YASRAF</p>
    <h1 style="font:30px Georgia,serif">Thank you for your order!</h1>
    <p>We’ve received your order <strong>#${order.orderNumber}</strong>. Please keep this number for your records.</p>
    ${lines}
    <p>Subtotal &nbsp; ${formatPKR(order.subtotal)}<br>Delivery &nbsp; ${formatPKR(order.shippingFee)}</p>
    <p><strong>Total due on delivery &nbsp; ${formatPKR(order.total)}</strong></p>
    <p>No advance payment is needed. We usually dispatch within 1–2 days.</p>
    <p>Questions? Reply to this email with your order number.</p>
    <p>With love,<br>Yasraf Textiles</p></div>`;
}

export async function sendOrderNotificationEmail(data, {env = process.env, request = fetch} = {}) {
  if (!env.RESEND_API_KEY?.trim()) {
    console.warn('Order notifications unavailable: missing RESEND_API_KEY');
    return {success:false};
  }
  const clean = obj => Object.fromEntries(Object.entries(obj).map(([key,value]) =>
    [key, typeof value === 'number' || value == null ? value : escapeHtml(value)]));
  const order = {
    orderNumber: escapeHtml(data.order_number || data.order_id),
    orderId: escapeHtml(data.order_id), customer: clean(data.customer),
    items: (data.items || []).map(clean), subtotal:data.subtotal,
    shippingFee:data.shipping_fee, total:data.total, paymentMethod:'cod',
    orderDate:data.created_at || new Date().toISOString()
  };
  async function send(role, to, subject, html) {
    try {
      const res = await request('https://api.resend.com/emails', {
        method:'POST',
        headers:{Authorization:'Bearer '+env.RESEND_API_KEY.trim(), 'Content-Type':'application/json',
          'Idempotency-Key':'yasraf/'+data.order_id+'/'+role},
        body:JSON.stringify({from:env.ORDER_EMAIL_FROM || 'Yasraf Textiles <orders@yasraftextiles.com>',
          to:[to], reply_to:ADMIN_EMAIL, subject, html})
      });
      if (!res.ok) console.warn('Order email rejected',role,res.status);
      return res.ok;
    } catch {
      console.warn('Order email request failed',role);
      return false;
    }
  }
  const jobs = [send('admin', ADMIN_EMAIL, 'New YASRAF Order — '+order.orderNumber, generateOrderEmailHtml(order))];
  if (data.customer.email) jobs.push(send('customer', data.customer.email,
    'Thank you for your Yasraf order — '+order.orderNumber, receipt(order)));
  const [admin,customer] = await Promise.all(jobs);
  return {success:admin && customer !== false,admin,customer};
}
