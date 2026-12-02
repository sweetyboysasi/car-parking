export type UserRole = 'user' | 'admin';

export type VehicleType = 'sedan' | 'suv' | 'ev' | 'compact' | 'motorcycle';

export type BookingStatus = 'Confirmed' | 'Pending' | 'Cancelled' | 'Completed';

export type PaymentMethod = 'UPI' | 'Card' | 'Cash';

export type PaymentStatus = 'Paid (Demo)' | 'Pay at Gate (Demo)' | 'Refunded (Demo)';

export type SlotCategory = 'Standard' | 'EV' | 'Compact' | 'Accessible';

export interface ParkingSlot {
  id: string;
  code: string;
  zone: string;
  category: SlotCategory;
  baseOccupied: boolean;
}

export interface ParkingLocation {
  id: string;
  name: string;
  city: string;
  area: string;
  landmark: string;
  address: string;
  openingHours: string;
  hourlyRate: number;
  distanceKm: number;
  rating: number;
  reviewCount: number;
  facilities: string[];
  imageUrl: string;
  description: string;
  mapX: number;
  mapY: number;
  peakHoursNote: string;
  slots: ParkingSlot[];
  availableSlots?: number;
  totalSlots?: number;
}

export interface CostBreakdown {
  baseAmount: number;
  vehicleSurcharge: number;
  serviceFee: number;
  taxAmount: number;
  totalAmount: number;
  hourlyRate: number;
  durationHours: number;
  vehicleType: VehicleType;
}

export interface Booking {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  locationId: string;
  locationName: string;
  locationAddress: string;
  slotId: string;
  slotCode: string;
  date: string;
  startTime: string;
  durationHours: number;
  vehicleType: VehicleType;
  vehiclePlate: string;
  costBreakdown: CostBreakdown;
  totalAmount: number;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  transactionRef: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  vehiclePlate: string;
  defaultVehicleType: VehicleType;
  role: UserRole;
  favorites: string[];
  createdAt: string;
}

export interface SearchFilters {
  query: string;
  city: string;
  maxPrice: number;
  maxDistanceKm: number;
  minAvailableSlots: number;
  facilities: string[];
  sortBy: 'recommended' | 'price_asc' | 'price_desc' | 'distance_asc' | 'availability_desc';
}

export interface HourlyPrediction {
  hourLabel: string;
  occupancyPct: number;
  level: 'Low' | 'Moderate' | 'Peak';
}

export interface NaturalSearchResult {
  source: 'gemini' | 'fallback';
  summary: string;
  extractedFilters: Partial<SearchFilters>;
  recommendedLocationIds: string[];
  fallbackReason?: string;
}

export interface AIRecommendationItem {
  locationId: string;
  locationName: string;
  reason: string;
  estimatedTotal: number;
  matchScoreLabel: string;
}

export interface AIRecommendationResponse {
  source: 'gemini' | 'fallback';
  summary: string;
  recommendations: AIRecommendationItem[];
  fallbackReason?: string;
}

export interface AdminOverviewData {
  metrics: {
    totalLocations: number;
    totalUsers: number;
    totalBookings: number;
    totalSlots: number;
    availableSlots: number;
    occupiedSlots: number;
    totalRevenue: number;
  };
  revenueByLocation: {
    locationId: string;
    name: string;
    revenue: number;
    bookings: number;
  }[];
  statusCounts: Record<BookingStatus, number>;
  dailyRevenueSeries: {
    label: string;
    revenue: number;
    bookings: number;
  }[];
}
