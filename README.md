# SmartPark — AI-Powered Smart Car Parking Booking Platform

Developed as a full-stack portfolio project during the **AEX Xenora Technologies** internship experience.

## Features

- **Landing Experience**: Hero search (location, date, arrival time, vehicle type), platform statistics, featured parking facilities, 4-step workflow, AI benefits, and customer testimonials.
- **User Authentication & RBAC**: Registration, sign in, password reset verification, profile & vehicle management, and role-based access control (`user` and `admin`) with `scrypt` password hashing and signed Bearer session tokens.
- **Smart Parking Discovery**: Search by city, area, or landmark; filter by hourly rate, distance, available slots, and facilities; toggle between List, Split, and interactive District Map views; save favourite garages.
- **Interactive Slot Booking & Demo Checkout**: Visual bay layout (`Available`, `Occupied`, `Selected`, `EV`, `Accessible`), server-side overlap conflict prevention, itemized cost breakdown, simulated hourly peak forecast, UPI/Card/Cash demo payment checkout, and printable `SP-XXXXXX` booking receipts.
- **Gemini AI Integration (Server-Side)**:
  - Conversational AI Parking & Travel Assistant (`/api/ai/chat`)
  - Natural Language Search (`/api/ai/nl-search`)
  - Smart Parking Recommendations (`/api/ai/recommend`)
  - Parking Cost & Peak Arrival Estimator (`/api/ai/estimate`)
  - Honest offline deterministic fallbacks when `GEMINI_API_KEY` is unconfigured or unavailable.
- **User & Admin Dashboards**:
  - Driver dashboard for active/upcoming/past bookings, one-click cancellation, favourites, payment history, and profile preferences.
  - Admin console with KPI cards, revenue & location charts, full parking facility CRUD, booking status management, and user role controls.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React
- **Backend**: Node.js, Express, `tsx`, atomic JSON persistence (`data/smartpark-db.json`)
- **AI**: Google Gemini API (`@google/genai` SDK, server-side only)

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your values:
   - `GEMINI_API_KEY` — Google Gemini API key (optional; deterministic fallback mode activates when unset)
   - `ADMIN_PASSCODE` — Optional administrator passcode (if unset, use the inline First-Run Admin Setup form on the Admin Access tab)

3. **Run development server** (runs Express + Vite middleware on port `3000`):
   ```bash
   npm run dev
   ```

4. **Run unit tests**:
   ```bash
   npx --yes tsx --test src/shared/parkingLogic.test.ts
   ```

5. **Type-check and build for production**:
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## Demo Credentials & Notes

- **Demo Driver Account**: `alex.driver@smartpark.demo` / `SmartPark2026!` (also available via the **Fill Demo Driver** button on the Sign In screen).
- **Simulated Data Notice**: Facility inventory, bay availability, hourly occupancy curves, and payment checkout transactions are simulated for demonstration purposes.
