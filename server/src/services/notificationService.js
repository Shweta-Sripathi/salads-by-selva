const { isSupabaseConfigured, getDbClient } = require('../config/supabase');

/**
 * Multi-channel Notification Service:
 * 1) In-App DB notification (`public.notifications`)
 * 2) WhatsApp Business Cloud API (real HTTP call when WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID set, else clean dev sandbox log)
 * 3) Email via Resend API (real HTTP call when RESEND_API_KEY set, else clean dev sandbox log)
 */

async function sendWhatsAppMessage({ toPhone, text }) {
  if (!toPhone) return { sent: false, mode: 'skipped' };
  const cleanPhone = String(toPhone).replace(/[^\d]/g, '');
  const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneId) {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[WhatsApp Sandbox] -> +${fullPhone}: ${text}`);
    }
    return { sent: true, mode: 'sandbox', to: fullPhone };
  }

  try {
    const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: fullPhone,
        type: 'text',
        text: { body: text },
      }),
    });
    const data = await res.json();
    return { sent: res.ok, mode: 'live', response: data };
  } catch (err) {
    console.warn('[WhatsApp] Delivery failed:', err.message);
    return { sent: false, mode: 'live', error: err.message };
  }
}

async function sendEmail({ to, subject, html }) {
  if (!to || to.endsWith('.local')) return { sent: false, mode: 'skipped' };

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'Salads by Selva <orders@saladsbyselva.com>';

  if (!apiKey) {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[Email Sandbox] -> ${to} | Subject: ${subject}`);
    }
    return { sent: true, mode: 'sandbox', to };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    const data = await res.json();
    return { sent: res.ok, mode: 'live', response: data };
  } catch (err) {
    console.warn('[Email] Delivery failed:', err.message);
    return { sent: false, mode: 'live', error: err.message };
  }
}

async function createInAppNotification({ userId = null, targetRole = null, title, message, channel = 'IN_APP', metadata = {} }) {
  try {
    if (!isSupabaseConfigured) return null;
    const db = getDbClient();
    const { data } = await db
      .from('notifications')
      .insert({
        user_id: userId,
        target_role: targetRole,
        channel,
        title,
        message,
        metadata,
      })
      .select('*')
      .single();
    return data;
  } catch (err) {
    console.warn('[Notification] Failed to store DB notification:', err.message);
    return null;
  }
}

async function notifyOrderStatusChange({ order, customer, status }) {
  const statusLabels = {
    PENDING_PAYMENT: 'Order received! Please complete your GPay QR payment so our Madipakkam kitchen can confirm.',
    PAYMENT_VERIFIED: 'Payment verified! Selva’s kitchen has queued your fresh bowls.',
    CONFIRMED: 'Your order is confirmed for fresh preparation.',
    PREPARING: 'Chef Selva is freshly preparing your order right now!',
    PACKED: 'Your wholesome bowls are packed and ready for dispatch.',
    OUT_FOR_DELIVERY: 'Your Salads by Selva order is out for delivery!',
    DELIVERED: 'Delivered! Enjoy your fresh meal — Eat Well, Live Better 🥗',
    CANCELLED: `Your order ${order.order_number} has been cancelled.`,
  };

  const msg = `${statusLabels[status] || `Status updated to ${status}`} (Order #${order.order_number})`;

  await Promise.allSettled([
    createInAppNotification({
      userId: order.customer_id,
      title: `Order ${order.order_number}: ${status.replace(/_/g, ' ')}`,
      message: msg,
      metadata: { orderId: order.id, status },
    }),
    sendWhatsAppMessage({ toPhone: customer?.phone, text: `🥗 Salads by Selva\n${msg}` }),
    sendEmail({
      to: customer?.email,
      subject: `Salads by Selva — Order #${order.order_number} (${status.replace(/_/g, ' ')})`,
      html: `<div style="font-family:Inter,sans-serif;background:#F8F1E4;padding:24px;color:#2A2A2A;">
        <h2 style="color:#2C4A3B;">Salads <em>by</em> Selva</h2>
        <p>${msg}</p>
        <p style="font-size:12px;color:#5E6D63;">Eat Well • Live Better | Madipakkam, Chennai</p>
      </div>`,
    }),
  ]);
}

module.exports = {
  sendWhatsAppMessage,
  sendEmail,
  createInAppNotification,
  notifyOrderStatusChange,
};
