import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { fetchSettings, sendQrisImage, setActive, setBookingClosed, shrinkImage } from "@/lib/qris";
import "../../i18n/i18n";

const KEY = ["admin", "qris-settings"];
const primary = "bg-admin-accent text-white hover:opacity-90";

interface SwitchProps {
  on: boolean;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

function Switch({ on, label, disabled, onClick }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-7 w-12 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${on ? "bg-admin-accent" : "bg-gray-500"}`}
    >
      <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

// Whether new orders are taken at all, which method they use, and the merchant QRIS behind the backup one.
export function QrisSettings() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: KEY, queryFn: ({ signal }) => fetchSettings(signal) });
  const [file, setFile] = useState<Blob | null>(null);
  const [input, setInput] = useState(0); // a new key empties the file field

  const check = useMutation({ mutationFn: (image: Blob) => sendQrisImage(image, false) });
  const save = useMutation({
    mutationFn: () => sendQrisImage(file!, true),
    onSuccess: (answer) => {
      queryClient.setQueryData(KEY, answer);
      setFile(null);
      setInput((value) => value + 1);
      check.reset();
    },
  });
  const toggle = useMutation({
    mutationFn: setActive,
    onSuccess: (answer) => queryClient.setQueryData(KEY, answer),
  });
  const bookings = useMutation({
    mutationFn: setBookingClosed,
    onSuccess: (answer) => {
      queryClient.setQueryData(KEY, answer);
      void queryClient.invalidateQueries({ queryKey: ["payment-method"] });
    },
  });

  const pick = async (picked?: File) => {
    check.reset();
    save.reset();
    setFile(null);
    if (!picked) return;
    const image = await shrinkImage(picked);
    setFile(image);
    check.mutate(image);
  };

  const data = settings.data;
  const problem = (settings.error ?? check.error ?? save.error ?? toggle.error ?? bookings.error)?.message;

  if (!data) {
    return <p className="p-6 text-center text-admin-muted">{problem ?? t("admin-dt-loading")}</p>;
  }

  const flipBookings = () => {
    const closed = data.pemesanan_ditutup;
    if (window.confirm(t(closed ? "qr-ad-booking-open-confirm" : "qr-ad-booking-close-confirm"))) bookings.mutate(!closed);
  };

  const flip = () => {
    if (window.confirm(t(data.aktif ? "qr-ad-off-confirm" : "qr-ad-on-confirm"))) toggle.mutate(!data.aktif);
  };

  return (
    <section className="max-w-3xl space-y-6 rounded-xl border border-admin bg-admin-card p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-semibold text-admin">{t("qr-ad-booking")}</h2>
        <p className="text-sm text-admin-muted">{t("qr-ad-booking-sub")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Switch
            on={data.pemesanan_ditutup}
            label={t("qr-ad-booking-switch")}
            disabled={bookings.isPending}
            onClick={flipBookings}
          />
          <span className="font-medium text-admin">
            {t(data.pemesanan_ditutup ? "qr-ad-booking-closed" : "qr-ad-booking-open")}
          </span>
        </div>
      </div>

      <div className="border-t border-admin pt-4">
        <h2 className="text-lg font-semibold text-admin">{t("qr-ad-mode")}</h2>
        <p className="text-sm text-admin-muted">{t("qr-ad-mode-sub")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Switch
            on={data.aktif}
            label={t("qr-ad-switch")}
            disabled={toggle.isPending || (!data.aktif && !data.tersedia)}
            onClick={flip}
          />
          <span className="font-medium text-admin">{t(data.aktif ? "qr-ad-on" : "qr-ad-off")}</span>
        </div>
        {!data.tersedia && <p className="mt-2 text-sm text-amber-800 dark:text-amber-300">{t("qr-ad-need-image")}</p>}
      </div>

      {problem && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {problem}
        </p>
      )}

      <div className="border-t border-admin pt-4">
        <h3 className="font-semibold text-admin">{t("qr-ad-image")}</h3>
        {data.qr ? (
          <div className="mt-2">
            <p className="text-sm text-admin">{t("qr-ad-merchant", { name: data.merchant })}</p>
            <img src={data.qr} alt={t("qr-ad-image")} className="mt-2 w-40 rounded-lg bg-white p-2" />
          </div>
        ) : (
          <p className="text-sm text-admin-muted">{t("qr-ad-no-image")}</p>
        )}

        <label className="mt-4 block text-sm text-admin">
          {t(data.qr ? "qr-ad-replace" : "qr-ad-upload")}
          <input
            key={input}
            type="file"
            accept="image/png,image/jpeg"
            onChange={(e) => void pick(e.target.files?.[0])}
            className="mt-1 block w-full text-sm text-admin file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-foreground"
          />
        </label>

        {check.data && (
          <div className="mt-4 rounded-lg border border-admin p-4">
            <p className="font-medium text-admin">{t("qr-ad-found", { name: check.data.merchant })}</p>
            <p className="text-sm text-admin-muted">{t("qr-ad-check")}</p>
            <img src={check.data.qr ?? ""} alt={t("qr-ad-image")} className="my-3 w-40 rounded-lg bg-white p-2" />
            <Button className={primary} disabled={save.isPending} onClick={() => save.mutate()}>
              {t("qr-ad-save")}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
