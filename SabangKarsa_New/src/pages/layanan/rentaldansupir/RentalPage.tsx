import { Link } from "react-router-dom";
import { Navbar } from "@/components/layouts/navbar";
import { Footer } from "@/components/layouts/footer";
import { Search, ChevronDown, ArrowRight, UserCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import "../../../i18n/i18n";
import { Pagination } from "@/components/Pagination";
import { useCatalog } from "@/hooks/useCatalog";
import { rupiah } from "@/lib/format";
import "./RentalPage.css";

interface Rental {
  _id: string;
  name: string;
  type: string;
  harga: number;
  deskripsi: string;
  gambar: string;
  penyedia: string;
  namaPenyedia: string;
  no_telepon: string;
}

export function RentalPage() {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language.toLowerCase().startsWith("en");

  const categories = [t("rpg-all"), t("rpg-cat-1"), t("rpg-cat-2"), t("rpg-cat-3")];
  const { list, listRef, goToPage, text, setText, type, sort, setType, setSort } = useCatalog<Rental>("rental");
  const rentals = list.data?.data ?? [];

  const getCategoryInternal = (cat: string) => {
    if (cat === t("rpg-cat-1")) return "motor";
    if (cat === t("rpg-cat-2")) return "mobil";
    if (cat === t("rpg-cat-3")) return "driver";
    return t("rpg-all");
  };

  const selectedCategory = categories.find((cat) => getCategoryInternal(cat) === type) ?? t("rpg-all");

  return (
    <div className="rpg-page">
      <Navbar />

      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="rpg-hero" aria-label={isEn ? "Hero" : "Banner"}>
        <img
          src="/assets/images/sectionhero.webp"
          alt={isEn ? "Rental Sabang Hero" : "Hero Rental Sabang"}
          className="rpg-hero-img"
        />
        <div className="rpg-hero-overlay" />
        <div className="rpg-hero-content">
          <nav className="rpg-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">{isEn ? "Home" : "Beranda"}</Link>
            <span>/</span>
            <span>{isEn ? "Rental & Driver" : "Rental & Sopir"}</span>
          </nav>
          <h1 className="rpg-hero-title">{t("rpg-header")}</h1>
          <p className="rpg-hero-sub">{t("rpg-line")}</p>
        </div>
      </section>

      {/* ── Search + Filter ───────────────────────────────────── */}
      <section className="rpg-search-section">
        <div className="rpg-container">
          {/* Search bar */}
          <div className="rpg-search-bar">
            <Search size={18} className="rpg-search-icon" aria-hidden="true" />
            <input
              type="search"
              placeholder={isEn ? "Search vehicle or provider..." : "Cari kendaraan atau penyedia..."}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="rpg-search-input"
            />
            <button className="rpg-search-btn" aria-label={isEn ? "Search" : "Cari"}>
              {isEn ? "Search" : "Cari"}
            </button>
          </div>

          {/* Category pills */}
          <div className="rpg-filters" role="group" aria-label={isEn ? "Filter by category" : "Filter kategori"}>
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setType(category === t("rpg-all") ? "" : getCategoryInternal(category))}
                className={`rpg-filter-pill${selectedCategory === category ? " rpg-filter-pill--active" : ""}`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── Listing ───────────────────────────────────────────── */}
      <main className="rpg-listing-section" ref={listRef}>
        <div className="rpg-container">
          {/* Header row */}
          <div className="rpg-listing-header">
            <h2 className="rpg-listing-title">
              {isEn ? "Vehicle & Driver Options" : "Pilihan Rental & Sopir"}
            </h2>
            <div className="rpg-sort-wrapper">
              <label htmlFor="rpg-sort" className="rpg-sort-label">
                {isEn ? "Sort by:" : "Urutkan:"}
              </label>
              <div className="rpg-sort-select-wrap">
                <select
                  id="rpg-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="rpg-sort-select"
                >
                  <option value="name">{t("rpg-filter-1")}</option>
                  <option value="price-low">{t("rpg-filter-2")}</option>
                  <option value="price-high">{t("rpg-filter-3")}</option>
                </select>
                <ChevronDown size={15} className="rpg-sort-chevron" aria-hidden="true" />
              </div>
            </div>
          </div>

          {/* Grid */}
          {list.isPending ? (
            <div className="rpg-state-msg">{t("rpg-loading")}</div>
          ) : list.isError ? (
            <div className="rpg-state-msg">{t("list-error")}</div>
          ) : rentals.length === 0 ? (
            <div className="rpg-state-msg">
              <p className="rpg-state-title">{t("rpg-not-found")}</p>
              <p className="rpg-state-sub">{isEn ? "Try changing your search terms or filters." : "Coba ubah katakunci pencarian atau filter Anda."}</p>
            </div>
          ) : (
            <>
              <div className="rpg-grid">
                {rentals.map((rental) => (
                  <article key={rental._id} className="rpg-card">
                    {/* Image */}
                    <div className="rpg-card-img-wrap">
                      <img
                        src={rental.gambar}
                        alt={rental.name}
                        className="rpg-card-img"
                        loading="lazy"
                      />
                      <span className="rpg-card-badge">{rental.type}</span>
                    </div>

                    {/* Body */}
                    <div className="rpg-card-body">
                      <h3 className="rpg-card-name">
                        <Link to={`/layanan/rental/${rental._id}`}>{rental.name}</Link>
                      </h3>
                      
                      <p className="rpg-card-desc">{rental.deskripsi}</p>

                      {rental.namaPenyedia && (
                        <div className="rpg-card-meta">
                          <UserCheck size={14} />
                          <span>{rental.namaPenyedia}</span>
                        </div>
                      )}

                      {/* Price + CTA */}
                      <div className="rpg-card-footer">
                        <div className="rpg-card-price">
                          <span className="rpg-card-price-amount">
                            {rupiah(rental.harga)}
                          </span>
                          <span className="rpg-card-price-unit">
                            / {isEn ? "day" : "hari"}
                          </span>
                        </div>
                        <Link to={`/layanan/rental/${rental._id}`} className="rpg-card-btn">
                          {isEn ? "See detail" : "Lihat detail"}
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {list.data && <Pagination {...list.data} onPage={goToPage} />}
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

