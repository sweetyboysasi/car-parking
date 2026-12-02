import type {
  Booking,
  CostBreakdown,
  HourlyPrediction,
  ParkingLocation,
  SearchFilters,
  VehicleType,
} from './types';

export const VEHICLE_MULTIPLIERS: Record<VehicleType, number> = {
  compact: 0.9,
  sedan: 1.0,
  ev: 1.15,
  suv: 1.25,
  motorcycle: 0.6,
};

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  sedan: 'Sedan',
  suv: 'SUV / Crossover',
  ev: 'Electric Vehicle',
  compact: 'Compact Hatchback',
  motorcycle: 'Two-Wheeler',
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Pure server- and client-consistent pricing calculator.
 */
export function calculateBookingCost(
  hourlyRate: number,
  durationHours: number,
  vehicleType: VehicleType,
  taxRate = 0.12,
  serviceFee = 1.5
): CostBreakdown {
  const safeRate = Math.max(0, hourlyRate);
  const safeHours = Math.max(1, Math.min(72, Math.round(durationHours)));
  const multiplier = VEHICLE_MULTIPLIERS[vehicleType] ?? 1.0;

  const baseAmount = round2(safeRate * safeHours);
  const adjustedSubtotal = round2(baseAmount * multiplier);
  const vehicleSurcharge = round2(adjustedSubtotal - baseAmount);
  const safeServiceFee = round2(serviceFee);
  const taxable = Math.max(0, adjustedSubtotal + safeServiceFee);
  const taxAmount = round2(taxable * taxRate);
  const totalAmount = round2(adjustedSubtotal + safeServiceFee + taxAmount);

  return {
    baseAmount,
    vehicleSurcharge,
    serviceFee: safeServiceFee,
    taxAmount,
    totalAmount,
    hourlyRate: safeRate,
    durationHours: safeHours,
    vehicleType,
  };
}

/**
 * Computes live available slot count for a location by combining
 * static demo base occupancy with active Confirmed/Pending bookings.
 */
export function getAvailableSlotCount(
  location: ParkingLocation,
  bookings: Booking[],
  date?: string,
  startTime?: string,
  durationHours = 2
): number {
  let available = 0;
  for (const slot of location.slots) {
    if (slot.baseOccupied) continue;
    if (date && startTime) {
      const conflict = checkSlotConflict(
        bookings,
        location.id,
        slot.id,
        date,
        startTime,
        durationHours
      );
      if (!conflict) available += 1;
    } else {
      const hasAnyActiveBooking = bookings.some(
        (b) =>
          b.locationId === location.id &&
          b.slotId === slot.id &&
          (b.status === 'Confirmed' || b.status === 'Pending')
      );
      if (!hasAnyActiveBooking) available += 1;
    }
  }
  return available;
}

export function parseTimeToMinutes(timeStr: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return -1;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return -1;
  return hours * 60 + minutes;
}

/**
 * Checks whether a target slot already has an overlapping Confirmed or Pending booking.
 */
export function checkSlotConflict(
  existingBookings: Booking[],
  locationId: string,
  slotId: string,
  date: string,
  startTime: string,
  durationHours: number
): boolean {
  const reqStart = parseTimeToMinutes(startTime);
  if (reqStart < 0) return false;
  const reqEnd = reqStart + Math.max(1, durationHours) * 60;

  return existingBookings.some((b) => {
    if (b.locationId !== locationId || b.slotId !== slotId) return false;
    if (b.status !== 'Confirmed' && b.status !== 'Pending') return false;
    if (b.date !== date) return false;

    const bStart = parseTimeToMinutes(b.startTime);
    if (bStart < 0) return false;
    const bEnd = bStart + Math.max(1, b.durationHours) * 60;

    return reqStart < bEnd && reqEnd > bStart;
  });
}

/**
 * Filters and sorts parking locations for Module 3 Smart Parking Search.
 */
export function filterAndSortLocations(
  locations: ParkingLocation[],
  filters: SearchFilters
): ParkingLocation[] {
  const q = filters.query.trim().toLowerCase();
  const cityFilter = filters.city.trim().toLowerCase();

  const filtered = locations.filter((loc) => {
    if (q) {
      const haystack = `${loc.name} ${loc.city} ${loc.area} ${loc.landmark} ${loc.address} ${loc.facilities.join(' ')}`.toLowerCase();
      const tokens = q.split(/\s+/).filter(Boolean);
      const allMatch = tokens.every((t) => haystack.includes(t));
      if (!allMatch) return false;
    }

    if (cityFilter && cityFilter !== 'all' && loc.city.toLowerCase() !== cityFilter) {
      return false;
    }

    if (loc.hourlyRate > filters.maxPrice) {
      return false;
    }

    if (loc.distanceKm > filters.maxDistanceKm) {
      return false;
    }

    const avail = loc.availableSlots ?? loc.slots.filter((s) => !s.baseOccupied).length;
    if (avail < filters.minAvailableSlots) {
      return false;
    }

    if (filters.facilities.length > 0) {
      const locFacilitiesLower = loc.facilities.map((f) => f.toLowerCase());
      const hasAll = filters.facilities.every((req) =>
        locFacilitiesLower.some((f) => f.includes(req.toLowerCase()))
      );
      if (!hasAll) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const aAvail = a.availableSlots ?? a.slots.filter((s) => !s.baseOccupied).length;
    const bAvail = b.availableSlots ?? b.slots.filter((s) => !s.baseOccupied).length;

    switch (filters.sortBy) {
      case 'price_asc':
        return a.hourlyRate - b.hourlyRate;
      case 'price_desc':
        return b.hourlyRate - a.hourlyRate;
      case 'distance_asc':
        return a.distanceKm - b.distanceKm;
      case 'availability_desc':
        return bAvail - aAvail;
      case 'recommended':
      default: {
        const scoreA = a.rating * 10 - a.distanceKm * 1.4 - a.hourlyRate * 0.4 + Math.min(aAvail, 10) * 0.4;
        const scoreB = b.rating * 10 - b.distanceKm * 1.4 - b.hourlyRate * 0.4 + Math.min(bAvail, 10) * 0.4;
        return scoreB - scoreA;
      }
    }
  });

  return sorted;
}

export function generateUniqueBookingId(existingIds: Set<string>): string {
  for (let i = 0; i < 50; i++) {
    const num = Math.floor(100000 + Math.random() * 900000);
    const candidate = `SP-${num}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }
  return `SP-${Date.now().toString().slice(-6)}`;
}

export function generateTransactionRef(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TXN-${stamp}-${rand}`;
}

/**
 * Deterministic fallback parser for natural language queries when Gemini API is unavailable.
 */
export function parseNaturalQueryFallback(
  rawQuery: string,
  locations: ParkingLocation[]
): {
  extractedFilters: Partial<SearchFilters>;
  durationHours: number;
  matchedIds: string[];
  summary: string;
} {
  const lower = rawQuery.toLowerCase();

  let durationHours = 2;
  const wordNumMap: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    eight: 8,
    ten: 10,
    twelve: 12,
  };
  const digitHours = /(\d+)\s*(hours?|hrs?|h)\b/i.exec(lower);
  if (digitHours) {
    durationHours = Math.max(1, Math.min(24, Number(digitHours[1])));
  } else {
    for (const [word, val] of Object.entries(wordNumMap)) {
      if (new RegExp(`\\b${word}\\s+hours?\\b`, 'i').test(lower)) {
        durationHours = val;
        break;
      }
    }
  }

  let maxPrice = 25;
  const underPrice = /(?:under|below|max|less than)\s*\$?\s*(\d+)/i.exec(lower);
  if (underPrice) {
    maxPrice = Number(underPrice[1]);
  } else if (/(affordable|cheap|budget|low cost|inexpensive)/i.test(lower)) {
    maxPrice = 6;
  }

  const facilities: string[] = [];
  if (/(ev|electric|charg)/i.test(lower)) facilities.push('EV Charging');
  if (/(covered|indoor|roof|underground)/i.test(lower)) facilities.push('Covered');
  if (/(valet)/i.test(lower)) facilities.push('Valet');
  if (/(cctv|secure|security|24\/7)/i.test(lower)) facilities.push('24/7 CCTV');

  const stopWords = new Set([
    'find', 'parking', 'spot', 'spots', 'near', 'the', 'for', 'hours', 'hour',
    'affordable', 'cheap', 'budget', 'best', 'with', 'and', 'under', 'close',
    'to', 'in', 'at', 'a', 'an', 'around', 'please', 'need', 'want', 'park',
    'one', 'two', 'three', 'four', 'five', 'six', 'eight', 'ten', 'twelve',
  ]);

  const keywords = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopWords.has(w) && !/^\d+$/.test(w));

  const scored = locations.map((loc) => {
    const text = `${loc.name} ${loc.city} ${loc.area} ${loc.landmark} ${loc.address} ${loc.facilities.join(' ')}`.toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (text.includes(kw)) score += 3;
    }
    if (loc.hourlyRate <= maxPrice) score += 2;
    for (const f of facilities) {
      if (loc.facilities.some((lf) => lf.toLowerCase().includes(f.toLowerCase()))) score += 2;
    }
    score += Math.max(0, 5 - loc.distanceKm);
    return { loc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const matched = scored
    .filter((item) => item.loc.hourlyRate <= maxPrice || keywords.length === 0 || item.score >= 3)
    .slice(0, 3)
    .map((item) => item.loc.id);

  const sortBy: SearchFilters['sortBy'] = /(affordable|cheap|budget|lowest)/i.test(lower)
    ? 'price_asc'
    : /(near|closest|nearest|walking)/i.test(lower)
      ? 'distance_asc'
      : 'recommended';

  const cleanKeywordQuery = keywords.slice(0, 3).join(' ');

  return {
    extractedFilters: {
      query: cleanKeywordQuery,
      maxPrice,
      facilities,
      sortBy,
    },
    durationHours,
    matchedIds: matched.length > 0 ? matched : locations.slice(0, 3).map((l) => l.id),
    summary: `Offline Smart Filter matched ${matched.length || locations.length} locations (${durationHours}h estimate, max $${maxPrice}/hr${facilities.length ? `, facilities: ${facilities.join(', ')}` : ''}).`,
  };
}

/**
 * Generates simulated hourly occupancy predictions based on location characteristics.
 * Explicitly labeled as simulated historical modeling rather than live sensor telemetry.
 */
export function getSimulatedHourlyBusyProfile(location: ParkingLocation): HourlyPrediction[] {
  const hours = [
    { label: '06:00', base: 22 },
    { label: '08:00', base: 58 },
    { label: '10:00', base: 76 },
    { label: '12:00', base: 84 },
    { label: '14:00', base: 79 },
    { label: '16:00', base: 86 },
    { label: '18:00', base: 91 },
    { label: '20:00', base: 64 },
    { label: '22:00', base: 34 },
  ];

  const isAirport = location.landmark.toLowerCase().includes('airport') || location.name.toLowerCase().includes('airport');
  const isTech = location.area.toLowerCase().includes('tech') || location.name.toLowerCase().includes('tech');
  const seedShift = (location.name.length * 7) % 11;

  return hours.map((h, idx) => {
    let pct = h.base + seedShift - 5;
    if (isAirport && idx <= 2) pct += 14;
    if (isTech && idx >= 1 && idx <= 4) pct += 10;
    if (isTech && idx >= 6) pct -= 22;
    pct = Math.max(12, Math.min(96, pct));
    const level: HourlyPrediction['level'] =
      pct >= 78 ? 'Peak' : pct >= 48 ? 'Moderate' : 'Low';
    return {
      hourLabel: h.label,
      occupancyPct: pct,
      level,
    };
  });
}
