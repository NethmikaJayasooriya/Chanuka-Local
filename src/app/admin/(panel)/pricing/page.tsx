import { Card, PageTitle } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/supabase/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_PRICING,
  levels,
  services,
  tiers,
  type DeliveryId,
  type LevelId,
  type ServiceId,
  type TierId,
} from "@/lib/pricing";
import {
  PricingFormClient,
  type LkBundleRow,
  type LkDeliveryRow,
  type LkPriceRow,
} from "./PricingFormClient";

export const dynamic = "force-dynamic";

const ALL_SERVICE_IDS = Object.keys(services) as ServiceId[];
const ALL_BUNDLE_COUNTS = [1, 2, 3, 4, 5];

export default async function PricingPage() {
  await requireAdmin("lk");
  const db = createAdminClient();

  const [{ data: dbPrices, error: priceErr }, { data: dbDeliveries, error: delivErr }, { data: dbBundles, error: bundleErr }] =
    await Promise.all([
      db.from("lk_service_prices").select("tier_id, service_id, level_id, price_lkr"),
      db.from("lk_delivery_options").select("id, name, window_label, surcharge_pct, sort").order("sort"),
      db.from("lk_bundle_discounts").select("service_count, discount_pct").order("service_count"),
    ]);

  const migrationMissing = priceErr?.message || delivErr?.message || bundleErr?.message || null;

  const dbPriceMap = new Map(
    (dbPrices ?? []).map((p) => [`${p.tier_id}:${p.service_id}:${p.level_id}`, Number(p.price_lkr)]),
  );
  const initialPrices: LkPriceRow[] = [];
  for (const tier of tiers) {
    for (const serviceId of ALL_SERVICE_IDS) {
      for (const level of levels) {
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
        title="Sri Lanka pricing · LKR"
        sub="Edit live Essential & Signature service rates, delivery speeds, and bundle discounts for chanuka.lk."
      />
      <Card className="mb-6">
        <p className="text-[13.5px] leading-relaxed text-muted">
          Changes saved here update the public calculator, package price tables, service pages, checkout flow, and
          server-side PayHere validation immediately. Existing orders retain the exact LKR total captured when they were
          created, and shared <code className="rounded bg-[#eef1f6] px-1.5 py-0.5 text-[12px]">.com</code> USD pricing tables
          are never touched.
        </p>
      </Card>
      <PricingFormClient
        initialPrices={initialPrices}
        initialDeliveries={initialDeliveries}
        initialBundles={initialBundles}
        migrationMissing={migrationMissing}
      />
    </>
  );
}
