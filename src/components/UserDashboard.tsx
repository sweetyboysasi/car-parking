import {
  Calendar,
  CreditCard,
  Heart,
  LayoutDashboard,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import type {
  Booking,
  ParkingLocation,
  PublicUser,
  VehicleType,
} from '../shared/types';
import { AIAssistantPanel } from './AIAssistantPanel';

interface UserDashboardProps {
  user: PublicUser;
  token: string;
  bookings: Booking[];
  locations: ParkingLocation[];
  onRefreshBookings: () => Promise<void>;
  onUserUpdated: (user: PublicUser) => void;
  onSelectLocation: (loc: ParkingLocation) => void;
  onToggleFavorite: (locationId: string) => void;
}

export function UserDashboard({
  user,
  token,
  bookings,
  locations,
  onRefreshBookings,
  onUserUpdated,
  onSelectLocation,
  onToggleFavorite,
}: UserDashboardProps) {
  const [tab, setTab] = useState<
    'overview' | 'bookings' | 'favorites' | 'payments' | 'profile' | 'ai'
  >('overview');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Profile form state
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [vehiclePlate, setVehiclePlate] = useState(user.vehiclePlate);
  const [defaultVehicleType, setDefaultVehicleType] = useState<VehicleType>(
    user.defaultVehicleType
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const activeBookings = bookings.filter(
    (b) => b.status === 'Confirmed' || b.status === 'Pending'
  );
  const previousBookings = bookings.filter(
    (b) => b.status === 'Completed' || b.status === 'Cancelled'
  );
  const favoriteLocations = locations.filter((l) =>
    user.favorites.includes(l.id)
  );

  const handleCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    setActionMsg(null);
    try {
      await api.cancelBooking(token, bookingId);
      await onRefreshBookings();
      setActionMsg(`Booking ${bookingId} has been cancelled and your slot released.`);
    } catch (err) {
      setActionMsg(
        err instanceof Error ? err.message : 'Unable to cancel booking.'
      );
    } finally {
      setCancellingId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setActionMsg(null);
    try {
      const res = await api.updateMe(token, {
        name,
        phone,
        vehiclePlate,
        defaultVehicleType,
      });
      onUserUpdated(res.user);
      setActionMsg('Profile preferences updated.');
    } catch (err) {
      setActionMsg(
        err instanceof Error ? err.message : 'Failed to update profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const statusBadgeClass = (status: Booking['status']) => {
    switch (status) {
      case 'Confirmed':
        return 'text-emerald-400';
      case 'Pending':
        return 'text-amber-400';
      case 'Cancelled':
        return 'text-rose-400';
      case 'Completed':
      default:
        return 'text-blue-400';
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Welcome Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <p className="text-xs font-medium text-blue-400">Driver Workspace</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            Welcome back, {user.name}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {user.email} · Plate {user.vehiclePlate}
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-[#0B1528] p-1">
          {(
            [
              { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
              { id: 'bookings', label: 'Bookings', Icon: Calendar },
              { id: 'favorites', label: 'Favourites', Icon: Heart },
              { id: 'payments', label: 'Payments', Icon: CreditCard },
              { id: 'profile', label: 'Profile', Icon: UserIcon },
              { id: 'ai', label: 'AI Assistant', Icon: Sparkles },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {actionMsg && (
        <div className="mt-5 rounded-lg border border-blue-500/40 bg-blue-950/30 px-4 py-3 text-xs text-blue-200">
          {actionMsg}
        </div>
      )}

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-5">
              <p className="text-xs text-slate-400">Active & Upcoming</p>
              <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                {activeBookings.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-5">
              <p className="text-xs text-slate-400">Saved Favourites</p>
              <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                {favoriteLocations.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-5">
              <p className="text-xs text-slate-400">Total Demo Spend</p>
              <p className="mt-1 font-mono text-2xl font-bold text-blue-400 tabular-nums">
                $
                {bookings
                  .filter((b) => b.status !== 'Cancelled')
                  .reduce((sum, b) => sum + b.totalAmount, 0)
                  .toFixed(2)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-white">
                Active & Upcoming Reservations
              </h2>
              <button
                type="button"
                onClick={() => setTab('bookings')}
                className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                View full history
              </button>
            </div>

            {activeBookings.length === 0 ? (
              <p className="text-sm text-slate-400">
                No active bookings right now. Explore parking facilities to reserve a slot.
              </p>
            ) : (
              <div className="space-y-3">
                {activeBookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-[#060D1A] p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-blue-400">
                          {b.id}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className={`font-semibold ${statusBadgeClass(b.status)}`}>
                          {b.status}
                        </span>
                      </div>
                      <p className="mt-1 font-display text-base font-semibold text-white">
                        {b.locationName} — Slot {b.slotCode}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                        {b.date} at {b.startTime} ({b.durationHours}h) · {b.vehiclePlate}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-white tabular-nums">
                        ${b.totalAmount.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        disabled={cancellingId === b.id}
                        onClick={() => handleCancel(b.id)}
                        className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50 cursor-pointer whitespace-nowrap"
                      >
                        {cancellingId === b.id ? 'Cancelling...' : 'Cancel Booking'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: BOOKINGS HISTORY */}
      {tab === 'bookings' && (
        <div className="mt-6 space-y-6">
          {[
            { title: 'Upcoming & Active Bookings', list: activeBookings },
            { title: 'Previous & Cancelled Bookings', list: previousBookings },
          ].map((group) => (
            <div
              key={group.title}
              className="rounded-xl border border-slate-800 bg-[#0B1528] p-6"
            >
              <h2 className="font-display text-lg font-semibold text-white mb-4">
                {group.title}
              </h2>
              {group.list.length === 0 ? (
                <p className="text-xs text-slate-400">No records in this category.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="pb-3 pr-4 font-medium">Booking ID</th>
                        <th className="pb-3 pr-4 font-medium">Facility</th>
                        <th className="pb-3 pr-4 font-medium">Slot</th>
                        <th className="pb-3 pr-4 font-medium">Schedule</th>
                        <th className="pb-3 pr-4 font-medium">Status</th>
                        <th className="pb-3 pr-4 font-medium text-right">Amount</th>
                        <th className="pb-3 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {group.list.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-900/40">
                          <td className="py-3 pr-4 font-mono font-semibold text-blue-400">
                            {b.id}
                          </td>
                          <td className="py-3 pr-4 text-white">{b.locationName}</td>
                          <td className="py-3 pr-4 font-mono text-slate-200">{b.slotCode}</td>
                          <td className="py-3 pr-4 font-mono text-slate-300 tabular-nums">
                            {b.date} · {b.startTime} ({b.durationHours}h)
                          </td>
                          <td className={`py-3 pr-4 font-semibold ${statusBadgeClass(b.status)}`}>
                            {b.status}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono text-white tabular-nums">
                            ${b.totalAmount.toFixed(2)}
                          </td>
                          <td className="py-3 text-right">
                            {b.status === 'Confirmed' || b.status === 'Pending' ? (
                              <button
                                type="button"
                                disabled={cancellingId === b.id}
                                onClick={() => handleCancel(b.id)}
                                className="text-rose-400 hover:text-rose-300 font-medium cursor-pointer"
                              >
                                {cancellingId === b.id ? 'Cancelling...' : 'Cancel'}
                              </button>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB: FAVOURITE LOCATIONS */}
      {tab === 'favorites' && (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {favoriteLocations.length === 0 ? (
            <div className="col-span-full rounded-xl border border-slate-800 bg-[#0B1528] p-8 text-center text-sm text-slate-400">
              You have no saved favourite parking locations yet. Click the heart icon on any garage in Discover to save it.
            </div>
          ) : (
            favoriteLocations.map((loc) => (
              <div
                key={loc.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0B1528] p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-white">
                      {loc.name}
                    </h3>
                    <button
                      type="button"
                      aria-label={`Remove ${loc.name} from favourites`}
                      onClick={() => onToggleFavorite(loc.id)}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Heart className="h-4 w-4 fill-rose-500" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {loc.address} · {loc.city}
                  </p>
                  <p className="mt-2 font-mono text-sm font-semibold text-blue-400 tabular-nums">
                    ${loc.hourlyRate.toFixed(2)}/hr
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectLocation(loc)}
                  className="mt-4 w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
                >
                  Book Slot
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: PAYMENTS */}
      {tab === 'payments' && (
        <div className="mt-6 rounded-xl border border-slate-800 bg-[#0B1528] p-6">
          <h2 className="font-display text-lg font-semibold text-white mb-1">
            Demo Payment History & Receipts
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            All payment records reflect simulated demo checkout transactions.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-3 pr-4 font-medium">Transaction Ref</th>
                  <th className="pb-3 pr-4 font-medium">Booking ID</th>
                  <th className="pb-3 pr-4 font-medium">Method</th>
                  <th className="pb-3 pr-4 font-medium">Status</th>
                  <th className="pb-3 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 pr-4 font-mono text-slate-200">{b.transactionRef}</td>
                    <td className="py-3 pr-4 font-mono text-blue-400">{b.id}</td>
                    <td className="py-3 pr-4 text-slate-300">{b.paymentMethod}</td>
                    <td className="py-3 pr-4 text-slate-200">{b.paymentStatus}</td>
                    <td className="py-3 text-right font-mono font-semibold text-white tabular-nums">
                      ${b.totalAmount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: PROFILE SETTINGS */}
      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="mt-6 max-w-xl rounded-xl border border-slate-800 bg-[#0B1528] p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-white">
            Profile & Vehicle Settings
          </h2>
          <div>
            <label htmlFor="prof-name" className="block text-xs text-slate-400 mb-1">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs text-slate-400 mb-1">
              Phone Number
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-plate" className="block text-xs text-slate-400 mb-1">
                Vehicle License Plate
              </label>
              <input
                id="prof-plate"
                type="text"
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2 font-mono text-sm uppercase text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prof-veh" className="block text-xs text-slate-400 mb-1">
                Default Vehicle Type
              </label>
              <select
                id="prof-veh"
                value={defaultVehicleType}
                onChange={(e) => setDefaultVehicleType(e.target.value as VehicleType)}
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="sedan">Sedan</option>
                <option value="suv">SUV</option>
                <option value="ev">Electric Vehicle</option>
                <option value="compact">Compact</option>
                <option value="motorcycle">Two-Wheeler</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      )}

      {/* TAB: AI ASSISTANT */}
      {tab === 'ai' && (
        <div className="mt-6">
          <AIAssistantPanel
            locations={locations}
            onSelectLocation={onSelectLocation}
            compact
          />
        </div>
      )}
    </div>
  );
}
