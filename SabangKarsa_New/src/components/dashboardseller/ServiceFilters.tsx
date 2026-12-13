import { useCallback } from "react";
import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSearchBox } from "@/hooks/useListParams";
import { PENGINAPAN_TYPES, RENTAL_TYPES } from "@/lib/listing";
import "../../i18n/i18n";

interface ServiceFiltersProps {
  type: "rental" | "penginapan" | "tourguide";
  search: string;
  kind: string;
  sort: string;
  setFilter: (name: string, value: string) => void;
}

const field = "h-9 rounded-md border border-admin bg-admin-card px-2 text-sm text-admin";
const capitalize = (text: string) => text.replace(/\b\w/g, (letter) => letter.toUpperCase());

export function ServiceFilters({ type, search, kind, sort, setFilter }: ServiceFiltersProps) {
  const { t } = useTranslation();
  const commitSearch = useCallback((value: string) => setFilter("q", value), [setFilter]);
  const [text, setText] = useSearchBox(search, commitSearch);

  const rentalLabels = { motor: t("rpg-cat-1"), mobil: t("rpg-cat-2"), driver: t("rpg-cat-3") };
  const kinds =
    type === "rental"
      ? RENTAL_TYPES.map((value) => [value, rentalLabels[value]])
      : type === "penginapan"
        ? PENGINAPAN_TYPES.map((value) => [value, capitalize(value)])
        : [];

  return (
    <div className="flex flex-wrap gap-2">
      <label className="relative flex-1 min-w-56">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-admin-muted" />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("filter-search-name")}
          aria-label={t("filter-search-name")}
          className={`${field} w-full pl-9`}
        />
      </label>
      {kinds.length > 0 && (
        <select value={kind} onChange={(e) => setFilter("type", e.target.value)} aria-label={t("filter-type-label")} className={field}>
          <option value="">{t("filter-type-all")}</option>
          {kinds.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      )}
      <select value={sort} onChange={(e) => setFilter("sort", e.target.value)} aria-label={t("filter-sort-label")} className={field}>
        <option value="">{t("filter-sort-new")}</option>
        <option value="name">{t("filter-sort-name")}</option>
        <option value="price-low">{t("filter-price-low")}</option>
        <option value="price-high">{t("filter-price-high")}</option>
        {type === "penginapan" && <option value="rating">{t("filter-rating")}</option>}
      </select>
    </div>
  );
}
