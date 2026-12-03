import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, MessageSquareText } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/supabase/storage";
import { EXPENSE_MEDIA_BUCKET, PAYMENT_SLIPS_BUCKET } from "@/lib/buckets";
import { SentBills, type SentBillRow } from "@/components/approvals/sent-bills";
import {
  PaymentsTable,
  type PaymentListRow,
} from "@/components/payments/payments-table";
import {
  ExpensesTable,
  type ExpenseRow,
} from "@/components/expenses/expenses-table";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Owner's one-stop approval center: everything the system is waiting on,
 * approvable in place (bills, payments, expenses) or one tap from the page
 * that handles it (LINE slips, move-outs).
 */
export default async function ApprovalsPage() {
  await requireOwner();
  const supabase = await createClient();
  const t = await getTranslations("approvals");
  const tm = await getTranslations("moveouts");

  const [slipsRes, billsRes, paysRes, expRes, moRes] = await Promise.all([
    supabase
      .from("line_pending_slips")
      .select("id", { count: "exact", head: true })
      .eq("status", "PENDING"),
    supabase
      .from("bills")
      .select("id, room_number, payer_name, billing_month, total_amount")
      .eq("status", "SENT")
      .order("billing_month", { ascending: false }),
    supabase
      .from("payments")
      .select(
        "id, amount, method, status, slip_image_url, created_at, bill:bills(id, room_number, payer_name)"
      )
      .eq("status", "RECORDED")
      .order("created_at", { ascending: true }),
    supabase
      .from("expenses")
      .select(
        "id, category, amount, description, expense_date, status, is_common_area, bill_image_url, item_image_url, room:rooms(room_number), moveout:move_outs(contract:contracts(room:rooms(room_number)))"
      )
      .eq("status", "PENDING_APPROVAL")
      .order("expense_date", { ascending: true }),
    supabase
      .from("move_outs")
      .select(
        "id, notice_date, move_out_date, contract:contracts(tenant:tenants(full_name), room:rooms(room_number))"
      )
      .eq("status", "NOTIFIED")
      .order("move_out_date", { ascending: true }),
  ]);

  const slipCount = slipsRes.count ?? 0;

  const billRows: SentBillRow[] = ((billsRes.data ?? []) as Array<Record<string, unknown>>)
    .map((b) => ({
      id: b.id as string,
      room: (b.room_number as string) ?? "—",
      payer: (b.payer_name as string) ?? "—",
      month: String(b.billing_month).slice(0, 7),
      total: String(b.total_amount),
    }))
    .sort(
      (a, b) =>
        b.month.localeCompare(a.month) ||
        a.room.localeCompare(b.room, undefined, { numeric: true })
    );

  const paysRaw = (paysRes.data ?? []) as unknown as Array<{
    id: string;
    amount: string;
    method: string;
    status: string;
    slip_image_url: string | null;
    created_at: string;
    bill: { id: string; room_number: string; payer_name: string } | null;
  }>;
  const slipMap = await signedUrls(
    PAYMENT_SLIPS_BUCKET,
    paysRaw.map((p) => p.slip_image_url)
  );
  const payRows: PaymentListRow[] = paysRaw.map((p) => ({
    id: p.id,
    amount: String(p.amount),
    method: p.method,
    status: p.status,
    room: p.bill?.room_number ?? "—",
    payer: p.bill?.payer_name ?? "—",
    billId: p.bill?.id ?? "",
    createdAt: p.created_at,
    slipUrl: p.slip_image_url ? slipMap.get(p.slip_image_url) ?? null : null,
  }));

  const expRaw = (expRes.data ?? []) as unknown as Array<{
    id: string;
    category: string;
    amount: string;
    description: string | null;
    expense_date: string;
    status: string;
    is_common_area: boolean;
    bill_image_url: string | null;
    item_image_url: string | null;
    room: { room_number: string } | null;
    moveout: {
      contract: { room: { room_number: string } | null } | null;
    } | null;
  }>;
  const tExp = await getTranslations("expenses");
  const mediaMap = await signedUrls(
    EXPENSE_MEDIA_BUCKET,
    expRaw.flatMap((e) => [e.bill_image_url, e.item_image_url])
  );
  const expRows: ExpenseRow[] = expRaw.map((e) => ({
    id: e.id,
    category: e.category,
    amount: String(e.amount),
    description: e.description ?? "",
    room:
      e.room?.room_number ??
      e.moveout?.contract?.room?.room_number ??
      (e.is_common_area ? tExp("commonArea") : "—"),
    date: e.expense_date,
    status: e.status,
    billUrl: e.bill_image_url ? mediaMap.get(e.bill_image_url) ?? null : null,
    itemUrl: e.item_image_url ? mediaMap.get(e.item_image_url) ?? null : null,
  }));

  const moveouts = ((moRes.data ?? []) as unknown as Array<{
    id: string;
    notice_date: string;
    move_out_date: string;
    contract: {
      tenant: { full_name: string } | null;
      room: { room_number: string } | null;
    } | null;
  }>);

  const total =
    slipCount + billRows.length + payRows.length + expRows.length + moveouts.length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">
          {total === 0 ? t("allClear") : t("subtitle", { count: total })}
        </p>
      </div>

      {slipCount > 0 && (
        <Link href="/line-slips" className="block">
          <Card className="border-amber-400/60 transition-colors hover:bg-accent">
            <CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <MessageSquareText className="size-5 text-amber-500" />
                <div>
                  <div className="font-medium">
                    {t("sectionSlips", { count: slipCount })}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {t("slipsHint")}
                  </div>
                </div>
              </div>
              <ArrowRight className="size-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </Link>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">
          {t("sectionBills")} ({billRows.length})
        </h2>
        <SentBills rows={billRows} />
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">
          {t("sectionPayments")} ({payRows.length})
        </h2>
        {payRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("emptySection")}</p>
        ) : (
          <PaymentsTable rows={payRows} isOwner />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">
          {t("sectionExpenses")} ({expRows.length})
        </h2>
        {expRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("emptySection")}</p>
        ) : (
          <ExpensesTable rows={expRows} isOwner />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">
          {t("sectionMoveouts")} ({moveouts.length})
        </h2>
        {moveouts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("emptySection")}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">{tm("room")}</th>
                  <th className="px-4 py-2 font-medium">{tm("tenant")}</th>
                  <th className="px-4 py-2 font-medium">{tm("noticeDate")}</th>
                  <th className="px-4 py-2 font-medium">{tm("moveOutDate")}</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {moveouts.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="px-4 py-2 font-medium">
                      {m.contract?.room?.room_number ?? "—"}
                    </td>
                    <td className="px-4 py-2">
                      {m.contract?.tenant?.full_name ?? "—"}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {m.notice_date}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {m.move_out_date}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Link
                        href="/moveouts"
                        className="text-primary hover:underline"
                      >
                        {t("goMoveouts")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {moveouts.length > 0 && (
          <p className="text-xs text-muted-foreground">{t("moveoutHint")}</p>
        )}
      </section>
    </div>
  );
}
