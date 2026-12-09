"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveLkPrices } from "../actions";
import { Card } from "@/components/admin/ui";
import type { DeliveryId, LevelId, ServiceId, TierId } from "@/lib/pricing";

export type LkTierRow = {
  id: TierId;
  name: string;
  description: string;
};

export type LkLevelRow = {
  id: LevelId;
  name: string;
  hint: string;
  eyebrow: string;
  pack_name: string;
};

export type LkServiceRow = {
  id: ServiceId;
  name: string;
  short_name: string;
  packages_label: string;
  blurb: string;
};

export type LkPriceRow = {
  tier_id: TierId;
  service_id: ServiceId;
  level_id: LevelId;
  price_lkr: number;
};

export type LkDeliveryRow = {
  id: DeliveryId;
  name: string;
  window_label: string;
  surcharge_pct: number;
};

export type LkBundleRow = {
  service_count: number;
  discount_pct: number;
};

function formatPct(decimal: number): string {
  if (!Number.isFinite(decimal) || decimal < 0) return "—";
  const pct = decimal * 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;
}

export function PricingFormClient({
  initialTiers,
  initialLevels,
  initialServices,
  initialPrices,
  initialDeliveries,
  initialBundles,
  migrationMissing,
}: {
  initialTiers: LkTierRow[];
  initialLevels: LkLevelRow[];
  initialServices: LkServiceRow[];
  initialPrices: LkPriceRow[];
  initialDeliveries: LkDeliveryRow[];
  initialBundles: LkBundleRow[];
  migrationMissing?: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ type: "saved" | "error"; message: string } | null>(null);

  const [tierMeta, setTierMeta] = useState<Record<TierId, LkTierRow>>(
    () => Object.fromEntries(initialTiers.map((t) => [t.id, t])) as Record<TierId, LkTierRow>,
  );

  const [levelMeta, setLevelMeta] = useState<Record<LevelId, LkLevelRow>>(
    () => Object.fromEntries(initialLevels.map((l) => [l.id, l])) as Record<LevelId, LkLevelRow>,
  );

  const [serviceMeta, setServiceMeta] = useState<Record<ServiceId, LkServiceRow>>(
    () => Object.fromEntries(initialServices.map((s) => [s.id, s])) as Record<ServiceId, LkServiceRow>,
  );

  const [priceGrid, setPriceGrid] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const p of initialPrices) {
      init[`${p.tier_id}:${p.service_id}:${p.level_id}`] = p.price_lkr;
    }
    return init;
  });

  const [deliveryNames, setDeliveryNames] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialDeliveries.map((d) => [d.id, d.name])),
  );

  const [surcharges, setSurcharges] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialDeliveries.map((d) => [d.id, String(d.surcharge_pct)])),
  );

  const [discounts, setDiscounts] = useState<Record<number, string>>(() =>
    Object.fromEntries(initialBundles.map((b) => [b.service_count, String(b.discount_pct)])),
  );

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setStatus(null);
    startTransition(async () => {
      try {
        const res = await saveLkPrices(formData);
        if (res.ok) {
          setStatus({
            type: "saved",
            message: "Saved — live across the public Sri Lanka site and PayHere checkout.",
          });
          router.refresh();
        } else {
          setStatus({ type: "error", message: res.error || "Could not save pricing." });
        }
      } catch (err) {
        setStatus({
          type: "error",
          message: err instanceof Error ? err.message : "Could not save pricing.",
        });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {migrationMissing && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-[13px] text-amber-900">
          <p className="font-semibold">
            Database table setup required (`supabase/migrations/0011_lk_pricing.sql`)
          </p>
          <p className="mt-1 text-amber-800">
            Showing current published Sri Lanka LKR rates. Apply{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 text-[12px]">0011_lk_pricing.sql</code> in Supabase
            to persist changes ({migrationMissing}).
          </p>
        </div>
      )}

      {/* Essential & Signature Service Prices (matching .com clean white card structure) */}
      {initialTiers.map((tierSeed) => {
        const tier = tierMeta[tierSeed.id];
        return (
          <Card key={tierSeed.id}>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15.5px] font-bold text-ink">{tier.name} service prices (LKR)</h2>
              <p className="text-[12.5px] text-muted">
                {tierSeed.id === "signature"
                  ? "Personally crafted tier · fixed LKR rate before bundles or rush delivery."
                  : "Base price per service before bundles or rush delivery."}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-[13.5px]">
                <thead>
                  <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <th className="py-2.5 pr-4">Service</th>
                    {initialLevels.map((lvlSeed) => (
                      <th key={lvlSeed.id} className="py-2.5 px-3">
                        {levelMeta[lvlSeed.id].name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {initialServices.map((svcSeed) => {
                    const svc = serviceMeta[svcSeed.id];
                    return (
                      <tr key={svcSeed.id}>
                        <td className="py-3.5 pr-4 font-medium text-ink">{svc.name}</td>
                        {initialLevels.map((lvlSeed) => {
                          const fieldKey = `${tierSeed.id}:${svcSeed.id}:${lvlSeed.id}`;
                          const currentVal = priceGrid[fieldKey] ?? 0;
                          return (
                            <td key={lvlSeed.id} className="py-3.5 px-3">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[13px] text-muted">LKR</span>
                                <input
                                  name={`price:${fieldKey}`}
                                  type="number"
                                  min={0}
                                  step={10}
                                  value={currentVal}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    setPriceGrid((prev) => ({
                                      ...prev,
                                      [fieldKey]: Number.isFinite(num) ? num : 0,
                                    }));
                                  }}
                                  aria-label={`${tier.name} ${svc.name} ${levelMeta[lvlSeed.id].name} price in LKR`}
                                  className="w-28 rounded-lg border border-line bg-white px-3 py-1.5 text-[13.5px] text-ink focus:border-brand focus:outline-none"
                                />
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}

      {/* Delivery options */}
      <Card>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15.5px] font-bold text-ink">Delivery options</h2>
          <p className="text-[12.5px] text-muted">
            Enter surcharge as a decimal (0 = included, 0.2 = +20%, 0.3 = +30%).
          </p>
        </div>
        <div className="space-y-3">
          {initialDeliveries.map((d) => {
            const raw = surcharges[d.id] ?? String(d.surcharge_pct);
            const parsed = Number(raw);
            const looksLikeWholePercent = Number.isFinite(parsed) && parsed > 1;
            const badgeText =
              !Number.isFinite(parsed) || parsed < 0
                ? "—"
                : parsed === 0
                  ? "Included (+0%)"
                  : `+${formatPct(parsed)}`;
            return (
              <div
                key={d.id}
                className="grid items-center gap-3 sm:grid-cols-[155px_1fr_auto]"
              >
                <input type="hidden" name="delivery_id" value={d.id} />
                <span className="text-[13.5px] font-medium text-ink">
                  {deliveryNames[d.id] ?? d.name}
                </span>
                <input
                  name={`window:${d.id}`}
                  defaultValue={d.window_label}
                  aria-label={`${d.name} turnaround window`}
                  className="w-full rounded-lg border border-line bg-white px-3 py-1.5 text-[13.5px] text-ink focus:border-brand focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] text-muted">Surcharge</span>
                  <input
                    name={`surcharge:${d.id}`}
                    type="number"
                    step="0.01"
                    min={0}
                    value={raw}
                    onChange={(e) => setSurcharges((s) => ({ ...s, [d.id]: e.target.value }))}
                    aria-label={`${d.name} surcharge decimal`}
                    className="w-20 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] text-ink focus:border-brand focus:outline-none"
                  />
                  <span
                    className={`min-w-[96px] rounded-full border px-3 py-1 text-center text-[12px] font-medium ${
                      looksLikeWholePercent
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-line bg-white text-ink-soft"
                    }`}
                  >
                    {badgeText}
                  </span>
                </div>
                {looksLikeWholePercent && (
                  <p className="text-[11.5px] text-amber-700 sm:col-span-3 sm:text-right">
                    Entered {parsed} (looks like {parsed}%). Use {parsed / 100} for +{parsed}%.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Bundle discounts */}
      <Card>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15.5px] font-bold text-ink">Bundle discounts</h2>
          <p className="text-[12.5px] text-muted">
            Enter discount as a decimal between 0 and 1 (0.2 = 20% off, 0.3 = 30% off).
          </p>
        </div>
        <div className="space-y-3">
          {initialBundles.map((b) => {
            const raw = discounts[b.service_count] ?? String(b.discount_pct);
            const parsed = Number(raw);
            const outOfRange = !Number.isFinite(parsed) || parsed < 0 || parsed >= 1;
            return (
              <div key={b.service_count} className="flex flex-wrap items-center justify-between gap-3">
                <input type="hidden" name="bundle_count" value={b.service_count} />
                <span className="text-[13.5px] font-medium text-ink">
                  {b.service_count} {b.service_count === 1 ? "service" : "services"} bundled
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] text-muted">Discount</span>
                  <input
                    name={`discount:${b.service_count}`}
                    type="number"
                    step="0.01"
                    min={0}
                    max={0.99}
                    value={raw}
                    onChange={(e) =>
                      setDiscounts((d) => ({ ...d, [b.service_count]: e.target.value }))
                    }
                    aria-label={`${b.service_count} services bundle discount`}
                    className="w-20 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] text-ink focus:border-brand focus:outline-none"
                  />
                  <span
                    className={`min-w-[74px] rounded-full border px-3 py-1 text-center text-[12px] font-medium ${
                      outOfRange
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-line bg-white text-ink-soft"
                    }`}
                  >
                    {outOfRange ? "Invalid" : `${formatPct(parsed)} off`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Collapsible titles & descriptions editor (keeps clean layout by default while keeping all inputs submitted) */}
      <details className="group rounded-2xl border border-line bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 text-[13.5px] font-semibold text-ink sm:px-5 [&::-webkit-details-marker]:hidden">
          <span>Edit tier, career stage, service &amp; delivery titles</span>
          <span className="text-[12px] font-normal text-muted group-open:hidden">Show fields ↓</span>
          <span className="hidden text-[12px] font-normal text-muted group-open:inline">Hide ↑</span>
        </summary>
        <div className="space-y-6 border-t border-line px-4 py-5 sm:px-5">
          {/* Tier titles */}
          <div>
            <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-muted">
              Service tiers (Essential &amp; Signature)
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              {initialTiers.map((tierSeed) => {
                const tier = tierMeta[tierSeed.id];
                return (
                  <div key={tierSeed.id} className="space-y-2 rounded-xl border border-line bg-[#f8fafc] p-3.5">
                    <input type="hidden" name="tier_id" value={tierSeed.id} />
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">
                        Tier title ({tierSeed.id})
                      </label>
                      <input
                        name={`tier_name:${tierSeed.id}`}
                        value={tier.name}
                        onChange={(e) =>
                          setTierMeta((prev) => ({
                            ...prev,
                            [tierSeed.id]: { ...prev[tierSeed.id], name: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] font-medium text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">
                        Description
                      </label>
                      <input
                        name={`tier_desc:${tierSeed.id}`}
                        value={tier.description}
                        onChange={(e) =>
                          setTierMeta((prev) => ({
                            ...prev,
                            [tierSeed.id]: { ...prev[tierSeed.id], description: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13px] text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Career stage labels */}
          <div>
            <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-muted">
              Career stages
            </h3>
            <div className="grid gap-3 md:grid-cols-3">
              {initialLevels.map((lvlSeed) => {
                const lvl = levelMeta[lvlSeed.id];
                return (
                  <div key={lvlSeed.id} className="space-y-2 rounded-xl border border-line bg-[#f8fafc] p-3.5">
                    <input type="hidden" name="level_id" value={lvlSeed.id} />
                    <input type="hidden" name={`level_pack:${lvlSeed.id}`} value={lvl.pack_name} />
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">Eyebrow</label>
                      <input
                        name={`level_eyebrow:${lvlSeed.id}`}
                        value={lvl.eyebrow}
                        onChange={(e) =>
                          setLevelMeta((prev) => ({
                            ...prev,
                            [lvlSeed.id]: { ...prev[lvlSeed.id], eyebrow: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12.5px] uppercase text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">Stage title</label>
                      <input
                        name={`level_name:${lvlSeed.id}`}
                        value={lvl.name}
                        onChange={(e) =>
                          setLevelMeta((prev) => ({
                            ...prev,
                            [lvlSeed.id]: { ...prev[lvlSeed.id], name: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] font-medium text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">Subtitle</label>
                      <input
                        name={`level_hint:${lvlSeed.id}`}
                        value={lvl.hint}
                        onChange={(e) =>
                          setLevelMeta((prev) => ({
                            ...prev,
                            [lvlSeed.id]: { ...prev[lvlSeed.id], hint: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13px] text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Service titles & blurbs */}
          <div>
            <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-muted">
              Service titles &amp; descriptions
            </h3>
            <div className="space-y-3">
              {initialServices.map((svcSeed) => {
                const svc = serviceMeta[svcSeed.id];
                return (
                  <div key={svcSeed.id} className="rounded-xl border border-line bg-[#f8fafc] p-3.5">
                    <input type="hidden" name="service_id" value={svcSeed.id} />
                    <div className="grid gap-3 md:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-muted">
                          Configurator title ({svcSeed.id})
                        </label>
                        <input
                          name={`service_name:${svcSeed.id}`}
                          value={svc.name}
                          onChange={(e) =>
                            setServiceMeta((prev) => ({
                              ...prev,
                              [svcSeed.id]: { ...prev[svcSeed.id], name: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] font-medium text-ink focus:border-brand focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-muted">Short label</label>
                        <input
                          name={`service_short:${svcSeed.id}`}
                          value={svc.short_name}
                          onChange={(e) =>
                            setServiceMeta((prev) => ({
                              ...prev,
                              [svcSeed.id]: { ...prev[svcSeed.id], short_name: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13px] text-ink focus:border-brand focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-muted">
                          /packages table title
                        </label>
                        <input
                          name={`service_pkg_label:${svcSeed.id}`}
                          value={svc.packages_label}
                          onChange={(e) =>
                            setServiceMeta((prev) => ({
                              ...prev,
                              [svcSeed.id]: { ...prev[svcSeed.id], packages_label: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13px] text-ink focus:border-brand focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="mt-2.5">
                      <label className="mb-1 block text-[11px] font-medium text-muted">Description</label>
                      <input
                        name={`service_blurb:${svcSeed.id}`}
                        value={svc.blurb}
                        onChange={(e) =>
                          setServiceMeta((prev) => ({
                            ...prev,
                            [svcSeed.id]: { ...prev[svcSeed.id], blurb: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13px] text-ink focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Delivery option names */}
          <div>
            <h3 className="mb-3 text-[13px] font-bold uppercase tracking-wider text-muted">
              Delivery option titles
            </h3>
            <div className="grid gap-3 md:grid-cols-3">
              {initialDeliveries.map((d) => (
                <div key={d.id} className="rounded-xl border border-line bg-[#f8fafc] p-3">
                  <label className="mb-1 block text-[11px] font-medium text-muted">{d.id}</label>
                  <input
                    name={`name:${d.id}`}
                    value={deliveryNames[d.id] ?? d.name}
                    onChange={(e) => setDeliveryNames((prev) => ({ ...prev, [d.id]: e.target.value }))}
                    className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] font-medium text-ink focus:border-brand focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={isPending}
          className="cursor-pointer rounded-full bg-brand px-7 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-brand-light disabled:cursor-wait disabled:opacity-60"
        >
          {isPending ? "Saving…" : "Save prices"}
        </button>
        {status && (
          <p
            role="status"
            className={`text-[13.5px] font-medium ${
              status.type === "error" ? "text-red-600" : "text-emerald-700"
            }`}
          >
            {status.message}
          </p>
        )}
      </div>
    </form>
  );
}
