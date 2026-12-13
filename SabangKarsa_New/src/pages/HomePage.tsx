import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, ArrowUpRight, BedDouble, CarFront, MapPin, Pause, Play, Star, UsersRound, Volume2, VolumeX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Navbar } from "@/components/layouts/navbar";
import { Footer } from "@/components/layouts/footer";
import destinations from "@/data/destinations.json";
import "./home.css";
import "./home-image-preview.css";

const copy = {
  id: {
    skip: "Langsung ke konten", eyebrow: "PULAU WEH · ACEH, INDONESIA",
    welcomeKicker: "SELAMAT DATANG DI SABANG", welcomeTitle: "Setiap Perjalanan Menjadi Sebuah", welcomeAccent: "Cerita.", welcomeCopy: "Temukan keindahan surga paling barat di Indonesia.",
    title: "Ada cerita baru", titleEnd: "di ujung barat.",
    intro: "Jelajahi Sabang dengan caramu sendiri.",
    start: "Rencanakan perjalanan", discover: "Kenali Sabang", scroll: "Perjalanan dimulai di sini",
    pause: "Jeda video", play: "Putar video", soundOn: "Aktifkan suara", soundOff: "Matikan suara", serviceLabel: "KEPERLUAN PERJALANANMU",
    serviceTitle: "Nikmati Sabang,", serviceTitleEnd: "dengan caramu.",
    serviceIntro: "Pilih penginapan, sewa kendaraan, dan temukan pemandu lokal untuk perjalananmu.",
    services: [
      { name: "Penginapan", note: "TEMPAT UNTUK PULANG", description: "Cari tempat beristirahat yang cocok dengan rencana perjalananmu.", action: "Temukan penginapan", image: "/assets/destinasi/pantaiiboih.webp", alt: "Pesisir Iboih dengan bangunan di tepi laut", caption: "Suasana pesisir Iboih" },
      { name: "Rental kendaraan", note: "BEBAS MENENTUKAN ARAH", description: "Jelajahi sudut pulau dengan pilihan motor, mobil, dan layanan supir.", action: "Lihat pilihan rental", image: "/assets/images/motor1.webp", alt: "Motor skuter putih untuk ilustrasi layanan rental", caption: "Motor & mobil" },
      { name: "Tour guide", note: "LEBIH DEKAT DENGAN SABANG", description: "Temukan pemandu untuk menemani perjalanan dan mengenal destinasi pilihanmu.", action: "Temukan tour guide", image: "/assets/destinasi/pulaurubiah.webp", alt: "Perahu di perairan Pulau Rubiah", caption: "Perairan Pulau Rubiah" },
    ],
    placeLabel: "KENALI PULAUNYA", placeTitle: "Temukan destinasi", placeTitleEnd: "pilihanmu.",
    placeIntro: "Kenali pesona Sabang, dari pantai dan perairannya hingga danau di tengah pulau. Lihat informasi destinasi untuk merencanakan kunjunganmu.",
    allPlaces: "Lihat semua destinasi", price: "Kisaran biaya masuk", detail: "Lihat detail", rating: "Rating",
    planLabel: "DARI RENCANA JADI PERJALANAN", planTitle: "Perjalananmu\ndimulai di sini.",
    planIntro: "Dari ide pertama hingga senja terakhir, temukan caramu menikmati Sabang.",
    steps: [
      { title: "Temukan tujuanmu", text: "Kenali tempat dan cerita lokal yang layak disinggahi.", link: "Jelajahi destinasi", to: "/destinations" },
      { title: "Lengkapi perjalananmu", text: "Pilih penginapan, kendaraan, atau tour guide sesuai kebutuhan.", link: "Pilih layanan", to: "#services" },
      { title: "Nikmati waktu di pulau", text: "Cari inspirasi kuliner dan tempat singgah untuk melengkapi harimu.", link: "Jelajahi kuliner", to: "/stroll" },
    ],
    footerLine: "Perjalanan ke Sabang, dimulai dengan satu langkah.", about: "Tentang kami", information: "Informasi wisata", instagram: "Temui kami di Instagram", footerSmall: "Dari ujung barat, untuk perjalananmu.",
  },
  en: {
    skip: "Skip to content", eyebrow: "PULAU WEH · ACEH, INDONESIA",
    welcomeKicker: "WELCOME TO SABANG", welcomeTitle: "Where Every Journey Becomes a", welcomeAccent: "Story.", welcomeCopy: "Discover the beauty of Indonesia's westernmost paradise.",
    title: "A new story awaits", titleEnd: "at the western edge.",
    intro: "Discover Sabang in your own way.",
    start: "Plan your journey", discover: "Discover Sabang", scroll: "Your journey starts here",
    pause: "Pause video", play: "Play video", soundOn: "Turn sound on", soundOff: "Turn sound off", serviceLabel: "YOUR TRAVEL ESSENTIALS",
    serviceTitle: "Discover Sabang,", serviceTitleEnd: "your way.",
    serviceIntro: "Choose a place to stay, rent a vehicle, and find a local guide for your journey.",
    services: [
      { name: "Accommodation", note: "A PLACE TO COME BACK TO", description: "Find a place to rest that fits the journey you have in mind.", action: "Find a place to stay", image: "/assets/destinasi/pantaiiboih.webp", alt: "Buildings along the coast of Iboih", caption: "Along the Iboih coast" },
      { name: "Vehicle rental", note: "FIND YOUR OWN DIRECTION", description: "Explore the island with a choice of scooters, cars, and driver services.", action: "Explore rentals", image: "/assets/images/motor1.webp", alt: "White scooter illustrating vehicle rental", caption: "Scooters & cars" },
      { name: "Tour guides", note: "GET TO KNOW SABANG", description: "Find a guide to accompany your journey and explore your chosen destinations.", action: "Find a tour guide", image: "/assets/destinasi/pulaurubiah.webp", alt: "Boats in the waters around Rubiah Island", caption: "Around Rubiah Island" },
    ],
    placeLabel: "MEET THE ISLAND", placeTitle: "Find your next", placeTitleEnd: "destination.",
    placeIntro: "Get to know Sabang, from its beaches and blue waters to the lake at the heart of the island. Explore destination information to plan your visit.",
    allPlaces: "See all destinations", price: "Entrance fee range", detail: "See details", rating: "Rating",
    planLabel: "FROM AN IDEA TO A JOURNEY", planTitle: "Your journey\nstarts here.",
    planIntro: "From the first idea to the last sunset, find your way around Sabang.",
    steps: [
      { title: "Discover Sabang", text: "Explore places and local stories worth the detour.", link: "Explore destinations", to: "/destinations" },
      { title: "Make it your journey", text: "Choose accommodation, a vehicle, or a guide to suit your plans.", link: "Explore services", to: "#services" },
      { title: "Enjoy island time", text: "Find local food and places to stop that make your day complete.", link: "Explore local food", to: "/stroll" },
    ],
    footerLine: "Your Sabang journey begins with a single step.", about: "About us", information: "Travel information", instagram: "Find us on Instagram", footerSmall: "From the western edge, for your journey.",
  },
};
const serviceRoutes = ["/layanan/penginapan", "/layanan/rental", "/layanan/tourguide"];

export function HomePage() {
  const { i18n } = useTranslation();
  const english = i18n.language.toLowerCase().startsWith("en");
  const c = copy[english ? "en" : "id"];
  const { hash } = useLocation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const destinationData = destinations[english ? "en" : "id"];
  const featuredDestinations = destinationData.slice(0, 4);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReducedMotion(media.matches);
      if (media.matches) videoRef.current?.pause();
      else videoRef.current?.play().catch(() => setPlaying(false));
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  }, [hash]);
  const toggleVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => setPlaying(false));
    else video.pause();
  };

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextSoundEnabled = video.muted;
    video.muted = !nextSoundEnabled;
    setSoundEnabled(nextSoundEnabled);
  };
  return (
    <div className="sk-home" lang={english ? "en" : "id"}>
      <a className="sk-skip" href="#main-content">{c.skip}</a>
      <Navbar />
      <main id="main-content" tabIndex={-1}>
        <section className="sk-hero" id="home" aria-label={`${c.title} ${c.titleEnd}`}>
          <video ref={videoRef} className="sk-hero-video" autoPlay={!reducedMotion} loop muted={!soundEnabled} playsInline preload="metadata" poster="/assets/images/sabang-dolphins-hero.webp" aria-hidden="true" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
            <source src="/video/videobg.mp4?v=20261212-2" type="video/mp4" />
            <source src="/video/videobg.webm?v=20261212-2" type="video/webm" />
          </video>
          <div className="sk-hero-shade" />
          <div className="sk-hero-welcome" aria-labelledby="sk-hero-welcome-title">
            <p className="sk-hero-welcome-kicker">{c.welcomeKicker}</p>
            <h2 id="sk-hero-welcome-title">{c.welcomeTitle} <em>{c.welcomeAccent}</em></h2>
            <p className="sk-hero-welcome-copy">{c.welcomeCopy}</p>
          </div>
          <div className="sk-hero-content sk-container">
            <p className="sk-hero-intro">{c.intro}</p>
            <div className="sk-hero-links">
              <a className="sk-button sk-button--white" href="#services">{c.start}<ArrowUpRight size={19} aria-hidden="true" /></a>
              <a className="sk-hero-discover" href="#destinations">{c.discover}<ArrowRight size={18} aria-hidden="true" /></a>
            </div>
          </div>
          <div className="sk-hero-bottom sk-container">
            <div className="sk-hero-meta">
              <p className="sk-eyebrow sk-hero-tagline"><span className="sk-small-line" />{c.eyebrow}</p>
              <div className="sk-hero-controls">
                <button type="button" onClick={toggleSound} className="sk-audio-toggle" aria-label={soundEnabled ? c.soundOff : c.soundOn} aria-pressed={soundEnabled}>{soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}<span>{soundEnabled ? c.soundOff : c.soundOn}</span></button>
                <button type="button" onClick={toggleVideo} className="sk-video-toggle" aria-label={playing ? c.pause : c.play}>{playing ? <Pause size={15} /> : <Play size={15} />}<span>{playing ? c.pause : c.play}</span></button>
              </div>
            </div>
            <div className="sk-hero-shortcuts">
              {c.services.map((service, index) => {
                const Icon = [BedDouble, CarFront, UsersRound][index];
                const note = english ? ["Find a place to rest", "Explore every corner of the island", "Discover Sabang with a local"][index] : ["Temukan tempat beristirahat", "Jelajahi setiap sudut pulau", "Kenali Sabang bersama warga lokal"][index];
                return <Link key={service.name} to={serviceRoutes[index]} className="sk-hero-shortcut"><Icon size={31} strokeWidth={1.6} aria-hidden="true" /><span><strong>{service.name}</strong><small>{note}</small></span><ArrowRight size={19} aria-hidden="true" /></Link>;
              })}
            </div>
          </div>
        </section>

        <section id="services" className="sk-services" aria-labelledby="sk-services-title">
          <div className="sk-section-heading">
            <div><p className="sk-eyebrow">01 / {c.serviceLabel}</p><h2 id="sk-services-title">{c.serviceTitle}<br /><em>{c.serviceTitleEnd}</em></h2></div>
            <p className="sk-section-intro">{c.serviceIntro}</p>
          </div>
          <div className="sk-service-grid">
            {c.services.map((service, index) => <Link className={`sk-service-card sk-service-card--${index}`} to={serviceRoutes[index]} key={service.name}>
              <div className="sk-service-image"><img src={service.image} alt={service.alt} loading="lazy" width="640" height="480" /></div>
              <div className="sk-service-body"><p className="sk-card-note">0{index + 1}</p><h3>{service.name}</h3><p>{service.description}</p><span className="sk-service-action">{service.action}<ArrowRight size={17} aria-hidden="true" /></span></div>
            </Link>)}
          </div>
        </section>

        <section id="destinations" className="sk-destinations" aria-labelledby="sk-places-title">
          <div className="sk-section-heading">
            <div><p className="sk-eyebrow">02 / {c.placeLabel}</p><h2 id="sk-places-title">{c.placeTitle}<br /><em>{c.placeTitleEnd}</em></h2></div>
            <p className="sk-section-intro">{c.placeIntro}</p>
          </div>
          <div className="sk-destination-grid">
            {featuredDestinations.map(destination => <Link key={destination.id} to={`/destinations/${destination.id}`} className="sk-destination-card">
              <div className="sk-destination-image">
                <img src={destination.image} alt={destination.name} loading="lazy" width="640" height="420" />
                <span className="sk-destination-rating" aria-label={`${c.rating} ${destination.rating}`}><Star size={17} aria-hidden="true" />{destination.rating}</span>
                <span className="sk-destination-category">{destination.category}</span>
              </div>
              <div className="sk-destination-body">
                <h3>{destination.name}</h3>
                <p>{destination.description}</p>
                <div className="sk-destination-price"><span>{c.price}</span><strong>{destination.price}</strong></div>
                <span className="sk-destination-detail">{c.detail}<ArrowRight size={17} aria-hidden="true" /></span>
              </div>
            </Link>)}
          </div>
          <div className="sk-destination-more"><Link to="/destinations" className="sk-button sk-button--outline">{c.allPlaces}<ArrowRight size={19} aria-hidden="true" /></Link></div>
        </section>

        <section className="sk-plan" aria-labelledby="sk-plan-title">
          <p className="sk-eyebrow sk-plan-label">03 / {c.planLabel}</p>
          <div className="sk-plan-heading"><h2 id="sk-plan-title">{c.planTitle}</h2><p>{c.planIntro}</p></div>
          <div className="sk-plan-visual">
            <img
              src="/assets/images/sabang-journey-sunset.webp"
              srcSet="/assets/images/sabang-journey-sunset-640.webp 640w, /assets/images/sabang-journey-sunset.webp 1024w"
              sizes="(max-width: 760px) 100vw, (max-width: 1100px) 40vw, 38vw"
              alt={english ? "Sunset over the sea seen from a wooden boat near a tropical island" : "Senja di laut dilihat dari perahu kayu dekat pulau tropis"}
              loading="eager"
              fetchPriority="low"
              decoding="async"
              width="1024"
              height="1536"
            />
            <p className="sk-plan-location"><MapPin size={15} aria-hidden="true" />SABANG, INDONESIA</p>
          </div>
          <div className="sk-plan-content">
            <div className="sk-plan-inner">
              <div className="sk-plan-steps">{c.steps.map((step, index) => {
                const content = <><span className="sk-step-number">0{index + 1}</span><span className="sk-step-copy"><strong>{step.title}</strong><span>{step.text}</span></span><span className="sk-step-action"><span className="sk-step-icon"><ArrowUpRight size={18} aria-hidden="true" /></span><span>{step.link}</span></span></>;
                return step.to.startsWith("#") ? <a key={step.title} href={step.to} className="sk-plan-step">{content}</a> : <Link key={step.title} to={step.to} className="sk-plan-step">{content}</Link>;
              })}</div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
