import { Calculator, Compass, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import type {
  AIRecommendationResponse,
  CostBreakdown,
  HourlyPrediction,
  ParkingLocation,
  VehicleType,
} from '../shared/types';

interface AIAssistantPanelProps {
  locations: ParkingLocation[];
  onSelectLocation: (location: ParkingLocation) => void;
  compact?: boolean;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  source?: 'gemini' | 'fallback';
  fallbackReason?: string;
}

const TRAVEL_PROMPTS = [
  'Where should I park near Central Railway Station for a 3-hour trip?',
  'Which garage has covered fast EV charging near Downtown?',
  'Suggest the best parking near Harbor Waterfront for an evening dinner.',
];

export function AIAssistantPanel({
  locations,
  onSelectLocation,
  compact = false,
}: AIAssistantPanelProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'recommend' | 'estimate'>('chat');

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hello! I am the SmartPark AI Assistant. Ask me about parking near landmarks, EV charging bays, hourly rates, or travel tips across Metro City, Tech Valley, and Harbor Bay.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Recommender state
  const [destination, setDestination] = useState('Central Railway Station');
  const [maxBudgetHourly, setMaxBudgetHourly] = useState(7);
  const [durationHours, setDurationHours] = useState(3);
  const [vehicleType, setVehicleType] = useState<VehicleType>('sedan');
  const [preferEV, setPreferEV] = useState(false);
  const [preferCovered, setPreferCovered] = useState(true);
  const [recResult, setRecResult] = useState<AIRecommendationResponse | null>(null);
  const [recLoading, setRecLoading] = useState(false);

  // Cost Estimator state
  const [estLocationId, setEstLocationId] = useState(locations[0]?.id ?? '');
  const [estDuration, setEstDuration] = useState(4);
  const [estVehicle, setEstVehicle] = useState<VehicleType>('ev');
  const [estTime, setEstTime] = useState('09:30');
  const [estLoading, setEstLoading] = useState(false);
  const [estResult, setEstResult] = useState<{
    locationName: string;
    breakdown: CostBreakdown;
    simulatedProfile: HourlyPrediction[];
    source: 'gemini' | 'fallback';
    advice: string;
    peakWindow: string;
    fallbackReason?: string;
  } | null>(null);

  const sendMessage = async (textToSend?: string) => {
    const query = (textToSend ?? chatInput).trim();
    if (!query || chatLoading) return;

    const nextHistory = [...messages, { role: 'user' as const, text: query }];
    setMessages(nextHistory);
    if (!textToSend) setChatInput('');
    setChatLoading(true);

    try {
      const res = await api.askAssistant(
        query,
        nextHistory.map((m) => ({ role: m.role, text: m.text }))
      );
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          source: res.source,
          fallbackReason: res.fallbackReason,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            err instanceof Error
              ? `Unable to reach the assistant right now: ${err.message}`
              : 'Unable to reach the assistant right now.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecLoading(true);
    try {
      const res = await api.recommendParking({
        destination,
        maxBudgetHourly,
        durationHours,
        vehicleType,
        preferEV,
        preferCovered,
      });
      setRecResult(res);
    } finally {
      setRecLoading(false);
    }
  };

  const handleEstimate = async (e: React.FormEvent) => {
    e.preventDefault();
    setEstLoading(true);
    try {
      const res = await api.estimateCostAndInsights({
        locationId: estLocationId || locations[0]?.id,
        durationHours: estDuration,
        vehicleType: estVehicle,
        arrivalTime: estTime,
      });
      setEstResult(res);
    } finally {
      setEstLoading(false);
    }
  };

  return (
    <div className={compact ? '' : 'mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8'}>
      {!compact && (
        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            SmartPark AI Intelligence Suite
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Server-side Gemini integration for parking guidance, tailored recommendations, cost forecasting, and travel planning.
          </p>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="mb-6 inline-flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-[#0B1528] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'chat' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Parking & Travel Assistant
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('recommend')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'recommend' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          Smart Recommendations
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('estimate')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'estimate' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Calculator className="h-3.5 w-3.5" />
          Cost & Peak Estimator
        </button>
      </div>

      {/* TAB 1: CONVERSATIONAL ASSISTANT */}
      {activeTab === 'chat' && (
        <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-5">
          <div className="mb-4 flex flex-wrap gap-2">
            {TRAVEL_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendMessage(p)}
                className="rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-1.5 text-xs text-slate-300 hover:border-blue-500 hover:text-white transition-colors cursor-pointer text-left"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="h-80 overflow-y-auto space-y-3 rounded-lg border border-slate-800 bg-[#060D1A] p-4">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-2xl rounded-xl px-4 py-2.5 text-sm whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-800 bg-[#0B1528] text-slate-200'
                  }`}
                >
                  {m.text}
                </div>
                {m.source && (
                  <span className="mt-1 text-[11px] text-slate-500">
                    {m.source === 'gemini'
                      ? 'Generated via Gemini API'
                      : `Offline Directory Fallback${m.fallbackReason ? ` · ${m.fallbackReason}` : ''}`}
                  </span>
                )}
              </div>
            ))}
            {chatLoading && (
              <div className="text-xs text-blue-400">Consulting SmartPark Assistant...</div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="mt-4 flex gap-3"
          >
            <input
              type="text"
              aria-label="Ask the SmartPark AI Assistant"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about parking near landmarks, rates, EV chargers, or arrival times..."
              className="flex-1 rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: SMART RECOMMENDATIONS */}
      {activeTab === 'recommend' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleRecommend}
            className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0B1528] p-5 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-white">
              Your Parking Preferences
            </h2>
            <div>
              <label htmlFor="rec-dest" className="block text-xs text-slate-400 mb-1">
                Destination or Landmark
              </label>
              <input
                id="rec-dest"
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. Railway Station, Airport, Waterfront"
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rec-budget" className="block text-xs text-slate-400 mb-1">
                  Max Hourly Budget ($)
                </label>
                <input
                  id="rec-budget"
                  type="number"
                  min={2}
                  max={25}
                  step={0.5}
                  value={maxBudgetHourly}
                  onChange={(e) => setMaxBudgetHourly(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="rec-hours" className="block text-xs text-slate-400 mb-1">
                  Stay Duration (Hours)
                </label>
                <input
                  id="rec-hours"
                  type="number"
                  min={1}
                  max={24}
                  value={durationHours}
                  onChange={(e) => setDurationHours(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rec-veh" className="block text-xs text-slate-400 mb-1">
                Vehicle Type
              </label>
              <select
                id="rec-veh"
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="sedan">Sedan</option>
                <option value="suv">SUV</option>
                <option value="ev">Electric Vehicle</option>
                <option value="compact">Compact</option>
                <option value="motorcycle">Two-Wheeler</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferEV}
                  onChange={(e) => setPreferEV(e.target.checked)}
                  className="accent-blue-500"
                />
                Require EV Charging
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferCovered}
                  onChange={(e) => setPreferCovered(e.target.checked)}
                  className="accent-blue-500"
                />
                Prefer Covered Garage
              </label>
            </div>

            <button
              type="submit"
              disabled={recLoading}
              className="w-full rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {recLoading ? 'Generating Recommendations...' : 'Get Smart Recommendations'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {!recResult ? (
              <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-8 text-center text-sm text-slate-400">
                Enter your destination, budget, and vehicle preferences to receive ranked parking matches.
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-4 text-xs">
                  <p className="font-semibold text-blue-400">
                    {recResult.source === 'gemini'
                      ? 'Gemini AI Recommendations'
                      : 'Algorithmic Ranking Fallback'}
                  </p>
                  <p className="mt-1 text-slate-200">{recResult.summary}</p>
                  {recResult.fallbackReason && (
                    <p className="mt-1 text-slate-500">{recResult.fallbackReason}</p>
                  )}
                </div>

                {recResult.recommendations.map((rec) => {
                  const matchedLoc = locations.find((l) => l.id === rec.locationId);
                  return (
                    <div
                      key={rec.locationId}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0B1528] p-5"
                    >
                      <div className="max-w-lg">
                        <p className="text-xs font-medium text-blue-400">
                          {rec.matchScoreLabel}
                        </p>
                        <h3 className="mt-0.5 font-display text-base font-semibold text-white">
                          {rec.locationName}
                        </h3>
                        <p className="mt-1 text-xs text-slate-300">{rec.reason}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-lg font-bold text-white tabular-nums">
                          ${rec.estimatedTotal.toFixed(2)}
                        </p>
                        <p className="text-[11px] text-slate-400">est. total</p>
                        {matchedLoc && (
                          <button
                            type="button"
                            onClick={() => onSelectLocation(matchedLoc)}
                            className="mt-2 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
                          >
                            Book Now
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COST & AVAILABILITY ESTIMATOR */}
      {activeTab === 'estimate' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleEstimate}
            className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0B1528] p-5 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-white">
              Parking Cost & Peak Estimator
            </h2>
            <div>
              <label htmlFor="est-loc" className="block text-xs text-slate-400 mb-1">
                Parking Facility
              </label>
              <select
                id="est-loc"
                value={estLocationId}
                onChange={(e) => setEstLocationId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} (${l.hourlyRate}/hr)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="est-dur" className="block text-xs text-slate-400 mb-1">
                  Duration (Hours)
                </label>
                <input
                  id="est-dur"
                  type="number"
                  min={1}
                  max={24}
                  value={estDuration}
                  onChange={(e) => setEstDuration(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="est-time" className="block text-xs text-slate-400 mb-1">
                  Arrival Time
                </label>
                <input
                  id="est-time"
                  type="time"
                  value={estTime}
                  onChange={(e) => setEstTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="est-veh" className="block text-xs text-slate-400 mb-1">
                Vehicle Type
              </label>
              <select
                id="est-veh"
                value={estVehicle}
                onChange={(e) => setEstVehicle(e.target.value as VehicleType)}
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="sedan">Sedan (1.0×)</option>
                <option value="suv">SUV / Crossover (1.25×)</option>
                <option value="ev">Electric Vehicle (1.15×)</option>
                <option value="compact">Compact (0.9×)</option>
                <option value="motorcycle">Two-Wheeler (0.6×)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={estLoading}
              className="w-full rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {estLoading ? 'Calculating Estimate...' : 'Calculate Cost & Busy Forecast'}
            </button>
          </form>

          <div className="lg:col-span-7">
            {!estResult ? (
              <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-8 text-center text-sm text-slate-400">
                Select a facility and duration to calculate itemized charges and view simulated peak arrival windows.
              </div>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-white">
                      {estResult.locationName}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Peak Window (Simulated): {estResult.peakWindow}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-2xl font-bold text-blue-400 tabular-nums">
                      ${estResult.breakdown.totalAmount.toFixed(2)}
                    </p>
                    <p className="text-xs text-slate-400">Estimated Total</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3">
                    <span className="text-slate-400">Base Rate</span>
                    <p className="mt-1 font-mono font-semibold text-white tabular-nums">
                      ${estResult.breakdown.baseAmount.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3">
                    <span className="text-slate-400">Vehicle Adj.</span>
                    <p className="mt-1 font-mono font-semibold text-white tabular-nums">
                      ${estResult.breakdown.vehicleSurcharge.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3">
                    <span className="text-slate-400">Platform Fee</span>
                    <p className="mt-1 font-mono font-semibold text-white tabular-nums">
                      ${estResult.breakdown.serviceFee.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3">
                    <span className="text-slate-400">Taxes (12%)</span>
                    <p className="mt-1 font-mono font-semibold text-white tabular-nums">
                      ${estResult.breakdown.taxAmount.toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-4 text-xs">
                  <p className="font-semibold text-blue-400">
                    {estResult.source === 'gemini'
                      ? 'Gemini AI Advice'
                      : 'Simulated Forecast Summary'}
                  </p>
                  <p className="mt-1 leading-relaxed text-slate-300">{estResult.advice}</p>
                  {estResult.fallbackReason && (
                    <p className="mt-1 text-slate-500">{estResult.fallbackReason}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
