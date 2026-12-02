import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  calculateBookingCost,
  checkSlotConflict,
  filterAndSortLocations,
  generateTransactionRef,
  getAvailableSlotCount,
  getSimulatedHourlyBusyProfile,
} from './src/shared/parkingLogic.ts';
import type {
  AdminOverviewData,
  Booking,
  BookingStatus,
  ParkingLocation,
  PaymentMethod,
  SearchFilters,
  VehicleType,
} from './src/shared/types.ts';
import {
  askParkingAssistant,
  getCostAndAvailabilityAdvice,
  getSmartRecommendations,
  runNaturalLanguageSearch,
} from './server/gemini.ts';
import {
  buildSlotsForLocation,
  hashPassword,
  signAuthToken,
  store,
  toPublicUser,
  verifyAuthToken,
  verifyPassword,
  type StoredUser,
} from './server/store.ts';

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
}

const VALID_VEHICLES = new Set<VehicleType>([
  'sedan',
  'suv',
  'ev',
  'compact',
  'motorcycle',
]);
const VALID_PAYMENT_METHODS = new Set<PaymentMethod>(['UPI', 'Card', 'Cash']);
const VALID_BOOKING_STATUSES = new Set<BookingStatus>([
  'Confirmed',
  'Pending',
  'Cancelled',
  'Completed',
]);

function getLocationsWithLiveAvailability(
  date?: string,
  startTime?: string,
  durationHours = 2
): ParkingLocation[] {
  const bookings = store.getBookings();
  return store.getLocations().map((loc) => ({
    ...loc,
    totalSlots: loc.slots.length,
    availableSlots: getAvailableSlotCount(loc, bookings, date, startTime, durationHours),
  }));
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  const user = store.findUserById(payload.userId);
  if (!user) {
    res.status(401).json({ error: 'User account not found.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    next();
  });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  // =========================================================================
  // AUTHENTICATION & USER PROFILE ROUTES
  // =========================================================================
  app.get('/api/auth/admin-status', (_req, res) => {
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
    res.json({
      adminClaimed: store.hasClaimedAdmin(),
      envPasscodeConfigured,
    });
  });

  app.post('/api/auth/admin-setup', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode || store.hasClaimedAdmin()) {
      res.status(403).json({
        error: 'Admin access has already been configured or claimed.',
      });
      return;
    }

    const { name, email, password } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      name.trim().length < 2 ||
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof password !== 'string' ||
      password.length < 8
    ) {
      res.status(400).json({
        error: 'Provide a valid name, email address, and password (at least 8 characters).',
      });
      return;
    }

    if (store.findUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const adminUser = store.createUser({
      name,
      email,
      phone: '+1 (415) 555-0100',
      vehiclePlate: 'ADMIN-01',
      defaultVehicleType: 'sedan',
      password,
      role: 'admin',
    });

    const token = signAuthToken(adminUser);
    res.status(201).json({ token, user: toPublicUser(adminUser) });
  });

  app.post('/api/auth/register', (req, res) => {
    const {
      name,
      email,
      phone = '',
      vehiclePlate = '',
      defaultVehicleType = 'sedan',
      password,
    } = req.body ?? {};

    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (store.findUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const safeVehicle: VehicleType = VALID_VEHICLES.has(defaultVehicleType)
      ? defaultVehicleType
      : 'sedan';

    const user = store.createUser({
      name,
      email,
      phone: typeof phone === 'string' ? phone : '',
      vehiclePlate:
        typeof vehiclePlate === 'string' && vehiclePlate.trim()
          ? vehiclePlate
          : 'SP-NEW-01',
      defaultVehicleType: safeVehicle,
      password,
      role: 'user',
    });

    const token = signAuthToken(user);
    res.status(201).json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    let user = store.findUserByEmail(normalizedEmail);

    // Optional env-configured admin passcode login
    if (envPasscode && password === envPasscode && normalizedEmail.includes('admin')) {
      if (!user) {
        user = store.createUser({
          name: 'Platform Administrator',
          email: normalizedEmail,
          phone: '+1 (415) 555-0100',
          vehiclePlate: 'ADMIN-01',
          defaultVehicleType: 'sedan',
          password,
          role: 'admin',
        });
      } else if (user.role !== 'admin') {
        user.role = 'admin';
        store.save();
      }
      const token = signAuthToken(user);
      res.json({ token, user: toPublicUser(user) });
      return;
    }

    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signAuthToken(user);
    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const { email } = req.body ?? {};
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    const user = store.findUserByEmail(email);
    if (!user) {
      // Return generic message to prevent email enumeration
      res.json({
        message: 'If an account matches that email, a reset verification code has been issued.',
      });
      return;
    }

    const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
    user.resetCode = resetCode;
    user.resetExpiresAt = Date.now() + 15 * 60 * 1000;
    store.save();

    res.json({
      message: 'Verification code generated for your account (expires in 15 minutes).',
      demoResetCode: resetCode,
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const { email, code, newPassword } = req.body ?? {};
    if (
      typeof email !== 'string' ||
      typeof code !== 'string' ||
      typeof newPassword !== 'string' ||
      newPassword.length < 8
    ) {
      res.status(400).json({
        error: 'Provide your email, 6-digit verification code, and a new password (min 8 chars).',
      });
      return;
    }

    const user = store.findUserByEmail(email);
    if (
      !user ||
      !user.resetCode ||
      !user.resetExpiresAt ||
      Date.now() > user.resetExpiresAt ||
      user.resetCode !== code.trim()
    ) {
      res.status(400).json({ error: 'Invalid or expired password reset code.' });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    user.resetCode = undefined;
    user.resetExpiresAt = undefined;
    store.save();

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: toPublicUser(req.authUser!) });
  });

  app.patch('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { name, phone, vehiclePlate, defaultVehicleType } = req.body ?? {};

    if (typeof name === 'string' && name.trim().length >= 2) {
      user.name = name.trim();
    }
    if (typeof phone === 'string') {
      user.phone = phone.trim();
    }
    if (typeof vehiclePlate === 'string' && vehiclePlate.trim()) {
      user.vehiclePlate = vehiclePlate.trim().toUpperCase();
    }
    if (VALID_VEHICLES.has(defaultVehicleType)) {
      user.defaultVehicleType = defaultVehicleType;
    }
    store.save();
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/favorites/:locationId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { locationId } = req.params;
    const exists = store.getLocations().some((l) => l.id === locationId);
    if (!exists) {
      res.status(404).json({ error: 'Parking location not found.' });
      return;
    }

    const idx = user.favorites.indexOf(locationId);
    if (idx >= 0) {
      user.favorites.splice(idx, 1);
    } else {
      user.favorites.push(locationId);
    }
    store.save();
    res.json({ favorites: user.favorites, user: toPublicUser(user) });
  });

  // =========================================================================
  // PARKING DISCOVERY & SLOT INSPECTION ROUTES
  // =========================================================================
  app.get('/api/locations', (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const startTime =
      typeof req.query.startTime === 'string' ? req.query.startTime : undefined;
    const duration = Number(req.query.duration || 2);

    const locations = getLocationsWithLiveAvailability(date, startTime, duration);
    const filters: SearchFilters = {
      query: typeof req.query.q === 'string' ? req.query.q : '',
      city: typeof req.query.city === 'string' ? req.query.city : 'all',
      maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : 50,
      maxDistanceKm: req.query.maxDistance ? Number(req.query.maxDistance) : 50,
      minAvailableSlots: req.query.minSlots ? Number(req.query.minSlots) : 0,
      facilities:
        typeof req.query.facilities === 'string' && req.query.facilities.trim()
          ? req.query.facilities.split(',').map((f) => f.trim())
          : [],
      sortBy:
        typeof req.query.sort === 'string'
          ? (req.query.sort as SearchFilters['sortBy'])
          : 'recommended',
    };

    const results = filterAndSortLocations(locations, filters);
    res.json({ locations: results, total: results.length });
  });

  app.get('/api/locations/:id', (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const startTime =
      typeof req.query.startTime === 'string' ? req.query.startTime : undefined;
    const duration = Number(req.query.duration || 2);

    const loc = store.getLocations().find((l) => l.id === req.params.id);
    if (!loc) {
      res.status(404).json({ error: 'Parking location not found.' });
      return;
    }

    const bookings = store.getBookings();
    const slotStatuses = loc.slots.map((slot) => {
      const bookingConflict =
        date && startTime
          ? checkSlotConflict(bookings, loc.id, slot.id, date, startTime, duration)
          : bookings.some(
              (b) =>
                b.locationId === loc.id &&
                b.slotId === slot.id &&
                (b.status === 'Confirmed' || b.status === 'Pending')
            );
      return {
        ...slot,
        isOccupied: slot.baseOccupied || bookingConflict,
      };
    });

    res.json({
      location: {
        ...loc,
        totalSlots: loc.slots.length,
        availableSlots: slotStatuses.filter((s) => !s.isOccupied).length,
      },
      slots: slotStatuses,
      simulatedForecast: getSimulatedHourlyBusyProfile(loc),
    });
  });

  // =========================================================================
  // BOOKINGS & DEMO PAYMENT CHECKOUT ROUTES
  // =========================================================================
  app.get('/api/bookings/my', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const myBookings = store
      .getBookings()
      .filter((b) => b.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ bookings: myBookings });
  });

  app.post('/api/bookings', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const {
      locationId,
      slotId,
      date,
      startTime,
      durationHours,
      vehicleType,
      vehiclePlate,
      paymentMethod,
    } = req.body ?? {};

    if (
      typeof locationId !== 'string' ||
      typeof slotId !== 'string' ||
      typeof date !== 'string' ||
      typeof startTime !== 'string'
    ) {
      res.status(400).json({ error: 'Missing required booking fields.' });
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Invalid booking date format (YYYY-MM-DD).' });
      return;
    }

    if (!/^\d{1,2}:\d{2}$/.test(startTime)) {
      res.status(400).json({ error: 'Invalid arrival time format (HH:MM).' });
      return;
    }

    const hours = Number(durationHours);
    if (!Number.isFinite(hours) || hours < 1 || hours > 24) {
      res.status(400).json({ error: 'Duration must be between 1 and 24 hours.' });
      return;
    }

    if (!VALID_VEHICLES.has(vehicleType)) {
      res.status(400).json({ error: 'Invalid vehicle type selected.' });
      return;
    }

    if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
      res.status(400).json({ error: 'Invalid payment method selected.' });
      return;
    }

    const plate =
      typeof vehiclePlate === 'string' && vehiclePlate.trim().length >= 3
        ? vehiclePlate.trim().toUpperCase()
        : user.vehiclePlate || 'SP-DEMO-01';

    const location = store.getLocations().find((l) => l.id === locationId);
    if (!location) {
      res.status(404).json({ error: 'Selected parking location does not exist.' });
      return;
    }

    const slot = location.slots.find((s) => s.id === slotId);
    if (!slot) {
      res.status(404).json({ error: 'Selected parking slot does not exist.' });
      return;
    }

    if (slot.baseOccupied) {
      res.status(409).json({
        error: `Slot ${slot.code} is currently occupied. Please choose another available slot.`,
      });
      return;
    }

    const hasConflict = checkSlotConflict(
      store.getBookings(),
      location.id,
      slot.id,
      date,
      startTime,
      hours
    );
    if (hasConflict) {
      res.status(409).json({
        error: `Slot ${slot.code} is already reserved during ${startTime} (${hours}h) on ${date}.`,
      });
      return;
    }

    const costBreakdown = calculateBookingCost(location.hourlyRate, hours, vehicleType);

    const newBooking: Booking = {
      id: store.nextBookingId(),
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      locationId: location.id,
      locationName: location.name,
      locationAddress: location.address,
      slotId: slot.id,
      slotCode: slot.code,
      date,
      startTime,
      durationHours: hours,
      vehicleType,
      vehiclePlate: plate,
      costBreakdown,
      totalAmount: costBreakdown.totalAmount,
      status: paymentMethod === 'Cash' ? 'Pending' : 'Confirmed',
      paymentMethod,
      paymentStatus:
        paymentMethod === 'Cash' ? 'Pay at Gate (Demo)' : 'Paid (Demo)',
      transactionRef: generateTransactionRef(),
      createdAt: new Date().toISOString(),
    };

    store.getBookings().unshift(newBooking);
    store.save();

    res.status(201).json({ booking: newBooking });
  });

  app.patch(
    '/api/bookings/:id/cancel',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const booking = store.getBookings().find((b) => b.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }

      if (booking.userId !== user.id && user.role !== 'admin') {
        res.status(403).json({ error: 'Not authorized to cancel this booking.' });
        return;
      }

      if (booking.status === 'Cancelled') {
        res.status(400).json({ error: 'Booking is already cancelled.' });
        return;
      }
      if (booking.status === 'Completed') {
        res.status(400).json({ error: 'Completed bookings cannot be cancelled.' });
        return;
      }

      booking.status = 'Cancelled';
      if (booking.paymentStatus === 'Paid (Demo)') {
        booking.paymentStatus = 'Refunded (Demo)';
      }
      store.save();
      res.json({ booking });
    }
  );

  // =========================================================================
  // ADMIN DASHBOARD & CRUD ROUTES
  // =========================================================================
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const locations = getLocationsWithLiveAvailability();
    const users = store.getUsers();
    const bookings = store.getBookings();

    const totalSlots = locations.reduce((acc, l) => acc + l.slots.length, 0);
    const availableSlots = locations.reduce(
      (acc, l) => acc + (l.availableSlots ?? 0),
      0
    );
    const occupiedSlots = Math.max(0, totalSlots - availableSlots);

    const revenueBookings = bookings.filter((b) => b.status !== 'Cancelled');
    const totalRevenue = Number(
      revenueBookings.reduce((sum, b) => sum + b.totalAmount, 0).toFixed(2)
    );

    const statusCounts: Record<BookingStatus, number> = {
      Confirmed: 0,
      Pending: 0,
      Cancelled: 0,
      Completed: 0,
    };
    for (const b of bookings) {
      statusCounts[b.status] = (statusCounts[b.status] || 0) + 1;
    }

    const revenueByLocation = locations.map((loc) => {
      const locBookings = revenueBookings.filter((b) => b.locationId === loc.id);
      return {
        locationId: loc.id,
        name: loc.name,
        revenue: Number(
          locBookings.reduce((s, b) => s + b.totalAmount, 0).toFixed(2)
        ),
        bookings: locBookings.length,
      };
    });

    // Build 6-day revenue trend grounded in actual bookings + demo baseline
    const dailyRevenueSeries = [
      { label: 'Mon', revenue: 142.5, bookings: 6 },
      { label: 'Tue', revenue: 189.0, bookings: 8 },
      { label: 'Wed', revenue: 164.25, bookings: 7 },
      { label: 'Thu', revenue: 238.8, bookings: 10 },
      { label: 'Fri', revenue: 294.4, bookings: 13 },
      {
        label: 'Today',
        revenue: Number(
          Math.max(
            65,
            revenueBookings.reduce((s, b) => s + b.totalAmount, 0)
          ).toFixed(2)
        ),
        bookings: revenueBookings.length,
      },
    ];

    const payload: AdminOverviewData = {
      metrics: {
        totalLocations: locations.length,
        totalUsers: users.length,
        totalBookings: bookings.length,
        totalSlots,
        availableSlots,
        occupiedSlots,
        totalRevenue,
      },
      revenueByLocation,
      statusCounts,
      dailyRevenueSeries,
    };

    res.json(payload);
  });

  app.post('/api/admin/locations', requireAdmin, (req, res) => {
    const {
      name,
      city,
      area,
      landmark,
      address,
      openingHours,
      hourlyRate,
      distanceKm,
      facilities,
      description,
      totalSlots = 16,
    } = req.body ?? {};

    if (
      typeof name !== 'string' ||
      name.trim().length < 3 ||
      typeof city !== 'string' ||
      !city.trim() ||
      typeof area !== 'string' ||
      !area.trim() ||
      typeof address !== 'string' ||
      !address.trim()
    ) {
      res.status(400).json({ error: 'Name, city, area, and address are required.' });
      return;
    }

    const rate = Number(hourlyRate);
    const dist = Number(distanceKm ?? 1.5);
    const slotCount = Math.max(8, Math.min(32, Number(totalSlots) || 16));

    if (!Number.isFinite(rate) || rate <= 0) {
      res.status(400).json({ error: 'Hourly rate must be greater than zero.' });
      return;
    }

    const id = `loc-${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

    const newLocation: ParkingLocation = {
      id,
      name: name.trim(),
      city: city.trim(),
      area: area.trim(),
      landmark: typeof landmark === 'string' && landmark.trim() ? landmark.trim() : area.trim(),
      address: address.trim(),
      openingHours:
        typeof openingHours === 'string' && openingHours.trim()
          ? openingHours.trim()
          : '24 Hours',
      hourlyRate: Number(rate.toFixed(2)),
      distanceKm: Number.isFinite(dist) && dist > 0 ? Number(dist.toFixed(1)) : 1.5,
      rating: 4.8,
      reviewCount: 1,
      facilities: Array.isArray(facilities) && facilities.length > 0
        ? facilities.map(String)
        : ['Covered', '24/7 CCTV'],
      imageUrl: '/src/assets/images/loc_tech_park_1796192204699.jpg',
      description:
        typeof description === 'string' && description.trim()
          ? description.trim()
          : 'Managed smart parking facility added via SmartPark Admin Console.',
      mapX: Math.floor(20 + Math.random() * 65),
      mapY: Math.floor(20 + Math.random() * 65),
      peakHoursNote: 'Peak weekdays 09:00–17:00 (simulated)',
      slots: buildSlotsForLocation(id, slotCount, [2, 6]),
    };

    store.getLocations().push(newLocation);
    store.save();

    res.status(201).json({
      location: {
        ...newLocation,
        totalSlots: newLocation.slots.length,
        availableSlots: newLocation.slots.filter((s) => !s.baseOccupied).length,
      },
    });
  });

  app.patch('/api/admin/locations/:id', requireAdmin, (req, res) => {
    const loc = store.getLocations().find((l) => l.id === req.params.id);
    if (!loc) {
      res.status(404).json({ error: 'Parking location not found.' });
      return;
    }

    const { name, city, area, landmark, address, openingHours, hourlyRate, facilities, description } =
      req.body ?? {};

    if (typeof name === 'string' && name.trim().length >= 3) loc.name = name.trim();
    if (typeof city === 'string' && city.trim()) loc.city = city.trim();
    if (typeof area === 'string' && area.trim()) loc.area = area.trim();
    if (typeof landmark === 'string' && landmark.trim()) loc.landmark = landmark.trim();
    if (typeof address === 'string' && address.trim()) loc.address = address.trim();
    if (typeof openingHours === 'string' && openingHours.trim())
      loc.openingHours = openingHours.trim();
    if (typeof description === 'string' && description.trim())
      loc.description = description.trim();
    if (typeof hourlyRate === 'number' && hourlyRate > 0) {
      loc.hourlyRate = Number(hourlyRate.toFixed(2));
    }
    if (Array.isArray(facilities) && facilities.length > 0) {
      loc.facilities = facilities.map(String);
    }

    store.save();
    res.json({ location: loc });
  });

  app.delete('/api/admin/locations/:id', requireAdmin, (req, res) => {
    const locations = store.getLocations();
    const idx = locations.findIndex((l) => l.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Parking location not found.' });
      return;
    }
    locations.splice(idx, 1);
    store.save();
    res.json({ deletedId: req.params.id });
  });

  app.get('/api/admin/bookings', requireAdmin, (_req, res) => {
    const bookings = [...store.getBookings()].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    res.json({ bookings });
  });

  app.patch('/api/admin/bookings/:id/status', requireAdmin, (req, res) => {
    const booking = store.getBookings().find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const { status } = req.body ?? {};
    if (!VALID_BOOKING_STATUSES.has(status)) {
      res.status(400).json({ error: 'Invalid booking status.' });
      return;
    }

    booking.status = status;
    if (status === 'Cancelled' && booking.paymentStatus === 'Paid (Demo)') {
      booking.paymentStatus = 'Refunded (Demo)';
    } else if (status === 'Confirmed' || status === 'Completed') {
      booking.paymentStatus = 'Paid (Demo)';
    }
    store.save();
    res.json({ booking });
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    res.json({ users: store.getUsers().map(toPublicUser) });
  });

  app.patch('/api/admin/users/:id/role', requireAdmin, (req: AuthenticatedRequest, res) => {
    const target = store.findUserById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const { role } = req.body ?? {};
    if (role !== 'user' && role !== 'admin') {
      res.status(400).json({ error: 'Role must be user or admin.' });
      return;
    }
    if (target.id === req.authUser?.id && role !== 'admin') {
      res.status(400).json({ error: 'You cannot demote your own active admin session.' });
      return;
    }
    target.role = role;
    store.save();
    res.json({ user: toPublicUser(target) });
  });

  // =========================================================================
  // GEMINI AI ROUTES (SERVER-SIDE ONLY)
  // =========================================================================
  app.post('/api/ai/nl-search', async (req, res) => {
    const { query } = req.body ?? {};
    if (typeof query !== 'string' || query.trim().length < 2) {
      res.status(400).json({ error: 'Please enter a search sentence or phrase.' });
      return;
    }
    const locations = getLocationsWithLiveAvailability();
    const result = await runNaturalLanguageSearch(query.trim(), locations);
    res.json(result);
  });

  app.post('/api/ai/recommend', async (req, res) => {
    const {
      destination = '',
      maxBudgetHourly = 10,
      durationHours = 3,
      vehicleType = 'sedan',
      preferEV = false,
      preferCovered = true,
    } = req.body ?? {};

    const locations = getLocationsWithLiveAvailability();
    const safeVehicle: VehicleType = VALID_VEHICLES.has(vehicleType)
      ? vehicleType
      : 'sedan';

    const result = await getSmartRecommendations(
      {
        destination: String(destination),
        maxBudgetHourly: Math.max(1, Number(maxBudgetHourly) || 10),
        durationHours: Math.max(1, Math.min(24, Number(durationHours) || 3)),
        vehicleType: safeVehicle,
        preferEV: Boolean(preferEV),
        preferCovered: Boolean(preferCovered),
      },
      locations
    );
    res.json(result);
  });

  app.post('/api/ai/chat', async (req, res) => {
    const { message, history = [] } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const safeHistory = Array.isArray(history)
      ? history
          .filter(
            (h): h is { role: 'user' | 'assistant'; text: string } =>
              h &&
              (h.role === 'user' || h.role === 'assistant') &&
              typeof h.text === 'string'
          )
          .slice(-8)
      : [];

    const locations = getLocationsWithLiveAvailability();
    const result = await askParkingAssistant(message.trim(), safeHistory, locations);
    res.json(result);
  });

  app.post('/api/ai/estimate', async (req, res) => {
    const {
      locationId,
      durationHours = 2,
      vehicleType = 'sedan',
      arrivalTime = '10:00',
    } = req.body ?? {};

    const locations = getLocationsWithLiveAvailability();
    const location =
      locations.find((l) => l.id === locationId) ?? locations[0];
    if (!location) {
      res.status(404).json({ error: 'No parking location available.' });
      return;
    }

    const safeHours = Math.max(1, Math.min(24, Number(durationHours) || 2));
    const safeVehicle: VehicleType = VALID_VEHICLES.has(vehicleType)
      ? vehicleType
      : 'sedan';

    const breakdown = calculateBookingCost(
      location.hourlyRate,
      safeHours,
      safeVehicle
    );
    const insight = await getCostAndAvailabilityAdvice(
      location,
      safeHours,
      safeVehicle,
      typeof arrivalTime === 'string' ? arrivalTime : '10:00'
    );

    res.json({
      locationId: location.id,
      locationName: location.name,
      breakdown,
      simulatedProfile: getSimulatedHourlyBusyProfile(location),
      ...insight,
    });
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC ASSETS
  // =========================================================================
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SmartPark server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SmartPark server:', err);
  process.exit(1);
});
