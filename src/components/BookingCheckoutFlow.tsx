import {
  ArrowLeft,
  Banknote,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  Printer,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import {
  VEHICLE_LABELS,
  calculateBookingCost,
} from '../shared/parkingLogic';
import type {
  Booking,
  HourlyPrediction,
  ParkingLocation,
  ParkingSlot,
  PaymentMethod,
  PublicUser,
  VehicleType,
} from '../shared/types';

interface BookingCheckoutFlowProps {
  location: ParkingLocation;
  initialDate: string;
  initialTime: string;
  initialVehicle: VehicleType;
  user: PublicUser | null;
  token: string | null;
  onBack: () => void;
  onRequireAuth: () => void;
  onBookingCompleted: (booking: Booking) => void;
  onGoToDashboard: () => void;
}

type SlotWithStatus = ParkingSlot & { isOccupied: boolean };

export function BookingCheckoutFlow({
  location,
  initialDate,
  initialTime,
  initialVehicle,
  user,
  token,
  onBack,
  onRequireAuth,
  onBookingCompleted,
  onGoToDashboard,
}: BookingCheckoutFlowProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(initialDate || today);
  const [startTime, setStartTime] = useState(initialTime || '10:00');
  const [durationHours, setDurationHours] = useState(3);
  const [vehicleType, setVehicleType] = useState<VehicleType>(
    user?.defaultVehicleType ?? initialVehicle ?? 'sedan'
  );
  const [vehiclePlate, setVehiclePlate] = useState(
    user?.vehiclePlate || 'EV-8492-CA'
  );

  const [slots, setSlots] = useState<SlotWithStatus[]>([]);
  const [simulatedForecast, setSimulatedForecast] = useState<HourlyPrediction[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');

  const [step, setStep] = useState<'select' | 'payment' | 'confirmed'>('select');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [upiId, setUpiId] = useState('driver@smartpark.demo');
  const [cardLast4, setCardLast4] = useState('4242');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const [aiAdvice, setAiAdvice] = useState<{
    source: 'gemini' | 'fallback';
    advice: string;
    peakWindow: string;
    fallbackReason?: string;
  } | null>(null);
  const [loadingAdvice, setLoadingAdvice] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingSlots(true);
    api
      .getLocationDetails(location.id, {
        date,
        startTime,
        duration: durationHours,
      })
      .then((data) => {
        if (!active) return;
        setSlots(data.slots);
        setSimulatedForecast(data.simulatedForecast);
        const stillAvailable = data.slots.find(
          (s) => s.id === selectedSlotId && !s.isOccupied
        );
        if (!stillAvailable) {
          const firstOpen = data.slots.find((s) => !s.isOccupied);
          setSelectedSlotId(firstOpen?.id ?? '');
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load slot availability.');
        }
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });

    return () => {
      active = false;
    };
  }, [location.id, date, startTime, durationHours]);

  const cost = useMemo(
    () => calculateBookingCost(location.hourlyRate, durationHours, vehicleType),
    [location.hourlyRate, durationHours, vehicleType]
  );

  const selectedSlot = slots.find((s) => s.id === selectedSlotId) ?? null;

  const handleLoadInsights = async () => {
    setLoadingAdvice(true);
    try {
      const res = await api.estimateCostAndInsights({
        locationId: location.id,
        durationHours,
        vehicleType,
        arrivalTime: startTime,
      });
      setAiAdvice({
        source: res.source,
        advice: res.advice,
        peakWindow: res.peakWindow,
        fallbackReason: res.fallbackReason,
      });
    } catch {
      // ignore non-critical advice error
    } finally {
      setLoadingAdvice(false);
    }
  };

  const handleProceedToPayment = () => {
    setError(null);
    if (!selectedSlot || selectedSlot.isOccupied) {
      setError('Please select an available parking slot before continuing.');
      return;
    }
    if (!user || !token) {
      onRequireAuth();
      return;
    }
    if (!vehiclePlate.trim() || vehiclePlate.trim().length < 3) {
      setError('Please enter a valid vehicle license plate number.');
      return;
    }
    setStep('payment');
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedSlot) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createBooking(token, {
        locationId: location.id,
        slotId: selectedSlot.id,
        date,
        startTime,
        durationHours,
        vehicleType,
        vehiclePlate: vehiclePlate.trim().toUpperCase(),
        paymentMethod,
      });
      setConfirmedBooking(res.booking);
      onBookingCompleted(res.booking);
      setStep('confirmed');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to complete booking.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // =========================================================================
  // BOOKING CONFIRMATION RECEIPT SCREEN
  // =========================================================================
  if (step === 'confirmed' && confirmedBooking) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-7 w-7 text-emerald-400 shrink-0" />
              <div>
                <p className="text-xs font-medium text-emerald-400">
                  Reservation {confirmedBooking.status}
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-white">
                  Parking Slot Reserved
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  Present your Booking ID at the automated ANPR entry gate.
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-xs text-slate-400">Unique Booking ID</p>
              <p className="font-mono text-xl font-bold text-blue-400 tabular-nums">
                {confirmedBooking.id}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-400">Facility</p>
                <p className="font-semibold text-white">{confirmedBooking.locationName}</p>
                <p className="text-xs text-slate-400">{confirmedBooking.locationAddress}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <p className="text-xs text-slate-400">Assigned Slot</p>
                  <p className="font-mono text-base font-bold text-white">
                    {confirmedBooking.slotCode}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Vehicle Plate</p>
                  <p className="font-mono text-base font-semibold text-white">
                    {confirmedBooking.vehiclePlate}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-400">Date & Arrival</p>
                  <p className="font-mono text-xs text-slate-200 tabular-nums">
                    {confirmedBooking.date} · {confirmedBooking.startTime}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Duration</p>
                  <p className="font-mono text-xs text-slate-200 tabular-nums">
                    {confirmedBooking.durationHours} hours
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-4 text-xs space-y-2">
              <div className="flex items-center justify-between text-slate-300">
                <span>Payment Method</span>
                <span className="font-medium text-white">{confirmedBooking.paymentMethod}</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Payment Status</span>
                <span className="font-medium text-emerald-400">
                  {confirmedBooking.paymentStatus}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Transaction Reference</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {confirmedBooking.transactionRef}
                </span>
              </div>
              <div className="border-t border-slate-800 pt-2 mt-2 flex items-center justify-between text-sm font-semibold text-white">
                <span>Total Amount</span>
                <span className="font-mono tabular-nums">
                  ${confirmedBooking.totalAmount.toFixed(2)}
                </span>
              </div>
              <p className="pt-1 text-[11px] text-slate-400">
                Demo checkout receipt — no real financial charge was processed.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-6">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print Receipt
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                Explore More
              </button>
              <button
                type="button"
                onClick={onGoToDashboard}
                className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
              >
                Go to My Bookings
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={step === 'payment' ? () => setStep('select') : onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white mb-6 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        {step === 'payment' ? 'Back to Slot Selection' : 'Back to Search Results'}
      </button>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Main Area: Slot Map OR Payment Form */}
        <div className="lg:col-span-8 space-y-6">
          {/* Location Header Card */}
          <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-[#0B1528] p-5 sm:flex-row sm:items-center">
            <img
              src={location.imageUrl}
              alt={location.name}
              referrerPolicy="no-referrer"
              className="h-24 w-full rounded-lg object-cover sm:w-36 shrink-0"
            />
            <div className="flex-1">
              <h1 className="font-display text-xl font-bold text-white">
                {location.name}
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                {location.address} · {location.city} · {location.openingHours}
              </p>
              <p className="mt-2 text-xs text-slate-300">
                {location.facilities.join(' · ')}
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <p className="font-mono text-xl font-bold text-blue-400 tabular-nums">
                ${location.hourlyRate.toFixed(2)}/hr
              </p>
              <p className="text-xs text-slate-400">{location.distanceKm} km away</p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
            >
              {error}
            </div>
          )}

          {step === 'select' ? (
            <>
              {/* Booking Schedule & Vehicle Controls */}
              <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-5">
                <h2 className="font-display text-base font-semibold text-white mb-4">
                  1. Arrival Schedule & Vehicle Details
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="lg:col-span-2">
                    <label
                      htmlFor="bk-date"
                      className="block text-xs text-slate-400 mb-1"
                    >
                      Date
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="bk-date"
                        type="date"
                        value={date}
                        min={today}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#060D1A] py-2 pl-8 pr-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-2">
                    <label
                      htmlFor="bk-time"
                      className="block text-xs text-slate-400 mb-1"
                    >
                      Arrival Time
                    </label>
                    <div className="relative">
                      <Clock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="bk-time"
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#060D1A] py-2 pl-8 pr-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-2">
                    <label
                      htmlFor="bk-duration"
                      className="block text-xs text-slate-400 mb-1"
                    >
                      Duration (Hours)
                    </label>
                    <select
                      id="bk-duration"
                      value={durationHours}
                      onChange={(e) => setDurationHours(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                    >
                      {[1, 2, 3, 4, 5, 6, 8, 10, 12, 24].map((h) => (
                        <option key={h} value={h}>
                          {h} {h === 1 ? 'Hour' : 'Hours'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-3">
                    <label
                      htmlFor="bk-vehicle"
                      className="block text-xs text-slate-400 mb-1"
                    >
                      Vehicle Type
                    </label>
                    <div className="relative">
                      <Car className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <select
                        id="bk-vehicle"
                        value={vehicleType}
                        onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                        className="w-full rounded-lg border border-slate-700 bg-[#060D1A] py-2 pl-8 pr-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                      >
                        {Object.entries(VEHICLE_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="lg:col-span-3">
                    <label
                      htmlFor="bk-plate"
                      className="block text-xs text-slate-400 mb-1"
                    >
                      License Plate
                    </label>
                    <input
                      id="bk-plate"
                      type="text"
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                      placeholder="EV-8492-CA"
                      className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 font-mono text-xs uppercase text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Interactive Parking Lot Grid */}
              <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="font-display text-base font-semibold text-white">
                      2. Interactive Parking Bay Map
                    </h2>
                    <p className="text-xs text-slate-400">
                      Simulated facility inventory combined with live reservation conflict checks for {date} at {startTime}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-emerald-500/60 bg-emerald-950/60" />
                      Available
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-blue-600" />
                      Selected
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-slate-700 bg-slate-800/80" />
                      Occupied
                    </span>
                  </div>
                </div>

                {loadingSlots ? (
                  <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-16 animate-pulse rounded-lg bg-slate-800/50"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-dashed border-slate-700 bg-[#060D1A] py-1.5 text-center font-mono text-[11px] text-slate-400">
                      ENTRY LANE · AUTOMATED ANPR GATE
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      {slots.map((slot) => {
                        const isSelected = slot.id === selectedSlotId;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            disabled={slot.isOccupied}
                            onClick={() => setSelectedSlotId(slot.id)}
                            aria-label={`Slot ${slot.code} (${slot.category}) - ${
                              slot.isOccupied ? 'Occupied' : isSelected ? 'Selected' : 'Available'
                            }`}
                            className={`flex flex-col items-start justify-between rounded-lg border p-3 text-left transition-colors ${
                              slot.isOccupied
                                ? 'cursor-not-allowed border-slate-800 bg-slate-900/60 text-slate-500'
                                : isSelected
                                  ? 'cursor-pointer border-blue-400 bg-blue-600 text-white shadow-sm'
                                  : 'cursor-pointer border-emerald-700/50 bg-[#071822] text-slate-100 hover:border-blue-400'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between">
                              <span className="font-mono text-sm font-bold">
                                {slot.code}
                              </span>
                              {slot.category === 'EV' && (
                                <Zap className="h-3.5 w-3.5 text-amber-300" />
                              )}
                            </div>
                            <span
                              className={`mt-1 text-[11px] ${
                                slot.isOccupied
                                  ? 'text-slate-500'
                                  : isSelected
                                    ? 'text-blue-100'
                                    : 'text-slate-400'
                              }`}
                            >
                              {slot.isOccupied ? 'Occupied' : slot.category}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Smart Availability Insights (Simulated Forecast) */}
              <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="font-display text-base font-semibold text-white">
                      Smart Availability Insights (Simulated Forecast)
                    </h2>
                    <p className="text-xs text-slate-400">
                      Estimated hourly congestion based on modeled historical demand, not live hardware sensors.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLoadInsights}
                    disabled={loadingAdvice}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-blue-400 hover:border-blue-500 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {loadingAdvice ? 'Analyzing...' : 'Get AI Arrival Advice'}
                  </button>
                </div>

                <div className="grid grid-cols-9 gap-2 items-end h-28 pt-2">
                  {simulatedForecast.map((item) => (
                    <div key={item.hourLabel} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {item.occupancyPct}%
                      </span>
                      <div
                        className={`w-full rounded-t ${
                          item.level === 'Peak'
                            ? 'bg-amber-500/80'
                            : item.level === 'Moderate'
                              ? 'bg-blue-500/80'
                              : 'bg-emerald-500/80'
                        }`}
                        style={{ height: `${Math.max(12, item.occupancyPct * 0.65)}%` }}
                      />
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {item.hourLabel.slice(0, 2)}h
                      </span>
                    </div>
                  ))}
                </div>

                {aiAdvice && (
                  <div className="mt-4 rounded-lg border border-slate-800 bg-[#060D1A] p-3.5 text-xs text-slate-200">
                    <p className="font-semibold text-blue-400">
                      {aiAdvice.source === 'gemini' ? 'Gemini AI Arrival Insight' : 'Simulated Forecast Insight'} · Peak: {aiAdvice.peakWindow}
                    </p>
                    <p className="mt-1 leading-relaxed text-slate-300">{aiAdvice.advice}</p>
                    {aiAdvice.fallbackReason && (
                      <p className="mt-1 text-[11px] text-slate-500">{aiAdvice.fallbackReason}</p>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* STEP 2: DEMO PAYMENT CHECKOUT INTERFACE (MODULE 8) */
            <form
              onSubmit={handleConfirmBooking}
              className="rounded-xl border border-slate-800 bg-[#0B1528] p-6 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Demo Payment Checkout
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Simulated payment gateway for portfolio demonstration. No real money is charged.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
                  <Info className="h-4 w-4" />
                  Demo Checkout Mode
                </span>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-300 mb-3">
                  Choose Payment Method
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {(
                    [
                      { id: 'UPI', label: 'UPI Instant', desc: 'Simulated UPI transfer', Icon: Smartphone },
                      { id: 'Card', label: 'Credit / Debit Card', desc: 'Simulated card auth', Icon: CreditCard },
                      { id: 'Cash', label: 'Pay at Gate (Cash)', desc: 'Pay attendant on arrival', Icon: Banknote },
                    ] as const
                  ).map(({ id, label, desc, Icon }) => {
                    const active = paymentMethod === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPaymentMethod(id)}
                        className={`flex flex-col items-start rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-blue-500 bg-blue-600/15 text-white'
                            : 'border-slate-800 bg-[#060D1A] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <Icon className={`h-5 w-5 ${active ? 'text-blue-400' : 'text-slate-400'}`} />
                        <span className="mt-2.5 text-sm font-semibold">{label}</span>
                        <span className="mt-0.5 text-xs text-slate-400">{desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {paymentMethod === 'UPI' && (
                <div>
                  <label htmlFor="upi-id" className="block text-xs text-slate-400 mb-1.5">
                    Demo UPI ID
                  </label>
                  <input
                    id="upi-id"
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              {paymentMethod === 'Card' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="card-digits" className="block text-xs text-slate-400 mb-1.5">
                      Demo Card Last 4 Digits
                    </label>
                    <input
                      id="card-digits"
                      type="text"
                      maxLength={4}
                      required
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                      className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="card-holder" className="block text-xs text-slate-400 mb-1.5">
                      Cardholder Name
                    </label>
                    <input
                      id="card-holder"
                      type="text"
                      required
                      defaultValue={user?.name || ''}
                      className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {paymentMethod === 'Cash' && (
                <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-4 text-xs text-slate-300">
                  Your slot will be held with status <strong className="text-white">Pending</strong> until
                  payment is settled at the facility kiosk on arrival.
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-800 pt-5">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <ShieldCheck className="h-4 w-4 text-blue-400" />
                  Server validates slot availability before issuing receipt
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {submitting
                    ? 'Processing Demo Payment...'
                    : `Complete Demo Booking · $${cost.totalAmount.toFixed(2)}`}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right Sticky Summary Column */}
        <aside className="lg:col-span-4">
          <div className="sticky top-20 rounded-xl border border-slate-800 bg-[#0B1528] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Reservation Summary
            </h2>

            <div className="space-y-2 text-xs border-b border-slate-800 pb-4">
              <div className="flex justify-between">
                <span className="text-slate-400">Selected Slot</span>
                <span className="font-mono font-semibold text-white">
                  {selectedSlot ? `${selectedSlot.code} (${selectedSlot.category})` : 'None selected'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Arrival</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {date} · {startTime}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Duration</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {durationHours} {durationHours === 1 ? 'hour' : 'hours'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Vehicle</span>
                <span className="text-slate-200">{VEHICLE_LABELS[vehicleType]}</span>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>
                  Base Parking ({durationHours}h × ${cost.hourlyRate.toFixed(2)})
                </span>
                <span className="font-mono tabular-nums">${cost.baseAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Vehicle Size Adjustment</span>
                <span className="font-mono tabular-nums">
                  {cost.vehicleSurcharge >= 0 ? '+' : ''}${cost.vehicleSurcharge.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Platform Reservation Fee</span>
                <span className="font-mono tabular-nums">${cost.serviceFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Estimated Taxes (12%)</span>
                <span className="font-mono tabular-nums">${cost.taxAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-3 text-base font-bold text-white">
                <span>Total Estimate</span>
                <span className="font-mono text-blue-400 tabular-nums">
                  ${cost.totalAmount.toFixed(2)}
                </span>
              </div>
            </div>

            {step === 'select' && (
              <button
                type="button"
                onClick={handleProceedToPayment}
                disabled={!selectedSlot || loadingSlots}
                className="w-full rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {user ? 'Proceed to Demo Checkout' : 'Sign In to Book Slot'}
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
