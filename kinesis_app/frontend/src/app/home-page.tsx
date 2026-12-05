"use client";

import BrandMark from "@/components/brand-mark";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { getUserFacingErrorMessage } from "@/lib/user-facing-errors";
import type { Ville, Voyage } from "@/lib/types";
import AppDialog from "@/components/app-dialog";
import ProfileAvatar from "@/components/profile-avatar";
import VoyageCard from "@/components/voyage-card";
import { HomeTripSkeletons } from "@/components/voyage-skeletons";
import { fetchPaginatedApiResponse } from "@/lib/paginated-api";
import { getPublicCities } from "@/lib/public-cities";
import { isUserProfile, type UserProfile } from "@/lib/user-profile";
import { useListPagination } from "@/components/list-pagination";
import { cacheVoyages } from "@/lib/voyage-cache";
import ThemeToggle from "@/components/theme-toggle";
import HomeTogoMap, {
  normalizeMapCityName,
} from "@/components/home-togo-map";

type IconName =
  | "arrow"
  | "calendar"
  | "check"
  | "chevron"
  | "clock"
  | "headphones"
  | "location"
  | "menu"
  | "shield"
  | "swap"
  | "ticket"
  | "user"
  | "users"
  | "wifi"
  | "x";

const iconPaths: Record<IconName, ReactNode> = {
  arrow: (
    <>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </>
  ),
  calendar: (
    <>
      <path d="M8 2v4M16 2v4M3 10h18" />
      <rect width="18" height="18" x="3" y="4" rx="2" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  chevron: <path d="m9 18 6-6-6-6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  headphones: (
    <>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <path d="M18 19c0 1.1-.9 2-2 2h-1v-7h3a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2ZM6 19a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2h3v7H8a2 2 0 0 1-2-2Z" />
    </>
  ),
  location: (
    <>
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  shield: (
    <>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  swap: (
    <>
      <path d="M4 8h14M15 5l3 3-3 3" />
      <path d="M20 16H6M9 13l-3 3 3 3" />
    </>
  ),
  ticket: (
    <>
      <path d="M2 9a3 3 0 0 0 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 0 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
      <path d="M13 5v2M13 17v2M13 11v2" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 22a8 8 0 0 1 16 0" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  wifi: (
    <>
      <path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0" />
      <circle cx="12" cy="20" r=".5" />
    </>
  ),
  x: <path d="m6 6 12 12M18 6 6 18" />,
};

function isVoyage(value: unknown): value is Voyage {
  return (
    typeof value === "object" &&
    value !== null &&
    "id_voyage" in value &&
    typeof value.id_voyage === "string" &&
    "compagnie" in value &&
    typeof value.compagnie === "string" &&
    "compagnie_nom" in value &&
    typeof value.compagnie_nom === "string" &&
    "ville_depart" in value &&
    typeof value.ville_depart === "string" &&
    "ville_depart_nom" in value &&
    typeof value.ville_depart_nom === "string" &&
    "ville_arrivee" in value &&
    typeof value.ville_arrivee === "string" &&
    "ville_arrivee_nom" in value &&
    typeof value.ville_arrivee_nom === "string" &&
    "date_depart" in value &&
    typeof value.date_depart === "string" &&
    "heure_depart" in value &&
    typeof value.heure_depart === "string" &&
    "date_depart_effective" in value &&
    (typeof value.date_depart_effective === "string" ||
      value.date_depart_effective === null) &&
    "place_totale" in value &&
    typeof value.place_totale === "number" &&
    "places_disponibles" in value &&
    typeof value.places_disponibles === "number" &&
    "prix" in value &&
    (typeof value.prix === "string" || typeof value.prix === "number") &&
    "image" in value &&
    (typeof value.image === "string" || value.image === null) &&
    "statut" in value &&
    typeof value.statut === "string"
  );
}

const bookingSteps = [
  {
    title: "Choisissez votre trajet",
    text: "Départ, arrivée, date : comparez les horaires et les offres des compagnies au même endroit.",
  },
  {
    title: "Sélectionnez vos sièges",
    text: "Renseignez les passagers, puis choisissez vos places sur le plan du bus.",
  },
  {
    title: "Payez et voyagez",
    text: "Réglez en ligne et retrouvez votre billet électronique avec son code QR.",
  },
];

function Icon({
  name,
  className = "",
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {iconPaths[name]}
    </svg>
  );
}

function localDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getErrorMessage(error: unknown) {
  return getUserFacingErrorMessage(
    error,
    "Une erreur inattendue s’est produite. Réessayez dans quelques instants.",
  );
}

type BookingSearchFormProps = {
  id: string;
  cities: Ville[];
  from: string;
  to: string;
  date: string;
  minimumDate: string;
  passengers: number;
  loadingCities: boolean;
  searching: boolean;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  onDateChange: (value: string) => void;
  onPassengersChange: (value: number | ((current: number) => number)) => void;
  onSwap: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

function BookingSearchForm({
  id,
  cities,
  from,
  to,
  date,
  minimumDate,
  passengers,
  loadingCities,
  searching,
  onFromChange,
  onToChange,
  onDateChange,
  onPassengersChange,
  onSwap,
  onSubmit,
}: BookingSearchFormProps) {
  return (
    <form className="booking-form" id={id} onSubmit={onSubmit}>
      <label className="booking-field booking-field--from">
        <span className="booking-field__label">Départ</span>
        <span className="booking-field__control">
          <span className="field-icon"><Icon name="location" /></span>
          <select
            aria-label="Ville de départ"
            value={from}
            onChange={(event) => onFromChange(event.target.value)}
            disabled={cities.length === 0}
            required
          >
            {cities.length === 0 ? <option value="">Chargement…</option> : null}
            {cities.length > 0 ? <option value="">Choisir une ville</option> : null}
            {cities.map((city) => (
              <option key={city.id_ville} value={city.id_ville}>{city.nom}</option>
            ))}
          </select>
          <Icon name="chevron" className="field-chevron" />
        </span>
      </label>

      <button
        className="swap-button"
        type="button"
        onClick={onSwap}
        disabled={!from || !to}
        aria-label="Inverser départ et arrivée"
      >
        <Icon name="swap" />
      </button>

      <label className="booking-field booking-field--to">
        <span className="booking-field__label">Arrivée</span>
        <span className="booking-field__control">
          <span className="field-icon"><Icon name="location" /></span>
          <select
            aria-label="Ville d’arrivée"
            value={to}
            onChange={(event) => onToChange(event.target.value)}
            disabled={cities.length === 0}
            required
          >
            {cities.length === 0 ? <option value="">Chargement…</option> : null}
            {cities.length > 0 ? <option value="">Choisir une ville</option> : null}
            {cities.map((city) => (
              <option key={city.id_ville} value={city.id_ville}>{city.nom}</option>
            ))}
          </select>
          <Icon name="chevron" className="field-chevron" />
        </span>
      </label>

      <label className="booking-field booking-field--date">
        <span className="booking-field__label">Date</span>
        <span className="booking-field__control">
          <span className="field-icon"><Icon name="calendar" /></span>
          <input
            type="date"
            aria-label="Date de départ"
            min={minimumDate}
            value={date}
            onChange={(event) => onDateChange(event.target.value)}
            required
          />
        </span>
      </label>

      <div className="booking-field booking-field--passengers">
        <span className="booking-field__label">Voyageurs</span>
        <span className="booking-field__control">
          <span className="field-icon"><Icon name="users" /></span>
          <div className="passenger-stepper" aria-label="Voyageurs">
            <button
              className="passenger-stepper__button"
              type="button"
              onClick={() => onPassengersChange((count) => Math.max(1, count - 1))}
              disabled={passengers <= 1}
              aria-label="Retirer un voyageur"
            >
              −
            </button>
            <span className="passenger-stepper__value" aria-live="polite" aria-atomic="true">
              {passengers} {passengers > 1 ? "places" : "place"}
            </span>
            <button
              className="passenger-stepper__button"
              type="button"
              onClick={() => onPassengersChange((count) => Math.min(100, count + 1))}
              disabled={passengers >= 100}
              aria-label="Ajouter un voyageur (maximum 100)"
            >
              +
            </button>
          </div>
        </span>
      </div>

      <button
        className="search-button"
        type="submit"
        disabled={searching || loadingCities || cities.length < 2}
      >
        {searching ? "Recherche…" : "Rechercher"}
        <span><Icon name="arrow" /></span>
      </button>
    </form>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [cities, setCities] = useState<Ville[]>([]);
  const [trips, setTrips] = useState<Voyage[]>([]);
  const [tripCount, setTripCount] = useState(0);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [date, setDate] = useState("");
  const [passengers, setPassengers] = useState(1);
  const [loadingCities, setLoadingCities] = useState(true);
  const [loadingTrips, setLoadingTrips] = useState(true);
  const [minimumDate, setMinimumDate] = useState("");
  const [cityError, setCityError] = useState("");
  const [tripError, setTripError] = useState("");
  const [searchResults, setSearchResults] = useState<Voyage[] | null>(null);
  const [searchResultCount, setSearchResultCount] = useState(0);
  const [searchMessage, setSearchMessage] = useState("");
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchDialogOpen, setSearchDialogOpen] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const profileHref =
    profile?.role === "COMPAGNIE"
      ? "/espace-compagnie"
      : profile?.role === "AGENT_COMPAGNIE"
        ? "/espace-agent"
        : profile?.role === "ADMINISTRATEUR"
          ? "/espace-administration"
        : "/espace-voyageur";
  const {
    pageItems: pageSearchResults,
    pagination: searchResultsPagination,
    resetPage: resetSearchResultsPage,
  } = useListPagination(searchResults ?? []);

  useEffect(() => {
    let active = true;

    async function loadHomeData() {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      setMinimumDate(localDateString(new Date()));
      setDate(localDateString(tomorrow));

      void fetch("/api/auth/session", { cache: "no-store" })
        .then(async (response): Promise<UserProfile | null> => {
          if (response.status === 401) return null;
          if (!response.ok) {
            throw new Error(
              `Le profil n’a pas pu être chargé (${response.status}).`,
            );
          }
          const currentProfile: unknown = await response.json();
          if (!isUserProfile(currentProfile)) {
            throw new Error("Le profil reçu du serveur est invalide.");
          }
          return currentProfile;
        })
        .then((currentProfile) => {
          if (active) setProfile(currentProfile);
        })
        .catch((error: unknown) => {
          if (active) {
            console.error("Could not load current user profile", error);
          }
        });

      async function loadCities() {
        try {
          const cityList = await getPublicCities();
          if (!active) return;

          setCities(cityList);
          setCityError(
            cityList.length === 0
              ? "Aucune ville n’est encore configurée."
              : "",
          );
          if (cityList.length > 0) {
            const preferredDeparture =
              cityList.find(
                (city) => normalizeMapCityName(city.nom) === "lome",
              ) ?? cityList[0];
            const preferredArrival =
              cityList.find(
                (city) =>
                  normalizeMapCityName(city.nom) === "kara" &&
                  city.id_ville !== preferredDeparture.id_ville,
              ) ??
              cityList.find(
                (city) => city.id_ville !== preferredDeparture.id_ville,
              );
            setFrom((current) => current || preferredDeparture.id_ville);
            setTo(
              (current) =>
                current ||
                preferredArrival?.id_ville ||
                "",
            );
          }
        } catch (error) {
          if (active) setCityError(getErrorMessage(error));
        } finally {
          if (active) setLoadingCities(false);
        }
      }

      async function loadTrips() {
        try {
          const tripPage = await fetchPaginatedApiResponse(
            "/api/voyages?page=1&page_size=3",
            isVoyage,
            "Les voyages n’ont pas pu être chargés.",
          );
          if (!active) return;

          setTrips(tripPage.results);
          cacheVoyages(tripPage.results);
          setTripCount(tripPage.count);
          setTripError("");
        } catch (error) {
          if (active) setTripError(getErrorMessage(error));
        } finally {
          if (active) setLoadingTrips(false);
        }
      }

      void loadCities();
      void loadTrips();
    }

    void loadHomeData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function updateHeaderOnScroll() {
      setHeaderScrolled(window.scrollY > 0);
    }

    updateHeaderOnScroll();
    window.addEventListener("scroll", updateHeaderOnScroll, { passive: true });

    return () => window.removeEventListener("scroll", updateHeaderOnScroll);
  }, []);

  useEffect(() => {
    function openSearchDialog() {
      setSearchDialogOpen(true);
    }

    window.addEventListener("kinesis:open-search", openSearchDialog);
    let queryTimer: number | undefined;
    if (new URLSearchParams(window.location.search).get("openSearch") === "1") {
      queryTimer = window.setTimeout(openSearchDialog, 0);
      window.history.replaceState(window.history.state, "", "/");
    }

    return () => {
      if (queryTimer !== undefined) window.clearTimeout(queryTimer);
      window.removeEventListener("kinesis:open-search", openSearchDialog);
    };
  }, []);

  function swapCities() {
    setFrom(to);
    setTo(from);
  }

  function selectMapCity(cityId: string) {
    if (!from || to) {
      setFrom(cityId);
      setTo("");
      return;
    }

    if (cityId === from) {
      setTo("");
      return;
    }

    setTo(cityId);
  }

  async function searchTrips(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchResults(null);
    setSearchResultCount(0);

    if (!from || !to || !date) {
      setSearchMessage("Choisissez une ville de départ, d’arrivée et une date.");
      return;
    }
    if (from === to) {
      setSearchMessage("Les villes de départ et d’arrivée doivent être différentes.");
      return;
    }
    if (date < localDateString(new Date())) {
      setSearchMessage("Choisissez une date à partir d’aujourd’hui.");
      return;
    }

    setSearching(true);
    setSearchMessage("");
    const query = new URLSearchParams({
      ville_depart: from,
      ville_arrivee: to,
      date_depart: date,
      places_min: String(passengers),
    });

    try {
      const matchingTrips = await fetchPaginatedApiResponse(
        `/api/voyages?${query.toString()}&page=1&page_size=100`,
        isVoyage,
        "La recherche a échoué.",
      );
      const suitableTrips = matchingTrips.results.filter(
        (trip) => trip.places_disponibles >= passengers,
      );
      cacheVoyages(suitableTrips);
      if (suitableTrips.length === 1) {
        setSearchDialogOpen(false);
        router.push(
          `/voyages/${encodeURIComponent(suitableTrips[0].id_voyage)}?passagers=${passengers}`,
        );
        return;
      }
      resetSearchResultsPage();
      setSearchResults(suitableTrips);
      setSearchResultCount(matchingTrips.count);
      if (suitableTrips.length === 0) {
        setSearchMessage("");
        toast.warning(
          "Aucun départ ne correspond à ces critères. Essayez une autre date ou un autre trajet.",
          { duration: 10_000, className: "home-search-empty-toast" },
        );
      } else {
        setSearchMessage(
            matchingTrips.count > suitableTrips.length
            ? `${suitableTrips.length} premiers départs affichés sur ${matchingTrips.count} disponibles.`
            : `${matchingTrips.count} départ${matchingTrips.count > 1 ? "s" : ""} disponible${matchingTrips.count > 1 ? "s" : ""}.`,
        );
      }
      setSearchDialogOpen(false);
    } catch (error) {
      setSearchMessage(
        getUserFacingErrorMessage(error, "La recherche a échoué. Réessayez."),
      );
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="site-shell">
      <header
        className={`site-header${headerScrolled ? " site-header--scrolled" : ""}${menuOpen ? " site-header--menu-open" : ""}`}
      >
        <div className="header-inner">
          <a className="brand" href="#accueil" aria-label="Kinesis, accueil">
            <BrandMark width={48} height={48} className="brand__mark" />
            <span>KINESIS</span>
          </a>

          <nav className="main-nav" aria-label="Navigation principale">
            <a href="#accueil">Accueil</a>
            <Link href="/voyages">Trajets</Link>
            <a href="#how">Comment ça marche</a>
            <a href="#cta">Compagnies</a>
          </nav>

          <Link
            className={`account-button${profile ? " account-button--profile" : ""}`}
            href={profile ? profileHref : "/connexion"}
          >
            {profile ? (
              <ProfileAvatar
                className="account-avatar"
                fallbackClassName="account-avatar--fallback"
                src={profile.photo_profil}
                name={[profile.prenoms, profile.nom].filter(Boolean).join(" ")}
                size={32}
              />
            ) : (
              <Icon name="user" className="icon-small" />
            )}
            {profile ? "Profil" : "Connexion"}
          </Link>

          <ThemeToggle />

          <button
            className="menu-button"
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={menuOpen}
          >
            <Icon name={menuOpen ? "x" : "menu"} />
          </button>
        </div>
        {menuOpen ? (
          <nav className="mobile-nav" aria-label="Navigation mobile">
            <a href="#accueil" onClick={() => setMenuOpen(false)}>
              Accueil
            </a>
            <Link href="/voyages" onClick={() => setMenuOpen(false)}>Trajets</Link>
            <a href="#how" onClick={() => setMenuOpen(false)}>
              Comment ça marche
            </a>
            <a href="#cta" onClick={() => setMenuOpen(false)}>
              Compagnies
            </a>
            <Link
              className={profile ? "mobile-profile-link" : undefined}
              href={profile ? profileHref : "/connexion"}
              onClick={() => setMenuOpen(false)}
            >
              {profile ? (
                <ProfileAvatar
                  className="account-avatar"
                  fallbackClassName="account-avatar--fallback"
                  src={profile.photo_profil}
                  name={[profile.prenoms, profile.nom].filter(Boolean).join(" ")}
                  size={32}
                />
              ) : null}
              {profile ? "Profil" : "Connexion"}
            </Link>
          </nav>
        ) : null}
      </header>

      <main className="home-v2">
        <section className="home-intro" id="accueil">
          <div className="home-intro__inner">
            <div className="home-intro__content">
              <div className="home-intro__copy">
                <p className="home-intro__eyebrow">
                  <span aria-hidden="true" />
                  Transport interurbain au Togo
                </p>
                <h1>
                  Tous les bus du Togo. <em>Une seule</em> réservation.
                </h1>
                <p className="home-intro__description">
                  Comparez les compagnies, choisissez votre siège et réservez
                  votre trajet en quelques clics.
                </p>
                <BookingSearchForm
                  id="search-form"
                  cities={cities}
                  from={from}
                  to={to}
                  date={date}
                  minimumDate={minimumDate}
                  passengers={passengers}
                  loadingCities={loadingCities}
                  searching={searching}
                  onFromChange={setFrom}
                  onToChange={setTo}
                  onDateChange={setDate}
                  onPassengersChange={setPassengers}
                  onSwap={swapCities}
                  onSubmit={searchTrips}
                />
                {cityError || tripError ? (
                  <div className="api-notice" role="status">
                    <strong>Informations de voyage indisponibles.</strong>
                    {cityError ? <span>Villes : {cityError}</span> : null}
                    {tripError ? <span>Départs : {tripError}</span> : null}
                  </div>
                ) : null}
                {searchMessage ? (
                  <div
                    className="search-feedback"
                    role="status"
                    aria-live="polite"
                  >
                    <span className="search-feedback__icon">
                      <Icon name={searchResults?.length ? "check" : "ticket"} />
                    </span>
                    <p>{searchMessage}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchMessage("");
                        setSearchResults(null);
                        setSearchResultCount(0);
                      }}
                      aria-label="Fermer le résultat"
                    >
                      <Icon name="x" />
                    </button>
                  </div>
                ) : null}
              </div>
              <aside className="home-intro__benefits" aria-label="Avantages KINESIS">
                <p>Du départ au billet, tout se fait ici.</p>
                <ul>
                  <li><Icon name="check" />Comparez les compagnies</li>
                  <li><Icon name="check" />Choisissez votre siège</li>
                  <li><Icon name="ticket" />Retrouvez votre billet QR</li>
                </ul>
              </aside>
            </div>
            <HomeTogoMap
              cities={cities}
              from={from}
              to={to}
              onSelectCity={selectMapCity}
              onReset={() => {
                setFrom("");
                setTo("");
              }}
            />
          </div>
        </section>

        <section className="home-how" id="how">
          <div className="home-section-heading">
            <h2>Réserver en trois étapes</h2>
            <p>
              Un parcours guidé, de la recherche au billet dans votre téléphone.
            </p>
          </div>
          <div className="home-steps">
            {bookingSteps.map((step, index) => (
              <article className="home-step" key={step.title}>
                <span className="home-step__number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="destinations-section" id="destinations">
          <div className="section-heading">
            <p className="eyebrow eyebrow--section">
              <span className="eyebrow__line" />
              <span className="eyebrow__label">Prochains départs</span>
              <span className="eyebrow__line" />
            </p>
            <h2>
              Où partons-nous <span>aujourd’hui ?</span>
            </h2>
            <p className="section-heading__description">
              Découvrez les prochains voyages disponibles à la réservation.
            </p>
          </div>

          {loadingTrips ? (
            <HomeTripSkeletons />
          ) : tripError ? (
            <p className="empty-state">
              Les départs ne peuvent pas être chargés pour le moment.
            </p>
          ) : trips.length === 0 ? (
            <p className="empty-state">
              Aucun voyage à venir n’est publié pour le moment.
            </p>
          ) : (
            <div className="trip-grid">
              {trips.slice(0, 3).map((trip) => (
                <VoyageCard
                  key={trip.id_voyage}
                  trip={trip}
                  onBook={(selectedTrip) => {
                    router.push(`/voyages/${encodeURIComponent(selectedTrip.id_voyage)}`);
                  }}
                />
              ))}
            </div>
          )}
          {tripCount > 3 ? (
            <div className="trip-more">
              <Link className="trip-more__button" href="/voyages">
                Voir plus de voyages <Icon name="arrow" className="icon-small" />
              </Link>
            </div>
          ) : null}
          {searchResults?.length ? (
            <section className="home-search-results" aria-live="polite">
              <div className="section-heading">
                <h3>Résultats de votre recherche</h3>
              </div>
              <div className="trip-grid trip-grid--results">
                {pageSearchResults.map((trip) => (
                  <VoyageCard
                    key={trip.id_voyage}
                    trip={trip}
                    onBook={(selectedTrip) => {
                      router.push(
                        `/voyages/${encodeURIComponent(selectedTrip.id_voyage)}?passagers=${passengers}`,
                      );
                    }}
                  />
                ))}
              </div>
              {searchResultsPagination}
              {searchResultCount > 1 ? (
                <div className="trip-more">
                  <Link
                    className="trip-more__button"
                    href={`/voyages?${new URLSearchParams({
                      ville_depart: from,
                      ville_arrivee: to,
                      date_depart: date,
                      places_min: String(passengers),
                    })}`}
                  >
                    Afficher tous les résultats <Icon name="arrow" className="icon-small" />
                  </Link>
                </div>
              ) : null}
            </section>
          ) : null}
        </section>

        <section className="home-partner" id="cta">
          <div>
            <p className="home-partner__eyebrow">Vous êtes une compagnie ?</p>
            <h2>Faites voyager plus de monde avec KINESIS.</h2>
            <p>
              Publiez vos trajets, gérez vos gares et votre équipe, et touchez
              plus de voyageurs.
            </p>
          </div>
          <Link className="home-partner__button" href="/inscription-compagnie">
            Devenir partenaire <Icon name="arrow" />
          </Link>
        </section>
      </main>

      <AppDialog
        open={searchDialogOpen}
        title="Rechercher un voyage"
        className="booking-search-dialog"
        onClose={() => setSearchDialogOpen(false)}
      >
        <BookingSearchForm
          id="mobile-search-form"
          cities={cities}
          from={from}
          to={to}
          date={date}
          minimumDate={minimumDate}
          passengers={passengers}
          loadingCities={loadingCities}
          searching={searching}
          onFromChange={setFrom}
          onToChange={setTo}
          onDateChange={setDate}
          onPassengersChange={setPassengers}
          onSwap={swapCities}
          onSubmit={searchTrips}
        />
        {cityError || tripError ? (
          <div className="api-notice" role="status">
            <strong>Informations de voyage indisponibles.</strong>
            {cityError ? <span>Villes : {cityError}</span> : null}
            {tripError ? <span>Départs : {tripError}</span> : null}
          </div>
        ) : null}
        {searchMessage ? (
          <div className="search-feedback" role="status" aria-live="polite">
            <p>{searchMessage}</p>
          </div>
        ) : null}
      </AppDialog>

      <footer className="site-footer">
        <div className="footer-main">
          <div className="site-footer__brand">
            <a className="brand" href="#accueil" aria-label="Kinesis, accueil">
              <BrandMark width={48} height={48} className="brand__mark" />
              <span>KINESIS</span>
            </a>
            <p>Le Togo en mouvement, avec vous.</p>
          </div>
          <nav aria-label="Navigation de pied de page">
            <Link href="/voyages">Trajets</Link>
            <a href="#how">Comment ça marche</a>
            <Link href="/inscription-compagnie">Devenir partenaire</Link>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© KINESIS — Tous droits réservés.</span>
          <span>Plateforme de réservation interurbaine au Togo.</span>
        </div>
      </footer>
    </div>
  );
}
