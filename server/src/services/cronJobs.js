const cron = require('node-cron');
const { isSupabaseConfigured, supabaseAdmin } = require('../config/supabase');
const { generateShoppingListForDate } = require('./shoppingListService');
const { createInAppNotification, sendWhatsAppMessage } = require('./notificationService');

let cronStarted = false;

function startCronJobs() {
  if (cronStarted || process.env.ENABLE_CRON === 'false' || process.env.NODE_ENV === 'test') {
    return;
  }
  cronStarted = true;

  // 1) Nightly 8:30 PM IST: Auto-generate tomorrow's Shopping List
  cron.schedule(
    '30 20 * * *',
    async () => {
      if (!isSupabaseConfigured) return;
      try {
        const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
        const list = await generateShoppingListForDate(tomorrow);
        await createInAppNotification({
          targetRole: 'CHEF',
          title: `Shopping List Ready for ${tomorrow}`,
          message: `${list.items.length} items to buy (est. ₹${list.total_estimated_cost}). Review & finalize before morning market run.`,
          metadata: { shoppingListId: list.id, targetDate: tomorrow },
        });
        console.log(`[Cron] Generated shopping list for ${tomorrow} (${list.items.length} items)`);
      } catch (err) {
        console.error('[Cron] Nightly shopping list error:', err.message);
      }
    },
    { timezone: 'Asia/Kolkata' }
  );

  // 2) Daily 9:00 AM IST: Subscription renewal reminders (2 days prior) & Expiry alerts (48h)
  cron.schedule(
    '0 9 * * *',
    async () => {
      if (!isSupabaseConfigured || !supabaseAdmin) return;
      try {
        const inTwoDays = new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0];
        const { data: renewing } = await supabaseAdmin
          .from('subscriptions')
          .select('id, customer_id, plan_type, next_renewal_date, profiles(name, phone)')
          .eq('status', 'ACTIVE')
          .eq('next_renewal_date', inTwoDays);

        for (const sub of renewing || []) {
          await createInAppNotification({
            userId: sub.customer_id,
            title: 'Subscription Renewal Reminder',
            message: `Your ${sub.plan_type} Salads by Selva plan renews on ${sub.next_renewal_date}.`,
          });
          await sendWhatsAppMessage({
            toPhone: sub.profiles?.phone,
            text: `🥗 Hi ${sub.profiles?.name || 'there'}! Your ${sub.plan_type} Salads by Selva plan renews on ${sub.next_renewal_date}. Pause or edit anytime in your portal.`,
          });
        }

        // Perishable expiry alert within 48 hours
        const { data: expiring } = await supabaseAdmin
          .from('inventory')
          .select('id, item_name, expiry_date, quantity, unit')
          .not('expiry_date', 'is', null)
          .lte('expiry_date', inTwoDays)
          .gt('quantity', 0);

        if (expiring && expiring.length > 0) {
          await createInAppNotification({
            targetRole: 'CHEF',
            title: `${expiring.length} Perishable Item(s) Expiring Soon`,
            message: expiring.map((i) => `${i.item_name} (${i.expiry_date})`).join(', '),
          });
        }
      } catch (err) {
        console.error('[Cron] Morning alert error:', err.message);
      }
    },
    { timezone: 'Asia/Kolkata' }
  );

  console.log('⏰ Kitchen cron jobs scheduled (8:30 PM shopping list, 9:00 AM reminders)');
}

module.exports = { startCronJobs };
