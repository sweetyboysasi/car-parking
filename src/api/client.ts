import type {
  AIRecommendationResponse,
  AdminOverviewData,
  Booking,
  BookingStatus,
  CostBreakdown,
  HourlyPrediction,
  NaturalSearchResult,
  ParkingLocation,
  ParkingSlot,
  PaymentMethod,
  PublicUser,
  VehicleType,
} from '../shared/types';

export interface ApiError extends Error {
  status?: number;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as ApiError;
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  getAdminStatus: () =>
    request<{ adminClaimed: boolean; envPasscodeConfigured: boolean }>(
      '/api/auth/admin-status'
    ),

  claimAdmin: (body: { name: string; email: string; password: string }) =>
    request<{ token: string; user: PublicUser }>('/api/auth/admin-setup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  register: (body: {
    name: string;
    email: string;
    phone: string;
    vehiclePlate: string;
    defaultVehicleType: VehicleType;
    password: string;
  }) =>
    request<{ token: string; user: PublicUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  forgotPassword: (email: string) =>
    request<{ message: string; demoResetCode?: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    ),

  resetPassword: (body: { email: string; code: string; newPassword: string }) =>
    request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getMe: (token: string) =>
    request<{ user: PublicUser }>('/api/auth/me', {}, token),

  updateMe: (
    token: string,
    body: {
      name: string;
      phone: string;
      vehiclePlate: string;
      defaultVehicleType: VehicleType;
    }
  ) =>
    request<{ user: PublicUser }>(
      '/api/auth/me',
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
      token
    ),

  toggleFavorite: (token: string, locationId: string) =>
    request<{ favorites: string[]; user: PublicUser }>(
      `/api/favorites/${encodeURIComponent(locationId)}`,
      { method: 'POST' },
      token
    ),

  getLocations: (params?: {
    q?: string;
    city?: string;
    maxPrice?: number;
    maxDistance?: number;
    minSlots?: number;
    facilities?: string[];
    sort?: string;
    date?: string;
    startTime?: string;
    duration?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.city && params.city !== 'all') qs.set('city', params.city);
    if (params?.maxPrice !== undefined) qs.set('maxPrice', String(params.maxPrice));
    if (params?.maxDistance !== undefined) qs.set('maxDistance', String(params.maxDistance));
    if (params?.minSlots !== undefined) qs.set('minSlots', String(params.minSlots));
    if (params?.facilities && params.facilities.length > 0) {
      qs.set('facilities', params.facilities.join(','));
    }
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.date) qs.set('date', params.date);
    if (params?.startTime) qs.set('startTime', params.startTime);
    if (params?.duration) qs.set('duration', String(params.duration));
    const queryStr = qs.toString();
    return request<{ locations: ParkingLocation[]; total: number }>(
      `/api/locations${queryStr ? `?${queryStr}` : ''}`
    );
  },

  getLocationDetails: (
    id: string,
    params?: { date?: string; startTime?: string; duration?: number }
  ) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.set('date', params.date);
    if (params?.startTime) qs.set('startTime', params.startTime);
    if (params?.duration) qs.set('duration', String(params.duration));
    const queryStr = qs.toString();
    return request<{
      location: ParkingLocation;
      slots: (ParkingSlot & { isOccupied: boolean })[];
      simulatedForecast: HourlyPrediction[];
    }>(`/api/locations/${encodeURIComponent(id)}${queryStr ? `?${queryStr}` : ''}`);
  },

  getMyBookings: (token: string) =>
    request<{ bookings: Booking[] }>('/api/bookings/my', {}, token),

  createBooking: (
    token: string,
    body: {
      locationId: string;
      slotId: string;
      date: string;
      startTime: string;
      durationHours: number;
      vehicleType: VehicleType;
      vehiclePlate: string;
      paymentMethod: PaymentMethod;
    }
  ) =>
    request<{ booking: Booking }>(
      '/api/bookings',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      token
    ),

  cancelBooking: (token: string, bookingId: string) =>
    request<{ booking: Booking }>(
      `/api/bookings/${encodeURIComponent(bookingId)}/cancel`,
      { method: 'PATCH' },
      token
    ),

  // Admin APIs
  getAdminOverview: (token: string) =>
    request<AdminOverviewData>('/api/admin/overview', {}, token),

  createLocation: (
    token: string,
    body: {
      name: string;
      city: string;
      area: string;
      landmark: string;
      address: string;
      openingHours: string;
      hourlyRate: number;
      distanceKm: number;
      facilities: string[];
      description: string;
      totalSlots: number;
    }
  ) =>
    request<{ location: ParkingLocation }>(
      '/api/admin/locations',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      token
    ),

  updateLocation: (
    token: string,
    id: string,
    body: Partial<{
      name: string;
      city: string;
      area: string;
      landmark: string;
      address: string;
      openingHours: string;
      hourlyRate: number;
      facilities: string[];
      description: string;
    }>
  ) =>
    request<{ location: ParkingLocation }>(
      `/api/admin/locations/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
      token
    ),

  deleteLocation: (token: string, id: string) =>
    request<{ deletedId: string }>(
      `/api/admin/locations/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  getAdminBookings: (token: string) =>
    request<{ bookings: Booking[] }>('/api/admin/bookings', {}, token),

  updateAdminBookingStatus: (
    token: string,
    bookingId: string,
    status: BookingStatus
  ) =>
    request<{ booking: Booking }>(
      `/api/admin/bookings/${encodeURIComponent(bookingId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
      token
    ),

  getAdminUsers: (token: string) =>
    request<{ users: PublicUser[] }>('/api/admin/users', {}, token),

  updateUserRole: (token: string, userId: string, role: 'user' | 'admin') =>
    request<{ user: PublicUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}/role`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      },
      token
    ),

  // AI APIs
  naturalLanguageSearch: (query: string) =>
    request<NaturalSearchResult>('/api/ai/nl-search', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  recommendParking: (body: {
    destination: string;
    maxBudgetHourly: number;
    durationHours: number;
    vehicleType: VehicleType;
    preferEV: boolean;
    preferCovered: boolean;
  }) =>
    request<AIRecommendationResponse>('/api/ai/recommend', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  askAssistant: (
    message: string,
    history: { role: 'user' | 'assistant'; text: string }[]
  ) =>
    request<{ source: 'gemini' | 'fallback'; reply: string; fallbackReason?: string }>(
      '/api/ai/chat',
      {
        method: 'POST',
        body: JSON.stringify({ message, history }),
      }
    ),

  estimateCostAndInsights: (body: {
    locationId: string;
    durationHours: number;
    vehicleType: VehicleType;
    arrivalTime: string;
  }) =>
    request<{
      locationId: string;
      locationName: string;
      breakdown: CostBreakdown;
      simulatedProfile: HourlyPrediction[];
      source: 'gemini' | 'fallback';
      advice: string;
      peakWindow: string;
      fallbackReason?: string;
    }>('/api/ai/estimate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
