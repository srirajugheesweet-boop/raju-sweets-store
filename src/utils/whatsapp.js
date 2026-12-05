import toast from 'react-hot-toast';

/**
 * Sends a WhatsApp notification to the customer when the order status is "Ready for Delivery"
 * @param {Object} order - The order document from Firestore
 */
export const triggerWhatsAppOrderReady = async (order) => {
  try {
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    
    const to = order.customerPhone || '';
    const customerName = order.customerName || 'Customer';
    const boxes = order.boxes?.length || 1;
    const totalAmt = Number(order.totalAmount || 0);
    const recAmt = Number(order.receivedAmount || 0);
    const balance = Math.max(0, totalAmt - recAmt);
    const pendingAmount = `Rs.${balance.toFixed(2)}`;
    
    let paymentStatus = 'Pending';
    if (order.paymentStatus) {
      const ps = order.paymentStatus.toLowerCase();
      if (ps === 'done' || ps === 'paid') {
        paymentStatus = 'Paid';
      } else if (ps === 'partial' || ps === 'partially paid') {
        paymentStatus = 'Partially Paid';
      }
    } else {
      if (recAmt > 0) {
        paymentStatus = recAmt >= totalAmt ? 'Paid' : 'Partially Paid';
      }
    }

    const payload = {
      to,
      customerName,
      boxes,
      pendingAmount,
      paymentStatus
    };

    console.log("Sending WhatsApp template notification:", payload);

    const response = await fetch(`${apiUrl}/whatsapp/send-order-ready`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || 'API request failed');
    }
    
    toast.success(`WhatsApp notification sent to ${customerName}!`);
    return true;
  } catch (err) {
    console.error("WhatsApp trigger error:", err);
    toast.error(`WhatsApp notification failed: ${err.message}`);
    return false;
  }
};

/**
 * Sends a WhatsApp invoice notification (clinet_invoice_template) via the backend API
 * with a dynamic link to /appinvoices/:invoiceId (no Cloudinary upload).
 * Works for both customer orders and walk-in/POS bills.
 * @param {Object} record - The order or bill document from Firestore
 * @param {Object} [options]
 * @param {string} [options.phone] - Optional override phone number
 * @param {boolean} [options.silent] - Suppress error toasts if true
 */
export const triggerWhatsAppInvoice = async (record, options = {}) => {
  try {
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const targetPhone = options.phone || record?.customerPhone || record?.phone || '';

    if (!targetPhone || !String(targetPhone).trim()) {
      return false;
    }

    const invoiceId = record?.billId || record?.orderId || record?.id;
    console.log("Sending WhatsApp invoice template notification:", invoiceId);

    const response = await fetch(`${apiUrl}/whatsapp/send-invoice`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        invoice: record,
        phone: targetPhone
      })
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || 'API request failed');
    }

    if (!options.silent) {
      toast.success(`WhatsApp invoice sent to ${record?.customerName || 'customer'}!`);
    }
    return true;
  } catch (err) {
    console.error("WhatsApp invoice trigger error:", err);
    if (!options.silent) {
      toast.error(`WhatsApp invoice failed: ${err.message}`);
    }
    return false;
  }
};

/**
 * Sends a WhatsApp order confirmation notification to the customer using the invoice template.
 * @param {Object} order - The order document from Firestore
 */
export const triggerWhatsAppOrderConfirmation = async (order) => {
  return await triggerWhatsAppInvoice(order);
};

/**
 * Formats a clean, professional WhatsApp quotation message
 */
export const formatQuotationWhatsAppMessage = (quotation, cloudinaryUrl) => {
  const customerName = quotation.toName || quotation.customerName || 'Valued Customer';
  const businessName = quotation.businessName ? ` (${quotation.businessName})` : '';
  const quotationNo = quotation.quotationNo || quotation.id || 'QT-NEW';
  const productCount = Array.isArray(quotation.items) ? quotation.items.length : (quotation.itemCount || 0);
  const grandTotal = Number(quotation.grandTotal || 0).toFixed(2);

  const message = `Hello *${customerName}*${businessName} 👋,

Greetings from *Raju Ghee Sweets*!

📄 *Quotation ID:* #${quotationNo}
📦 *Product Count:* ${productCount}
💰 *Total Amount:* ₹${grandTotal}

🔗 *Quotation Link:*
${cloudinaryUrl || 'Link will be available shortly'}

Warm Regards,
*Raju Ghee Sweets*`;

  return message;
};

/**
 * Opens WhatsApp Web or App with pre-filled quotation details and Cloudinary link
 */
export const openWhatsAppWithQuotation = ({ quotation, cloudinaryUrl }) => {
  const rawPhone = quotation.mobileNumber || quotation.phone || '';
  let cleanPhone = rawPhone.replace(/[^0-9]/g, '');
  if (cleanPhone.length === 10) {
    cleanPhone = '91' + cleanPhone;
  }
  const text = formatQuotationWhatsAppMessage(quotation, cloudinaryUrl);
  const url = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(text)}`;
  window.open(url, '_blank');
  return true;
};

/**
 * Formats a clean, professional WhatsApp invoice message matching clinet_invoice_template
 */
export const formatInvoiceWhatsAppMessage = (bill, invoiceUrl = '') => {
  const customerName = bill.customerName || 'Valued Customer';
  const billNo = bill.billId || bill.orderId || bill.id || 'N/A';
  const totalAmount = Number(bill.totalAmount || 0).toFixed(2);
  const billDate = bill.date || (bill.createdAt?.toDate
    ? bill.createdAt.toDate().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }));

  const resolvedUrl = invoiceUrl || `https://software.srirajugheesweets.in/appinvoices/${encodeURIComponent(String(billNo))}`;

  return `🧾 Your Invoice Is Ready!

Hello ${customerName} 👋

Thank you for your purchase! Your invoice has been generated successfully.

📋 Invoice: #${billNo}
💰 Amount: ₹${totalAmount}
📅 Date: ${billDate}

Your invoice is ready to view. Tap the link below to check your complete invoice details:
${resolvedUrl}

Thank you for choosing us! 🙏`;
};

/**
 * Opens WhatsApp Web or App with pre-filled bill/invoice details and link
 */
export const openWhatsAppWithInvoice = ({ bill, phone, invoiceUrl }) => {
  const targetPhone = phone || bill.customerPhone || '';
  let cleanPhone = (targetPhone || '').replace(/[^0-9]/g, '');
  if (cleanPhone.length === 10) {
    cleanPhone = '91' + cleanPhone;
  }
  const text = formatInvoiceWhatsAppMessage(bill, invoiceUrl);
  const url = cleanPhone
    ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(text)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank');
  return true;
};

