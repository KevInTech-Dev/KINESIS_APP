import { Suspense } from "react";
import KinesisLoader from "@/components/kinesis-loader";
import PaymentSimulationPage from "./payment-simulation-page";

type PaymentSimulationRouteProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ reference?: string; montant?: string }>;
};

async function PaymentSimulationContent({
  params,
  searchParams,
}: PaymentSimulationRouteProps) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const amount = Number(search.montant);
  const initialPayment =
    search.reference && Number.isFinite(amount) && amount > 0
      ? {
          reference_interne: search.reference,
          fournisseur: "SIMULATION",
          montant: String(amount),
          statut: "EN_ATTENTE",
        }
      : null;
  return <PaymentSimulationPage paymentId={id} initialPayment={initialPayment} />;
}

export default function PaymentSimulationRoute({
  params,
  searchParams,
}: PaymentSimulationRouteProps) {
  return (
    <Suspense fallback={<KinesisLoader message="Préparation du paiement…" />}>
      <PaymentSimulationContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
