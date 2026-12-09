"use server";

import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { canManageSite, requireAdmin, type AdminSite } from "@/lib/supabase/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { landingPath } from "@/lib/landing";
import { submitToIndexNow } from "@/lib/indexnow";
import { getOrCreateOrderInvoice } from "@/lib/order-invoice";
import {
  DEFAULT_SERVICE_META,
  deliveries as defaultDeliveries,
  levels,
  services,
  tiers,
  type DeliveryId,
  type LevelId,
  type ServiceId,
  type TierId,
} from "@/lib/pricing";
import { LK_PRICING_TAG } from "@/lib/pricing-live";

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

const siteFrom = (value: FormDataEntryValue | null): AdminSite => value === "lk" ? "lk" : "com";

async function authorizeRecord(table: "orders" | "intake_submissions" | "blog_posts" | "landing_pages" | "deliverables", id: string) {
  const access = await requireAdmin();
  const { data } = await createAdminClient().from(table).select("site").eq("id", id).maybeSingle();
  if (!data || !canManageSite(access, data.site)) throw new Error("You do not have access to this site's records.");
  return { access, site: data.site as AdminSite };
}

/**
 * Accepts an uploaded/pasted HTML article. If a full document is given, keep
 * the <head> <style> blocks and the <body> inner HTML (so the author's design
 * survives) and drop the html/head/body wrappers so it renders inline in the
 * blog page. A plain fragment is stored as-is.
 */
function normalizeUploadedHtml(raw: string): string {
  const html = raw.trim();
  if (!html) return "";
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (!bodyMatch) return html;
  const head = html.slice(0, html.search(/<body[^>]*>/i));
  const headStyles = (head.match(/<style[\s\S]*?<\/style>/gi) || []).join("\n");
  return (headStyles + "\n" + bodyMatch[1]).trim();
}


/** "Q: ...\nA: ..." pairs from a textarea into structured FAQs. */
function parseFaqs(raw: string): Array<{ q: string; a: string }> {
  const out: Array<{ q: string; a: string }> = [];
  let cur: { q: string; a: string } | null = null;
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (/^q[:.)]/i.test(t)) {
      if (cur && cur.q && cur.a) out.push(cur);
      cur = { q: t.replace(/^q[:.)]\s*/i, ""), a: "" };
    } else if (/^a[:.)]/i.test(t) && cur) {
      cur.a = t.replace(/^a[:.)]\s*/i, "");
    } else if (t && cur) {
      if (cur.a) cur.a += " " + t;
      else cur.q += " " + t;
    }
  }
  if (cur && cur.q && cur.a) out.push(cur);
  return out;
}

function aeoFields(form: FormData) {
  return {
    quick_answer: String(form.get("quick_answer") ?? "").trim() || null,
    faqs: parseFaqs(String(form.get("faqs") ?? "")),
    primary_keyword: String(form.get("primary_keyword") ?? "").trim() || null,
    noindex: form.get("noindex") === "on",
  };
}

export async function savePost(form: FormData) {
  const targetSite = siteFrom(form.get("site"));
  await requireAdmin(targetSite);
  const db = createAdminClient();

  const id = (form.get("id") as string) || null;
  if (id) await authorizeRecord("blog_posts", id);
  const title = String(form.get("title") ?? "").trim();
  const slug = slugify(String(form.get("slug") || title));
  const status = String(form.get("status") ?? "draft");

  const record: Record<string, unknown> = {
    site: targetSite,
    title,
    slug,
    excerpt: String(form.get("excerpt") ?? ""),
    body: String(form.get("body") ?? ""),
    body_html: normalizeUploadedHtml(String(form.get("body_html") ?? "")),
    ...aeoFields(form),
    category: String(form.get("category") ?? ""),
    read_minutes: Math.max(1, Math.round(Number(form.get("read_minutes")) || 5)),
    meta_title: String(form.get("meta_title") ?? ""),
    meta_description: String(form.get("meta_description") ?? ""),
    status,
    published_at: status === "published" ? new Date().toISOString() : null,
  };

  // Optional cover image upload
  const cover = form.get("cover") as File | null;
  if (cover && cover.size > 0) {
    const ext = cover.name.split(".").pop() || "jpg";
    const path = `covers/${slug}-${Date.now()}.${ext}`;
    const buf = new Uint8Array(await cover.arrayBuffer());
    const { error } = await db.storage.from("blog").upload(path, buf, {
      contentType: cover.type || "image/jpeg",
      upsert: true,
    });
    if (!error) record.cover_image_path = path;
  }

  if (id) {
    await db.from("blog_posts").update(record).eq("id", id);
  } else {
    await db.from("blog_posts").insert(record);
  }

  revalidatePath("/admin/blog");
  revalidatePath("/career-advice");
  revalidatePath(`/career-advice/${slug}`);
  if (status === "published") await submitToIndexNow([`/career-advice/${slug}`, "/career-advice"]);
  redirect("/admin/blog");
}

export async function deletePost(id: string) {
  await authorizeRecord("blog_posts", id);
  const db = createAdminClient();
  await db.from("blog_posts").delete().eq("id", id);
  revalidatePath("/admin/blog");
  revalidatePath("/career-advice");
}

export async function updateOrderStatus(id: string, status: string) {
  await authorizeRecord("orders", id);
  const db = createAdminClient();
  await db.from("orders").update({ status }).eq("id", id);
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin");
}

export async function saveOrderNotes(id: string, admin_notes: string) {
  await authorizeRecord("orders", id);
  const db = createAdminClient();
  await db.from("orders").update({ admin_notes }).eq("id", id);
  revalidatePath(`/admin/orders/${id}`);
}

export async function deleteOrder(id: string): Promise<{ ok: boolean; error?: string }> {
  await authorizeRecord("orders", id);
  const db = createAdminClient();

  const { data: delivRows } = await db
    .from("deliverables")
    .select("file_path")
    .eq("order_id", id);

  const storagePaths = (delivRows ?? [])
    .map((r) => r.file_path)
    .filter((p): p is string => typeof p === "string" && p.length > 0 && !p.includes(":"));

  if (storagePaths.length > 0) {
    await db.storage.from("deliverables").remove(storagePaths);
  }

  const { error } = await db.from("orders").delete().eq("id", id);
  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath("/order-workflow");
  return { ok: true };
}

export async function markBriefHandled(id: string, handled: boolean) {
  await authorizeRecord("intake_submissions", id);
  const db = createAdminClient();
  await db.from("intake_submissions").update({ handled }).eq("id", id);
  revalidatePath("/admin/submissions");
  revalidatePath(`/admin/submissions/${id}`);
  revalidatePath("/admin");
}

export async function savePrices(form: FormData) {
  await requireAdmin("com");
  const db = createAdminClient();

  const priceRows: { service_id: string; level_id: string; price_usd: number }[] = [];
  for (const [key, value] of form.entries()) {
    const m = key.match(/^price:(.+):(.+)$/);
    if (m) {
      priceRows.push({
        service_id: m[1],
        level_id: m[2],
        price_usd: Math.max(0, Math.round(Number(value) || 0)),
      });
    }
  }
  if (priceRows.length) await db.from("service_prices").upsert(priceRows);

  const deliveryIds = form.getAll("delivery_id") as string[];
  for (const id of deliveryIds) {
    const surcharge = Number(form.get(`surcharge:${id}`)) || 0;
    const window_label = String(form.get(`window:${id}`) ?? "");
    await db
      .from("delivery_options")
      .update({ surcharge_pct: Math.max(0, surcharge), window_label })
      .eq("id", id);
  }

  const bundleCounts = form.getAll("bundle_count") as string[];
  for (const c of bundleCounts) {
    const discount = Number(form.get(`discount:${c}`)) || 0;
    await db
      .from("bundle_discounts")
      .update({ discount_pct: Math.max(0, discount) })
      .eq("service_count", Number(c));
  }

  revalidatePath("/admin/pricing");
  revalidatePath("/", "layout"); // prices feed the whole public site
}

export async function saveLkPrices(form: FormData): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin("lk");
  const db = createAdminClient();

  const validTiers = new Set<TierId>(tiers.map((t) => t.id));
  const validLevels = new Set<LevelId>(levels.map((l) => l.id));
  const validServices = new Set<ServiceId>(Object.keys(services) as ServiceId[]);

  const tierIds = form.getAll("tier_id") as string[];
  const tierRows: { id: TierId; name: string; description: string; sort: number }[] = [];
  for (const [idx, id] of tierIds.entries()) {
    const fallback = tiers.find((t) => t.id === id);
    if (!fallback) {
      return { ok: false, error: `Unknown tier: ${id}` };
    }
    const name = String(form.get(`tier_name:${id}`) ?? "").trim().slice(0, 80);
    const description = String(form.get(`tier_desc:${id}`) ?? "").trim().slice(0, 400);
    if (!name) {
      return { ok: false, error: `Tier name is required for ${fallback.name}.` };
    }
    tierRows.push({
      id: fallback.id,
      name,
      description: description || fallback.description,
      sort: idx + 1,
    });
  }
  if (tierRows.length > 0) {
    const { error } = await db.from("lk_tier_options").upsert(tierRows, { onConflict: "id" });
    if (error) {
      return { ok: false, error: `Tier titles save failed: ${error.message}` };
    }
  }

  const levelIds = form.getAll("level_id") as string[];
  const levelRows: { id: LevelId; name: string; hint: string; eyebrow: string; pack_name: string; sort: number }[] = [];
  for (const [idx, id] of levelIds.entries()) {
    const fallback = levels.find((l) => l.id === id);
    if (!fallback) {
      return { ok: false, error: `Unknown career stage: ${id}` };
    }
    const name = String(form.get(`level_name:${id}`) ?? "").trim().slice(0, 100);
    const hint = String(form.get(`level_hint:${id}`) ?? "").trim().slice(0, 160);
    const eyebrow = String(form.get(`level_eyebrow:${id}`) ?? "").trim().slice(0, 80);
    const pack_name = String(form.get(`level_pack:${id}`) ?? "").trim().slice(0, 100);
    if (!name) {
      return { ok: false, error: `Career stage title is required for ${fallback.name}.` };
    }
    levelRows.push({
      id: fallback.id,
      name,
      hint: hint || fallback.hint,
      eyebrow: eyebrow || fallback.eyebrow,
      pack_name: pack_name || fallback.packName,
      sort: idx + 1,
    });
  }
  if (levelRows.length > 0) {
    const { error } = await db.from("lk_level_options").upsert(levelRows, { onConflict: "id" });
    if (error) {
      return { ok: false, error: `Career stages save failed: ${error.message}` };
    }
  }

  const serviceIds = form.getAll("service_id") as string[];
  const serviceRows: { id: ServiceId; name: string; short_name: string; packages_label: string; blurb: string; sort: number }[] = [];
  for (const [idx, id] of serviceIds.entries()) {
    const fallback = DEFAULT_SERVICE_META[id as ServiceId];
    if (!fallback) {
      return { ok: false, error: `Unknown service: ${id}` };
    }
    const name = String(form.get(`service_name:${id}`) ?? "").trim().slice(0, 120);
    const short_name = String(form.get(`service_short:${id}`) ?? "").trim().slice(0, 60);
    const packages_label = String(form.get(`service_pkg_label:${id}`) ?? "").trim().slice(0, 120);
    const blurb = String(form.get(`service_blurb:${id}`) ?? "").trim().slice(0, 320);
    if (!name) {
      return { ok: false, error: `Service title is required for ${fallback.name}.` };
    }
    serviceRows.push({
      id: fallback.id,
      name,
      short_name: short_name || fallback.short,
      packages_label: packages_label || name,
      blurb: blurb || fallback.blurb,
      sort: idx + 1,
    });
  }
  if (serviceRows.length > 0) {
    const { error } = await db.from("lk_service_options").upsert(serviceRows, { onConflict: "id" });
    if (error) {
      return { ok: false, error: `Service titles save failed: ${error.message}` };
    }
  }

  const priceRows: { tier_id: TierId; service_id: ServiceId; level_id: LevelId; price_lkr: number }[] = [];
  for (const [key, value] of form.entries()) {
    const m = key.match(/^price:([^:]+):([^:]+):([^:]+)$/);
    if (!m) continue;
    const [, tierId, serviceId, levelId] = m;
    if (
      !validTiers.has(tierId as TierId) ||
      !validServices.has(serviceId as ServiceId) ||
      !validLevels.has(levelId as LevelId)
    ) {
      return { ok: false, error: `Unknown pricing key: ${tierId} / ${serviceId} / ${levelId}` };
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return {
        ok: false,
        error: `Invalid LKR amount for ${tierId} ${services[serviceId as ServiceId].name}. Enter a whole number 0 or higher.`,
      };
    }
    priceRows.push({
      tier_id: tierId as TierId,
      service_id: serviceId as ServiceId,
      level_id: levelId as LevelId,
      price_lkr: Math.round(parsed),
    });
  }

  if (priceRows.length > 0) {
    const { error } = await db
      .from("lk_service_prices")
      .upsert(priceRows, { onConflict: "tier_id,service_id,level_id" });
    if (error) {
      return { ok: false, error: `Service prices save failed: ${error.message}` };
    }
  }

  const deliveryIds = form.getAll("delivery_id") as string[];
  const deliveryRows: {
    id: DeliveryId;
    name: string;
    window_label: string;
    surcharge_pct: number;
    sort: number;
  }[] = [];

  for (const [idx, id] of deliveryIds.entries()) {
    const fallback = defaultDeliveries.find((d) => d.id === id);
    if (!fallback) {
      return { ok: false, error: `Unknown delivery option: ${id}` };
    }
    const rawSurcharge = form.get(`surcharge:${id}`);
    const surcharge = Number(rawSurcharge);
    if (!Number.isFinite(surcharge) || surcharge < 0) {
      return { ok: false, error: `Invalid surcharge for ${fallback.name}. Enter a decimal (e.g. 0.2 for +20%).` };
    }
    const window_label = String(form.get(`window:${id}`) ?? "").trim() || fallback.window;
    const name = String(form.get(`name:${id}`) ?? "").trim() || fallback.name;
    deliveryRows.push({
      id: fallback.id,
      name,
      window_label,
      surcharge_pct: surcharge,
      sort: idx + 1,
    });
  }

  if (deliveryRows.length > 0) {
    const { error } = await db
      .from("lk_delivery_options")
      .upsert(deliveryRows, { onConflict: "id" });
    if (error) {
      return { ok: false, error: `Delivery options save failed: ${error.message}` };
    }
  }

  const bundleCounts = form.getAll("bundle_count") as string[];
  const bundleRows: { service_count: number; discount_pct: number }[] = [];
  for (const c of bundleCounts) {
    const serviceCount = Number(c);
    const rawDiscount = form.get(`discount:${c}`);
    const discount = Number(rawDiscount);
    if (!Number.isInteger(serviceCount) || serviceCount < 1 || serviceCount > 10) {
      return { ok: false, error: `Invalid bundle service count: ${c}` };
    }
    if (!Number.isFinite(discount) || discount < 0 || discount >= 1) {
      return { ok: false, error: `Invalid discount for ${c} services. Enter a decimal between 0 and 0.99.` };
    }
    bundleRows.push({ service_count: serviceCount, discount_pct: discount });
  }

  if (bundleRows.length > 0) {
    const { error } = await db
      .from("lk_bundle_discounts")
      .upsert(bundleRows, { onConflict: "service_count" });
    if (error) {
      return { ok: false, error: `Bundle discounts save failed: ${error.message}` };
    }
  }

  updateTag(LK_PRICING_TAG);
  revalidateTag(LK_PRICING_TAG, { expire: 0 });
  revalidatePath("/admin/pricing");
  revalidatePath("/", "layout");

  return { ok: true };
}

// ================= SEO landing pages =================

export async function saveLanding(form: FormData) {
  const targetSite = siteFrom(form.get("site"));
  await requireAdmin(targetSite);
  const db = createAdminClient();

  const id = (form.get("id") as string) || null;
  if (id) await authorizeRecord("landing_pages", id);
  const section = String(form.get("section") ?? "").trim();
  const slug = slugify(String(form.get("slug") || form.get("title")));
  const title = String(form.get("title") ?? "").trim();
  const status = String(form.get("status") ?? "draft");

  const record: Record<string, unknown> = {
    site: targetSite,
    section,
    slug,
    title,
    body_html: normalizeUploadedHtml(String(form.get("body_html") ?? "")),
    ...aeoFields(form),
    meta_title: String(form.get("meta_title") ?? ""),
    meta_description: String(form.get("meta_description") ?? ""),
    status,
    published_at: status === "published" ? new Date().toISOString() : null,
  };

  const cover = form.get("cover") as File | null;
  if (cover && cover.size > 0) {
    const ext = cover.name.split(".").pop() || "jpg";
    const path = `landings/${section}-${slug}-${Date.now()}.${ext}`;
    const buf = new Uint8Array(await cover.arrayBuffer());
    const { error } = await db.storage.from("blog").upload(path, buf, {
      contentType: cover.type || "image/jpeg",
      upsert: true,
    });
    if (!error) record.cover_image_path = path;
  }

  if (id) {
    await db.from("landing_pages").update(record).eq("id", id);
  } else {
    await db.from("landing_pages").upsert(record, { onConflict: "section,slug" });
  }

  revalidatePath("/admin/pages");
  revalidatePath(landingPath(section, slug));
  if (status === "published") await submitToIndexNow([landingPath(section, slug)]);
  redirect("/admin/pages");
}

export async function deleteLanding(id: string) {
  await authorizeRecord("landing_pages", id);
  const db = createAdminClient();
  const { data } = await db.from("landing_pages").select("section,slug").eq("id", id).maybeSingle();
  await db.from("landing_pages").delete().eq("id", id);
  if (data) revalidatePath(landingPath(data.section, data.slug));
  revalidatePath("/admin/pages");
  redirect("/admin/pages");
}

// ================= Payments & deliverables =================

export async function setPaymentStatus(id: string, status: string) {
  await authorizeRecord("orders", id);
  if (!["pending", "paid", "refunded", "cancelled", "failed", "charged_back"].includes(status)) return;
  const db = createAdminClient();
  await db.from("orders").update({ payment_status: status }).eq("id", id);

  if (status === "paid") {
    try {
      const { data: orderRow } = await db.from("orders").select("*").eq("id", id).maybeSingle();
      if (orderRow) {
        await getOrCreateOrderInvoice({ ...orderRow, payment_status: "paid" });
      }
    } catch (err) {
      console.warn("Could not sync invoice for paid order:", err);
    }
  }

  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  revalidatePath("/order-workflow");
}

export async function uploadDeliverable(form: FormData) {
  const db = createAdminClient();

  const orderId = String(form.get("order_id") ?? "");
  const label = String(form.get("label") ?? "").trim() || "Document";
  const kind = String(form.get("kind") ?? "draft");
  const file = form.get("file") as File | null;
  if (!orderId || !file || file.size === 0) {
    revalidatePath(`/admin/orders/${orderId}`);
    return;
  }

  const { site } = await authorizeRecord("orders", orderId);
  const { data: order } = await db.from("orders").select("user_id,site").eq("id", orderId).maybeSingle();
  const userId = order?.user_id ?? null;

  const ext = file.name.split(".").pop() || "pdf";
  const safe = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30) || "doc";
  const path = `${userId ?? "unassigned"}/${orderId}/${safe}-${Date.now()}.${ext}`;
  const buf = new Uint8Array(await file.arrayBuffer());
  const { error } = await db.storage.from("deliverables").upload(path, buf, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (!error) {
    await db.from("deliverables").insert({
      order_id: orderId,
      site,
      user_id: userId,
      label,
      kind,
      file_path: path,
      file_name: file.name,
    });
    // Reflect the stage on the order so the customer's timeline moves.
    if (kind === "final") {
      await db.from("orders").update({ status: "completed", updated_at: new Date().toISOString() }).eq("id", orderId);
    } else {
      await db.from("orders").update({ status: "draft_delivered", updated_at: new Date().toISOString() }).eq("id", orderId).neq("status", "completed");
    }

    // Record delivery in timeline events table
    try {
      await db.from("order_timeline_events").insert({
        order_id: orderId,
        event_type: "delivery",
        sender_role: "seller",
        sender_name: "Chanuka Jeewantha",
        message: `Chanuka delivered: ${label}`,
        files: [
          {
            id: `deliv-${Date.now()}`,
            name: file.name,
            url: path,
            type: ext,
            size: `${Math.round(file.size / 1024)} KB`,
          },
        ],
        metadata: { is_revision: kind === "revision" },
      });
    } catch {}

    // Send an automated delivery notification message into the order's in-app chat
    try {
      const { data: ordRow } = await db.from("orders").select("customer_name,ref").eq("id", orderId).maybeSingle();
      const customerName = ordRow?.customer_name || "there";
      const timestamp = new Date().toISOString();
      const formattedTime = new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
        hour12: true,
      });

      const deliveryChatMsg = {
        id: `msg-delivery-${Date.now()}`,
        sender: "Chanuka Jeewantha",
        role: "seller",
        text: `📦 Hi ${customerName}! I have completed and delivered your customized CV (${file.name}). Please download and review your documents below. If you need any tweaks, request a revision, or click Approve & Complete if you love it!`,
        time: formattedTime,
        timestamp,
      };

      await db.from("deliverables").insert({
        order_id: orderId,
        label: `Chat from Chanuka Jeewantha: Delivery update`,
        file_path: "chat:seller",
        file_name: JSON.stringify(deliveryChatMsg),
        kind: "chat_message",
        site,
      });
    } catch {}
  }
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/order-workflow");
  revalidatePath("/dashboard");
}

export async function deleteDeliverable(id: string, orderId: string) {
  await authorizeRecord("orders", orderId);
  await authorizeRecord("deliverables", id);
  const db = createAdminClient();
  const { data: row } = await db.from("deliverables").select("file_path").eq("id", id).maybeSingle();
  if (row?.file_path) await db.storage.from("deliverables").remove([row.file_path]);
  await db.from("deliverables").delete().eq("id", id);
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/order-workflow");
  revalidatePath("/dashboard");
}
