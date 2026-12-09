import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import {
  BUNDLE_DISCOUNT,
  DEFAULT_PRICING,
  DEFAULT_SERVICE_META,
  TIER_PRICES,
  deliveries as defaultDeliveries,
  levels as defaultLevels,
  tiers as defaultTiers,
  type DeliveryId,
  type DeliveryOption,
  type LevelId,
  type LevelOption,
  type PricingConfig,
  type ServiceId,
  type ServiceOption,
  type TierId,
  type TierOption,
} from "./pricing";

export const LK_PRICING_TAG = "lk-pricing";

function cloneTierPrices(): PricingConfig["tierPrices"] {
  return {
    essential: {
      cv: { ...TIER_PRICES.essential.cv },
      "cover-letter": { ...TIER_PRICES.essential["cover-letter"] },
      linkedin: { ...TIER_PRICES.essential.linkedin },
      "foreign-cv": { ...TIER_PRICES.essential["foreign-cv"] },
      "cv-review": { ...TIER_PRICES.essential["cv-review"] },
      consultation: { ...TIER_PRICES.essential.consultation },
    },
    signature: {
      cv: { ...TIER_PRICES.signature.cv },
      "cover-letter": { ...TIER_PRICES.signature["cover-letter"] },
      linkedin: { ...TIER_PRICES.signature.linkedin },
      "foreign-cv": { ...TIER_PRICES.signature["foreign-cv"] },
      "cv-review": { ...TIER_PRICES.signature["cv-review"] },
      consultation: { ...TIER_PRICES.signature.consultation },
    },
  };
}

function cloneServiceMeta(): Record<ServiceId, ServiceOption> {
  return {
    cv: { ...DEFAULT_SERVICE_META.cv },
    linkedin: { ...DEFAULT_SERVICE_META.linkedin },
    "cover-letter": { ...DEFAULT_SERVICE_META["cover-letter"] },
    "foreign-cv": { ...DEFAULT_SERVICE_META["foreign-cv"] },
    "cv-review": { ...DEFAULT_SERVICE_META["cv-review"] },
    consultation: { ...DEFAULT_SERVICE_META.consultation },
  };
}

export function formatDeliveryNote(surcharge: number): string {
  if (!(surcharge > 0)) return "Included";
  const pct = Math.round(surcharge * 100);
  return `+${pct}%`;
}

async function fetchLiveLkPricingFromDb(): Promise<PricingConfig> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return DEFAULT_PRICING;

  try {
    const db = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [
      { data: tierRows, error: tierErr },
      { data: levelRows, error: levelErr },
      { data: svcRows, error: svcErr },
      { data: priceRows, error: priceErr },
      { data: delivRows, error: delivErr },
      { data: bundleRows, error: bundleErr },
    ] = await Promise.all([
      db.from("lk_tier_options").select("id, name, description, sort").order("sort"),
      db.from("lk_level_options").select("id, name, hint, eyebrow, pack_name, sort").order("sort"),
      db.from("lk_service_options").select("id, name, short_name, packages_label, blurb, sort").order("sort"),
      db.from("lk_service_prices").select("tier_id, service_id, level_id, price_lkr"),
      db.from("lk_delivery_options").select("id, name, window_label, surcharge_pct, sort").order("sort"),
      db.from("lk_bundle_discounts").select("service_count, discount_pct"),
    ]);

    let liveTiers: TierOption[] = defaultTiers.map((t) => ({ ...t }));
    if (!tierErr && tierRows && tierRows.length > 0) {
      const byId = new Map(tierRows.map((t) => [t.id, t]));
      liveTiers = defaultTiers.map((fallback) => {
        const row = byId.get(fallback.id);
        if (!row) return { ...fallback };
        return {
          id: fallback.id as TierId,
          name: String(row.name || "").trim() || fallback.name,
          description: String(row.description || "").trim() || fallback.description,
        };
      });
    }

    let liveLevels: LevelOption[] = defaultLevels.map((l) => ({ ...l }));
    if (!levelErr && levelRows && levelRows.length > 0) {
      const byId = new Map(levelRows.map((l) => [l.id, l]));
      liveLevels = defaultLevels.map((fallback) => {
        const row = byId.get(fallback.id);
        if (!row) return { ...fallback };
        return {
          id: fallback.id as LevelId,
          name: String(row.name || "").trim() || fallback.name,
          hint: String(row.hint || "").trim() || fallback.hint,
          eyebrow: String(row.eyebrow || "").trim() || fallback.eyebrow,
          packName: String(row.pack_name || "").trim() || fallback.packName,
        };
      });
    }

    const serviceMeta = cloneServiceMeta();
    if (!svcErr && svcRows) {
      for (const row of svcRows) {
        const id = row.id as ServiceId;
        if (!serviceMeta[id]) continue;
        serviceMeta[id] = {
          id,
          name: String(row.name || "").trim() || serviceMeta[id].name,
          short: String(row.short_name || "").trim() || serviceMeta[id].short,
          packagesLabel: String(row.packages_label || "").trim() || serviceMeta[id].packagesLabel,
          blurb: String(row.blurb || "").trim() || serviceMeta[id].blurb,
        };
      }
    }

    const tierPrices = cloneTierPrices();
    if (!priceErr) {
      for (const row of priceRows ?? []) {
        const t = row.tier_id as TierId;
        const s = row.service_id as ServiceId;
        const l = row.level_id as LevelId;
        if (tierPrices[t]?.[s] && l in tierPrices[t][s]) {
          const val = Number(row.price_lkr);
          if (Number.isFinite(val) && val >= 0) {
            tierPrices[t][s][l] = Math.round(val);
          }
        }
      }
    }

    let liveDeliveries: DeliveryOption[] = defaultDeliveries.map((d) => ({ ...d }));
    if (!delivErr && delivRows && delivRows.length > 0) {
      const byId = new Map(delivRows.map((d) => [d.id, d]));
      liveDeliveries = defaultDeliveries.map((fallback) => {
        const row = byId.get(fallback.id);
        if (!row) return { ...fallback };
        const surcharge = Number.isFinite(Number(row.surcharge_pct))
          ? Math.max(0, Number(row.surcharge_pct))
          : fallback.surcharge;
        return {
          id: row.id as DeliveryId,
          name: String(row.name || "").trim() || fallback.name,
          window: String(row.window_label || "").trim() || fallback.window,
          surcharge,
          note: formatDeliveryNote(surcharge),
        };
      });
    }

    const bundleDiscount: Record<number, number> = { ...BUNDLE_DISCOUNT };
    if (!bundleErr) {
      for (const row of bundleRows ?? []) {
        const count = Number(row.service_count);
        const pct = Number(row.discount_pct);
        if (Number.isInteger(count) && count >= 1 && Number.isFinite(pct) && pct >= 0 && pct < 1) {
          bundleDiscount[count] = pct;
        }
      }
    }

    return {
      tiers: liveTiers,
      levels: liveLevels,
      serviceMeta,
      tierPrices,
      deliveries: liveDeliveries,
      bundleDiscount,
    };
  } catch {
    return DEFAULT_PRICING;
  }
}

const getCachedLiveLkPricing = unstable_cache(
  fetchLiveLkPricingFromDb,
  ["chanuka-lk-live-pricing"],
  { tags: [LK_PRICING_TAG], revalidate: 60 },
);

/** Reads live Sri Lanka (.lk) LKR pricing and titles, cached with a 60s TTL and tagged for instant admin invalidation. */
export async function getLivePricing(): Promise<PricingConfig> {
  return getCachedLiveLkPricing();
}
