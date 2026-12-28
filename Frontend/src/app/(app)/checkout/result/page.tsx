"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Copy, Crown, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/state";
import { Spinner } from "@/components/ui/spinner";
import { checkoutKey, usePaymentWatch, type StoredCheckout } from "@/hooks/use-payment-watch";
import { useToast } from "@/hooks/use-toast";
import { formatVnd } from "@/lib/utils";

// frontend.md §6, "The VIP eventual-consistency case (T33)": after
// checkout, poll GET /users/me for up to 10s. While not VIP yet, show
// "Đang xử lý thanh toán…"; if the window elapses, say it'll activate
// shortly with a manual refresh — never show a failure, since the
// transfer (once SePay confirms it) did succeed.
export default function CheckoutResultPage() {
  return (
    <React.Suspense fallback={null}>
      <CheckoutResult />
    </React.Suspense>
  );
}

function CheckoutResult() {
  const searchParams = useSearchParams();
  const txId = searchParams.get("tx");
  const toast = useToast();

  const [checkoutInfo, setCheckoutInfo] = React.useState<StoredCheckout | null>(null);
  React.useEffect(() => {
    if (!txId) return;
    const raw = sessionStorage.getItem(checkoutKey(txId));
    if (raw) setCheckoutInfo(JSON.parse(raw) as StoredCheckout);
  }, [txId]);

  const { paid } = usePaymentWatch(checkoutInfo);

  function copyContent() {
    if (!checkoutInfo) return;
    navigator.clipboard.writeText(checkoutInfo.transfer_content);
    toast.info("Đã sao chép nội dung chuyển khoản.");
  }

  if (!txId || !checkoutInfo) {
    return (
      <div className="mx-auto max-w-lg">
        <EmptyState
          icon={SearchX}
          title="Không tìm thấy giao dịch"
          description="Phiên thanh toán này đã hết hoặc chưa được tạo."
          action={
            <Button asChild>
              <Link href="/checkout">Quay lại chọn gói</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (paid) {
    return (
      <section className="animate-plop mx-auto max-w-lg overflow-hidden rounded-xl bg-clay-mint p-8 text-center text-text clay-fill sm:p-12">
        <span className="animate-pop mx-auto flex size-24 -rotate-6 items-center justify-center rounded-xl bg-surface shadow-md">
          <Crown className="size-14 fill-secondary text-warning" strokeWidth={2} aria-hidden />
        </span>
        <h1 className="mt-6 text-h1">Bạn đã là VIP!</h1>
        <p className="mt-2 text-body-lg">Thanh toán thành công, toàn bộ bài học VIP đã mở khoá.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link href="/categories">
              Học ngay
              <ArrowRight className="size-5" strokeWidth={2.75} aria-hidden />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="border-transparent">
            <Link href="/profile">Xem hồ sơ</Link>
          </Button>
        </div>
      </section>
    );
  }

  const rows: { label: string; value: string; copy?: boolean }[] = [
    { label: "Số tiền", value: formatVnd(checkoutInfo.amount) },
    { label: "Ngân hàng", value: checkoutInfo.bank_code },
    { label: "Số tài khoản", value: checkoutInfo.bank_account_number },
    { label: "Nội dung", value: checkoutInfo.transfer_content, copy: true },
  ];

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="animate-rise-in space-y-2 text-center">
        <h1 className="text-h1 text-text">Quét mã để thanh toán</h1>
        <p className="text-body-lg text-text-muted">
          Mở app ngân hàng, quét mã QR bên dưới. Hệ thống tự xác nhận khi nhận được tiền.
        </p>
      </div>

      <section className="animate-plop space-y-6 rounded-xl bg-surface p-6 shadow-md sm:p-8">
        <div className="mx-auto w-fit rotate-[-2deg] rounded-xl bg-primary p-3 clay-fill">
          <div className="rounded-lg bg-white p-3">
            <Image
              src={checkoutInfo.qr_code_url}
              alt="Mã QR thanh toán VietQR"
              width={240}
              height={240}
              className="rounded-sm"
              unoptimized
            />
          </div>
        </div>

        <dl className="divide-y-2 divide-surface-2 rounded-lg bg-surface-2/60 px-4">
          {rows.map((r) => (
            <div key={r.label} className="flex min-h-14 items-center justify-between gap-3 py-2">
              <dt className="shrink-0 text-body text-text-muted">{r.label}</dt>
              <dd className="flex min-w-0 items-center gap-2">
                <span
                  className={
                    r.copy
                      ? "truncate font-mono text-body font-bold text-text"
                      : "tabular truncate font-display text-lg font-bold text-text"
                  }
                >
                  {r.value}
                </span>
                {r.copy && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={copyContent}
                    aria-label="Sao chép nội dung chuyển khoản"
                    className="h-9 px-3"
                  >
                    <Copy className="size-4" strokeWidth={2.5} aria-hidden />
                    Chép
                  </Button>
                )}
              </dd>
            </div>
          ))}
        </dl>

        <div role="status" className="space-y-2 text-center">
          <p className="flex items-center justify-center gap-3 font-display text-lg font-bold text-text-muted">
            <Spinner className="size-6" />
            Đang chờ xác nhận thanh toán…
          </p>
          <p className="text-body-sm text-text-muted">
            Trang tự chuyển sang màn hình thành công ngay khi nhận được tiền, bạn không cần tải lại.
          </p>
        </div>
      </section>
    </div>
  );
}
