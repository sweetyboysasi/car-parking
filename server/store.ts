import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateBookingCost,
  generateUniqueBookingId,
} from '../src/shared/parkingLogic.ts';
import type {
  Booking,
  ParkingLocation,
  ParkingSlot,
  PublicUser,
  SlotCategory,
  UserRole,
  VehicleType,
} from '../src/shared/types.ts';

export interface StoredUser extends PublicUser {
  passwordHash: string;
  resetCode?: string;
  resetExpiresAt?: number;
}

export interface SmartParkDatabase {
  users: StoredUser[];
  locations: ParkingLocation[];
  bookings: Booking[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'smartpark-db.json');

// Session signing key stored in process memory if env secret is absent
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expectedBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, derivedBuf);
}

export interface TokenPayload {
  userId: string;
  email: string;
  role: UserRole;
  exp: number;
}

export function signAuthToken(user: Pick<StoredUser, 'id' | 'email' | 'role'>): string {
  const payload: TokenPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(body)
      .digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (!payload.userId || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    vehiclePlate: user.vehiclePlate,
    defaultVehicleType: user.defaultVehicleType,
    role: user.role,
    favorites: user.favorites,
    createdAt: user.createdAt,
  };
}

export function buildSlotsForLocation(
  prefix: string,
  totalCount = 20,
  occupiedPattern: number[] = []
): ParkingSlot[] {
  const occupiedSet = new Set(occupiedPattern);
  const zones = ['Level 1 · North', 'Level 1 · South', 'Level 2 · Express', 'Level 2 · EV Wing'];
  const slots: ParkingSlot[] = [];

  for (let i = 0; i < totalCount; i++) {
    const rowLetter = ['A', 'B', 'C', 'D'][Math.floor(i / 5) % 4];
    const colNum = (i % 5) + 1;
    const isEV = i >= totalCount - 4;
    const isAccessible = i === 0 || i === 5;
    const isCompact = i === 4 || i === 9;
    const category: SlotCategory = isEV
      ? 'EV'
      : isAccessible
        ? 'Accessible'
        : isCompact
          ? 'Compact'
          : 'Standard';

    const code = isEV ? `EV${i - (totalCount - 4) + 1}` : `${rowLetter}${colNum}`;
    slots.push({
      id: `${prefix}-${code}`,
      code,
      zone: zones[Math.floor(i / 5) % zones.length],
      category,
      baseOccupied: occupiedSet.has(i),
    });
  }
  return slots;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getOffsetIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function createSeedDatabase(): SmartParkDatabase {
  const demoUserId = 'usr-demo-driver';
  const sampleDriverId = 'usr-priya-sharma';
  const sampleDriver2Id = 'usr-marcus-chen';

  const users: StoredUser[] = [
    {
      id: demoUserId,
      name: 'Alex Mercer',
      email: 'alex.driver@smartpark.demo',
      phone: '+1 (415) 555-0194',
      vehiclePlate: 'EV-8492-CA',
      defaultVehicleType: 'ev',
      role: 'user',
      favorites: ['loc-central-plaza', 'loc-xenora-tech'],
      passwordHash: hashPassword('SmartPark2026!'),
      createdAt: '2026-10-12T09:15:00Z',
    },
    {
      id: sampleDriverId,
      name: 'Priya Nair',
      email: 'priya.nair@example.demo',
      phone: '+1 (415) 555-0148',
      vehiclePlate: 'SP-4410-NY',
      defaultVehicleType: 'sedan',
      role: 'user',
      favorites: ['loc-rail-terminal'],
      passwordHash: hashPassword('DriverDemo2026!'),
      createdAt: '2026-10-28T14:20:00Z',
    },
    {
      id: sampleDriver2Id,
      name: 'Marcus Chen',
      email: 'marcus.chen@example.demo',
      phone: '+1 (415) 555-0172',
      vehiclePlate: 'SUV-7721-TX',
      defaultVehicleType: 'suv',
      role: 'user',
      favorites: ['loc-airport-deck'],
      passwordHash: hashPassword('DriverDemo2026!'),
      createdAt: '2026-11-03T11:45:00Z',
    },
  ];

  const locations: ParkingLocation[] = [
    {
      id: 'loc-central-plaza',
      name: 'Central Metro Plaza Garage',
      city: 'Metro City',
      area: 'Downtown Core',
      landmark: 'Metro Financial District & City Hall',
      address: '250 Meridian Avenue, Downtown',
      openingHours: '24 Hours · Automated ANPR Entry',
      hourlyRate: 6.5,
      distanceKm: 0.6,
      rating: 4.9,
      reviewCount: 428,
      facilities: ['Covered', 'EV Charging', '24/7 CCTV', 'Valet', 'Accessible'],
      imageUrl: '/src/assets/images/loc_central_hub_1796192205512.jpg',
      description:
        'Multi-level architectural glass and steel garage with license-plate recognition gates, 150kW fast EV chargers, and direct skybridge access to Meridian Towers.',
      mapX: 44,
      mapY: 46,
      peakHoursNote: 'Peak weekday demand 09:00–13:00 (simulated)',
      slots: buildSlotsForLocation('loc-central-plaza', 20, [1, 3, 6, 8, 11, 14, 17]),
    },
    {
      id: 'loc-rail-terminal',
      name: 'Grand Rail Terminal Hub',
      city: 'Metro City',
      area: 'Station District',
      landmark: 'Central Railway Station',
      address: '118 Union Concourse West',
      openingHours: '05:00 – 01:00 Daily',
      hourlyRate: 4.0,
      distanceKm: 0.3,
      rating: 4.7,
      reviewCount: 312,
      facilities: ['Covered', '24/7 CCTV', 'EV Charging', 'Accessible'],
      imageUrl: '/src/assets/images/hero_smart_garage_1796192203369.jpg',
      description:
        'Budget-friendly smart commuter structure 180 meters from Central Railway Station Platforms 1–8 with express elevator access and dedicated commuter rates.',
      mapX: 28,
      mapY: 58,
      peakHoursNote: 'Commuter rush 07:30–10:00 & 17:00–19:30 (simulated)',
      slots: buildSlotsForLocation('loc-rail-terminal', 20, [2, 5, 9, 12, 18]),
    },
    {
      id: 'loc-airport-deck',
      name: 'Skyline Airport Smart Deck',
      city: 'Metro City',
      area: 'Airport Corridor',
      landmark: 'International Terminal 2',
      address: '900 Skyway Terminal Boulevard',
      openingHours: '24 Hours · 5-Min Terminal Shuttle',
      hourlyRate: 9.5,
      distanceKm: 7.4,
      rating: 4.8,
      reviewCount: 689,
      facilities: ['Covered', 'EV Charging', 'Valet', '24/7 CCTV', 'Accessible'],
      imageUrl: '/src/assets/images/loc_airport_deck_1796192204172.jpg',
      description:
        'Solar-canopied international terminal parking deck featuring dedicated EV fast-charge lanes, covered walkways, and real-time flight-synced valet handoff.',
      mapX: 82,
      mapY: 22,
      peakHoursNote: 'Morning departures 06:00–11:00 (simulated)',
      slots: buildSlotsForLocation('loc-airport-deck', 20, [1, 2, 4, 7, 10, 13, 15, 16, 19]),
    },
    {
      id: 'loc-xenora-tech',
      name: 'Xenora Tech Park Pavilion',
      city: 'Tech Valley',
      area: 'Innovation District',
      landmark: 'AEX Xenora Campus & Science Hub',
      address: '410 Innovation Way, Tech Valley',
      openingHours: '06:00 – 23:30 Daily',
      hourlyRate: 5.0,
      distanceKm: 2.1,
      rating: 4.9,
      reviewCount: 254,
      facilities: ['EV Charging', 'Covered', '24/7 CCTV', 'Solar Canopy'],
      imageUrl: '/src/assets/images/loc_tech_park_1796192204699.jpg',
      description:
        'Clean solar-shaded campus parking built for daily engineering teams, visitors, and EV commuters with zero-touch QR gate entry.',
      mapX: 68,
      mapY: 66,
      peakHoursNote: 'Office hours 09:30–16:30 (simulated)',
      slots: buildSlotsForLocation('loc-xenora-tech', 20, [3, 7, 11, 14]),
    },
    {
      id: 'loc-harbor-vault',
      name: 'Harborfront Subterranean Vault',
      city: 'Harbor Bay',
      area: 'Waterfront Promenade',
      landmark: 'Harbor Pier & Maritime Museum',
      address: '72 Embarcadero Quay, Harbor Bay',
      openingHours: '24 Hours · Heated Underground',
      hourlyRate: 7.5,
      distanceKm: 1.8,
      rating: 4.8,
      reviewCount: 376,
      facilities: ['Covered', '24/7 CCTV', 'Valet', 'Accessible'],
      imageUrl: '/src/assets/images/loc_harbor_underground_1796192206151.jpg',
      description:
        'High-ceiling subterranean waterfront parking below Harbor Promenade with bright indirect architectural lighting and wide-bay SUV clearances.',
      mapX: 18,
      mapY: 28,
      peakHoursNote: 'Evenings & weekends 17:00–21:30 (simulated)',
      slots: buildSlotsForLocation('loc-harbor-vault', 20, [2, 4, 8, 12, 16, 19]),
    },
    {
      id: 'loc-civic-arts',
      name: 'Civic Arts & Market Garage',
      city: 'Harbor Bay',
      area: 'Arts Quarter',
      landmark: 'Symphony Hall & Night Market',
      address: '305 Gallery Walk, Arts Quarter',
      openingHours: '07:00 – 00:00 Daily',
      hourlyRate: 3.5,
      distanceKm: 1.2,
      rating: 4.6,
      reviewCount: 194,
      facilities: ['24/7 CCTV', 'Accessible', 'Compact Friendly'],
      imageUrl: '/src/assets/images/loc_central_hub_1796192205512.jpg',
      description:
        'Value-priced municipal arts district facility ideal for shopping trips, theatre evenings, and budget-conscious weekend visitors.',
      mapX: 54,
      mapY: 26,
      peakHoursNote: 'Showtimes 18:30–21:30 (simulated)',
      slots: buildSlotsForLocation('loc-civic-arts', 20, [1, 6, 10]),
    },
  ];

  const today = getTodayIso();
  const tomorrow = getOffsetIso(1);
  const yesterday = getOffsetIso(-1);
  const twoDaysAgo = getOffsetIso(-2);

  const c1 = calculateBookingCost(6.5, 3, 'ev');
  const c2 = calculateBookingCost(5.0, 4, 'ev');
  const c3 = calculateBookingCost(4.0, 2, 'sedan');
  const c4 = calculateBookingCost(9.5, 6, 'suv');
  const c5 = calculateBookingCost(7.5, 3, 'sedan');

  const bookings: Booking[] = [
    {
      id: 'SP-482910',
      userId: demoUserId,
      userName: 'Alex Mercer',
      userEmail: 'alex.driver@smartpark.demo',
      locationId: 'loc-central-plaza',
      locationName: 'Central Metro Plaza Garage',
      locationAddress: '250 Meridian Avenue, Downtown',
      slotId: 'loc-central-plaza-EV1',
      slotCode: 'EV1',
      date: today,
      startTime: '14:00',
      durationHours: 3,
      vehicleType: 'ev',
      vehiclePlate: 'EV-8492-CA',
      costBreakdown: c1,
      totalAmount: c1.totalAmount,
      status: 'Confirmed',
      paymentMethod: 'UPI',
      paymentStatus: 'Paid (Demo)',
      transactionRef: 'TXN-DEMO-9041',
      createdAt: new Date(Date.now() - 3600 * 1000 * 4).toISOString(),
    },
    {
      id: 'SP-482911',
      userId: demoUserId,
      userName: 'Alex Mercer',
      userEmail: 'alex.driver@smartpark.demo',
      locationId: 'loc-xenora-tech',
      locationName: 'Xenora Tech Park Pavilion',
      locationAddress: '410 Innovation Way, Tech Valley',
      slotId: 'loc-xenora-tech-A2',
      slotCode: 'A2',
      date: tomorrow,
      startTime: '09:30',
      durationHours: 4,
      vehicleType: 'ev',
      vehiclePlate: 'EV-8492-CA',
      costBreakdown: c2,
      totalAmount: c2.totalAmount,
      status: 'Pending',
      paymentMethod: 'Card',
      paymentStatus: 'Paid (Demo)',
      transactionRef: 'TXN-DEMO-9042',
      createdAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
    },
    {
      id: 'SP-481004',
      userId: demoUserId,
      userName: 'Alex Mercer',
      userEmail: 'alex.driver@smartpark.demo',
      locationId: 'loc-rail-terminal',
      locationName: 'Grand Rail Terminal Hub',
      locationAddress: '118 Union Concourse West',
      slotId: 'loc-rail-terminal-B1',
      slotCode: 'B1',
      date: yesterday,
      startTime: '08:00',
      durationHours: 2,
      vehicleType: 'sedan',
      vehiclePlate: 'EV-8492-CA',
      costBreakdown: c3,
      totalAmount: c3.totalAmount,
      status: 'Completed',
      paymentMethod: 'Card',
      paymentStatus: 'Paid (Demo)',
      transactionRef: 'TXN-DEMO-8812',
      createdAt: new Date(Date.now() - 3600 * 1000 * 28).toISOString(),
    },
    {
      id: 'SP-480512',
      userId: sampleDriver2Id,
      userName: 'Marcus Chen',
      userEmail: 'marcus.chen@example.demo',
      locationId: 'loc-airport-deck',
      locationName: 'Skyline Airport Smart Deck',
      locationAddress: '900 Skyway Terminal Boulevard',
      slotId: 'loc-airport-deck-A1',
      slotCode: 'A1',
      date: today,
      startTime: '10:00',
      durationHours: 6,
      vehicleType: 'suv',
      vehiclePlate: 'SUV-7721-TX',
      costBreakdown: c4,
      totalAmount: c4.totalAmount,
      status: 'Confirmed',
      paymentMethod: 'Card',
      paymentStatus: 'Paid (Demo)',
      transactionRef: 'TXN-DEMO-8755',
      createdAt: new Date(Date.now() - 3600 * 1000 * 6).toISOString(),
    },
    {
      id: 'SP-479883',
      userId: sampleDriverId,
      userName: 'Priya Nair',
      userEmail: 'priya.nair@example.demo',
      locationId: 'loc-harbor-vault',
      locationName: 'Harborfront Subterranean Vault',
      locationAddress: '72 Embarcadero Quay, Harbor Bay',
      slotId: 'loc-harbor-vault-A4',
      slotCode: 'A4',
      date: twoDaysAgo,
      startTime: '18:00',
      durationHours: 3,
      vehicleType: 'sedan',
      vehiclePlate: 'SP-4410-NY',
      costBreakdown: c5,
      totalAmount: c5.totalAmount,
      status: 'Completed',
      paymentMethod: 'Cash',
      paymentStatus: 'Pay at Gate (Demo)',
      transactionRef: 'TXN-DEMO-8620',
      createdAt: new Date(Date.now() - 3600 * 1000 * 50).toISOString(),
    },
  ];

  return { users, locations, bookings };
}

class StoreManager {
  private db: SmartParkDatabase;

  constructor() {
    this.db = this.loadOrSeed();
  }

  private loadOrSeed(): SmartParkDatabase {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as SmartParkDatabase;
        if (
          Array.isArray(parsed.users) &&
          Array.isArray(parsed.locations) &&
          Array.isArray(parsed.bookings)
        ) {
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed if file is corrupted
    }
    const seed = createSeedDatabase();
    this.persist(seed);
    return seed;
  }

  private persist(dbSnapshot: SmartParkDatabase): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(dbSnapshot, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  }

  public save(): void {
    this.persist(this.db);
  }

  public getUsers(): StoredUser[] {
    return this.db.users;
  }

  public getLocations(): ParkingLocation[] {
    return this.db.locations;
  }

  public getBookings(): Booking[] {
    return this.db.bookings;
  }

  public findUserByEmail(email: string): StoredUser | undefined {
    const normalized = email.trim().toLowerCase();
    return this.db.users.find((u) => u.email.toLowerCase() === normalized);
  }

  public findUserById(id: string): StoredUser | undefined {
    return this.db.users.find((u) => u.id === id);
  }

  public hasClaimedAdmin(): boolean {
    return this.db.users.some((u) => u.role === 'admin');
  }

  public createUser(params: {
    name: string;
    email: string;
    phone: string;
    vehiclePlate: string;
    defaultVehicleType: VehicleType;
    password: string;
    role?: UserRole;
  }): StoredUser {
    const user: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: params.name.trim(),
      email: params.email.trim().toLowerCase(),
      phone: params.phone.trim(),
      vehiclePlate: params.vehiclePlate.trim().toUpperCase(),
      defaultVehicleType: params.defaultVehicleType,
      role: params.role ?? 'user',
      favorites: [],
      passwordHash: hashPassword(params.password),
      createdAt: new Date().toISOString(),
    };
    this.db.users.push(user);
    this.save();
    return user;
  }

  public nextBookingId(): string {
    const existing = new Set(this.db.bookings.map((b) => b.id));
    return generateUniqueBookingId(existing);
  }
}

export const store = new StoreManager();
