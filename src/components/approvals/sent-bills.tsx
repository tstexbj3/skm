"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { approveBill } from "@/app/(app)/billing/actions";
import { formatMoney2 } from "@/lib/billing";
import { Button } from "@/components/ui/button";

export type SentBillRow = {
  id: string;
  room: string;
  payer: string;
  month: string; // YYYY-MM
  total: string;
};

/** Owner's inline approve list for bills waiting in SENT. */
export function SentBills({ rows }: { rows: SentBillRow[] }) {
  const t = useTranslations("approvals");
  const tb = useTranslations("billing");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function approve(id: string) {
    setError(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", id);
      const res = await approveBill({}, fd);
      if (res?.error)
        setError(
          tb.has(`errors.${res.error}`) ? tb(`errors.${res.error}`) : res.error
        );
    });
  }

  if (rows.length === 0)
    return <p className="text-sm text-muted-foreground">{t("emptySection")}</p>;

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">{tb("room")}</th>
              <th className="px-4 py-2 font-medium">{tb("payer")}</th>
              <th className="px-4 py-2 font-medium">{tb("month")}</th>
              <th className="px-4 py-2 font-medium">{tb("total")}</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id} className="border-t">
                <td className="px-4 py-2 font-medium">{b.room}</td>
                <td className="px-4 py-2">{b.payer}</td>
                <td className="px-4 py-2 text-muted-foreground">{b.month}</td>
                <td className="px-4 py-2">฿{formatMoney2(Number(b.total))}</td>
                <td className="px-4 py-2">
                  <div className="flex items-center justify-end gap-2">
                    <Link
                      href={`/billing/${b.id}`}
                      className="text-primary hover:underline"
                    >
                      {tb("open")}
                    </Link>
                    <Button
                      size="sm"
                      disabled={pending}
                      onClick={() => approve(b.id)}
                    >
                      {t("approve")}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
