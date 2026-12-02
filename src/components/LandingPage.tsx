import {
  ArrowRight,
  Calendar,
  Car,
  Clock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import type { ParkingLocation, VehicleType } from '../shared/types';
import type { AppView } from './Navbar';

interface LandingPageProps {
  locations: ParkingLocation[];
  onQuickSearch: (params: {
    query: string;
    date: string;
    startTime: string;
    vehicleType: VehicleType;
  }) => void;
  onSelectLocation: (location: ParkingLocation) => void;
  onNavigate: (view: AppView) => void;
}

const TESTIMONIALS = [
  {
    quote:
      'Cutting our daily office commute circling time from 18 minutes to under 90 seconds transformed how our engineering team uses the Tech Valley campus garage.',
    name: 'Rohan Deshmukh',
    role: 'Fleet Operations Lead',
    organization: 'Vanguard Mobility Systems',
  },
  {
    quote:
      'The natural language search found a covered EV charging bay within walking distance of the railway concourse at half the terminal rate.',
    name: 'Elena Vance',
    role: 'Senior Transit Planner',
    organization: 'Metro Rail Advisory',
  },
  {
    quote:
      'Booking validation prevents slot collisions automatically, and having instant digital gate receipts keeps expense reconciliation effortless.',
    name: 'David Morales',
    role: 'Regional Logistics Director',
    organization: 'Harbor Logistics Group',
  },
];

export function LandingPage({
  locations,
  onQuickSearch,
  onSelectLocation,
  onNavigate,
}: LandingPageProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [query, setQuery] = useState('');
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState('10:00');
  const [vehicleType, setVehicleType] = useState<VehicleType>('sedan');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch({ query, date, startTime, vehicleType });
  };

  const featured = locations.slice(0, 3);
  const totalSimulatedSlots = locations.reduce(
    (sum, l) => sum + (l.totalSlots ?? l.slots.length),
    0
  );

  return (
    <div className="bg-[#060D1A] text-slate-100">
      {/* HERO SECTION */}
      <section className="relative border-b border-slate-800/80">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <p className="text-xs font-medium tracking-wide text-blue-400">
                  AEX Xenora Technologies · Smart Mobility Platform
                </p>
                <h1
                  className="mt-4 font-display font-bold tracking-tight text-white leading-[1.08]"
                  style={{
                    fontSize: 'clamp(2.25rem, 4vw, 3.6rem)',
                    textWrap: 'balance',
                  }}
                >
                  Find Your Perfect Parking Spot, Smarter.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
                  Discover verified parking garages across city hubs, compare hourly rates,
                  inspect interactive bay maps, reserve your exact slot, and plan arrivals
                  with Gemini-assisted parking intelligence.
                </p>
              </div>

              {/* Integrated Hero Search Bar */}
              <form
                onSubmit={handleSubmit}
                className="mt-8 rounded-xl border border-slate-800 bg-[#0B1528] p-4 shadow-sm"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="hero-location"
                      className="block text-xs font-medium text-slate-400 mb-1.5"
                    >
                      City, Area, or Landmark
                    </label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="hero-location"
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="e.g. Railway Station, Downtown, Airport, Tech Valley"
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060D1A] py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="hero-date"
                      className="block text-xs font-medium text-slate-400 mb-1.5"
                    >
                      Date
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="hero-date"
                        type="date"
                        value={date}
                        min={today}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060D1A] py-2.5 pl-9 pr-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="hero-time"
                      className="block text-xs font-medium text-slate-400 mb-1.5"
                    >
                      Arrival Time
                    </label>
                    <div className="relative">
                      <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="hero-time"
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060D1A] py-2.5 pl-9 pr-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="hero-vehicle"
                      className="block text-xs font-medium text-slate-400 mb-1.5"
                    >
                      Vehicle Type
                    </label>
                    <div className="relative">
                      <Car className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <select
                        id="hero-vehicle"
                        value={vehicleType}
                        onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                        className="w-full rounded-lg border border-slate-700/80 bg-[#060D1A] py-2.5 pl-9 pr-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      >
                        <option value="sedan">Sedan (Standard)</option>
                        <option value="suv">SUV / Crossover</option>
                        <option value="ev">Electric Vehicle</option>
                        <option value="compact">Compact Hatchback</option>
                        <option value="motorcycle">Two-Wheeler</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Search className="h-4 w-4" />
                      Search Parking
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* Hero Architectural Image */}
            <div className="lg:col-span-6">
              <div className="relative h-72 sm:h-96 lg:h-full overflow-hidden rounded-xl border border-slate-800 bg-[#0B1528]">
                <img
                  src="/src/assets/images/hero_smart_garage_1796192203369.jpg"
                  alt="Modern SmartPark facility with cobalt blue bay guidance lighting"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060D1A]/85 via-[#060D1A]/20 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-blue-300">
                      Interactive Bay Reservations
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold text-white">
                      Guaranteed Slot Lock · Instant Digital Gate Pass
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('ai')}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-600/80 bg-[#060D1A]/85 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-sm hover:border-blue-500 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-blue-400" />
                    Ask AI Assistant
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Platform Statistics Strip (full-width below split) */}
          <div className="mt-10 grid grid-cols-2 gap-4 border-t border-slate-800/80 pt-8 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800/90 bg-[#0B1528] p-4">
              <p className="text-xs text-slate-400">Managed Facilities</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                {locations.length} Hubs
              </p>
            </div>
            <div className="rounded-xl border border-slate-800/90 bg-[#0B1528] p-4">
              <p className="text-xs text-slate-400">Mapped Parking Bays</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                {totalSimulatedSlots} Bays
              </p>
            </div>
            <div className="rounded-xl border border-slate-800/90 bg-[#0B1528] p-4">
              <p className="text-xs text-slate-400">Double-Booking Rate</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-blue-400 tabular-nums">
                0.0%
              </p>
            </div>
            <div className="rounded-xl border border-slate-800/90 bg-[#0B1528] p-4">
              <p className="text-xs text-slate-400">Average Checkout Time</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                24 sec
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURED PARKING LOCATIONS */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Featured Parking Locations
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Demo facility inventory with simulated bay availability across key city districts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            View all locations
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {featured.map((loc) => {
            const avail =
              loc.availableSlots ?? loc.slots.filter((s) => !s.baseOccupied).length;
            return (
              <article
                key={loc.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0B1528] transition-colors hover:border-slate-700"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                  <img
                    src={loc.imageUrl}
                    alt={loc.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#060D1A]/80 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-slate-200">
                    <span>{loc.city} · {loc.area}</span>
                    <span className="font-mono font-semibold text-white tabular-nums">
                      ${loc.hourlyRate.toFixed(2)}/hr
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-white">
                      {loc.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      {loc.address} · {loc.distanceKm} km from center
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300 line-clamp-2">
                      {loc.description}
                    </p>
                    <p className="mt-3 text-xs text-slate-400">
                      {loc.facilities.slice(0, 3).join(' · ')}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-4">
                    <span className="font-mono text-xs text-emerald-400 tabular-nums">
                      {avail} simulated slots open
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectLocation(loc)}
                      className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Select Slot
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* HOW IT WORKS & AI BENEFITS */}
      <section className="border-y border-slate-800/80 bg-[#081122]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            {/* How it works */}
            <div className="lg:col-span-6">
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                How SmartPark Works
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Reserve a verified space in four clear steps without gate surprises.
              </p>

              <div className="mt-8 space-y-6">
                {[
                  {
                    step: '01. Discover Nearby Hubs',
                    desc: 'Search by district, railway station, airport, or natural language prompt to compare distances, EV charging, and hourly rates.',
                  },
                  {
                    step: '02. Pick Your Exact Slot',
                    desc: 'Inspect the interactive bay map and select an open Standard, EV, Compact, or Accessible slot for your arrival window.',
                  },
                  {
                    step: '03. Transparent Cost & Demo Checkout',
                    desc: 'Review itemized base charges, vehicle multipliers, and taxes before confirming via UPI, Card, or Pay at Gate.',
                  },
                  {
                    step: '04. Instant Booking Pass',
                    desc: 'Receive a unique SP-XXXXXX booking ID, transaction reference, and one-click management inside your dashboard.',
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="border-b border-slate-800/80 pb-5 last:border-b-0 last:pb-0"
                  >
                    <h3 className="font-display text-base font-semibold text-white">
                      {item.step}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* AI Benefits Bento */}
            <div className="lg:col-span-6">
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                AI-Powered Parking Intelligence
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Server-side Gemini integration with transparent fallbacks when offline.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2 rounded-xl border border-slate-800 bg-[#0B1528] p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-blue-400">
                    <Sparkles className="h-4 w-4" />
                    Natural Language Parking Discovery
                  </div>
                  <p className="mt-2 text-sm text-slate-300">
                    Type plain sentences like &ldquo;Find affordable parking near the railway
                    station for three hours&rdquo; and SmartPark translates intent into
                    ranked facilities and budget filters.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-5">
                  <h3 className="font-display text-base font-semibold text-white">
                    Smart Cost & Peak Estimator
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    Combines exact vehicle-type pricing with simulated hourly occupancy
                    forecasts to help you avoid peak arrival bottlenecks.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-5">
                  <h3 className="font-display text-base font-semibold text-white">
                    Travel & Destination Guide
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    Ask the conversational assistant about transit links, EV bays, or
                    walk-times near landmarks before leaving home.
                  </p>
                </div>

                <div className="sm:col-span-2 flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0B1528] p-5">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="h-5 w-5 text-blue-400 shrink-0" />
                    <p className="text-xs text-slate-300">
                      Server-side slot conflict detection guarantees zero double bookings on overlapping arrival windows.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('ai')}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:border-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open AI Suite
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="font-display text-2xl font-bold tracking-tight text-white">
          Trusted by Daily Commuters and Fleet Teams
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <blockquote
              key={t.name}
              className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0B1528] p-6"
            >
              <p className="text-sm leading-relaxed text-slate-300">
                &ldquo;{t.quote}&rdquo;
              </p>
              <footer className="mt-5 border-t border-slate-800/80 pt-4">
                <p className="text-sm font-semibold text-white">{t.name}</p>
                <p className="text-xs text-slate-400">
                  {t.role} · {t.organization}
                </p>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-slate-800/80 bg-[#040914]">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <p className="font-display text-base font-bold text-white">SmartPark</p>
            <p className="mt-1 text-xs text-slate-400">
              AI-Powered Smart Car Parking Booking Platform · AEX Xenora Technologies Internship Portfolio Project
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Demo inventory and simulated bay forecasts are provided for demonstration; payments run in simulated demo mode.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => onNavigate('search')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Find Parking
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              AI Assistant
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Driver Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Admin Console
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
