import {
  BarChart3,
  Building2,
  CalendarCheck,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type {
  AdminOverviewData,
  Booking,
  BookingStatus,
  ParkingLocation,
  PublicUser,
} from '../shared/types';

interface AdminDashboardProps {
  token: string;
  locations: ParkingLocation[];
  onLocationsChanged: () => Promise<void>;
}

export function AdminDashboard({
  token,
  locations,
  onLocationsChanged,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<'analytics' | 'locations' | 'bookings' | 'users'>(
    'analytics'
  );
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add/Edit Location Modal Form state
  const [showLocForm, setShowLocForm] = useState(false);
  const [editingLocId, setEditingLocId] = useState<string | null>(null);
  const [locName, setLocName] = useState('');
  const [locCity, setLocCity] = useState('Metro City');
  const [locArea, setLocArea] = useState('');
  const [locLandmark, setLocLandmark] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locHours, setLocHours] = useState('24 Hours');
  const [locRate, setLocRate] = useState(5.5);
  const [locDistance, setLocDistance] = useState(1.2);
  const [locSlots, setLocSlots] = useState(16);
  const [locFacilities, setLocFacilities] = useState('Covered, EV Charging, 24/7 CCTV');
  const [locDesc, setLocDesc] = useState('');
  const [savingLoc, setSavingLoc] = useState(false);

  const loadAdminData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, bk, us] = await Promise.all([
        api.getAdminOverview(token),
        api.getAdminBookings(token),
        api.getAdminUsers(token),
      ]);
      setOverview(ov);
      setBookings(bk.bookings);
      setUsers(us.users);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load admin console data.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [token]);

  const openCreateForm = () => {
    setEditingLocId(null);
    setLocName('');
    setLocCity('Metro City');
    setLocArea('');
    setLocLandmark('');
    setLocAddress('');
    setLocHours('24 Hours');
    setLocRate(5.5);
    setLocDistance(1.2);
    setLocSlots(16);
    setLocFacilities('Covered, EV Charging, 24/7 CCTV');
    setLocDesc('');
    setShowLocForm(true);
  };

  const openEditForm = (loc: ParkingLocation) => {
    setEditingLocId(loc.id);
    setLocName(loc.name);
    setLocCity(loc.city);
    setLocArea(loc.area);
    setLocLandmark(loc.landmark);
    setLocAddress(loc.address);
    setLocHours(loc.openingHours);
    setLocRate(loc.hourlyRate);
    setLocDistance(loc.distanceKm);
    setLocSlots(loc.slots.length);
    setLocFacilities(loc.facilities.join(', '));
    setLocDesc(loc.description);
    setShowLocForm(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLoc(true);
    setError(null);
    setNotice(null);
    const parsedFacilities = locFacilities
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editingLocId) {
        await api.updateLocation(token, editingLocId, {
          name: locName,
          city: locCity,
          area: locArea,
          landmark: locLandmark,
          address: locAddress,
          openingHours: locHours,
          hourlyRate: Number(locRate),
          facilities: parsedFacilities,
          description: locDesc,
        });
        setNotice(`Updated "${locName}".`);
      } else {
        await api.createLocation(token, {
          name: locName,
          city: locCity,
          area: locArea,
          landmark: locLandmark || locArea,
          address: locAddress,
          openingHours: locHours,
          hourlyRate: Number(locRate),
          distanceKm: Number(locDistance),
          facilities: parsedFacilities,
          description: locDesc,
          totalSlots: Number(locSlots),
        });
        setNotice(`Added parking facility "${locName}".`);
      }
      setShowLocForm(false);
      await onLocationsChanged();
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save location.');
    } finally {
      setSavingLoc(false);
    }
  };

  const handleDeleteLocation = async (loc: ParkingLocation) => {
    setError(null);
    setNotice(null);
    try {
      await api.deleteLocation(token, loc.id);
      setNotice(`Removed "${loc.name}" from active facilities.`);
      await onLocationsChanged();
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete location.');
    }
  };

  const handleBookingStatusChange = async (
    bookingId: string,
    status: BookingStatus
  ) => {
    setError(null);
    setNotice(null);
    try {
      await api.updateAdminBookingStatus(token, bookingId, status);
      setNotice(`Updated booking ${bookingId} status to ${status}.`);
      await onLocationsChanged();
      await loadAdminData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update booking status.'
      );
    }
  };

  const handleRoleToggle = async (target: PublicUser) => {
    setError(null);
    setNotice(null);
    const nextRole = target.role === 'admin' ? 'user' : 'admin';
    try {
      await api.updateUserRole(token, target.id, nextRole);
      setNotice(`Updated ${target.name} role to ${nextRole}.`);
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    }
  };

  if (loading && !overview) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-4">
        <div className="h-10 w-64 animate-pulse rounded bg-slate-800" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-900" />
          ))}
        </div>
      </div>
    );
  }

  const maxDailyRevenue = Math.max(
    1,
    ...(overview?.dailyRevenueSeries.map((d) => d.revenue) ?? [1])
  );
  const maxLocRevenue = Math.max(
    1,
    ...(overview?.revenueByLocation.map((l) => l.revenue) ?? [1])
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <p className="text-xs font-medium text-blue-400">Administrator Console</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            Operations & Analytics
          </h1>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-[#0B1528] p-1">
          {(
            [
              { id: 'analytics', label: 'Analytics & Reports', Icon: BarChart3 },
              { id: 'locations', label: 'Parking Locations', Icon: Building2 },
              { id: 'bookings', label: 'Bookings', Icon: CalendarCheck },
              { id: 'users', label: 'Users', Icon: Users },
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

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="mt-5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {/* KPI SUMMARY STRIP */}
      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-4">
            <p className="text-xs text-slate-400">Parking Locations</p>
            <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
              {overview.metrics.totalLocations}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-4">
            <p className="text-xs text-slate-400">Registered Users</p>
            <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
              {overview.metrics.totalUsers}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-4">
            <p className="text-xs text-slate-400">Total Bookings</p>
            <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
              {overview.metrics.totalBookings}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-4">
            <p className="text-xs text-slate-400">Available / Occupied Slots</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-400 tabular-nums">
              {overview.metrics.availableSlots}
              <span className="text-slate-500"> / </span>
              <span className="text-amber-400">{overview.metrics.occupiedSlots}</span>
            </p>
          </div>
          <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-800 bg-[#0B1528] p-4">
            <p className="text-xs text-slate-400">Demo Revenue</p>
            <p className="mt-1 font-mono text-2xl font-bold text-blue-400 tabular-nums">
              ${overview.metrics.totalRevenue.toFixed(2)}
            </p>
          </div>
        </div>
      )}

      {/* TAB: ANALYTICS */}
      {tab === 'analytics' && overview && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 6-day Revenue Bar Chart */}
          <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0B1528] p-6">
            <h2 className="font-display text-base font-semibold text-white">
              Revenue Analytics (Demo Baseline + Live Bookings)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Daily simulated platform revenue across active and completed bookings.
            </p>

            <div className="mt-6 grid grid-cols-6 gap-3 items-end h-48">
              {overview.dailyRevenueSeries.map((item) => {
                const heightPct = Math.max(10, (item.revenue / maxDailyRevenue) * 100);
                return (
                  <div
                    key={item.label}
                    className="flex h-full flex-col items-center justify-end gap-2"
                  >
                    <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                      ${item.revenue.toFixed(0)}
                    </span>
                    <div
                      className="w-full max-w-[44px] rounded-t-md bg-blue-600/85 hover:bg-blue-500 transition-colors"
                      style={{ height: `${heightPct * 0.72}%` }}
                    />
                    <span className="text-xs text-slate-400">{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Status Breakdown + Revenue by Location */}
          <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0B1528] p-6 space-y-6">
            <div>
              <h2 className="font-display text-base font-semibold text-white mb-3">
                Booking Status Distribution
              </h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                {(['Confirmed', 'Pending', 'Completed', 'Cancelled'] as const).map(
                  (status) => (
                    <div
                      key={status}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#060D1A] px-3 py-2.5"
                    >
                      <span className="text-slate-300">{status}</span>
                      <span className="font-mono font-bold text-white tabular-nums">
                        {overview.statusCounts[status] ?? 0}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-white mb-3">
                Revenue by Facility
              </h3>
              <div className="space-y-2.5">
                {overview.revenueByLocation.map((loc) => (
                  <div key={loc.locationId} className="space-y-1 text-xs">
                    <div className="flex justify-between text-slate-300">
                      <span className="truncate max-w-[210px]">{loc.name}</span>
                      <span className="font-mono text-white tabular-nums">
                        ${loc.revenue.toFixed(2)} ({loc.bookings})
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-blue-500"
                        style={{
                          width: `${Math.max(4, (loc.revenue / maxLocRevenue) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: MANAGE LOCATIONS */}
      {tab === 'locations' && (
        <div className="mt-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">
              Manage Parking Locations ({locations.length})
            </h2>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Parking Space
            </button>
          </div>

          {showLocForm && (
            <form
              onSubmit={handleSaveLocation}
              className="rounded-xl border border-blue-500/40 bg-[#0B1528] p-6 space-y-4"
            >
              <h3 className="font-display text-base font-semibold text-white">
                {editingLocId ? 'Edit Parking Facility' : 'Add New Parking Facility'}
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="loc-name" className="block text-xs text-slate-400 mb-1">
                    Facility Name
                  </label>
                  <input
                    id="loc-name"
                    type="text"
                    required
                    value={locName}
                    onChange={(e) => setLocName(e.target.value)}
                    placeholder="Northside Innovation Garage"
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="loc-city" className="block text-xs text-slate-400 mb-1">
                    City
                  </label>
                  <input
                    id="loc-city"
                    type="text"
                    required
                    value={locCity}
                    onChange={(e) => setLocCity(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="loc-area" className="block text-xs text-slate-400 mb-1">
                    Area / District
                  </label>
                  <input
                    id="loc-area"
                    type="text"
                    required
                    value={locArea}
                    onChange={(e) => setLocArea(e.target.value)}
                    placeholder="Midtown West"
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="loc-landmark" className="block text-xs text-slate-400 mb-1">
                    Nearby Landmark
                  </label>
                  <input
                    id="loc-landmark"
                    type="text"
                    value={locLandmark}
                    onChange={(e) => setLocLandmark(e.target.value)}
                    placeholder="Science Museum"
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="loc-addr" className="block text-xs text-slate-400 mb-1">
                    Street Address
                  </label>
                  <input
                    id="loc-addr"
                    type="text"
                    required
                    value={locAddress}
                    onChange={(e) => setLocAddress(e.target.value)}
                    placeholder="500 Northline Blvd"
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="loc-rate" className="block text-xs text-slate-400 mb-1">
                    Hourly Rate ($)
                  </label>
                  <input
                    id="loc-rate"
                    type="number"
                    min={1}
                    step={0.5}
                    required
                    value={locRate}
                    onChange={(e) => setLocRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="loc-hours" className="block text-xs text-slate-400 mb-1">
                    Opening Hours
                  </label>
                  <input
                    id="loc-hours"
                    type="text"
                    value={locHours}
                    onChange={(e) => setLocHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                {!editingLocId && (
                  <div>
                    <label htmlFor="loc-slots" className="block text-xs text-slate-400 mb-1">
                      Total Slots
                    </label>
                    <input
                      id="loc-slots"
                      type="number"
                      min={8}
                      max={32}
                      value={locSlots}
                      onChange={(e) => setLocSlots(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                )}
                <div className="sm:col-span-3">
                  <label htmlFor="loc-fac" className="block text-xs text-slate-400 mb-1">
                    Facilities (comma separated)
                  </label>
                  <input
                    id="loc-fac"
                    type="text"
                    value={locFacilities}
                    onChange={(e) => setLocFacilities(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="loc-desc" className="block text-xs text-slate-400 mb-1">
                    Description
                  </label>
                  <input
                    id="loc-desc"
                    type="text"
                    value={locDesc}
                    onChange={(e) => setLocDesc(e.target.value)}
                    placeholder="Covered architectural facility with EV charging."
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLocForm(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLoc}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
                >
                  {savingLoc ? 'Saving...' : editingLocId ? 'Update Facility' : 'Create Facility'}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0B1528] p-5">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-3 pr-4 font-medium">Facility</th>
                  <th className="pb-3 pr-4 font-medium">City / Area</th>
                  <th className="pb-3 pr-4 font-medium text-right">Rate</th>
                  <th className="pb-3 pr-4 font-medium text-right">Available / Total</th>
                  <th className="pb-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {locations.map((loc) => (
                  <tr key={loc.id} className="hover:bg-slate-900/40">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-white">{loc.name}</p>
                      <p className="text-[11px] text-slate-400">{loc.address}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-300">
                      {loc.city} · {loc.area}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-white tabular-nums">
                      ${loc.hourlyRate.toFixed(2)}/hr
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-emerald-400 tabular-nums">
                      {loc.availableSlots ?? loc.slots.filter((s) => !s.baseOccupied).length}/
                      {loc.slots.length}
                    </td>
                    <td className="py-3 text-right space-x-2">
                      <button
                        type="button"
                        aria-label={`Edit ${loc.name}`}
                        onClick={() => openEditForm(loc)}
                        className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 text-slate-300 hover:text-white cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${loc.name}`}
                        onClick={() => handleDeleteLocation(loc)}
                        className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2.5 py-1 text-rose-300 hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: MANAGE BOOKINGS */}
      {tab === 'bookings' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-800 bg-[#0B1528] p-5">
          <h2 className="font-display text-lg font-semibold text-white mb-4">
            All Booking Records ({bookings.length})
          </h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="pb-3 pr-4 font-medium">ID</th>
                <th className="pb-3 pr-4 font-medium">Driver</th>
                <th className="pb-3 pr-4 font-medium">Facility & Slot</th>
                <th className="pb-3 pr-4 font-medium">Schedule</th>
                <th className="pb-3 pr-4 font-medium text-right">Total</th>
                <th className="pb-3 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {bookings.map((b) => (
                <tr key={b.id} className="hover:bg-slate-900/40">
                  <td className="py-3 pr-4 font-mono font-semibold text-blue-400">{b.id}</td>
                  <td className="py-3 pr-4">
                    <p className="text-white">{b.userName}</p>
                    <p className="text-[11px] text-slate-400">{b.userEmail}</p>
                  </td>
                  <td className="py-3 pr-4 text-slate-200">
                    {b.locationName} · <span className="font-mono">{b.slotCode}</span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-300 tabular-nums">
                    {b.date} {b.startTime} ({b.durationHours}h)
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-white tabular-nums">
                    ${b.totalAmount.toFixed(2)}
                  </td>
                  <td className="py-3 text-right">
                    <select
                      aria-label={`Change status for booking ${b.id}`}
                      value={b.status}
                      onChange={(e) =>
                        handleBookingStatusChange(b.id, e.target.value as BookingStatus)
                      }
                      className="rounded border border-slate-700 bg-[#060D1A] px-2 py-1 text-xs text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="Confirmed">Confirmed</option>
                      <option value="Pending">Pending</option>
                      <option value="Completed">Completed</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: MANAGE USERS */}
      {tab === 'users' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-800 bg-[#0B1528] p-5">
          <h2 className="font-display text-lg font-semibold text-white mb-4">
            Registered Users ({users.length})
          </h2>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="pb-3 pr-4 font-medium">Name</th>
                <th className="pb-3 pr-4 font-medium">Email</th>
                <th className="pb-3 pr-4 font-medium">Vehicle Plate</th>
                <th className="pb-3 pr-4 font-medium">Role</th>
                <th className="pb-3 font-medium text-right">Access Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-900/40">
                  <td className="py-3 pr-4 font-semibold text-white">{u.name}</td>
                  <td className="py-3 pr-4 text-slate-300">{u.email}</td>
                  <td className="py-3 pr-4 font-mono text-slate-300">{u.vehiclePlate}</td>
                  <td className="py-3 pr-4 font-mono text-blue-400">{u.role}</td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleRoleToggle(u)}
                      className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-200 hover:border-blue-500 cursor-pointer"
                    >
                      {u.role === 'admin' ? 'Demote to User' : 'Promote to Admin'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
