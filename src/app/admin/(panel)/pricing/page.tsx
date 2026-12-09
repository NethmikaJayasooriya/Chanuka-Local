import { PageTitle } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/supabase/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_PRICING,
  services,
  type DeliveryId,
  type LevelId,
  type ServiceId,
  type TierId,
} from "@/lib/pricing";
import {
  PricingFormClient,
  type LkBundleRow,
  type LkDeliveryRow,
  type LkLevelRow,
  type LkPriceRow,
  type LkServiceRow,
  type LkTierRow,
} from "./PricingFormClient";

export const dynamic = "force-dynamic";

const ALL_SERVICE_IDS = Object.keys(services) as ServiceId[];
const ALL_BUNDLE_COUNTS = [1, 2, 3, 4, 5];

export default async function PricingPage() {
  await requireAdmin("lk");
  const db = createAdminClient();

  const [
    { data: dbTiers, error: tierErr },
    { data: dbLevels, error: levelErr },
    { data: dbServices, error: svcErr },
    { data: dbPrices, error: priceErr },
    { data: dbDeliveries, error: delivErr },
    { data: dbBundles, error: bundleErr },
  ] = await Promise.all([
    db.from("lk_tier_options").select("id, name, description, sort").order("sort"),
    db.from("lk_level_options").select("id, name, hint, eyebrow, pack_name, sort").order("sort"),
    db.from("lk_service_options").select("id, name, short_name, packages_label, blurb, sort").order("sort"),
    db.from("lk_service_prices").select("tier_id, service_id, level_id, price_lkr"),
    db.from("lk_delivery_options").select("id, name, window_label, surcharge_pct, sort").order("sort"),
    db.from("lk_bundle_discounts").select("service_count, discount_pct").order("service_count"),
  ]);

  const migrationMissing =
    tierErr?.message ||
    levelErr?.message ||
    svcErr?.message ||
    priceErr?.message ||
    delivErr?.message ||
    bundleErr?.message ||
    null;

  const dbTierMap = new Map((dbTiers ?? []).map((t) => [t.id, t]));
  const initialTiers: LkTierRow[] = DEFAULT_PRICING.tiers.map((fallback) => {
    const row = dbTierMap.get(fallback.id);
    return {
      id: fallback.id as TierId,
      name: row?.name ?? fallback.name,
      description: row?.description ?? fallback.description,
    };
  });

  const dbLevelMap = new Map((dbLevels ?? []).map((l) => [l.id, l]));
  const initialLevels: LkLevelRow[] = DEFAULT_PRICING.levels.map((fallback) => {
    const row = dbLevelMap.get(fallback.id);
    return {
      id: fallback.id as LevelId,
      name: row?.name ?? fallback.name,
      hint: row?.hint ?? fallback.hint,
      eyebrow: row?.eyebrow ?? fallback.eyebrow,
      pack_name: row?.pack_name ?? fallback.packName,
    };
  });

  const dbServiceMap = new Map((dbServices ?? []).map((s) => [s.id, s]));
  const initialServices: LkServiceRow[] = ALL_SERVICE_IDS.map((id) => {
    const fallback = DEFAULT_PRICING.serviceMeta[id];
    const row = dbServiceMap.get(id);
    return {
      id,
      name: row?.name ?? fallback.name,
      short_name: row?.short_name ?? fallback.short,
      packages_label: row?.packages_label ?? fallback.packagesLabel,
      blurb: row?.blurb ?? fallback.blurb,
    };
  });

  const dbPriceMap = new Map(
    (dbPrices ?? []).map((p) => [`${p.tier_id}:${p.service_id}:${p.level_id}`, Number(p.price_lkr)]),
  );
  const initialPrices: LkPriceRow[] = [];
  for (const tier of DEFAULT_PRICING.tiers) {
    for (const serviceId of ALL_SERVICE_IDS) {
      for (const level of DEFAULT_PRICING.levels) {
        const key = `${tier.id}:${serviceId}:${level.id}`;
        const dbVal = dbPriceMap.get(key);
        const fallback = DEFAULT_PRICING.tierPrices[tier.id as TierId][serviceId][level.id as LevelId];
        initialPrices.push({
          tier_id: tier.id,
          service_id: serviceId,
          level_id: level.id,
          price_lkr: typeof dbVal === "number" && Number.isFinite(dbVal) ? dbVal : fallback,
        });
      }
    }
  }

  const dbDelivMap = new Map((dbDeliveries ?? []).map((d) => [d.id, d]));
  const initialDeliveries: LkDeliveryRow[] = DEFAULT_PRICING.deliveries.map((fallback) => {
    const row = dbDelivMap.get(fallback.id);
    return {
      id: fallback.id as DeliveryId,
      name: row?.name ?? fallback.name,
      window_label: row?.window_label ?? fallback.window,
      surcharge_pct:
        row && Number.isFinite(Number(row.surcharge_pct))
          ? Number(row.surcharge_pct)
          : fallback.surcharge,
    };
  });

  const dbBundleMap = new Map((dbBundles ?? []).map((b) => [Number(b.service_count), Number(b.discount_pct)]));
  const initialBundles: LkBundleRow[] = ALL_BUNDLE_COUNTS.map((count) => {
    const dbVal = dbBundleMap.get(count);
    const fallback = DEFAULT_PRICING.bundleDiscount[count] ?? 0;
    return {
      service_count: count,
      discount_pct: typeof dbVal === "number" && Number.isFinite(dbVal) ? dbVal : fallback,
    };
  });

  return (
    <>
      <PageTitle
        title="Pricing"
        sub="Edit LKR service rates, delivery speeds, and bundle discounts. Changes sync immediately across the site."
      />
      <PricingFormClient
        initialTiers={initialTiers}
        initialLevels={initialLevels}
        initialServices={initialServices}
        initialPrices={initialPrices}
        initialDeliveries={initialDeliveries}
        initialBundles={initialBundles}
        migrationMissing={migrationMissing}
      />
    </>
  );
}
