import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import {
  BUNDLE_DISCOUNT,
  DEFAULT_PRICING,
  TIER_PRICES,
  deliveries as defaultDeliveries,
  type DeliveryId,
  type DeliveryOption,
  type LevelId,
  type PricingConfig,
  type ServiceId,
  type TierId,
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

    const [{ data: priceRows, error: priceErr }, { data: delivRows, error: delivErr }, { data: bundleRows, error: bundleErr }] =
      await Promise.all([
        db.from("lk_service_prices").select("tier_id, service_id, level_id, price_lkr"),
        db.from("lk_delivery_options").select("id, name, window_label, surcharge_pct, sort").order("sort"),
        db.from("lk_bundle_discounts").select("service_count, discount_pct"),
      ]);

    if (priceErr || delivErr || bundleErr) {
      return DEFAULT_PRICING;
    }

    const tierPrices = cloneTierPrices();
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

    let liveDeliveries: DeliveryOption[] = defaultDeliveries.map((d) => ({ ...d }));
    if (delivRows && delivRows.length > 0) {
      const byId = new Map(delivRows.map((d) => [d.id, d]));
      liveDeliveries = defaultDeliveries.map((fallback) => {
        const row = byId.get(fallback.id);
        if (!row) return { ...fallback };
        const surcharge = Number.isFinite(Number(row.surcharge_pct))
          ? Math.max(0, Number(row.surcharge_pct))
          : fallback.surcharge;
        return {
          id: row.id as DeliveryId,
          name: String(row.name || fallback.name),
          window: String(row.window_label || fallback.window),
          surcharge,
          note: formatDeliveryNote(surcharge),
        };
      });
    }

    const bundleDiscount: Record<number, number> = { ...BUNDLE_DISCOUNT };
    for (const row of bundleRows ?? []) {
      const count = Number(row.service_count);
      const pct = Number(row.discount_pct);
      if (Number.isInteger(count) && count >= 1 && Number.isFinite(pct) && pct >= 0 && pct < 1) {
        bundleDiscount[count] = pct;
      }
    }

    return {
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

/** Reads live Sri Lanka (.lk) LKR pricing, cached with a 60s TTL and tagged for instant admin invalidation. */
export async function getLivePricing(): Promise<PricingConfig> {
  return getCachedLiveLkPricing();
}
