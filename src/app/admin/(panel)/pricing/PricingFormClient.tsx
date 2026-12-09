"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveLkPrices } from "../actions";
import { Card } from "@/components/admin/ui";
import { formatLKR, type DeliveryId, type LevelId, type ServiceId, type TierId } from "@/lib/pricing";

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

const LEVEL_META: Array<{ id: LevelId; name: string; sub: string }> = [
  { id: "under-2", name: "Student / Fresh Graduate", sub: "Less than 1 year" },
  { id: "3-to-9", name: "Professional", sub: "1–9 years" },
  { id: "over-10", name: "Executive", sub: "More than 9 years" },
];

const SERVICE_META: Array<{ id: ServiceId; title: string; subtitle?: string }> = [
  { id: "cv", title: "Professional CV", subtitle: "Shown as ATS CV Writing in the configurator" },
  { id: "linkedin", title: "LinkedIn Optimization" },
  { id: "cover-letter", title: "Cover Letter Writing" },
  { id: "foreign-cv", title: "Foreign Job CV" },
  { id: "cv-review", title: "CV Review", subtitle: "Listed on /packages and CV Review page" },
  { id: "consultation", title: "1-Hour Strategy Consultation", subtitle: "Available for Executive pack & direct service" },
];

const TIER_META: Array<{
  id: TierId;
  heading: string;
  description: string;
  badge: string;
  accentClass: string;
}> = [
  {
    id: "essential",
    heading: "Essential Packages",
    description: "Team-crafted under Chanuka’s supervision. Quality-checked by Chanuka.",
    badge: "Essential · LKR",
    accentClass: "border-[#d9bf86] bg-[#fffcf5]",
  },
  {
    id: "signature",
    heading: "Signature Packages",
    description: "Personally crafted by Chanuka Jeewantha. Industry + country positioning and 30-day support.",
    badge: "Signature · LKR",
    accentClass: "border-[#b9862f]/50 bg-[#fdfaf2]",
  },
];

function formatPct(decimal: number): string {
  if (!Number.isFinite(decimal) || decimal < 0) return "—";
  const pct = decimal * 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;
}

export function PricingFormClient({
  initialPrices,
  initialDeliveries,
  initialBundles,
  migrationMissing,
}: {
  initialPrices: LkPriceRow[];
  initialDeliveries: LkDeliveryRow[];
  initialBundles: LkBundleRow[];
  migrationMissing?: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ type: "saved" | "error"; message: string } | null>(null);

  const [priceGrid, setPriceGrid] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const p of initialPrices) {
      init[`${p.tier_id}:${p.service_id}:${p.level_id}`] = p.price_lkr;
    }
    return init;
  });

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
            message: "Saved — live across the public Sri Lanka site, configurator, and PayHere checkout.",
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
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-[13.5px] text-amber-900">
          <p className="font-semibold">Database table setup required (`supabase/migrations/0011_lk_pricing.sql`)</p>
          <p className="mt-1 leading-relaxed text-amber-800">
            Showing the current published Sri Lanka rates as defaults. Apply migration{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 text-[12px]">0011_lk_pricing.sql</code> in
            Supabase before saving edits ({migrationMissing}).
          </p>
        </div>
      )}

      {TIER_META.map((tier) => (
        <section key={tier.id} className={`overflow-hidden rounded-2xl border ${tier.accentClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#b9862f]/25 px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-[16px] font-bold text-ink">{tier.heading}</h2>
              <p className="mt-0.5 text-[13px] text-muted">{tier.description}</p>
            </div>
            <span className="rounded-full border border-[#b9862f]/35 bg-white px-3 py-1 text-[11.5px] font-semibold text-ink">
              {tier.badge}
            </span>
          </div>

          <div className="bg-white p-4 sm:p-5">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-[13.5px]">
                <thead>
                  <tr className="border-b border-line text-left text-[11.5px] uppercase tracking-wider text-muted">
                    <th className="py-2.5 pr-4">Service</th>
                    {LEVEL_META.map((lvl) => (
                      <th key={lvl.id} className="py-2.5 px-3">
                        <span className="block font-semibold text-ink-soft">{lvl.name}</span>
                        <span className="block text-[11px] font-normal normal-case tracking-normal text-muted">
                          {lvl.sub}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {SERVICE_META.map((svc) => (
                    <tr key={svc.id}>
                      <td className="py-3 pr-4 align-middle">
                        <span className="block font-semibold text-ink">{svc.title}</span>
                        {svc.subtitle && (
                          <span className="mt-0.5 block text-[11.5px] text-muted">{svc.subtitle}</span>
                        )}
                      </td>
                      {LEVEL_META.map((lvl) => {
                        const fieldKey = `${tier.id}:${svc.id}:${lvl.id}`;
                        const currentVal = priceGrid[fieldKey] ?? 0;
                        return (
                          <td key={lvl.id} className="py-3 px-3 align-middle">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[12px] font-medium text-muted">LKR</span>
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
                                aria-label={`${tier.heading} ${svc.title} ${lvl.name} price in LKR`}
                                className="w-28 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[14px] font-semibold text-ink focus:border-brand focus:outline-none"
                              />
                            </div>
                            <span className="mt-1 block text-[11px] text-muted">{formatLKR(currentVal)}</span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ))}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-[16px] font-bold text-ink">Delivery options</h2>
          <p className="mt-1 text-[13px] text-muted">
            Surcharge is a decimal fraction of the package subtotal:{" "}
            <code className="rounded bg-[#eef1f6] px-1.5 py-0.5 text-[12px]">0</code> = 0%,{" "}
            <code className="rounded bg-[#eef1f6] px-1.5 py-0.5 text-[12px]">0.2</code> = +20%,{" "}
            <code className="rounded bg-[#eef1f6] px-1.5 py-0.5 text-[12px]">0.3</code> = +30%.
          </p>
          <div className="mt-4 space-y-3">
            {initialDeliveries.map((d) => {
              const raw = surcharges[d.id] ?? String(d.surcharge_pct);
              const parsed = Number(raw);
              const looksLikeWholePercent = Number.isFinite(parsed) && parsed > 1;
              return (
                <div
                  key={d.id}
                  className="grid items-start gap-3 rounded-xl border border-line bg-[#f8fafc] p-3.5 sm:grid-cols-[135px_1fr_130px]"
                >
                  <input type="hidden" name="delivery_id" value={d.id} />
                  <input type="hidden" name={`name:${d.id}`} value={d.name} />
                  <div>
                    <p className="text-[13.5px] font-semibold text-ink">{d.name}</p>
                    <p className="text-[11px] text-muted">{d.id}</p>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted">Turnaround window</label>
                    <input
                      name={`window:${d.id}`}
                      defaultValue={d.window_label}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] text-ink focus:border-brand focus:outline-none"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-muted">Surcharge</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          looksLikeWholePercent
                            ? "bg-amber-100 text-amber-800"
                            : "bg-brand-soft text-brand"
                        }`}
                      >
                        {parsed > 0 ? `+${formatPct(parsed)}` : "Included"}
                      </span>
                    </div>
                    <input
                      name={`surcharge:${d.id}`}
                      type="number"
                      step="0.01"
                      min={0}
                      value={raw}
                      onChange={(e) => setSurcharges((s) => ({ ...s, [d.id]: e.target.value }))}
                      className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] font-semibold text-ink focus:border-brand focus:outline-none"
                    />
                    {looksLikeWholePercent && (
                      <p className="mt-1 text-[11px] leading-tight text-amber-700">
                        Use {parsed / 100} for +{parsed}%
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <h2 className="text-[16px] font-bold text-ink">Bundle discounts</h2>
          <p className="mt-1 text-[13px] text-muted">
            Sri Lanka defaults to itemized pricing (<code className="rounded bg-[#eef1f6] px-1.5 py-0.5 text-[12px]">0</code> = 0%).
            Enter a decimal such as{" "}
            <code className="rounded bg-[#eef1f6] px-1.5 py-0.5 text-[12px]">0.1</code> for a 10% multi-service bundle discount.
          </p>
          <div className="mt-4 space-y-3">
            {initialBundles.map((b) => {
              const raw = discounts[b.service_count] ?? String(b.discount_pct);
              const parsed = Number(raw);
              const outOfRange = !Number.isFinite(parsed) || parsed < 0 || parsed >= 1;
              return (
                <div
                  key={b.service_count}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[#f8fafc] px-4 py-3"
                >
                  <input type="hidden" name="bundle_count" value={b.service_count} />
                  <div>
                    <span className="text-[13.5px] font-semibold text-ink">
                      {b.service_count} {b.service_count === 1 ? "service" : "services"}
                    </span>
                    <span className="ml-2 text-[12px] text-muted">
                      {b.service_count === 1 ? "(Single item)" : "Combined bundle"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        outOfRange ? "bg-red-100 text-red-700" : "bg-brand-soft text-brand"
                      }`}
                    >
                      {outOfRange ? "Must be 0–0.99" : `${formatPct(parsed)} off`}
                    </span>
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
                      className="w-24 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] font-semibold text-ink focus:border-brand focus:outline-none"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={isPending}
          className="cursor-pointer rounded-full bg-brand px-7 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-brand-light disabled:cursor-wait disabled:opacity-60"
        >
          {isPending ? "Saving prices…" : "Save prices"}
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
