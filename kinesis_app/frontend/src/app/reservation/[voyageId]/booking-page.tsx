"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { BusFront, Luggage, UsersRound } from "lucide-react";
import { toast } from "sonner";
import KinesisLoader from "@/components/kinesis-loader";
import { getUserFacingErrorMessage } from "@/lib/user-facing-errors";
import { isUserProfile, type UserProfile } from "@/lib/user-profile";
import {
  getCachedVoyage,
  isCachedVoyage,
} from "@/lib/voyage-cache";
import {
  isReservationDraft,
  reservationDraftKey,
  type ReservationDraft,
} from "@/lib/reservation-draft";
import {
  formatSeatNumber,
  getCachedSeatAvailability,
  loadSeatAvailability,
  type SeatAvailability,
} from "@/lib/seat-availability";
import ProfileAvatar from "@/components/profile-avatar";
import VoyagesPageHeader from "@/components/voyages-page-header";
import type { Voyage } from "@/lib/types";

async function responseMessage(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "detail" in body) {
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail)) return body.detail.join(" ");
  }
  if (typeof body === "object" && body !== null) {
    for (const value of Object.values(body)) {
      if (typeof value === "string") return value;
      if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
        return value.join(" ");
      }
    }
  }
  return `La demande a échoué (${response.status}).`;
}

function formatPrice(value: number | string) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `${new Intl.NumberFormat("fr-FR").format(amount)} F CFA`
    : "Prix indisponible";
}

function formatTripDate(date: string, time: string) {
  const formattedDate = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
  return `${formattedDate} · ${time.slice(0, 5)}`;
}

export default function BookingPage({
  voyageId,
  passengerCount,
  initialTrip,
  initialDraft,
  initialProfile,
  initialSeatAvailability,
  onEditPassengers,
}: {
  voyageId: string;
  passengerCount: number;
  initialTrip?: Voyage;
  initialDraft?: ReservationDraft;
  initialProfile?: UserProfile | null;
  initialSeatAvailability?: SeatAvailability | null;
  onEditPassengers?: () => void;
}) {
  const router = useRouter();
  const cachedTrip = getCachedVoyage(voyageId);
  const startingTrip = initialTrip ?? cachedTrip;
  const cachedSeats =
    initialSeatAvailability ?? getCachedSeatAvailability(voyageId);
  const startingSeatAvailability =
    cachedSeats &&
    startingTrip &&
    cachedSeats.voyage_id === startingTrip.id_voyage &&
    cachedSeats.capacity === startingTrip.place_totale
      ? cachedSeats
      : null;
  const [trip, setTrip] = useState<Voyage | null>(() =>
    startingTrip,
  );
  const [seatAvailability, setSeatAvailability] =
    useState<SeatAvailability | null>(startingSeatAvailability);
  const hasManuallyChangedSeats = useRef(false);
  const [selectedSeats, setSelectedSeats] = useState<string[]>(() => {
    if (!startingSeatAvailability) return [];
    const occupied = new Set(startingSeatAvailability.occupied_seats);
    const passengerLimit =
      initialDraft?.passengers.length ?? passengerCount;
    const seats = (initialDraft?.selectedSeats ?? [])
      .filter((seat) => {
        const seatNumber = Number(seat.slice(1));
        return (
          !occupied.has(seat) &&
          Number.isSafeInteger(seatNumber) &&
          seat === formatSeatNumber(seatNumber) &&
          seatNumber <= startingSeatAvailability.capacity
        );
      })
      .slice(0, passengerLimit);
    for (
      let seatNumber = 1;
      seatNumber <= startingSeatAvailability.capacity &&
      seats.length < passengerLimit;
      seatNumber += 1
    ) {
      const seat = formatSeatNumber(seatNumber);
      if (!occupied.has(seat) && !seats.includes(seat)) seats.push(seat);
    }
    return seats;
  });
  const [profile, setProfile] = useState<UserProfile | null>(
    initialProfile ?? null,
  );
  const [draft, setDraft] = useState<ReservationDraft | null>(
    initialDraft ?? null,
  );
  const [loading, setLoading] = useState(
    !(initialTrip && initialDraft && initialProfile !== undefined),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [createdReservation, setCreatedReservation] = useState<string | null>(
    null,
  );
  const [desktopStep, setDesktopStep] = useState<"seats" | "payment">("seats");
  const count = draft?.passengers.length ?? passengerCount;
  const occupiedSeats = useMemo(
    () => new Set(seatAvailability?.occupied_seats ?? []),
    [seatAvailability],
  );
  const availableSeatCount = seatAvailability
    ? Math.max(0, seatAvailability.capacity - seatAvailability.occupied_seats.length)
    : 0;
  const seatRows = useMemo(
    () => {
      const capacity = seatAvailability?.capacity ?? trip?.place_totale ?? 0;
      return Array.from(
        { length: Math.ceil(capacity / 4) },
        (_, rowIndex) => ({
            number: rowIndex + 1,
            seats: Array.from({ length: 4 }, (_, seatIndex) => {
              const number = rowIndex * 4 + seatIndex + 1;
              return number <= capacity ? formatSeatNumber(number) : null;
            }),
        }),
      );
    },
    [seatAvailability?.capacity, trip?.place_totale],
  );
  const total = useMemo(
    () => (trip ? Number(trip.prix) * count : 0),
    [trip, count],
  );

  useEffect(() => {
    let active = true;

    async function loadSummary() {
      try {
        const [tripResponse, profileResponse, seatsResponse] = await Promise.all([
          initialTrip
            ? Promise.resolve(null)
            : fetch(`/api/voyages/${encodeURIComponent(voyageId)}`, {
                cache: "no-store",
              }),
          initialProfile !== undefined
            ? Promise.resolve(null)
            : fetch("/api/auth/session", { cache: "no-store" }),
          loadSeatAvailability(voyageId, true),
        ]);
        let tripData: Voyage;
        if (initialTrip) {
          tripData = initialTrip;
        } else {
          if (!tripResponse?.ok) {
            throw new Error(
              tripResponse
                ? await responseMessage(tripResponse)
                : "Le voyage n’a pas pu être chargé.",
            );
          }
          const responseData: unknown = await tripResponse.json();
          if (!isCachedVoyage(responseData)) {
            throw new Error("Les informations reçues pour ce voyage sont invalides.");
          }
          tripData = responseData;
        }
        const seatsData = seatsResponse;
        if (seatsData.capacity !== tripData.place_totale) {
          throw new Error("Le plan des sièges reçu pour ce voyage est invalide.");
        }

        let currentProfile: UserProfile | null = initialProfile ?? null;
        if (initialProfile === undefined) {
          if (profileResponse?.ok) {
            const profileData: unknown = await profileResponse.json();
            if (!isUserProfile(profileData)) {
              throw new Error("Le profil reçu du serveur est invalide.");
            }
            currentProfile = profileData;
          } else if (profileResponse?.status !== 401) {
            throw new Error(
              profileResponse
                ? await responseMessage(profileResponse)
                : "Le profil n’a pas pu être chargé.",
            );
          }
        }

        let storedDraft: ReservationDraft | null = initialDraft ?? null;
        if (!initialDraft) {
          const storedValue = window.sessionStorage.getItem(
            reservationDraftKey(voyageId),
          );
          if (storedValue) {
            let parsedDraft: unknown;
            try {
              parsedDraft = JSON.parse(storedValue);
            } catch {
              throw new Error("Les informations de réservation sauvegardées sont invalides.");
            }
            if (!isReservationDraft(parsedDraft)) {
              throw new Error("Les informations de réservation sauvegardées sont incomplètes.");
            }
            storedDraft = parsedDraft;
          }
        }

        const occupied = new Set(seatsData.occupied_seats);
        if (!active) return;
        setTrip(tripData);
        setSeatAvailability(seatsData);
        setSelectedSeats((currentSeats) => {
          const passengerLimit =
            storedDraft?.passengers.length ?? passengerCount;
          const preferredSeats =
            currentSeats.length > 0 || hasManuallyChangedSeats.current
              ? currentSeats
              : storedDraft?.selectedSeats ?? [];
          const availableSeats = preferredSeats
            .filter(
              (seat) => {
                const seatNumber = Number(seat.slice(1));
                return (
                  !occupied.has(seat) &&
                  Number.isSafeInteger(seatNumber) &&
                  seat === formatSeatNumber(seatNumber) &&
                  seatNumber <= seatsData.capacity
                );
              },
            )
            .slice(0, passengerLimit);
          for (
            let seatNumber = 1;
            seatNumber <= seatsData.capacity &&
            availableSeats.length < passengerLimit;
            seatNumber += 1
          ) {
            const seat = formatSeatNumber(seatNumber);
            if (!occupied.has(seat) && !availableSeats.includes(seat)) {
              availableSeats.push(seat);
            }
          }
          return availableSeats;
        });
        setProfile(currentProfile);
        setDraft(storedDraft);
      } catch (loadError: unknown) {
        if (active) {
          setLoadError(
            getUserFacingErrorMessage(
              loadError,
              "Le récapitulatif du voyage n’a pas pu être chargé.",
            ),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSummary();
    return () => {
      active = false;
    };
  }, [
    initialDraft,
    initialProfile,
    initialTrip,
    passengerCount,
    voyageId,
  ]);

  function saveSeatSelection(seats: string[]) {
    hasManuallyChangedSeats.current = true;
    setSelectedSeats(seats);
    if (!draft) return;
    const updatedDraft: ReservationDraft = { ...draft, selectedSeats: seats };
    setDraft(updatedDraft);
    try {
      window.sessionStorage.setItem(
        reservationDraftKey(voyageId),
        JSON.stringify(updatedDraft),
      );
    } catch (storageError) {
      console.error("Could not save the selected seats", storageError);
      toast.error("Votre choix de sièges ne pourra pas être conservé.");
    }
  }

  async function refreshSeatAvailability() {
    if (!trip) return;
    const payload = await loadSeatAvailability(voyageId, true);
    if (payload.capacity !== trip.place_totale) {
      throw new Error("Le plan des sièges reçu du serveur est invalide.");
    }
    setSeatAvailability(payload);
    const occupied = new Set(payload.occupied_seats);
    const stillAvailableSeats = selectedSeats.filter(
      (seat) => !occupied.has(seat),
    );
    if (stillAvailableSeats.length !== selectedSeats.length) {
      saveSeatSelection(stillAvailableSeats);
    }
  }

  function toggleSeat(seat: string) {
    if (!seatAvailability || occupiedSeats.has(seat) || submitting) return;
    const selectedIndex = selectedSeats.indexOf(seat);
    if (selectedIndex >= 0) {
      saveSeatSelection(selectedSeats.filter((selected) => selected !== seat));
      setError("");
      return;
    }
    if (selectedSeats.length >= count) {
      setError(`Vous avez déjà choisi ${count} siège${count > 1 ? "s" : ""}.`);
      return;
    }
    saveSeatSelection([...selectedSeats, seat]);
    setError("");
  }

  async function pay() {
    if (!trip || !draft) return;
    if (!profile) {
      saveSeatSelection(selectedSeats);
      const returnPath =
        `/reservation/${encodeURIComponent(voyageId)}?passagers=${draft.passengers.length}`;
      router.push(`/connexion?next=${encodeURIComponent(returnPath)}`);
      return;
    }
    if (profile.role !== "VOYAGEUR") {
      setError("La réservation est réservée aux comptes voyageurs.");
      return;
    }
    if (availableSeatCount < draft.passengers.length) {
      setError(
        `Il ne reste que ${availableSeatCount} place${availableSeatCount > 1 ? "s" : ""} disponible${availableSeatCount > 1 ? "s" : ""}.`,
      );
      return;
    }
    if (selectedSeats.length !== draft.passengers.length) {
      setError("Choisissez un siège pour chaque passager avant de continuer.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const reservationResponse = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voyage_id: trip.id_voyage,
          passagers: draft.passengers.map((name) => name.trim()),
          sieges: selectedSeats,
        }),
      });
      if (!reservationResponse.ok) {
        const reservationError = await responseMessage(reservationResponse);
        let availabilityError = "";
        if (reservationResponse.status === 400) {
          try {
            await refreshSeatAvailability();
          } catch (refreshError) {
            console.error("Could not refresh the seat map after reservation failure", refreshError);
            availabilityError = " Le plan n’a pas pu être actualisé; rechargez la page.";
          }
        }
        throw new Error(`${reservationError}${availabilityError}`);
      }
      const reservationData: unknown = await reservationResponse.json();
      if (
        typeof reservationData !== "object" ||
        reservationData === null ||
        !("id_reservation" in reservationData) ||
        typeof reservationData.id_reservation !== "string"
      ) {
        throw new Error("La réservation a été créée mais sa référence est invalide.");
      }
      const reservationId = reservationData.id_reservation;
      setCreatedReservation(reservationId);

      const paymentResponse = await fetch(
        `/api/paiements/reservations/${encodeURIComponent(reservationId)}/initier`,
        { method: "POST" },
      );
      if (!paymentResponse.ok) {
        throw new Error(
          `Réservation créée. ${await responseMessage(paymentResponse)} Vous pourrez réessayer depuis votre profil.`,
        );
      }
      const paymentData: unknown = await paymentResponse.json();
      if (
        typeof paymentData !== "object" ||
        paymentData === null ||
        !("payment_url" in paymentData) ||
        typeof paymentData.payment_url !== "string"
      ) {
        throw new Error(
          "Réservation créée, mais le lien de paiement n’est pas disponible. Réessayez depuis votre profil.",
        );
      }
      const paymentUrl = new URL(paymentData.payment_url, window.location.origin);
      if (
        paymentUrl.protocol !== "https:" &&
        paymentUrl.origin !== window.location.origin
      ) {
        throw new Error("Le lien de paiement sécurisé reçu est invalide.");
      }
      window.sessionStorage.removeItem(reservationDraftKey(voyageId));
      if (paymentUrl.origin === window.location.origin) {
        router.push(`${paymentUrl.pathname}${paymentUrl.search}${paymentUrl.hash}`);
      } else {
        window.location.assign(paymentUrl.toString());
      }
    } catch (submitError: unknown) {
      console.error("Traveler reservation payment failed", submitError);
      const message = getUserFacingErrorMessage(
        submitError,
        "Le paiement n’a pas pu être préparé.",
      );
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <KinesisLoader message="Préparation du récapitulatif…" />;
  }

  return (
    <main className="booking-page booking-desktop-shell">
      <VoyagesPageHeader currentPage="detail" />
      <header className="booking-header">
        <Link className="traveler-brand" href="/" aria-label="Kinesis, accueil">
          <Image
            src="/kinesis-mark.png"
            width={42}
            height={42}
            alt=""
            priority
          />
          <span>KINESIS</span>
        </Link>
        {profile ? (
          <Link
            className="booking-header__profile"
            href="/espace-voyageur"
            aria-label={`Ouvrir le profil de ${[profile.prenoms, profile.nom].filter(Boolean).join(" ")}`}
          >
            <ProfileAvatar
              className="booking-header__avatar"
              fallbackClassName="booking-header__avatar--fallback"
              src={profile.photo_profil}
              name={[profile.prenoms, profile.nom].filter(Boolean).join(" ")}
              size={38}
            />
            <span>Profil</span>
          </Link>
        ) : null}
      </header>

      <div
        className={`booking-desktop-wizard${desktopStep === "payment" ? " is-payment-step" : ""}`}
      >
        <aside className="booking-desktop-sidebar" aria-label="Récapitulatif">
          <Link
            className="booking-desktop-sidebar__back"
            href={`/voyages/${encodeURIComponent(voyageId)}`}
          >
            ← Modifier les passagers
          </Link>
          {trip ? (
            <>
              <p className="traveler-eyebrow">VOTRE VOYAGE</p>
              <h1 className="booking-desktop-sidebar__route">
                {trip.ville_depart_nom}
                <span aria-hidden="true"> → </span>
                {trip.ville_arrivee_nom}
              </h1>
              <p className="booking-desktop-sidebar__company">
                {trip.compagnie_nom}
              </p>
              <p className="booking-desktop-sidebar__date">
                {formatTripDate(trip.date_depart, trip.heure_depart)}
              </p>
              <div className="booking-desktop-sidebar__fare">
                <span>Prix par passager</span>
                <strong>{formatPrice(trip.prix)}</strong>
              </div>
            </>
          ) : null}
          {draft ? (
            <div className="booking-desktop-sidebar__summary" aria-live="polite">
              <p>
                {draft.passengers.length} passager
                {draft.passengers.length > 1 ? "s" : ""}
              </p>
              <ul>
                {draft.passengers.map((name, index) => (
                  <li key={`${index}-${name}`}>
                    <span>{name}</span>
                    <strong>
                      {selectedSeats[index]
                        ? `Siège ${selectedSeats[index].slice(1)}`
                        : "À choisir"}
                    </strong>
                  </li>
                ))}
              </ul>
              <div className="booking-desktop-sidebar__baggage">
                <span>
                  <Luggage aria-hidden="true" />
                  Bagages
                </span>
                <strong>
                  {draft.hasBaggage === null
                    ? "Non précisé"
                    : draft.hasBaggage
                      ? "Oui"
                      : "Non"}
                </strong>
              </div>
              <div className="booking-desktop-sidebar__total">
                <span>Total du voyage</span>
                <strong>{formatPrice(total)}</strong>
              </div>
            </div>
          ) : null}
          <ol className="booking-desktop-steps" aria-label="Étapes de réservation">
            <li className="is-complete">
              <span>✓</span>
              Informations
              <small>Validé</small>
            </li>
            <li
              className={desktopStep === "seats" ? "is-current" : "is-complete"}
              aria-current={desktopStep === "seats" ? "step" : undefined}
            >
              <span>{desktopStep === "payment" ? "✓" : "2"}</span>
              Sièges
              <small>{desktopStep === "payment" ? "Validé" : "En cours"}</small>
            </li>
            <li className={desktopStep === "payment" ? "is-current" : ""}>
              <span>3</span>
              Paiement
              <small>{desktopStep === "payment" ? "En cours" : "À compléter"}</small>
            </li>
          </ol>
        </aside>

        <div className="booking-desktop-workspace">
          <div className="booking-desktop-stage-header">
            <div>
              <p className="traveler-eyebrow">
                ÉTAPE {desktopStep === "seats" ? "2" : "3"} SUR 3
              </p>
              <strong>
                {desktopStep === "seats"
                  ? "Choix des sièges"
                  : "Vérification et paiement"}
              </strong>
            </div>
            <div className="booking-desktop-stage-progress" aria-hidden="true">
              <span className="is-active" />
              <span className="is-active" />
              <span className={desktopStep === "payment" ? "is-active" : ""} />
            </div>
          </div>
          <div className="booking-desktop-scroll">
      <section className="booking-content booking-summary-content">
        {onEditPassengers ? (
          <button
            type="button"
            className="booking-edit-passengers-mobile"
            onClick={onEditPassengers}
          >
            ← Modifier les passagers
          </button>
        ) : null}
        <p className="traveler-eyebrow">DERNIÈRE ÉTAPE</p>
        <h1>Récapitulatif de votre voyage</h1>
        {loadError ? (
          <div className="traveler-state traveler-state--error" role="alert">
            {loadError}
            <Link href={`/voyages/${encodeURIComponent(voyageId)}`}>
              Retourner au voyage
            </Link>
          </div>
        ) : !trip ? (
          <div className="traveler-state traveler-state--error" role="alert">
            Le voyage n’est pas disponible.
          </div>
        ) : !draft ? (
          <section className="booking-card booking-summary-card">
            <h2>Les informations des passagers sont manquantes.</h2>
            <p>Revenez aux détails du voyage pour compléter votre réservation.</p>
            <Link
              className="booking-submit"
              href={`/voyages/${encodeURIComponent(voyageId)}`}
            >
              Retourner au voyage
            </Link>
          </section>
        ) : (
          <>
            <section className="booking-card booking-summary-card">
              <p className="traveler-eyebrow">{trip.compagnie_nom}</p>
              <h2 className="booking-summary-route">
                {trip.ville_depart_nom}
                <span aria-hidden="true"> → </span>
                {trip.ville_arrivee_nom}
              </h2>
              <p className="booking-summary-date">
                {formatTripDate(trip.date_depart, trip.heure_depart)}
              </p>
              <div className="booking-summary-facts">
                <div>
                  <UsersRound aria-hidden="true" />
                  <span>
                    {draft.passengers.length} passager
                    {draft.passengers.length > 1 ? "s" : ""}
                  </span>
                </div>
                <div>
                  <Luggage aria-hidden="true" />
                  <span>
                    Bagages :{" "}
                    {draft.hasBaggage === null
                      ? "Non précisé"
                      : draft.hasBaggage
                        ? "Oui"
                        : "Non"}
                  </span>
                </div>
              </div>
              <ul className="booking-summary-passengers">
                {draft.passengers.map((name, index) => (
                  <li key={`${index}-${name}`}>
                    <span>Passager {index + 1}</span>
                    <strong>{name}</strong>
                  </li>
                ))}
              </ul>
              {draft.hasBaggage ? (
                <p className="booking-summary-baggage-note">
                  Les frais de bagage seront confirmés et réglés à la gare.
                </p>
              ) : null}
            </section>

            <section
              className="booking-card booking-seat-card booking-desktop-seat-step"
              aria-labelledby="booking-seat-heading"
            >
              <div className="booking-seat-heading">
                <span className="booking-seat-heading__icon">
                  <BusFront aria-hidden="true" />
                </span>
                <div>
                  <p className="traveler-eyebrow">CHOIX DU SIÈGE</p>
                  <h2 id="booking-seat-heading">Choisissez vos places</h2>
                  <p>
                    Deux sièges de chaque côté de l’allée centrale.
                  </p>
                </div>
                <span className="booking-seat-count" aria-live="polite">
                  {selectedSeats.length} / {draft.passengers.length} choisi
                  {draft.passengers.length > 1 ? "s" : ""}
                </span>
              </div>

              {seatAvailability ? (
                <div className="booking-seat-meta">
                  <strong>
                    {availableSeatCount} place{availableSeatCount > 1 ? "s" : ""} disponible
                    {availableSeatCount > 1 ? "s" : ""}
                  </strong>
                  <div
                    className="booking-seat-legend"
                    role="group"
                    aria-label="Légende des sièges"
                  >
                    <span><i className="is-available" />Disponible</span>
                    <span><i className="is-selected" />Votre choix</span>
                    <span><i className="is-occupied" />Occupé</span>
                  </div>
                </div>
              ) : (
                <p className="booking-seat-loading" role="status">
                  Actualisation du plan des sièges…
                </p>
              )}

              <div
                className={`booking-bus-frame${seatAvailability ? "" : " is-loading"}`}
              >
                <div className="booking-bus-front">
                  <span className="booking-bus-front__driver">
                    <BusFront aria-hidden="true" />
                    Conducteur
                  </span>
                  <span className="booking-bus-front__exit">
                    Sortie <span aria-hidden="true">→</span>
                  </span>
                </div>
                <div
                  className="booking-seat-grid"
                  role="group"
                  aria-label="Plan interactif du bus"
                >
                  {seatRows.map((row) => (
                    <div className="booking-seat-row" key={row.number}>
                      <span className="booking-seat-row__number">
                        {String(row.number).padStart(2, "0")}
                      </span>
                      {row.seats.map((seat, index) => (
                        <Fragment
                          key={seat ?? `empty-${row.number}-${index}`}
                        >
                          {index === 2 ? (
                            <span
                              className="booking-seat-row__aisle"
                              aria-hidden="true"
                            />
                          ) : null}
                          {seat ? (
                            <button
                              type="button"
                              className={`booking-seat${selectedSeats.includes(seat) ? " is-selected" : ""}${occupiedSeats.has(seat) ? " is-occupied" : ""}${!seatAvailability ? " is-loading" : ""}`}
                              disabled={!seatAvailability || occupiedSeats.has(seat) || submitting}
                              aria-pressed={selectedSeats.includes(seat)}
                              aria-label={`Siège ${seat.slice(1)}, ${
                                !seatAvailability
                                  ? "disponibilité en cours de vérification"
                                  : occupiedSeats.has(seat)
                                  ? "occupé"
                                  : selectedSeats.includes(seat)
                                    ? "sélectionné"
                                    : "disponible"
                              }`}
                              onClick={() => toggleSeat(seat)}
                            >
                              {occupiedSeats.has(seat)
                                ? "×"
                                : seat.slice(1)}
                            </button>
                          ) : (
                            <span
                              className="booking-seat booking-seat--empty"
                              aria-hidden="true"
                            />
                          )}
                        </Fragment>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              <ul className="booking-seat-passengers">
                {draft.passengers.map((name, index) => (
                  <li key={`${index}-${name}`}>
                    <span>Passager {index + 1} · {name}</span>
                    <strong>
                      {selectedSeats[index]
                        ? `Siège ${selectedSeats[index].slice(1)}`
                        : "À choisir"}
                    </strong>
                  </li>
                ))}
              </ul>
              {seatAvailability &&
              availableSeatCount < draft.passengers.length ? (
                <p className="traveler-form-error" role="alert">
                  Il n’y a pas assez de sièges disponibles pour tous les passagers.
                </p>
              ) : null}
              <p className="booking-seat-help">
                Les sièges sont attribués aux passagers dans l’ordre de la liste.
                Touchez un siège déjà choisi pour le libérer.
              </p>
            </section>

            <section className="booking-card booking-summary-payment booking-desktop-payment-step">
              <div className="booking-total">
                <span>Total à régler</span>
                <strong>{formatPrice(total)}</strong>
              </div>
              {error ? (
                <p className="traveler-form-error" role="alert">
                  {error}
                </p>
              ) : null}
              {profile && profile.role !== "VOYAGEUR" ? (
                <p className="traveler-form-error" role="alert">
                  La réservation est réservée aux comptes voyageurs.
                </p>
              ) : null}
              <button
                className="booking-submit booking-mobile-payment-button"
                type="button"
                onClick={() => void pay()}
                disabled={
                  submitting ||
                  !seatAvailability ||
                  selectedSeats.length !== draft.passengers.length ||
                  availableSeatCount < draft.passengers.length ||
                  (Boolean(profile) && profile?.role !== "VOYAGEUR")
                }
              >
                {submitting ? "Préparation du paiement…" : "Payer"}
              </button>
              <p className="booking-note">
                Vos sièges seront bloqués pendant 10 minutes. Le paiement est
                traité de manière sécurisée par le fournisseur configuré.
              </p>
              {createdReservation ? (
                <Link
                  className="booking-profile-link"
                  href="/espace-voyageur"
                >
                  Retrouver la réservation dans mon profil
                </Link>
              ) : null}
            </section>
          </>
        )}
      </section>
          </div>
          <footer className="booking-desktop-footer">
            <div>
              {desktopStep === "payment" ? (
                <button
                  type="button"
                  className="booking-desktop-secondary"
                  onClick={() => setDesktopStep("seats")}
                  disabled={Boolean(createdReservation)}
                >
                  ← Retour aux sièges
                </button>
              ) : (
                onEditPassengers ? (
                  <button
                    type="button"
                    className="booking-desktop-secondary"
                    onClick={onEditPassengers}
                  >
                    ← Modifier les passagers
                  </button>
                ) : (
                  <Link
                    className="booking-desktop-secondary"
                    href={`/voyages/${encodeURIComponent(voyageId)}`}
                  >
                    ← Modifier les passagers
                  </Link>
                )
              )}
            </div>
            {desktopStep === "seats" ? (
              <button
                className="booking-desktop-primary"
                type="button"
                onClick={() => setDesktopStep("payment")}
                disabled={
                  !draft ||
                  !seatAvailability ||
                  selectedSeats.length !== draft.passengers.length ||
                  availableSeatCount < draft.passengers.length ||
                  Boolean(profile && profile.role !== "VOYAGEUR")
                }
              >
                Continuer vers le paiement →
              </button>
            ) : (
              <button
                className="booking-desktop-primary"
                type="button"
                onClick={() => void pay()}
                disabled={
                  submitting ||
                  !draft ||
                  !seatAvailability ||
                  selectedSeats.length !== draft.passengers.length ||
                  Boolean(profile && profile.role !== "VOYAGEUR")
                }
              >
                {submitting
                  ? "Préparation du paiement…"
                  : createdReservation
                    ? "Réessayer le paiement →"
                    : "Réserver et payer →"}
              </button>
            )}
          </footer>
        </div>
      </div>
    </main>
  );
}
