import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Check, CheckCircle2, Clock, Download, MessageCircle, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PaymentSuccess } from "@/components/PaymentSuccess";
import { usePaymentStatus } from "@/hooks/usePaymentStatus";
import { BUSINESS } from "@/data/business";
import { HttpError } from "@/lib/http";
import { fetchPayment, sendProof, shrinkImage, type OrderKind, type QrisPayment } from "@/lib/qris";
import { formatDay, formatMoment, rupiah } from "@/lib/format";
import "../i18n/i18n";

const box = "rounded-lg border border-border bg-card p-4 sm:p-6";
const primary = "bg-emerald-500 text-white hover:bg-emerald-500";

export function CheckoutSteps({ current }: { current: number }) {
  const { t } = useTranslation();
  const labels = [t("qr-step-order"), t("qr-step-pay"), t("qr-step-proof"), t("qr-step-verify")];

  return (
    <ol className="flex items-start" aria-label={t("qr-steps")}>
      {labels.map((label, index) => {
        const done = index < current;
        const here = index === current;
        return (
          <li key={label} aria-current={here ? "step" : undefined} className="relative flex flex-1 flex-col items-center text-center">
            {index > 0 && <span className={`absolute right-1/2 top-4 h-0.5 w-full ${index <= current ? "bg-emerald-500" : "bg-border"}`} />}
            <span
              // Above the connecting line of the next step, which is painted later.
              className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${
                done || here ? "bg-emerald-500 text-white" : "border-2 border-border bg-card text-muted-foreground"
              } ${here ? "ring-2 ring-foreground/40 ring-offset-2 ring-offset-card" : ""}`}
            >
              {done ? <Check className="h-4 w-4" /> : index + 1}
            </span>
            <span className={`mt-2 px-1 text-xs sm:text-sm ${here ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

// Which step the order is on. A buyer who says they have paid moves to the proof form.
function stepOf(payment: QrisPayment, view: "qr" | "proof") {
  if (payment.keadaan === "lunas") return 4;
  if (payment.keadaan === "menunggu") return 3;
  if (payment.qr) return view === "qr" ? 1 : 2;
  return 1;
}

// `inline` is used inside an order card, where the order is already on screen.
export function QrisCheckout({ jenis, id, inline = false }: { jenis: OrderKind; id: string; inline?: boolean }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [chosen, setView] = useState<"qr" | "proof" | null>(null);
  const key = ["qris", jenis, id];
  const payment = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetchPayment(jenis, id, signal),
    retry: false,
  });
  const { data, error } = payment;
  const state = data?.keadaan;

  // While someone is checking the proof the answer can change at any moment. Only the light status
  // route is asked often; the full page is read again once that answer changes.
  const live = usePaymentStatus(jenis, id, { enabled: state === "menunggu" });
  const liveState = live.data?.keadaan;
  useEffect(() => {
    if (state === "menunggu" && liveState && liveState !== "menunggu") queryClient.invalidateQueries({ queryKey: key });
    // `key` is rebuilt every render and only holds jenis and id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, liveState, queryClient, jenis, id]);

  // Paid while the buyer was looking at this page: say so, then move on to My Orders.
  const before = useRef(state);
  const [justPaid, setJustPaid] = useState(false);
  useEffect(() => {
    if (before.current && before.current !== "lunas" && state === "lunas") setJustPaid(true);
    before.current = state;
  }, [state]);

  // The order lists show this state too.
  useEffect(() => {
    if (state) queryClient.invalidateQueries({ queryKey: ["orders"] });
  }, [state, queryClient]);

  if (error instanceof HttpError && (error.status === 401 || error.status === 403)) {
    return (
      <div className={box}>
        <p className="mb-4 text-foreground">{t("qr-login")}</p>
        <Button asChild className={primary}>
          <Link to="/login">{t("qr-login-btn")}</Link>
        </Button>
      </div>
    );
  }
  if (error && !data) {
    return (
      <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
        {error.message}
      </p>
    );
  }
  if (!data) return <p className="text-center text-muted-foreground">{t("book-loading")}</p>;

  // After a rejection the money has usually been sent already, so start at the proof.
  const view = chosen ?? (state === "ditolak" ? "proof" : "qr");
  const step = stepOf(data, view);
  const moment = (value: string) => formatMoment(value, i18n.language);
  const day = (value: string) => formatDay(value, i18n.language);
  const chat = `${BUSINESS.whatsappUrl}?text=${encodeURIComponent(t("qr-chat-text", { order: `${jenis} ${id}` }))}`;

  return (
    <div className="space-y-4">
      <div className={box}>
        <CheckoutSteps current={step} />
      </div>

      <div className={box}>
        <p className="text-sm text-muted-foreground">
          {data.item} · {day(data.dari)} - {day(data.sampai)}
        </p>
        <p className="mt-1 text-3xl font-bold text-foreground">{rupiah(data.total)}</p>
        <p className="mt-1 break-all text-xs text-muted-foreground">ID {data.id}</p>
      </div>

      {justPaid && !inline ? <PaymentSuccess /> : <State payment={data} moment={moment} />}

      {data.qr && step === 1 && (
        <div className={`${box} text-center`}>
          <h2 className="font-semibold text-foreground">{t("qr-scan")}</h2>
          <p className="text-sm text-muted-foreground">{data.merchant}</p>
          {/* A QR code needs a white surround in either theme. */}
          <img src={data.qr} alt={t("qr-alt", { amount: rupiah(data.total) })} className="mx-auto my-4 w-full max-w-72 rounded-lg bg-white p-2" />
          <p className="mb-4 text-sm text-foreground">{t("qr-amount-filled", { amount: rupiah(data.total) })}</p>
          <Button asChild variant="outline">
            <a href={data.qr} download={`qris-Rp${data.total}-${data.id}.png`}>
              <Download className="h-4 w-4" /> {t("qr-save")}
            </a>
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">{t("qr-save-hint")}</p>
          <Button onClick={() => setView("proof")} className={`mt-4 w-full ${primary}`}>
            {t("qr-paid-next")}
          </Button>
        </div>
      )}

      {data.qr && step === 2 && <ProofForm jenis={jenis} id={id} queryKey={key} onBack={() => setView("qr")} />}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild variant="outline" className="flex-1">
          <a href={chat} target="_blank" rel="noreferrer">
            <MessageCircle className="h-4 w-4" /> {t("qr-chat")}
          </a>
        </Button>
        {!inline && step >= 3 && (
          <Button asChild className={`flex-1 ${primary}`}>
            <Link to="/pesanan">{t("qr-my-orders")}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

function State({ payment, moment }: { payment: QrisPayment; moment: (value: string) => string }) {
  const { t } = useTranslation();
  const { keadaan, alasan_tolak: reason, batas, nama_pengirim: sender } = payment;
  const tone = {
    lunas: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100",
    bad: "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100",
    wait: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100",
  };
  const view = {
    bisa_unggah: { tone: tone.wait, Icon: Clock, title: t("qr-unpaid"), text: batas && t("qr-deadline", { time: moment(batas) }) },
    ditolak: { tone: tone.bad, Icon: XCircle, title: t("qr-rejected"), text: batas && t("qr-rejected-text", { time: moment(batas) }) },
    menunggu: { tone: tone.wait, Icon: Clock, title: t("qr-waiting"), text: t("qr-waiting-text", { name: sender }) },
    lunas: { tone: tone.lunas, Icon: CheckCircle2, title: t("qr-paid"), text: t("qr-paid-text") },
    dibatalkan: { tone: tone.bad, Icon: XCircle, title: t("qr-cancelled"), text: null },
    kedaluwarsa: { tone: tone.bad, Icon: XCircle, title: t("qr-expired"), text: t("qr-expired-text") },
  }[keadaan];

  return (
    <div role="status" className={`flex gap-3 rounded-lg border p-4 ${view.tone}`}>
      <view.Icon className="h-5 w-5 flex-shrink-0" />
      <div>
        <p className="font-semibold">{view.title}</p>
        {reason && (keadaan === "ditolak" || keadaan === "dibatalkan") && <p>{t("qr-reason", { reason })}</p>}
        {view.text && <p className="text-sm">{view.text}</p>}
      </div>
    </div>
  );
}

function ProofForm({ jenis, id, queryKey, onBack }: { jenis: OrderKind; id: string; queryKey: string[]; onBack: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");

  const upload = useMutation({
    mutationFn: async () => sendProof(jenis, id, await shrinkImage(file!), name.trim()),
    onSuccess: (answer) => queryClient.setQueryData(queryKey, answer),
    // The order may have changed under us (expired, cancelled), so read it again.
    onError: () => queryClient.invalidateQueries({ queryKey }),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (file && name.trim()) upload.mutate();
  };

  return (
    <form onSubmit={submit} className={`${box} space-y-4`}>
      <h2 className="font-semibold text-foreground">{t("qr-proof-title")}</h2>
      <label className="block text-sm text-foreground">
        {t("qr-sender")}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={100}
          required
          placeholder={t("qr-sender-hint")}
          className="mt-1 h-11 w-full rounded-md border border-border bg-background px-3 text-foreground placeholder:text-muted-foreground"
        />
      </label>
      <label className="block text-sm text-foreground">
        {t("qr-file")}
        <input
          type="file"
          accept="image/png,image/jpeg"
          required
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="mt-1 block w-full text-sm text-foreground file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-foreground"
        />
      </label>
      {upload.error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {upload.error.message}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button type="button" variant="outline" onClick={onBack}>
          {t("qr-back-qr")}
        </Button>
        <Button type="submit" disabled={upload.isPending || !file || !name.trim()} className={`flex-1 ${primary}`}>
          {upload.isPending ? t("qr-sending") : t("qr-send")}
        </Button>
      </div>
    </form>
  );
}
