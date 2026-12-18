/**
 * Authoritative Pricing, Cutoff, Pincode & GST Calculation Service
 * Never trusts client-submitted prices — always computes from authoritative MenuItem records.
 */

function round2(num) {
  return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
}

/**
 * Resolve effective unit price & serving size for a MenuItem + requested portion size ('REGULAR' | 'LARGE').
 */
function resolveItemPrice(menuItem, size = 'REGULAR') {
  const normalizedSize = String(size || 'REGULAR').toUpperCase();
  if (normalizedSize !== 'REGULAR' && normalizedSize !== 'LARGE') {
    throw Object.assign(new Error(`Invalid portion size '${size}' for ${menuItem.name}`), { statusCode: 400 });
  }

  if (normalizedSize === 'LARGE') {
    if (!menuItem.has_large_size || menuItem.large_price == null) {
      throw Object.assign(
        new Error(`Large size is not available for '${menuItem.name}'. Please select Regular.`),
        { statusCode: 400 }
      );
    }
    const base = Number(menuItem.large_price);
    const disc = menuItem.large_discount_price != null ? Number(menuItem.large_discount_price) : null;
    const unitPrice = disc != null && disc < base ? disc : base;
    return {
      size: 'LARGE',
      unitPrice: round2(unitPrice),
      servingSize: menuItem.large_serving_size || '450g',
    };
  }

  const base = Number(menuItem.regular_price);
  const disc = menuItem.regular_discount_price != null ? Number(menuItem.regular_discount_price) : null;
  const unitPrice = disc != null && disc < base ? disc : base;
  return {
    size: 'REGULAR',
    unitPrice: round2(unitPrice),
    servingSize: menuItem.regular_serving_size || '300g',
  };
}

/**
 * Validate and calculate coupon discount against subtotal.
 */
function calculateCouponDiscount(coupon, subtotal, now = new Date()) {
  if (!coupon) return { valid: false, discount: 0, message: 'Coupon not found' };
  if (!coupon.is_active) return { valid: false, discount: 0, message: 'Coupon is no longer active' };

  if (coupon.valid_from && new Date(coupon.valid_from) > now) {
    return { valid: false, discount: 0, message: 'Coupon is not active yet' };
  }
  if (coupon.valid_until && new Date(coupon.valid_until) < now) {
    return { valid: false, discount: 0, message: 'Coupon has expired' };
  }
  if (coupon.usage_limit != null && coupon.used_count >= coupon.usage_limit) {
    return { valid: false, discount: 0, message: 'Coupon usage limit reached' };
  }
  if (subtotal < Number(coupon.min_order_amount || 0)) {
    return {
      valid: false,
      discount: 0,
      message: `Minimum order of ₹${coupon.min_order_amount} required for code ${coupon.code}`,
    };
  }

  let discount = 0;
  if (coupon.discount_type === 'PERCENTAGE') {
    discount = (subtotal * Number(coupon.discount_value)) / 100;
    if (coupon.max_discount_amount != null) {
      discount = Math.min(discount, Number(coupon.max_discount_amount));
    }
  } else {
    discount = Number(coupon.discount_value);
  }

  discount = round2(Math.min(discount, subtotal));
  return { valid: true, discount, message: `Saved ₹${discount} with ${coupon.code}` };
}

/**
 * Compute full order price breakdown: line items, subtotal, coupon discount, delivery fee, GST, total.
 */
function calculateOrderTotals({ lineItems, settings, coupon = null, now = new Date() }) {
  const subtotal = round2(lineItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));

  const minOrder = Number(settings?.minimum_order_amount ?? 99);
  if (subtotal < minOrder) {
    throw Object.assign(new Error(`Minimum order amount is ₹${minOrder} (current subtotal: ₹${subtotal}).`), {
      statusCode: 400,
    });
  }

  let discountAmount = 0;
  let couponMeta = null;
  if (coupon) {
    const check = calculateCouponDiscount(coupon, subtotal, now);
    if (!check.valid) {
      throw Object.assign(new Error(check.message), { statusCode: 400 });
    }
    discountAmount = check.discount;
    couponMeta = { id: coupon.id, code: coupon.code, discount: discountAmount };
  }

  const discountedSubtotal = round2(Math.max(0, subtotal - discountAmount));
  const freeAbove = Number(settings?.free_delivery_above ?? 399);
  const baseDelivery = Number(settings?.delivery_fee ?? 30);
  const deliveryFee = discountedSubtotal >= freeAbove ? 0 : round2(baseDelivery);

  const gstRate = Number(settings?.gst_percentage ?? 5);
  const gstAmount = round2((discountedSubtotal * gstRate) / 100);
  const totalAmount = round2(discountedSubtotal + deliveryFee + gstAmount);

  return {
    subtotal,
    discountAmount,
    deliveryFee,
    gstRate,
    gstAmount,
    totalAmount,
    coupon: couponMeta,
  };
}

/**
 * Enforce 6 PM (configurable) cutoff rule for next-day deliveries and block today/past dates.
 */
function checkDeliveryDateCutoff(deliveryDateStr, cutoffHour = 18, now = new Date()) {
  const delivery = new Date(`${deliveryDateStr}T00:00:00`);
  if (Number.isNaN(delivery.getTime())) {
    return { allowed: false, message: 'Invalid delivery date.' };
  }

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (delivery.getTime() <= today.getTime()) {
    return {
      allowed: false,
      message: 'Orders must be scheduled at least 1 day in advance so we can prep fresh.',
    };
  }

  if (delivery.getTime() === tomorrow.getTime() && now.getHours() >= cutoffHour) {
    const label = cutoffHour > 12 ? `${cutoffHour - 12}:00 PM` : `${cutoffHour}:00 AM`;
    return {
      allowed: false,
      message: `Tomorrow's delivery slot closed at ${label}. Please pick the next available date.`,
    };
  }

  return { allowed: true };
}

/**
 * Check whether a pincode is serviceable from Madipakkam kitchen.
 */
function isPincodeServiceable(pincode, serviceablePincodes = []) {
  const clean = String(pincode || '').trim();
  if (!/^\d{6}$/.test(clean)) return false;
  if (!Array.isArray(serviceablePincodes) || serviceablePincodes.length === 0) return true;
  return serviceablePincodes.includes(clean);
}

module.exports = {
  round2,
  resolveItemPrice,
  calculateCouponDiscount,
  calculateOrderTotals,
  checkDeliveryDateCutoff,
  isPincodeServiceable,
};
