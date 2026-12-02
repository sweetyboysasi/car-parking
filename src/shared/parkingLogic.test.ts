import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingCost,
  checkSlotConflict,
  filterAndSortLocations,
  generateUniqueBookingId,
  parseNaturalQueryFallback,
} from './parkingLogic';
import type { Booking, ParkingLocation, SearchFilters } from './types';

const sampleLocations: ParkingLocation[] = [
  {
    id: 'loc-1',
    name: 'Grand Rail Terminal Hub',
    city: 'Metro City',
    area: 'Station District',
    landmark: 'Central Railway Station',
    address: '140 Transit Concourse',
    openingHours: '24 Hours',
    hourlyRate: 4.5,
    distanceKm: 0.4,
    rating: 4.8,
    reviewCount: 210,
    facilities: ['Covered', '24/7 CCTV', 'EV Charging'],
    imageUrl: '/img1.jpg',
    description: 'Steps from main rail concourse.',
    mapX: 30,
    mapY: 40,
    peakHoursNote: 'Weekdays 08:00-10:30',
    availableSlots: 9,
    slots: [
      { id: 's1', code: 'A1', zone: 'Level 1', category: 'Standard', baseOccupied: false },
      { id: 's2', code: 'A2', zone: 'Level 1', category: 'EV', baseOccupied: true },
    ],
  },
  {
    id: 'loc-2',
    name: 'Skyline Airport Smart Deck',
    city: 'Metro City',
    area: 'Airport Corridor',
    landmark: 'International Terminal 2',
    address: '900 Skyway Blvd',
    openingHours: '24 Hours',
    hourlyRate: 9.0,
    distanceKm: 8.5,
    rating: 4.6,
    reviewCount: 412,
    facilities: ['Covered', 'Valet', 'EV Charging'],
    imageUrl: '/img2.jpg',
    description: 'Direct terminal shuttle.',
    mapX: 80,
    mapY: 20,
    peakHoursNote: 'Morning departures',
    availableSlots: 4,
    slots: [
      { id: 's3', code: 'B1', zone: 'Deck 2', category: 'Standard', baseOccupied: false },
    ],
  },
];

test('calculateBookingCost computes vehicle multipliers, fees, and taxes accurately', () => {
  const sedanCost = calculateBookingCost(5, 3, 'sedan');
  assert.equal(sedanCost.baseAmount, 15);
  assert.equal(sedanCost.vehicleSurcharge, 0);
  assert.equal(sedanCost.serviceFee, 1.5);
  assert.equal(sedanCost.taxAmount, 1.98); // 12% of 16.50
  assert.equal(sedanCost.totalAmount, 18.48);

  const suvCost = calculateBookingCost(10, 2, 'suv');
  assert.equal(suvCost.baseAmount, 20);
  assert.equal(suvCost.vehicleSurcharge, 5); // 1.25x
  assert.equal(suvCost.taxAmount, 3.18); // 12% of (25 + 1.5)
  assert.equal(suvCost.totalAmount, 29.68);
});

test('checkSlotConflict detects overlapping active bookings and ignores cancelled ones', () => {
  const cost = calculateBookingCost(5, 3, 'sedan');
  const existing: Booking[] = [
    {
      id: 'SP-100001',
      userId: 'u1',
      userName: 'Alex',
      userEmail: 'alex@example.com',
      locationId: 'loc-1',
      locationName: 'Grand Rail Terminal Hub',
      locationAddress: '140 Transit Concourse',
      slotId: 's1',
      slotCode: 'A1',
      date: '2026-12-05',
      startTime: '10:00',
      durationHours: 3,
      vehicleType: 'sedan',
      vehiclePlate: 'EV-2026',
      costBreakdown: cost,
      totalAmount: cost.totalAmount,
      status: 'Confirmed',
      paymentMethod: 'UPI',
      paymentStatus: 'Paid (Demo)',
      transactionRef: 'TXN-1',
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'SP-100002',
      userId: 'u2',
      userName: 'Sam',
      userEmail: 'sam@example.com',
      locationId: 'loc-1',
      locationName: 'Grand Rail Terminal Hub',
      locationAddress: '140 Transit Concourse',
      slotId: 's2',
      slotCode: 'A2',
      date: '2026-12-05',
      startTime: '10:00',
      durationHours: 2,
      vehicleType: 'sedan',
      vehiclePlate: 'CA-9901',
      costBreakdown: cost,
      totalAmount: cost.totalAmount,
      status: 'Cancelled',
      paymentMethod: 'Card',
      paymentStatus: 'Refunded (Demo)',
      transactionRef: 'TXN-2',
      createdAt: '2026-12-01T10:00:00Z',
    },
  ];

  // Overlaps 10:00-13:00
  assert.equal(checkSlotConflict(existing, 'loc-1', 's1', '2026-12-05', '11:30', 2), true);
  // Adjacent after 13:00 is free
  assert.equal(checkSlotConflict(existing, 'loc-1', 's1', '2026-12-05', '13:00', 2), false);
  // Cancelled booking on s2 does not block
  assert.equal(checkSlotConflict(existing, 'loc-1', 's2', '2026-12-05', '10:30', 2), false);
});

test('filterAndSortLocations filters by keyword, price, and facilities', () => {
  const filters: SearchFilters = {
    query: 'railway',
    city: 'all',
    maxPrice: 6,
    maxDistanceKm: 10,
    minAvailableSlots: 1,
    facilities: ['EV Charging'],
    sortBy: 'price_asc',
  };
  const results = filterAndSortLocations(sampleLocations, filters);
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'loc-1');
});

test('parseNaturalQueryFallback extracts duration, budget, and railway landmark', () => {
  const parsed = parseNaturalQueryFallback(
    'Find affordable parking near the railway station for three hours',
    sampleLocations
  );
  assert.equal(parsed.durationHours, 3);
  assert.equal(parsed.extractedFilters.maxPrice, 6);
  assert.equal(parsed.matchedIds[0], 'loc-1');
});

test('generateUniqueBookingId produces unique SP-prefixed IDs', () => {
  const set = new Set<string>(['SP-100001']);
  const id = generateUniqueBookingId(set);
  assert.match(id, /^SP-\d{6}$/);
  assert.equal(set.has(id), false);
});
