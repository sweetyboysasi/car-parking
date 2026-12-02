import { KeyRound, Shield, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { PublicUser, VehicleType } from '../shared/types';

interface AuthViewProps {
  initialMode?: 'login' | 'register' | 'forgot' | 'admin';
  onAuthenticated: (token: string, user: PublicUser) => void;
}

export function AuthView({
  initialMode = 'login',
  onAuthenticated,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'admin'>(
    initialMode
  );
  const [adminStatus, setAdminStatus] = useState<{
    adminClaimed: boolean;
    envPasscodeConfigured: boolean;
  } | null>(null);

  // Shared fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [defaultVehicleType, setDefaultVehicleType] =
    useState<VehicleType>('sedan');

  // Forgot password fields
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetCode, setResetCode] = useState('');
  const [demoIssuedCode, setDemoIssuedCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    api
      .getAdminStatus()
      .then(setAdminStatus)
      .catch(() => setAdminStatus({ adminClaimed: false, envPasscodeConfigured: false }));
  }, []);

  const fillDemoDriver = () => {
    setMode('login');
    setEmail('alex.driver@smartpark.demo');
    setPassword('SmartPark2026!');
    setError(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.login({ email, password });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.register({
        name,
        email,
        phone,
        vehiclePlate,
        defaultVehicleType,
        password,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.claimAdmin({ name, email, password });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim admin access.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (resetStep === 'request') {
        const res = await api.forgotPassword(email);
        setNotice(res.message);
        if (res.demoResetCode) {
          setDemoIssuedCode(res.demoResetCode);
        }
        setResetStep('verify');
      } else {
        const res = await api.resetPassword({
          email,
          code: resetCode,
          newPassword,
        });
        setNotice(res.message);
        setResetStep('request');
        setDemoIssuedCode(null);
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset request failed.');
    } finally {
      setLoading(false);
    }
  };

  const showFirstRunAdminClaim =
    mode === 'admin' &&
    adminStatus &&
    !adminStatus.adminClaimed &&
    !adminStatus.envPasscodeConfigured;

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-slate-800 bg-[#0B1528] p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold text-white">
            {mode === 'register'
              ? 'Create Driver Account'
              : mode === 'forgot'
                ? 'Reset Password'
                : mode === 'admin'
                  ? showFirstRunAdminClaim
                    ? 'First-Run Admin Setup'
                    : 'Administrator Sign In'
                  : 'Sign In to SmartPark'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {mode === 'admin'
              ? 'Role-protected access for managing garages, reservations, and analytics.'
              : 'Manage reservations, save favourite garages, and view payment receipts.'}
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="mb-6 grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#060D1A] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('admin');
              setError(null);
            }}
            className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'admin' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Admin Access
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex.driver@smartpark.demo"
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs text-slate-300 mb-1.5">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError(null);
                  setNotice(null);
                }}
                className="text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                Forgot password?
              </button>
              <button
                type="button"
                onClick={fillDemoDriver}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5 text-blue-400" />
                Fill Demo Driver
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="reg-name" className="block text-xs text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jordan Taylor"
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="reg-email" className="block text-xs text-slate-300 mb-1.5">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jordan@example.com"
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-phone" className="block text-xs text-slate-300 mb-1.5">
                  Phone Number
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (415) 555-0188"
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-plate" className="block text-xs text-slate-300 mb-1.5">
                  Vehicle Plate
                </label>
                <input
                  id="reg-plate"
                  type="text"
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                  placeholder="CA-9201"
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 font-mono text-sm uppercase text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-vehicle" className="block text-xs text-slate-300 mb-1.5">
                  Default Vehicle
                </label>
                <select
                  id="reg-vehicle"
                  value={defaultVehicleType}
                  onChange={(e) => setDefaultVehicleType(e.target.value as VehicleType)}
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="sedan">Sedan</option>
                  <option value="suv">SUV</option>
                  <option value="ev">Electric Vehicle</option>
                  <option value="compact">Compact</option>
                  <option value="motorcycle">Two-Wheeler</option>
                </select>
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-xs text-slate-300 mb-1.5">
                  Password (min 8 chars)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label htmlFor="forgot-email" className="block text-xs text-slate-300 mb-1.5">
                Registered Email
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex.driver@smartpark.demo"
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            {demoIssuedCode && (
              <div className="rounded-lg border border-blue-500/40 bg-blue-950/30 p-3 text-xs text-blue-200">
                <p className="font-semibold">Demo Verification Code (No SMTP server configured):</p>
                <p className="mt-1 font-mono text-base font-bold text-white">
                  {demoIssuedCode}
                </p>
              </div>
            )}

            {resetStep === 'verify' && (
              <>
                <div>
                  <label htmlFor="reset-code" className="block text-xs text-slate-300 mb-1.5">
                    6-Digit Verification Code
                  </label>
                  <input
                    id="reset-code"
                    type="text"
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="reset-new-pw" className="block text-xs text-slate-300 mb-1.5">
                    New Password (min 8 chars)
                  </label>
                  <input
                    id="reset-new-pw"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </>
            )}

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Back to Sign In
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {resetStep === 'request' ? 'Send Verification Code' : 'Update Password'}
              </button>
            </div>
          </form>
        )}

        {mode === 'admin' && (
          <form
            onSubmit={showFirstRunAdminClaim ? handleAdminClaim : handleLogin}
            className="space-y-4"
          >
            <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3.5 text-xs text-slate-300 flex items-start gap-2.5">
              <Shield className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
              <span>
                {showFirstRunAdminClaim
                  ? 'No administrator account has been claimed yet. Create the first administrator credentials below to lock and access the Admin Console.'
                  : 'Sign in with your administrator email and password (or configured ADMIN_PASSCODE).'}
              </span>
            </div>

            {showFirstRunAdminClaim && (
              <div>
                <label htmlFor="admin-name" className="block text-xs text-slate-300 mb-1.5">
                  Administrator Name
                </label>
                <input
                  id="admin-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Operations Lead"
                  className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-email" className="block text-xs text-slate-300 mb-1.5">
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@smartpark.demo"
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs text-slate-300 mb-1.5">
                Password {showFirstRunAdminClaim ? '(min 8 chars)' : ''}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                minLength={showFirstRunAdminClaim ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? 'Authenticating...'
                : showFirstRunAdminClaim
                  ? 'Claim Admin Access'
                  : 'Sign In as Administrator'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
