"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteOrder } from "@/app/admin/(panel)/actions";

export function DeleteOrderButton({
  id,
  orderRef,
  redirectTo,
  variant = "row",
}: {
  id: string;
  orderRef: string;
  redirectTo?: string;
  variant?: "row" | "card";
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function handleConfirmDelete() {
    setError("");
    startTransition(async () => {
      try {
        const res = await deleteOrder(id);
        if (!res.ok) {
          setError(res.error || "Could not delete order.");
          return;
        }
        setConfirming(false);
        if (redirectTo) {
          router.push(redirectTo);
        }
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not delete order.");
      }
    });
  }

  if (variant === "card") {
    return (
      <div className="mt-6 border-t border-line pt-5">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Danger zone</p>
        {!confirming ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setConfirming(true);
              setError("");
            }}
            className="mt-2.5 w-full cursor-pointer rounded-full border border-red-200 bg-red-50 px-4 py-2 text-[13px] font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-60"
          >
            Delete order
          </button>
        ) : (
          <div className="mt-2.5 space-y-2.5 rounded-xl border border-red-200 bg-red-50 p-3">
            <p className="text-[12.5px] leading-snug text-red-900">
              Permanently delete order <strong>{orderRef}</strong> and its deliverables?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={handleConfirmDelete}
                className="flex-1 cursor-pointer rounded-lg bg-red-600 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {pending ? "Deleting…" : "Confirm delete"}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setConfirming(false);
                  setError("");
                }}
                className="cursor-pointer rounded-lg border border-line bg-white px-3 py-1.5 text-[12.5px] font-medium text-ink-soft hover:bg-[#f7f9fc]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {error && <p className="mt-2 text-[12px] text-red-600">{error}</p>}
      </div>
    );
  }

  if (!confirming) {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setConfirming(true);
          setError("");
        }}
        className="cursor-pointer text-[12.5px] font-semibold text-red-600 hover:underline disabled:opacity-50"
      >
        Delete
      </button>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={pending}
          onClick={handleConfirmDelete}
          aria-label={`Confirm delete order ${orderRef}`}
          className="cursor-pointer rounded-md bg-red-600 px-2 py-1 text-[11.5px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
        >
          {pending ? "…" : "Confirm"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setConfirming(false);
            setError("");
          }}
          className="cursor-pointer rounded-md border border-line bg-white px-2 py-1 text-[11.5px] font-medium text-ink-soft hover:bg-[#f7f9fc]"
        >
          Cancel
        </button>
      </div>
      {error && <span className="text-[11px] text-red-600">{error}</span>}
    </div>
  );
}
