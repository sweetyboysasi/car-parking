import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { AIAssistantPanel } from './components/AIAssistantPanel';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthView } from './components/AuthView';
import { BookingCheckoutFlow } from './components/BookingCheckoutFlow';
import { LandingPage } from './components/LandingPage';
import { Navbar, type AppView } from './components/Navbar';
import { ParkingSearchView } from './components/ParkingSearchView';
import { UserDashboard } from './components/UserDashboard';
import type {
  Booking,
  ParkingLocation,
  PublicUser,
  VehicleType,
} from './shared/types';

export default function App() {
  const [view, setView] = useState<AppView>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'admin'>(
    'login'
  );
  // Session token held strictly in React state memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);

  const [locations, setLocations] = useState<ParkingLocation[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(true);
  const [myBookings, setMyBookings] = useState<Booking[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [bookingContext, setBookingContext] = useState<{
    location: ParkingLocation | null;
    date: string;
    startTime: string;
    vehicleType: VehicleType;
  }>({
    location: null,
    date: new Date().toISOString().slice(0, 10),
    startTime: '10:00',
    vehicleType: 'sedan',
  });

  const [pendingViewAfterAuth, setPendingViewAfterAuth] = useState<AppView | null>(
    null
  );

  const loadLocations = useCallback(async () => {
    setLoadingLocations(true);
    try {
      const res = await api.getLocations();
      setLocations(res.locations);
    } catch {
      // ignore initial error
    } finally {
      setLoadingLocations(false);
    }
  }, []);

  const loadMyBookings = useCallback(async (authToken: string) => {
    try {
      const res = await api.getMyBookings(authToken);
      setMyBookings(res.bookings);
    } catch {
      setMyBookings([]);
    }
  }, []);

  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  const handleNavigate = (target: AppView) => {
    if (target === 'dashboard' && !user) {
      setPendingViewAfterAuth('dashboard');
      setAuthMode('login');
      setView('auth');
      return;
    }
    if (target === 'admin' && (!user || user.role !== 'admin')) {
      setPendingViewAfterAuth('admin');
      setAuthMode('admin');
      setView('auth');
      return;
    }
    if (target === 'auth') {
      setAuthMode('login');
    }
    setView(target);
  };

  const handleAuthenticated = async (
    newToken: string,
    authenticatedUser: PublicUser
  ) => {
    setToken(newToken);
    setUser(authenticatedUser);
    await loadMyBookings(newToken);

    if (pendingViewAfterAuth === 'admin') {
      setPendingViewAfterAuth(null);
      setView(authenticatedUser.role === 'admin' ? 'admin' : 'dashboard');
      return;
    }
    if (pendingViewAfterAuth) {
      const next = pendingViewAfterAuth;
      setPendingViewAfterAuth(null);
      setView(next);
      return;
    }
    setView(authenticatedUser.role === 'admin' ? 'admin' : 'dashboard');
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setMyBookings([]);
    setView('landing');
  };

  const handleQuickSearch = (params: {
    query: string;
    date: string;
    startTime: string;
    vehicleType: VehicleType;
  }) => {
    setSearchQuery(params.query);
    setBookingContext((prev) => ({
      ...prev,
      date: params.date,
      startTime: params.startTime,
      vehicleType: params.vehicleType,
    }));
    setView('search');
  };

  const handleSelectLocation = (location: ParkingLocation) => {
    setBookingContext((prev) => ({
      ...prev,
      location,
    }));
    setView('booking');
  };

  const handleToggleFavorite = async (locationId: string) => {
    if (!token) {
      setPendingViewAfterAuth(view);
      setAuthMode('login');
      setView('auth');
      return;
    }
    try {
      const res = await api.toggleFavorite(token, locationId);
      setUser(res.user);
    } catch {
      // ignore transient error
    }
  };

  return (
    <div className="min-h-screen bg-[#060D1A] text-slate-100 flex flex-col">
      <Navbar
        currentView={view}
        user={user}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        {view === 'landing' && (
          <LandingPage
            locations={locations}
            onQuickSearch={handleQuickSearch}
            onSelectLocation={handleSelectLocation}
            onNavigate={handleNavigate}
          />
        )}

        {view === 'search' && (
          <ParkingSearchView
            locations={locations}
            loading={loadingLocations}
            initialQuery={searchQuery}
            favorites={user?.favorites ?? []}
            isAuthenticated={Boolean(user)}
            onToggleFavorite={handleToggleFavorite}
            onSelectLocation={handleSelectLocation}
            onRequireAuth={() => {
              setPendingViewAfterAuth('search');
              setAuthMode('login');
              setView('auth');
            }}
          />
        )}

        {view === 'booking' && bookingContext.location && (
          <BookingCheckoutFlow
            location={bookingContext.location}
            initialDate={bookingContext.date}
            initialTime={bookingContext.startTime}
            initialVehicle={bookingContext.vehicleType}
            user={user}
            token={token}
            onBack={() => setView('search')}
            onRequireAuth={() => {
              setPendingViewAfterAuth('booking');
              setAuthMode('login');
              setView('auth');
            }}
            onBookingCompleted={async () => {
              if (token) await loadMyBookings(token);
              await loadLocations();
            }}
            onGoToDashboard={() => handleNavigate('dashboard')}
          />
        )}

        {view === 'ai' && (
          <AIAssistantPanel
            locations={locations}
            onSelectLocation={handleSelectLocation}
          />
        )}

        {view === 'auth' && (
          <AuthView
            initialMode={authMode}
            onAuthenticated={handleAuthenticated}
          />
        )}

        {view === 'dashboard' && user && token && (
          <UserDashboard
            user={user}
            token={token}
            bookings={myBookings}
            locations={locations}
            onRefreshBookings={async () => {
              await loadMyBookings(token);
              await loadLocations();
            }}
            onUserUpdated={setUser}
            onSelectLocation={handleSelectLocation}
            onToggleFavorite={handleToggleFavorite}
          />
        )}

        {view === 'admin' && user?.role === 'admin' && token && (
          <AdminDashboard
            token={token}
            locations={locations}
            onLocationsChanged={loadLocations}
          />
        )}
      </main>
    </div>
  );
}
