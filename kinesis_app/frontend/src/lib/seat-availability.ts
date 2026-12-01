export type SeatAvailability = {
  voyage_id: string;
  capacity: number;
  occupied_seats: string[];
};

const seatAvailabilityCache = new Map<string, SeatAvailability>();
const seatAvailabilityRequests = new Map<
  string,
  Promise<SeatAvailability>
>();

export function getCachedSeatAvailability(voyageId: string) {
  return seatAvailabilityCache.get(voyageId) ?? null;
}

export function isSeatAvailability(value: unknown): value is SeatAvailability {
  if (
    typeof value !== "object" ||
    value === null ||
    !("voyage_id" in value) ||
    typeof value.voyage_id !== "string" ||
    !("capacity" in value) ||
    typeof value.capacity !== "number" ||
    !Number.isSafeInteger(value.capacity) ||
    value.capacity < 1 ||
    !("occupied_seats" in value) ||
    !Array.isArray(value.occupied_seats) ||
    !value.occupied_seats.every((seat) => typeof seat === "string")
  ) {
    return false;
  }
  const capacity = value.capacity;
  const occupiedSeats = value.occupied_seats as string[];
  return (
    new Set(occupiedSeats).size === occupiedSeats.length &&
    occupiedSeats.every((seat) => {
      const index = Number(seat.slice(1));
      return (
        seat.startsWith("S") &&
        Number.isSafeInteger(index) &&
        index > 0 &&
        index <= capacity &&
        seat === formatSeatNumber(index)
      );
    })
  );
}

export function formatSeatNumber(index: number) {
  return `S${String(index).padStart(3, "0")}`;
}

export async function loadSeatAvailability(
  voyageId: string,
  refresh = false,
) {
  if (!refresh) {
    const cached = getCachedSeatAvailability(voyageId);
    if (cached) return cached;
  }

  const pendingRequest = seatAvailabilityRequests.get(voyageId);
  if (pendingRequest) return pendingRequest;

  const request = (async () => {
    const response = await fetch(
      `/api/voyages/${encodeURIComponent(voyageId)}/sieges`,
      { cache: "no-store" },
    );
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const detail =
        typeof body === "object" &&
        body !== null &&
        "detail" in body &&
        typeof body.detail === "string"
          ? body.detail
          : `Le plan des sièges n’a pas pu être chargé (${response.status}).`;
      throw new Error(detail);
    }

    const payload: unknown = await response.json();
    if (
      !isSeatAvailability(payload) ||
      payload.voyage_id !== voyageId
    ) {
      throw new Error("Le plan des sièges reçu pour ce voyage est invalide.");
    }

    seatAvailabilityCache.set(voyageId, payload);
    return payload;
  })();

  seatAvailabilityRequests.set(voyageId, request);
  try {
    return await request;
  } finally {
    if (seatAvailabilityRequests.get(voyageId) === request) {
      seatAvailabilityRequests.delete(voyageId);
    }
  }
}
