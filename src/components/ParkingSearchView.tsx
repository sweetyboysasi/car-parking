import {
  Clock,
  Heart,
  List,
  Map as MapIcon,
  MapPin,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '../api/client';
import { filterAndSortLocations } from '../shared/parkingLogic';
import type {
  NaturalSearchResult,
  ParkingLocation,
  SearchFilters,
} from '../shared/types';

interface ParkingSearchViewProps {
  locations: ParkingLocation[];
  loading: boolean;
  initialQuery?: string;
  favorites: string[];
  isAuthenticated: boolean;
  onToggleFavorite: (locationId: string) => void;
  onSelectLocation: (location: ParkingLocation) => void;
  onRequireAuth: () => void;
}

const FACILITY_OPTIONS = [
  'EV Charging',
  'Covered',
  '24/7 CCTV',
  'Valet',
  'Accessible',
];

export function ParkingSearchView({
  locations,
  loading,
  initialQuery = '',
  favorites,
  isAuthenticated,
  onToggleFavorite,
  onSelectLocation,
  onRequireAuth,
}: ParkingSearchViewProps) {
  const [filters, setFilters] = useState<SearchFilters>({
    query: initialQuery,
    city: 'all',
    maxPrice: 15,
    maxDistanceKm: 15,
    minAvailableSlots: 0,
    facilities: [],
    sortBy: 'recommended',
  });

  const [viewMode, setViewMode] = useState<'split' | 'list' | 'map'>('split');
  const [selectedMapLocId, setSelectedMapLocId] = useState<string>(
    locations[0]?.id ?? ''
  );

  // Natural Language Search state
  const [nlQuery, setNlQuery] = useState('');
  const [nlLoading, setNlLoading] = useState(false);
  const [nlError, setNlError] = useState<string | null>(null);
  const [nlResult, setNlResult] = useState<NaturalSearchResult | null>(null);

  const cities = useMemo(() => {
    const set = new Set(locations.map((l) => l.city));
    return ['all', ...Array.from(set)];
  }, [locations]);

  const filteredLocations = useMemo(() => {
    const base = filterAndSortLocations(locations, filters);
    if (nlResult && nlResult.recommendedLocationIds.length > 0 && !filters.query) {
      const rankMap = new Map(
        nlResult.recommendedLocationIds.map((id, index) => [id, index])
      );
      return [...base].sort((a, b) => {
        const ra = rankMap.get(a.id) ?? 999;
        const rb = rankMap.get(b.id) ?? 999;
        return ra - rb;
      });
    }
    return base;
  }, [locations, filters, nlResult]);

  const activeMapLocation =
    filteredLocations.find((l) => l.id === selectedMapLocId) ??
    filteredLocations[0] ??
    null;

  const toggleFacility = (facility: string) => {
    setFilters((prev) => {
      const exists = prev.facilities.includes(facility);
      return {
        ...prev,
        facilities: exists
          ? prev.facilities.filter((f) => f !== facility)
          : [...prev.facilities, facility],
      };
    });
  };

  const resetFilters = () => {
    setFilters({
      query: '',
      city: 'all',
      maxPrice: 15,
      maxDistanceKm: 15,
      minAvailableSlots: 0,
      facilities: [],
      sortBy: 'recommended',
    });
    setNlResult(null);
    setNlQuery('');
    setNlError(null);
  };

  const handleNaturalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlQuery.trim()) return;
    setNlLoading(true);
    setNlError(null);
    try {
      const res = await api.naturalLanguageSearch(nlQuery.trim());
      setNlResult(res);
      setFilters((prev) => ({
        ...prev,
        query: res.extractedFilters.query ?? '',
        maxPrice: res.extractedFilters.maxPrice ?? 15,
        facilities: res.extractedFilters.facilities ?? [],
        sortBy: res.extractedFilters.sortBy ?? 'recommended',
      }));
      if (res.recommendedLocationIds[0]) {
        setSelectedMapLocId(res.recommendedLocationIds[0]);
      }
    } catch (err) {
      setNlError(err instanceof Error ? err.message : 'Unable to run natural search.');
    } finally {
      setNlLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header + Natural Language Search */}
      <div className="flex flex-col gap-6 border-b border-slate-800/80 pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Smart Parking Discovery
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Compare simulated bay availability, hourly pricing, and facilities across city districts.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B1528] p-1">
            {(
              [
                { id: 'split', label: 'Split View', Icon: MapIcon },
                { id: 'list', label: 'List', Icon: List },
                { id: 'map', label: 'Map', Icon: MapPin },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Natural Language Search Bar */}
        <form
          onSubmit={handleNaturalSearch}
          className="rounded-xl border border-slate-800 bg-[#0B1528] p-4"
        >
          <label
            htmlFor="nl-search-input"
            className="flex items-center gap-2 text-xs font-medium text-blue-400 mb-2"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Natural Language AI Search
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="nl-search-input"
              type="text"
              value={nlQuery}
              onChange={(e) => setNlQuery(e.target.value)}
              placeholder='Try: "Find affordable parking near the railway station for three hours"'
              className="flex-1 rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={nlLoading || !nlQuery.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {nlLoading ? 'Analyzing...' : 'Smart Search'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setNlQuery('Find affordable parking near the railway station for three hours')
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-slate-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                Sample Query
              </button>
            </div>
          </div>

          {nlError && (
            <p className="mt-2 text-xs text-rose-400" role="alert">
              {nlError}
            </p>
          )}

          {nlResult && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#060D1A] px-3.5 py-2.5 text-xs">
              <div className="text-slate-200">
                <span className="font-semibold text-blue-400">
                  {nlResult.source === 'gemini' ? 'Gemini AI Match' : 'Offline Smart Filter'}:
                </span>{' '}
                {nlResult.summary}
                {nlResult.fallbackReason && (
                  <span className="ml-2 text-slate-400">({nlResult.fallbackReason})</span>
                )}
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>
          )}
        </form>

        {/* Structured Filters */}
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-[#0B1528] p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="filter-keyword"
              className="block text-xs font-medium text-slate-400 mb-1.5"
            >
              Keyword / Landmark
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="filter-keyword"
                type="text"
                value={filters.query}
                onChange={(e) => setFilters((p) => ({ ...p, query: e.target.value }))}
                placeholder="Area, hub, or street"
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="filter-city"
              className="block text-xs font-medium text-slate-400 mb-1.5"
            >
              City District
            </label>
            <select
              id="filter-city"
              value={filters.city}
              onChange={(e) => setFilters((p) => ({ ...p, city: e.target.value }))}
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c === 'all' ? 'All Cities' : c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-price"
              className="flex justify-between text-xs font-medium text-slate-400 mb-1.5"
            >
              <span>Max Rate</span>
              <span className="font-mono text-white tabular-nums">${filters.maxPrice}/hr</span>
            </label>
            <input
              id="filter-price"
              type="range"
              min={3}
              max={15}
              step={0.5}
              value={filters.maxPrice}
              onChange={(e) =>
                setFilters((p) => ({ ...p, maxPrice: Number(e.target.value) }))
              }
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          <div>
            <label
              htmlFor="filter-distance"
              className="flex justify-between text-xs font-medium text-slate-400 mb-1.5"
            >
              <span>Max Distance</span>
              <span className="font-mono text-white tabular-nums">{filters.maxDistanceKm} km</span>
            </label>
            <input
              id="filter-distance"
              type="range"
              min={1}
              max={15}
              step={0.5}
              value={filters.maxDistanceKm}
              onChange={(e) =>
                setFilters((p) => ({ ...p, maxDistanceKm: Number(e.target.value) }))
              }
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          <div>
            <label
              htmlFor="filter-sort"
              className="block text-xs font-medium text-slate-400 mb-1.5"
            >
              Sort By
            </label>
            <select
              id="filter-sort"
              value={filters.sortBy}
              onChange={(e) =>
                setFilters((p) => ({
                  ...p,
                  sortBy: e.target.value as SearchFilters['sortBy'],
                }))
              }
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="recommended">Recommended</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="distance_asc">Nearest First</option>
              <option value="availability_desc">Most Open Slots</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/70">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400 mr-1">Facilities:</span>
              {FACILITY_OPTIONS.map((fac) => {
                const active = filters.facilities.includes(fac);
                return (
                  <button
                    key={fac}
                    type="button"
                    onClick={() => toggleFacility(fac)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-700 bg-[#060D1A] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {fac}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="font-mono tabular-nums">
                {filteredLocations.length} of {locations.length} facilities
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                Reset all
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results Area */}
      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-64 animate-pulse rounded-xl border border-slate-800 bg-[#0B1528]"
            />
          ))}
        </div>
      ) : filteredLocations.length === 0 ? (
        <div className="mt-10 rounded-xl border border-slate-800 bg-[#0B1528] p-10 text-center">
          <p className="font-display text-lg font-semibold text-white">
            No matching parking facilities found
          </p>
          <p className="mt-2 text-sm text-slate-400">
            Try increasing your maximum hourly price, widening distance, or clearing facility filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
          >
            Reset Search Filters
          </button>
        </div>
      ) : (
        <div
          className={`mt-8 grid gap-6 ${
            viewMode === 'split'
              ? 'grid-cols-1 lg:grid-cols-12'
              : 'grid-cols-1'
          }`}
        >
          {/* Facility Cards Column */}
          {viewMode !== 'map' && (
            <div
              className={
                viewMode === 'split'
                  ? 'lg:col-span-7 space-y-5'
                  : 'grid grid-cols-1 gap-6 md:grid-cols-2'
              }
            >
              {filteredLocations.map((loc) => {
                const avail =
                  loc.availableSlots ?? loc.slots.filter((s) => !s.baseOccupied).length;
                const total = loc.totalSlots ?? loc.slots.length;
                const isFav = favorites.includes(loc.id);
                const isSelected = activeMapLocation?.id === loc.id;

                return (
                  <article
                    key={loc.id}
                    onMouseEnter={() => setSelectedMapLocId(loc.id)}
                    className={`flex flex-col overflow-hidden rounded-xl border bg-[#0B1528] transition-colors sm:flex-row ${
                      isSelected ? 'border-blue-500/70' : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="relative h-48 w-full shrink-0 bg-slate-900 sm:h-auto sm:w-52">
                      <img
                        src={loc.imageUrl}
                        alt={loc.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label={
                          isFav
                            ? `Remove ${loc.name} from favourites`
                            : `Save ${loc.name} to favourites`
                        }
                        onClick={() =>
                          isAuthenticated ? onToggleFavorite(loc.id) : onRequireAuth()
                        }
                        className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-[#060D1A]/85 text-slate-200 hover:text-rose-400 cursor-pointer"
                      >
                        <Heart
                          className={`h-4 w-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h2 className="font-display text-lg font-semibold text-white">
                              {loc.name}
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-400">
                              {loc.address} · {loc.city}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono text-lg font-bold text-white tabular-nums">
                              ${loc.hourlyRate.toFixed(2)}
                            </p>
                            <p className="text-[11px] text-slate-400">per hour</p>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                            <span className="font-mono tabular-nums">{loc.rating.toFixed(1)}</span>
                            <span className="text-slate-400">({loc.reviewCount})</span>
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="font-mono tabular-nums">{loc.distanceKm} km away</span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <Clock className="h-3.5 w-3.5" />
                            {loc.openingHours}
                          </span>
                        </div>

                        <p className="mt-2.5 text-xs text-slate-400">
                          Near {loc.landmark} · {loc.facilities.join(' · ')}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3.5">
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            avail > 3 ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {avail}/{total} simulated slots open
                        </span>
                        <div className="flex items-center gap-2">
                          {viewMode === 'split' && (
                            <button
                              type="button"
                              onClick={() => setSelectedMapLocId(loc.id)}
                              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
                            >
                              Focus Map
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectLocation(loc)}
                            className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Book Slot
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Interactive Map-Style Interface */}
          {viewMode !== 'list' && (
            <div className={viewMode === 'split' ? 'lg:col-span-5' : ''}>
              <div className="sticky top-20 rounded-xl border border-slate-800 bg-[#0B1528] p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="font-display text-sm font-semibold text-white">
                      Interactive District Map (Demo Spatial View)
                    </h2>
                    <p className="text-xs text-slate-400">
                      Click any facility marker to inspect rates and simulated slots
                    </p>
                  </div>
                </div>

                {/* SVG Spatial Grid */}
                <div className="relative h-80 w-full overflow-hidden rounded-lg border border-slate-800 bg-[#060D1A]">
                  <svg
                    viewBox="0 0 100 100"
                    className="h-full w-full"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    {/* Grid lines */}
                    {[20, 40, 60, 80].map((v) => (
                      <g key={v}>
                        <line
                          x1={v}
                          y1={0}
                          x2={v}
                          y2={100}
                          stroke="rgba(148,163,184,0.08)"
                          strokeWidth="0.3"
                        />
                        <line
                          x1={0}
                          y1={v}
                          x2={100}
                          y2={v}
                          stroke="rgba(148,163,184,0.08)"
                          strokeWidth="0.3"
                        />
                      </g>
                    ))}
                    {/* Arterial roads */}
                    <path
                      d="M 5 70 Q 40 50 95 25"
                      fill="none"
                      stroke="rgba(59,130,246,0.22)"
                      strokeWidth="1.2"
                    />
                    <path
                      d="M 15 15 L 78 85"
                      fill="none"
                      stroke="rgba(148,163,184,0.18)"
                      strokeWidth="0.9"
                    />
                    <path
                      d="M 0 46 L 100 46"
                      fill="none"
                      stroke="rgba(148,163,184,0.14)"
                      strokeWidth="0.8"
                    />
                    {/* Harbor water curve */}
                    <path
                      d="M 0 0 L 24 0 Q 20 22 0 38 Z"
                      fill="rgba(37,99,235,0.12)"
                    />
                  </svg>

                  {/* District reference labels */}
                  <span className="pointer-events-none absolute left-3 top-2 text-[10px] font-medium text-blue-300/70">
                    Harbor Bay
                  </span>
                  <span className="pointer-events-none absolute right-3 top-2 text-[10px] font-medium text-slate-400">
                    Airport Corridor
                  </span>
                  <span className="pointer-events-none absolute right-3 bottom-2 text-[10px] font-medium text-slate-400">
                    Tech Valley
                  </span>

                  {/* Interactive Facility Markers */}
                  {filteredLocations.map((loc) => {
                    const active = activeMapLocation?.id === loc.id;
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => setSelectedMapLocId(loc.id)}
                        aria-label={`Select ${loc.name} ($${loc.hourlyRate}/hr)`}
                        style={{
                          left: `${loc.mapX}%`,
                          top: `${loc.mapY}%`,
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-md px-2 py-1 font-mono text-[11px] font-semibold tabular-nums transition-transform cursor-pointer ${
                          active
                            ? 'z-20 scale-110 bg-blue-600 text-white shadow-lg ring-2 ring-blue-300'
                            : 'z-10 border border-slate-600 bg-[#0B1528] text-slate-200 hover:border-blue-400'
                        }`}
                      >
                        ${Number.isInteger(loc.hourlyRate) ? loc.hourlyRate : loc.hourlyRate.toFixed(1)}/h
                      </button>
                    );
                  })}
                </div>

                {/* Selected Map Location Details Card */}
                {activeMapLocation && (
                  <div className="mt-4 rounded-lg border border-slate-800 bg-[#060D1A] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-sm font-semibold text-white">
                          {activeMapLocation.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {activeMapLocation.landmark} · {activeMapLocation.distanceKm} km
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-blue-400 tabular-nums">
                        ${activeMapLocation.hourlyRate.toFixed(2)}/hr
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-300">
                      {activeMapLocation.facilities.join(' · ')}
                    </p>
                    <div className="mt-3 flex items-center justify-between pt-3 border-t border-slate-800">
                      <span className="font-mono text-xs text-emerald-400 tabular-nums">
                        {activeMapLocation.availableSlots ??
                          activeMapLocation.slots.filter((s) => !s.baseOccupied).length}{' '}
                        simulated slots open
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectLocation(activeMapLocation)}
                        className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
                      >
                        Select Parking Slot
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
