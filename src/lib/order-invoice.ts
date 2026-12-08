import { createAdminClient } from "@/lib/supabase/admin";
import { supabaseConfigured } from "@/lib/supabase/guard";
import type { Invoice, InvoiceStatus } from "@/lib/invoices";
import { saveInvoice, getInvoiceById } from "@/app/admin/(panel)/invoices/actions";

export interface OrderLike {
  id: string;
  ref: string;
  site?: string | null;
  package_name?: string | null;
  level_name?: string | null;
  delivery_window?: string | null;
  total_usd?: number | string | null;
  status?: string | null;
  payment_status?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  target_role?: string | null;
  target_country?: string | null;
  created_at?: string | null;
}

/**
 * Retrieves or automatically generates an official invoice for an order.
 * If the order is paid, ensures the invoice status reflects "paid".
 */
export async function getOrCreateOrderInvoice(order: OrderLike): Promise<Invoice | null> {
  if (!order || !order.id) return null;

  const invoiceNumber = `INV-${order.ref || order.id.slice(0, 8).toUpperCase()}`;

  // 1. Try finding existing invoice by order_id or invoice_number
  if (supabaseConfigured()) {
    try {
      const db = createAdminClient();
      const { data: existing } = await db
        .from("invoices")
        .select("*")
        .or(`order_id.eq.${order.id},invoice_number.eq.${invoiceNumber}`)
        .maybeSingle();

      if (existing) {
        const inv = existing as Invoice;
        const isPaid = order.payment_status === "paid";
        // If order became paid but invoice is still sent/draft, update it
        if (isPaid && inv.status !== "paid") {
          inv.status = "paid";
          inv.amount_paid = inv.total;
          inv.balance_due = 0;
          inv.invoice_title = "TAX INVOICE & RECEIPT";
          await saveInvoice(inv);
        }
        return inv;
      }
    } catch (err) {
      console.warn("Could not query invoice from DB:", err);
    }
  }

  // Check fallback by ID / number
  const memoryExisting = await getInvoiceById(invoiceNumber);
  if (memoryExisting) {
    if (order.payment_status === "paid" && memoryExisting.status !== "paid") {
      memoryExisting.status = "paid";
      memoryExisting.amount_paid = memoryExisting.total;
      memoryExisting.balance_due = 0;
      memoryExisting.invoice_title = "TAX INVOICE & RECEIPT";
      await saveInvoice(memoryExisting);
    }
    return memoryExisting;
  }

  // 2. Generate new invoice matching the order
  const total = Number(order.total_usd) || 0;
  const isPaid = order.payment_status === "paid";
  const siteKey = (order.site || "com") as "com" | "lk" | "uk";
  const currency = siteKey === "lk" ? "LKR" : siteKey === "uk" ? "GBP" : "USD";
  const dateStr = order.created_at
    ? new Date(order.created_at).toISOString().split("T")[0]
    : new Date().toISOString().split("T")[0];

  const newInvoicePayload: Partial<Invoice> = {
    invoice_number: invoiceNumber,
    order_id: order.id,
    site: siteKey,
    status: (isPaid ? "paid" : "sent") as InvoiceStatus,
    issue_date: dateStr,
    due_date: dateStr,
    currency,
    from_name: "Chanuka Jeewantha",
    from_title: "CV & Career Branding Specialist",
    from_email: siteKey === "lk" ? "info@chanukajeewantha.lk" : "info@chanukajeewantha.com",
    from_phone: "+94 77 123 4567",
    from_address: "Colombo, Sri Lanka",
    from_website: siteKey === "lk" ? "https://chanukajeewantha.lk" : "https://chanukajeewantha.com",
    to_name: order.customer_name || "Valued Client",
    to_email: order.customer_email || "",
    to_phone: order.customer_phone || "",
    to_country: order.target_country || "",
    items: [
      {
        id: "1",
        description: `${order.package_name || "Executive Career Package"} · ${order.level_name || "Professional"}`,
        details: `Target: ${order.target_role || "Executive Progression"} · Turnaround: ${order.delivery_window || "Standard"}`,
        quantity: 1,
        unit_price: total,
        total: total,
      },
    ],
    subtotal: total,
    discount_type: "none",
    discount_value: 0,
    discount_amount: 0,
    tax_rate: 0,
    tax_amount: 0,
    total: total,
    amount_paid: isPaid ? total : 0,
    balance_due: isPaid ? 0 : total,
    notes: `Official tax invoice & payment receipt for Order #${order.ref}. Thank you for choosing Chanuka Jeewantha Career Branding.`,
    terms: "Official payment receipt. Delivery schedule commences upon brief review.",
    invoice_title: isPaid ? "TAX INVOICE & RECEIPT" : "TAX INVOICE",
    theme_color: "#17355c",
    payment_methods: {
      bank_name: "Commercial Bank of Ceylon",
      account_name: "Chanuka Jeewantha",
      account_number: "8001234567",
      branch: "Colombo Main Branch",
      swift_code: "CCEYLKX",
      paypal_email: "payments@chanukajeewantha.com",
      custom_instructions: `Reference: #${order.ref}`,
    },
  };

  const res = await saveInvoice(newInvoicePayload);
  if (res.success) {
    return await getInvoiceById(res.id);
  }

  return null;
}
