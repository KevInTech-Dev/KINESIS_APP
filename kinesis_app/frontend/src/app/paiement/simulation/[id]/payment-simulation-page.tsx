"use client";

import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, CreditCard } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import KinesisLoader from "@/components/kinesis-loader";
import { getUserFacingErrorMessage } from "@/lib/user-facing-errors";

type Payment = {
  id_paiement: string;
  reference_interne: string;
  fournisseur: string;
  montant: string | number;
  statut: string;
};

type Outcome = "confirmer";
type MobileMoneyProvider = "MOOV" | "YAS";

function isPayment(value: unknown): value is Payment {
  return (
    typeof value === "object" &&
    value !== null &&
    "id_paiement" in value &&
    typeof value.id_paiement === "string" &&
    "reference_interne" in value &&
    typeof value.reference_interne === "string" &&
    "fournisseur" in value &&
    typeof value.fournisseur === "string" &&
    "montant" in value &&
    (typeof value.montant === "string" || typeof value.montant === "number") &&
    "statut" in value &&
    typeof value.statut === "string"
  );
}

function formatAmount(amount: string | number) {
  const numericAmount = Number(amount);
  return Number.isFinite(numericAmount)
    ? `${new Intl.NumberFormat("fr-FR").format(numericAmount)} F CFA`
    : "Montant indisponible";
}

async function responseMessage(response: Response) {
  const payload: unknown = await response.json().catch(() => null);
  if (
    typeof payload === "object" &&
    payload !== null &&
    "detail" in payload &&
    typeof payload.detail === "string"
  ) {
    return payload.detail;
  }
  return `La demande a échoué (${response.status}).`;
}

export default function PaymentSimulationPage({
  paymentId,
  initialPayment,
}: {
  paymentId: string;
  initialPayment: Omit<Payment, "id_paiement"> | null;
}) {
  const [payment, setPayment] = useState<Payment | null>(
    initialPayment ? { ...initialPayment, id_paiement: paymentId } : null,
  );
  const [loading, setLoading] = useState(initialPayment === null);
  const [submitting, setSubmitting] = useState<Outcome | null>(null);
  const [error, setError] = useState("");
  const [provider, setProvider] = useState<MobileMoneyProvider>("MOOV");
  const [phone, setPhone] = useState("96 00 00 00");

  useEffect(() => {
    if (initialPayment) return;
    let active = true;
    async function loadPayment() {
      try {
        const response = await fetch(
          `/api/paiements/${encodeURIComponent(paymentId)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error(await responseMessage(response));
        const payload: unknown = await response.json();
        if (!isPayment(payload)) {
          throw new Error("Les informations de paiement reçues sont invalides.");
        }
        if (active) setPayment(payload);
      } catch (loadError: unknown) {
        if (active) {
          setError(
            getUserFacingErrorMessage(
              loadError,
              "Le paiement simulé n’a pas pu être chargé.",
            ),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPayment();
    return () => {
      active = false;
    };
  }, [initialPayment, paymentId]);

  function chooseProvider(nextProvider: MobileMoneyProvider) {
    setProvider(nextProvider);
    setPhone(nextProvider === "MOOV" ? "96 00 00 00" : "90 00 00 00");
    setError("");
  }

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting("confirmer");
    setError("");
    try {
      const response = await fetch(
        `/api/paiements/${encodeURIComponent(paymentId)}/simulation`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resultat: "confirmer",
            operateur: provider,
            numero_test: phone,
          }),
        },
      );
      if (!response.ok) throw new Error(await responseMessage(response));
      const payload: unknown = await response.json();
      if (!isPayment(payload)) {
        throw new Error("La réponse du paiement simulé est invalide.");
      }
      setPayment(payload);
    } catch (submitError: unknown) {
      setError(
        getUserFacingErrorMessage(
          submitError,
          "Le résultat simulé n’a pas pu être enregistré.",
        ),
      );
    } finally {
      setSubmitting(null);
    }
  }

  if (loading) {
    return <KinesisLoader message="Chargement de la simulation…" />;
  }

  const simulationUnavailable =
    payment !== null && payment.fournisseur !== "SIMULATION";
  const isPending = payment?.statut === "EN_ATTENTE";
  const isConfirmed = payment?.statut === "CONFIRME";

  return (
    <main className="payment-simulation-page">
      <section
        className={`payment-simulation-card${isConfirmed ? " payment-simulation-card--confirmed" : ""}`}
        aria-labelledby="payment-simulation-title"
      >
        <header className="payment-simulation-header">
          <div className="payment-simulation-brand-row">
            <Link
              className="payment-simulation-brand"
              href="/"
              aria-label="Kinesis, accueil"
            >
              KINESIS
            </Link>
            <span className="payment-simulation-badge">
              PAIEMENT DE TEST · AUCUN DÉBIT
            </span>
          </div>
          <div className="payment-simulation-heading">
            <div className="payment-simulation-icon" aria-hidden="true">
              {isConfirmed ? <CheckCircle2 /> : <CreditCard />}
            </div>
            <div>
              <p className="traveler-eyebrow">PAIEMENT MOBILE MONEY</p>
              <h1 id="payment-simulation-title">
                {simulationUnavailable
                  ? "Simulation indisponible"
                  : isConfirmed
                    ? "Paiement confirmé"
                    : payment && !isPending
                      ? "Paiement non confirmé"
                      : "Finalisez votre paiement"}
              </h1>
              <p className="payment-simulation-description">
                {isConfirmed
                  ? "Votre paiement a été validé. Vos billets sont disponibles dans votre espace voyageur."
                  : "Choisissez votre opérateur et validez avec le numéro de test."}
              </p>
            </div>
          </div>
        </header>

        <div className="payment-simulation-content">
          {payment ? (
            <dl className="payment-simulation-summary">
              <div>
                <dt>Référence</dt>
                <dd>{payment.reference_interne}</dd>
              </div>
              <div>
                <dt>Montant</dt>
                <dd>{formatAmount(payment.montant)}</dd>
              </div>
              <div>
                <dt>État</dt>
                <dd>
                  {payment.statut === "CONFIRME"
                    ? "Confirmé"
                    : payment.statut === "REJETE"
                      ? "Refusé"
                      : payment.statut === "ECHEC"
                        ? "Annulé"
                        : "En attente"}
                </dd>
              </div>
            </dl>
          ) : null}

          <div className="payment-simulation-controls">
            {error ? (
              <p className="payment-simulation-error" role="alert">
                {error}
              </p>
            ) : null}
            {simulationUnavailable ? (
              <p className="payment-simulation-error" role="alert">
                Ce paiement n’a pas été créé avec le fournisseur de simulation.
              </p>
            ) : null}

            {isPending && !simulationUnavailable ? (
              <form
                className="payment-simulation-form"
                onSubmit={(event) => void pay(event)}
              >
                <fieldset
                  className="payment-provider-choice"
                  disabled={submitting !== null}
                >
                  <legend>Choisissez votre opérateur</legend>
                  <div className="payment-provider-choice__options">
                    <button
                      type="button"
                      className={`payment-provider-option${provider === "MOOV" ? " is-selected" : ""}`}
                      aria-pressed={provider === "MOOV"}
                      onClick={() => chooseProvider("MOOV")}
                    >
                      <Image
                        src="/moov-money.png"
                        alt=""
                        width={72}
                        height={54}
                        className="payment-provider-option__logo"
                      />
                      <span>Moov Money</span>
                      <small>96 00 00 00</small>
                    </button>
                    <button
                      type="button"
                      className={`payment-provider-option${provider === "YAS" ? " is-selected" : ""}`}
                      aria-pressed={provider === "YAS"}
                      onClick={() => chooseProvider("YAS")}
                    >
                      <Image
                        src="/yas.svg"
                        alt=""
                        width={72}
                        height={54}
                        className="payment-provider-option__logo"
                      />
                      <span>Yas</span>
                      <small>90 00 00 00</small>
                    </button>
                  </div>
                </fieldset>
                <label className="payment-simulation-phone">
                  Numéro de test
                  <span className="payment-simulation-phone__input">
                    <span>+228</span>
                    <input
                      type="tel"
                      value={phone}
                      readOnly
                      aria-label={`Numéro de test ${provider === "MOOV" ? "Moov Money" : "Yas"}`}
                    />
                  </span>
                </label>
                <p className="payment-simulation-test-note">
                  Démonstration : aucun paiement réel ne sera effectué.
                </p>
                <button
                  type="submit"
                  className="payment-simulation-confirm"
                  disabled={submitting !== null}
                >
                  {submitting === "confirmer" ? "Traitement…" : "Payer"}
                </button>
              </form>
            ) : null}

            {isConfirmed ? (
              <p className="payment-simulation-result" role="status">
                Vos billets sont prêts dans votre espace voyageur.
              </p>
            ) : payment && !isPending && !simulationUnavailable ? (
              <p className="payment-simulation-result" role="status">
                Aucun billet n’a été généré.
              </p>
            ) : null}

            {!isPending || simulationUnavailable ? (
              <Link
                className="payment-simulation-profile-link"
                href="/espace-voyageur"
              >
                Retourner à mon espace voyageur
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    </main>
  );
}
