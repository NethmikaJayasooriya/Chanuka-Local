import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { IntakeForm, type OrderInfo } from "@/components/IntakeForm";
import { PageHeader } from "@/components/PageHeader";
import {
  getPackageDisplayName,
  type TierId,
  packages,
  quote,
  type DeliveryId,
  type LevelId,
} from "@/lib/pricing";
import { getLivePricing } from "@/lib/pricing-live";
import { getMyOrder } from "@/lib/customer";
import { isPayHereConfigured } from "@/lib/payhere";
import { requireUser, supabaseConfigured } from "@/lib/supabase/guard";

export const metadata: Metadata = {
  title: "Your brief",
  description: "Complete your brief so your documents can be written.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/intake" },
};

export default async function IntakePage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; tier?: string; package?: string; level?: string; delivery?: string }>;
}) {
  const params = await searchParams;

  // Account-based intake: tie the brief and CV to the real order.
  if (params.order && supabaseConfigured()) {
    await requireUser(`/intake?order=${params.order}`);
    const ord = await getMyOrder(params.order);
    if (!ord) redirect("/order");
    if (isPayHereConfigured() && ord.payment_status !== "paid") {
      redirect(`/checkout?order=${encodeURIComponent(ord.id)}`);
    }
    const summaryText = [ord.package_name, ord.level_name, ord.delivery_window].filter(Boolean).join(" · ");
    return (
      <>
        <PageHeader
          eyebrow="Step 2 · Your brief"
          title="Tell me about you. Then I get to work."
          lead="This is the only form you fill in. Upload your current CV and give me as much as you can: the more you share, the sharper the first draft comes back."
          crumbs={[{ label: "Order", href: "/order" }, { label: "Your brief" }]}
          showProof={false}
        />
        <section className="py-12 lg:py-16">
          <div className="container-page max-w-3xl">
            <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-line bg-surface px-5 py-4">
              <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-accent-deep">Order {ord.ref}</span>
              <span className="text-[14.5px] font-medium text-ink">{summaryText}</span>
            </div>
            <IntakeForm orderSummary={summaryText} orderId={ord.id} />
          </div>
        </section>
      </>
    );
  }

  if (supabaseConfigured() && isPayHereConfigured()) {
    redirect("/order");
  }

  const pricing = await getLivePricing();
  const tier: TierId = params.tier === "signature" ? "signature" : "essential";
  const tierName = pricing.tiers.find((item) => item.id === tier)!.name;
  const pkg = packages.find((p) => p.id === params.package);
  const level = pricing.levels.find((l) => l.id === (params.level as LevelId));
  const delivery = pricing.deliveries.find((d) => d.id === (params.delivery as DeliveryId));
  const pkgDisplay = pkg ? (level ? getPackageDisplayName(pkg, level.id, pricing) : (pkg.includes.length === 1 ? pricing.serviceMeta[pkg.includes[0]]?.name ?? pkg.name : pkg.name)) : undefined;

  const summary = pkgDisplay
    ? [`${tierName} · ${pkgDisplay}`, level?.name, delivery?.window].filter(Boolean).join(" · ")
    : undefined;

  const q = pkg && level && delivery ? quote(pkg, level.id, delivery.id, tier, pricing) : null;

  const order: OrderInfo | undefined = pkg && pkgDisplay
    ? {
        package_id: `${tier}:${pkg.id}`,
        package_name: `${tierName} · ${pkgDisplay}`,
        level_id: level?.id,
        level_name: level?.name,
        delivery_id: delivery?.id,
        delivery_window: delivery?.window,
        total_usd: q?.total,
      }
    : undefined;

  return (
    <>
      <PageHeader
        eyebrow="Step 2 of 2 · Your brief"
        title="Tell me about you. Then I get to work."
        lead="Complete your career brief and upload your CV here. Writing begins after payment is confirmed and your brief is complete. The more you share, the sharper your first draft can be."
        crumbs={[{ label: "Order", href: "/order" }, { label: "Your brief" }]}
        showProof={false}
      />

      <section className="py-12 lg:py-16">
        <div className="container-page max-w-3xl">
          {summary && (
            <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-line bg-surface px-5 py-4">
              <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-accent-deep">
                Your order
              </span>
              <span className="text-[14.5px] font-medium text-ink">{summary}</span>
            </div>
          )}

          <IntakeForm orderSummary={summary} order={order} />
        </div>
      </section>
    </>
  );
}
