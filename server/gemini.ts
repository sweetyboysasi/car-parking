import { GoogleGenAI, Type } from '@google/genai';
import {
  calculateBookingCost,
  getSimulatedHourlyBusyProfile,
  parseNaturalQueryFallback,
} from '../src/shared/parkingLogic.ts';
import type {
  AIRecommendationResponse,
  NaturalSearchResult,
  ParkingLocation,
  VehicleType,
} from '../src/shared/types.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

function formatGeminiErrorSummary(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.toLowerCase().includes('high demand')) {
    return 'Gemini model temporarily busy (503)';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return 'Gemini API quota reached (429)';
  }
  if (raw.includes('401') || raw.includes('403') || raw.includes('API_KEY_INVALID')) {
    return 'Gemini API key invalid or unauthorized';
  }
  return 'Gemini API temporarily unreachable';
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function summarizeLocationsForPrompt(locations: ParkingLocation[]): string {
  return locations
    .map(
      (l) =>
        `- ID: ${l.id} | Name: ${l.name} | City: ${l.city} | Area: ${l.area} | Landmark: ${l.landmark} | Rate: $${l.hourlyRate}/hr | Distance: ${l.distanceKm}km | Available Slots (simulated): ${l.availableSlots ?? l.slots.filter((s) => !s.baseOccupied).length}/${l.slots.length} | Facilities: ${l.facilities.join(', ')} | Hours: ${l.openingHours}`
    )
    .join('\n');
}

export async function runNaturalLanguageSearch(
  query: string,
  locations: ParkingLocation[]
): Promise<NaturalSearchResult> {
  const ai = getGeminiClient();
  const fallback = parseNaturalQueryFallback(query, locations);

  if (!ai) {
    return {
      source: 'fallback',
      summary: fallback.summary,
      extractedFilters: fallback.extractedFilters,
      recommendedLocationIds: fallback.matchedIds,
      fallbackReason: 'Gemini API key is not configured on the server; using deterministic Smart Filter fallback.',
    };
  }

  try {
    const prompt = `You are SmartPark's Natural Language Search parser.
Available SmartPark locations:
${summarizeLocationsForPrompt(locations)}

User search query: "${query}"

Extract structured parking filters and select up to 3 matching location IDs from the available list above. Only pick IDs that actually exist in the list.`;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Concise 1-sentence explanation of the matched parking options.',
            },
            searchKeyword: {
              type: Type.STRING,
              description: 'Short area, city, or landmark keyword extracted from the query, or empty string.',
            },
            maxPrice: {
              type: Type.NUMBER,
              description: 'Maximum hourly rate in USD (default 25 if unspecified, 6 if user asks for affordable/budget).',
            },
            requiredFacilities: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Facilities requested such as EV Charging, Covered, Valet, 24/7 CCTV, Accessible.',
            },
            sortBy: {
              type: Type.STRING,
              description: 'One of: recommended, price_asc, distance_asc, availability_desc.',
            },
            matchedLocationIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 3 matching location IDs from the inventory.',
            },
          },
          required: ['summary', 'matchedLocationIds'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      summary?: string;
      searchKeyword?: string;
      maxPrice?: number;
      requiredFacilities?: string[];
      sortBy?: string;
      matchedLocationIds?: string[];
    };

    const validIds = new Set(locations.map((l) => l.id));
    const matchedIds = (parsed.matchedLocationIds ?? []).filter((id) => validIds.has(id));
    const allowedSorts = new Set([
      'recommended',
      'price_asc',
      'price_desc',
      'distance_asc',
      'availability_desc',
    ]);

    return {
      source: 'gemini',
      summary: parsed.summary || fallback.summary,
      extractedFilters: {
        query: typeof parsed.searchKeyword === 'string' ? parsed.searchKeyword : '',
        maxPrice:
          typeof parsed.maxPrice === 'number' && parsed.maxPrice > 0
            ? Math.min(50, parsed.maxPrice)
            : 25,
        facilities: Array.isArray(parsed.requiredFacilities)
          ? parsed.requiredFacilities
          : [],
        sortBy: allowedSorts.has(parsed.sortBy ?? '')
          ? (parsed.sortBy as NaturalSearchResult['extractedFilters']['sortBy'])
          : 'recommended',
      },
      recommendedLocationIds: matchedIds.length > 0 ? matchedIds : fallback.matchedIds,
    };
  } catch (err) {
    const message = formatGeminiErrorSummary(err);
    return {
      source: 'fallback',
      summary: fallback.summary,
      extractedFilters: fallback.extractedFilters,
      recommendedLocationIds: fallback.matchedIds,
      fallbackReason: `${message}; using deterministic Smart Filter fallback.`,
    };
  }
}

export async function getSmartRecommendations(
  params: {
    destination: string;
    maxBudgetHourly: number;
    durationHours: number;
    vehicleType: VehicleType;
    preferEV: boolean;
    preferCovered: boolean;
  },
  locations: ParkingLocation[]
): Promise<AIRecommendationResponse> {
  const rankedFallback = [...locations]
    .map((loc) => {
      const avail = loc.availableSlots ?? loc.slots.filter((s) => !s.baseOccupied).length;
      const cost = calculateBookingCost(loc.hourlyRate, params.durationHours, params.vehicleType);
      let score = loc.rating * 10 - loc.distanceKm * 1.2 + avail * 0.4;
      if (loc.hourlyRate <= params.maxBudgetHourly) score += 12;
      if (params.preferEV && loc.facilities.includes('EV Charging')) score += 10;
      if (params.preferCovered && loc.facilities.includes('Covered')) score += 8;
      if (params.destination) {
        const destLower = params.destination.toLowerCase();
        const hay = `${loc.name} ${loc.city} ${loc.area} ${loc.landmark}`.toLowerCase();
        if (hay.includes(destLower)) score += 20;
      }
      return { loc, score, cost };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const fallbackResponse: AIRecommendationResponse = {
    source: 'fallback',
    summary: `Ranked top ${rankedFallback.length} facilities for a ${params.durationHours}h ${params.vehicleType.toUpperCase()} stay within $${params.maxBudgetHourly}/hr.`,
    recommendations: rankedFallback.map((item, idx) => ({
      locationId: item.loc.id,
      locationName: item.loc.name,
      reason: `${item.loc.area} (${item.loc.distanceKm} km away) · $${item.loc.hourlyRate}/hr · ${item.loc.facilities.slice(0, 3).join(', ')}`,
      estimatedTotal: item.cost.totalAmount,
      matchScoreLabel: idx === 0 ? 'Best Match' : idx === 1 ? 'Strong Value' : 'Backup Option',
    })),
  };

  const ai = getGeminiClient();
  if (!ai) {
    return {
      ...fallbackResponse,
      fallbackReason: 'Gemini API key is not configured on the server; showing algorithmic ranking.',
    };
  }

  try {
    const prompt = `You are SmartPark's recommendation engine.
Inventory:
${summarizeLocationsForPrompt(locations)}

User preferences:
- Destination / Area: ${params.destination || 'Any central area'}
- Max hourly budget: $${params.maxBudgetHourly}/hr
- Duration: ${params.durationHours} hours
- Vehicle type: ${params.vehicleType}
- Needs EV charging: ${params.preferEV ? 'Yes' : 'No'}
- Prefers covered garage: ${params.preferCovered ? 'Yes' : 'No'}

Recommend the best 3 locations from the inventory above with clear, practical reasons.`;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  locationId: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  matchScoreLabel: { type: Type.STRING },
                },
                required: ['locationId', 'reason', 'matchScoreLabel'],
              },
            },
          },
          required: ['summary', 'items'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      summary?: string;
      items?: { locationId: string; reason: string; matchScoreLabel: string }[];
    };

    const byId = new Map(locations.map((l) => [l.id, l]));
    const recs = (parsed.items ?? [])
      .filter((item) => byId.has(item.locationId))
      .slice(0, 3)
      .map((item) => {
        const loc = byId.get(item.locationId)!;
        const cost = calculateBookingCost(loc.hourlyRate, params.durationHours, params.vehicleType);
        return {
          locationId: loc.id,
          locationName: loc.name,
          reason: item.reason,
          estimatedTotal: cost.totalAmount,
          matchScoreLabel: item.matchScoreLabel || 'AI Pick',
        };
      });

    if (recs.length === 0) {
      return fallbackResponse;
    }

    return {
      source: 'gemini',
      summary: parsed.summary || fallbackResponse.summary,
      recommendations: recs,
    };
  } catch (err) {
    const message = formatGeminiErrorSummary(err);
    return {
      ...fallbackResponse,
      fallbackReason: `${message}; showing algorithmic ranking.`,
    };
  }
}

export async function askParkingAssistant(
  message: string,
  history: { role: 'user' | 'assistant'; text: string }[],
  locations: ParkingLocation[]
): Promise<{ source: 'gemini' | 'fallback'; reply: string; fallbackReason?: string }> {
  const ai = getGeminiClient();

  const buildFallbackReply = (): string => {
    const lower = message.toLowerCase();
    const matched = locations.filter(
      (l) =>
        lower.includes(l.city.toLowerCase()) ||
        lower.includes(l.area.toLowerCase()) ||
        lower.includes(l.landmark.toLowerCase().split(' ')[0]) ||
        (lower.includes('rail') && l.id === 'loc-rail-terminal') ||
        (lower.includes('airport') && l.id === 'loc-airport-deck') ||
        (lower.includes('ev') && l.facilities.includes('EV Charging')) ||
        (lower.includes('cheap') && l.hourlyRate <= 5)
    );
    const top = (matched.length > 0 ? matched : locations).slice(0, 3);
    const lines = top.map(
      (l) =>
        `• ${l.name} (${l.area}, near ${l.landmark}) — $${l.hourlyRate.toFixed(2)}/hr, ${l.availableSlots ?? l.slots.filter((s) => !s.baseOccupied).length} simulated slots open, ${l.facilities.slice(0, 3).join(', ')}.`
    );
    return `Here are the strongest SmartPark matches from our current directory:\n${lines.join('\n')}\n\nNote: Live Gemini responses are currently in offline directory mode, and slot counts represent demo simulated availability.`;
  };

  if (!ai) {
    return {
      source: 'fallback',
      reply: buildFallbackReply(),
      fallbackReason: 'Gemini API key is not configured on the server.',
    };
  }

  try {
    const conversationContext = history
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'Driver' : 'SmartPark AI'}: ${m.text}`)
      .join('\n');

    const prompt = `System context: You are SmartPark AI, a concise, helpful parking and urban travel assistant for the SmartPark booking platform.
Always reference real locations, rates, landmarks, and facilities from the inventory below. Never fabricate external garages or claim demo slot data comes from live hardware sensors (note that availability is simulated if asked). Keep answers practical, crisp, and under 160 words.

SmartPark Facility Inventory:
${summarizeLocationsForPrompt(locations)}

Recent conversation:
${conversationContext || '(New session)'}

Driver question: ${message}`;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Empty model response');
    }

    return { source: 'gemini', reply: text };
  } catch (err) {
    const errMsg = formatGeminiErrorSummary(err);
    return {
      source: 'fallback',
      reply: buildFallbackReply(),
      fallbackReason: `${errMsg}.`,
    };
  }
}

export async function getCostAndAvailabilityAdvice(
  location: ParkingLocation,
  durationHours: number,
  vehicleType: VehicleType,
  arrivalTime: string
): Promise<{
  source: 'gemini' | 'fallback';
  advice: string;
  peakWindow: string;
  fallbackReason?: string;
}> {
  const profile = getSimulatedHourlyBusyProfile(location);
  const peakSlot = [...profile].sort((a, b) => b.occupancyPct - a.occupancyPct)[0];
  const quietSlot = [...profile].sort((a, b) => a.occupancyPct - b.occupancyPct)[0];
  const cost = calculateBookingCost(location.hourlyRate, durationHours, vehicleType);

  const fallbackAdvice = `Estimated total is $${cost.totalAmount.toFixed(2)} for ${durationHours}h (${vehicleType.toUpperCase()}). Based on simulated historical patterns, peak congestion at ${location.name} occurs around ${peakSlot.hourLabel} (${peakSlot.occupancyPct}% simulated load), while ${quietSlot.hourLabel} offers the easiest entry.`;

  const ai = getGeminiClient();
  if (!ai) {
    return {
      source: 'fallback',
      advice: fallbackAdvice,
      peakWindow: `${peakSlot.hourLabel} (${peakSlot.occupancyPct}% simulated)`,
      fallbackReason: 'Gemini API key is not configured on the server.',
    };
  }

  try {
    const prompt = `Give a 2-sentence parking cost & arrival insight for a driver booking ${location.name} (${location.area}, $${location.hourlyRate}/hr) for ${durationHours} hours arriving at ${arrivalTime} with a ${vehicleType}. Calculated total is $${cost.totalAmount.toFixed(2)}. Simulated peak is ${peakSlot.hourLabel} at ${peakSlot.occupancyPct}%, quietest is ${quietSlot.hourLabel} at ${quietSlot.occupancyPct}%. Clearly treat occupancy as simulated forecast data.`;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
    });

    return {
      source: 'gemini',
      advice: response.text?.trim() || fallbackAdvice,
      peakWindow: `${peakSlot.hourLabel} (${peakSlot.occupancyPct}% simulated)`,
    };
  } catch (err) {
    const errMsg = formatGeminiErrorSummary(err);
    return {
      source: 'fallback',
      advice: fallbackAdvice,
      peakWindow: `${peakSlot.hourLabel} (${peakSlot.occupancyPct}% simulated)`,
      fallbackReason: `${errMsg}.`,
    };
  }
}
