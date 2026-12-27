const { sendMail, loadSettings } = require("./mailer");
const { invoiceEmail, statusEmail } = require("./emailTemplates");
const { notifyAdminOfOrder } = require("./notifyAdmin");
const { trackUrl } = require("./siteUrl");

/** Email the invoice for one order. Returns the sendMail result. */
async function sendInvoice(order, to, opts = {}) {
  const store = await loadSettings();
  const { subject, html } = invoiceEmail(order, store, { trackLink: trackUrl(order), ...opts });
  return sendMail({ to, subject, html });
}

/**
 * Tell the admin about a new order and email the customer the invoice.
 * Fire-and-forget: never throws. Cash/bank orders call this on creation;
 * card orders call it only once the payment is confirmed by the webhook.
 */
function sendOrderNotifications(order) {
  notifyAdminOfOrder(order).catch((e) => console.error("notifyAdmin:", e.message));

  (async () => {
    try {
      const store = await loadSettings();
      const email = order.customer?.email;
      if (email && store.emailInvoiceOnOrder !== false) await sendInvoice(order, email);
      if (store.emailAdminOnOrder && store.storeEmail) {
        await sendInvoice(order, store.storeEmail, {
          intro: `طلب جديد من ${order.customer?.name || "زبون"} (${order.customer?.phone || ""}).`,
        });
      }
    } catch (err) {
      console.error("order email dispatch:", err.message);
    }
  })();
}

/** Email the customer when the admin changes the order status. Never throws. */
function sendStatusUpdate(order) {
  const email = order.customer?.email;
  if (!email) return;
  (async () => {
    try {
      const store = await loadSettings();
      if (store.emailStatusUpdates === false) return;
      const mail = statusEmail(order, store, { trackLink: trackUrl(order) });
      if (mail) await sendMail({ to: email, ...mail });
    } catch (err) {
      console.error("status email:", err.message);
    }
  })();
}

module.exports = { sendOrderNotifications, sendStatusUpdate, sendInvoice };
