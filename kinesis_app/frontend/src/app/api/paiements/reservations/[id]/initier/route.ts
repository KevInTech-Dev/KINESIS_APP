import { NextResponse } from "next/server";
import {
  clearAuthCookies,
  setAuthCookies,
} from "@/lib/auth-cookies";
import { readAuthSession } from "@/lib/auth-session";
import { postBackendResource } from "@/lib/auth-proxy";
import { isUserProfile } from "@/lib/user-profile";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await readAuthSession();
  if ("status" in auth) {
    const response = NextResponse.json(auth.data, { status: auth.status });
    if (auth.status === 401) clearAuthCookies(response);
    return response;
  }
  if (!isUserProfile(auth.session.profile) || auth.session.profile.role !== "VOYAGEUR") {
    return NextResponse.json(
      { detail: "Le paiement est réservé aux comptes voyageurs." },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  const result = await postBackendResource(
    `paiements/reservations/${encodeURIComponent(id)}/initier/`,
    {},
    auth.session.access,
  );
  let responseData = result.data;
  if (
    result.status === 201 &&
    typeof responseData === "object" &&
    responseData !== null &&
    "fournisseur" in responseData &&
    responseData.fournisseur === "SIMULATION" &&
    "id_paiement" in responseData &&
    typeof responseData.id_paiement === "string"
  ) {
    const checkoutParams = new URLSearchParams();
    if (
      "reference_interne" in responseData &&
      typeof responseData.reference_interne === "string"
    ) {
      checkoutParams.set("reference", responseData.reference_interne);
    }
    if (
      "montant" in responseData &&
      (typeof responseData.montant === "string" ||
        typeof responseData.montant === "number")
    ) {
      checkoutParams.set("montant", String(responseData.montant));
    }
    responseData = {
      ...responseData,
      payment_url:
        `/paiement/simulation/${encodeURIComponent(responseData.id_paiement)}` +
        `?${checkoutParams.toString()}`,
    };
  }
  const response = NextResponse.json(responseData, { status: result.status });
  if (auth.session.rotated) {
    setAuthCookies(response, auth.session.access, auth.session.refresh);
  }
  return response;
}
