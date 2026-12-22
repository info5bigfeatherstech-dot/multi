import React, { useState, useEffect, useRef } from 'react';
import { 
  Lock, 
  Mail, 
  Phone,
  ArrowRight, 
  Store,
  Eye,
  EyeOff,
  CheckCircle2,
  ShieldAlert
} from 'lucide-react';
import { mockAdminStore, AdminUser } from '../mockAdminStore';
import { adminAuthApi, adminStaffApi } from '../../../api/adminIndex';
import toast from 'react-hot-toast';

const LOCKOUT_SEQUENCE = [0, 0, 0, 30, 60, 300];
const getLockDuration = (n: number) => LOCKOUT_SEQUENCE[Math.min(n, LOCKOUT_SEQUENCE.length - 1)];
const LOCK_STORAGE_KEY = 'lr_admin_lock';

const readLock = () => {
  try {
    return JSON.parse(localStorage.getItem(LOCK_STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
};
const writeLock = (d: { failCount: number; unlocksAt: number }) => {
  try {
    localStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify(d));
  } catch {}
};
const clearLock = () => {
  try {
    localStorage.removeItem(LOCK_STORAGE_KEY);
  } catch {}
};
const formatLockTime = (s: number) => {
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r > 0 ? `${m}m ${r}s` : `${m}m`;
  }
  return `${s}s`;
};

interface AdminLoginProps {
  onLoginSuccess: (user: AdminUser) => void;
  onBackToStore?: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({
  onLoginSuccess,
  onBackToStore,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [failCount, setFailCount] = useState(0);
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);
  const lockTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const saved = readLock();
    if (saved) {
      const remaining = Math.ceil((saved.unlocksAt - Date.now()) / 1000);
      if (remaining > 0) {
        setFailCount(saved.failCount || 0);
        setLockSecondsLeft(remaining);
      } else {
        clearLock();
      }
    }
    return () => {
      if (lockTimerRef.current) clearInterval(lockTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (lockTimerRef.current) clearInterval(lockTimerRef.current);
    if (lockSecondsLeft > 0) {
      lockTimerRef.current = setInterval(() => {
        setLockSecondsLeft((s) => {
          if (s <= 1) {
            if (lockTimerRef.current) clearInterval(lockTimerRef.current);
            clearLock();
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    }
    return () => {
      if (lockTimerRef.current) clearInterval(lockTimerRef.current);
    };
  }, [lockSecondsLeft]);

  const startLock = (newFailCount: number) => {
    const duration = getLockDuration(newFailCount);
    if (duration > 0) {
      writeLock({ failCount: newFailCount, unlocksAt: Date.now() + duration * 1000 });
      setLockSecondsLeft(duration);
    }
  };

  const cleanIdentifier = identifier.trim();
  const isPhone = /^[0-9+() -]{7,15}$/.test(cleanIdentifier);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockSecondsLeft > 0 || isLoading) return;
    setError(null);

    if (!cleanIdentifier) {
      setError('Please provide your admin email address or mobile number.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsLoading(true);
    try {
      const data = await adminAuthApi.login({ 
        identifier: cleanIdentifier,
        password 
      });
      const accessToken = String(data?.accessToken || localStorage.getItem('admin_access_token') || '');
      if (!accessToken || accessToken.split('.').length !== 3) {
        throw new Error('Admin login did not return a valid session');
      }
      let backendUser = data?.user;
      if (!backendUser?.permissions) {
        try {
          const me = await adminStaffApi.getMyProfile();
          backendUser = { ...(backendUser || {}), ...(me?.staff || me?.user || me || {}) };
        } catch {
          // ignore optional profile enrichment failure
        }
      }
      const user: AdminUser = {
        id: backendUser?.id || backendUser?._id || 'admin_1',
        email: backendUser?.email || (isPhone ? `${cleanIdentifier}@phone.store` : cleanIdentifier),
        name: backendUser?.name || 'Admin Manager',
        role: (backendUser?.role as any) || 'admin',
        permissions: backendUser?.permissions,
      };
      clearLock();
      setFailCount(0);
      setLockSecondsLeft(0);
      mockAdminStore.login(user.email, password, user);
      setIsLoading(false);
      onLoginSuccess(user);
      return;
    } catch (err: any) {
      const newFail = failCount + 1;
      const duration = getLockDuration(newFail);
      setFailCount(newFail);
      startLock(newFail);
      const friendlyError =
        duration > 0
          ? `Too many failed attempts. Locked for ${formatLockTime(duration)}.`
          : err?.message || 'Your email or password, either of it is wrong. Please check and try again.';
      setError(friendlyError);
      toast.error(friendlyError, {
        duration: 4000,
        position: 'top-center',
      });
      setIsLoading(false);
      return;
    }
  };

  const isLocked = lockSecondsLeft > 0;
  const attemptsLeft = Math.max(0, 3 - failCount);
  const showWarning = failCount > 0 && failCount < 3 && !isLocked;

  return (
    <div className="min-h-screen relative flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 font-sans antialiased select-none overflow-hidden bg-white text-slate-800">
      {/* 1. Clean White Canvas with Subtle Brand Light Accents */}
      {/* Soft warm saffron top illumination */}
      <div 
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[1200px] h-[550px] bg-[radial-gradient(ellipse_at_top,rgba(164,65,1,0.05),transparent_70%)] pointer-events-none"
        aria-hidden="true" 
      />
      {/* Very subtle architectural micro-grid on white */}
      <div 
        className="absolute inset-0 opacity-[0.035] pointer-events-none bg-[linear-gradient(to_right,#0F172A_1px,transparent_1px),linear-gradient(to_bottom,#0F172A_1px,transparent_1px)] bg-[size:32px_32px]"
        aria-hidden="true" 
      />

      {/* 2. Top Brand Header */}
      <div className="relative z-10 mb-7 flex flex-col items-center animate-fadeIn">
        <div className="relative mb-3 group">
          <div className="w-16 h-16 rounded-2xl bg-white shadow-lg p-2 border border-slate-200/90 ring-4 ring-amber-500/10 flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
            <img
              src="/images/logo.jpeg"
              alt="Mehta Mart"
              className="w-full h-full object-cover rounded-xl"
            />
          </div>
          {/* Active status pulse dot */}
          <span className="absolute -bottom-1 -right-1 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-white" />
          </span>
        </div>

        <div className="text-center">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center justify-center gap-2">
            Mehta Mart
          </h1>
          <div className="flex items-center justify-center gap-2 mt-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A44101] bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/80">
              Operations Console
            </span>
            <span className="text-slate-300 text-xs">•</span>
            <span className="text-xs text-slate-500 font-medium">
              Enterprise Hub
            </span>
          </div>
        </div>
      </div>

      {/* 3. Executive Login Card */}
      <div className="relative z-10 w-full max-w-[440px] bg-white rounded-3xl shadow-[0_20px_50px_-12px_rgba(15,23,42,0.1),0_0_0_1px_rgba(15,23,42,0.06)] overflow-hidden border border-slate-200/90">
        
        {/* Top subtle brand gradient highlight line */}
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-[#A44101] to-orange-600" />

        <div className="p-7 sm:p-8">
          {/* Card Header */}
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Sign In to Dashboard
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Authenticate with your administrator email or phone to access inventory, live orders, and system analytics.
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold animate-fadeIn flex items-start gap-2">
              <span className="text-rose-500 font-bold">!</span>
              <span>{error}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email or Phone Field */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Admin Email or Mobile Number
              </label>
              <div className="relative group">
                {isPhone ? (
                  <Phone className="w-4 h-4 text-[#A44101] absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors" />
                ) : (
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors group-focus-within:text-[#A44101]" />
                )}
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Admin email or 10-digit mobile"
                  autoComplete="username"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white text-xs sm:text-sm text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:border-[#A44101] focus:ring-4 focus:ring-[#A44101]/10 focus:outline-none transition-all"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Password
                </label>
                
              </div>
              <div className="relative group">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors group-focus-within:text-[#A44101]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                  required
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white text-xs sm:text-sm text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:border-[#A44101] focus:ring-4 focus:ring-[#A44101]/10 focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none cursor-pointer p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] accent-[#A44101] cursor-pointer"
                />
                <span className="text-xs text-slate-600 font-medium">
                  Remember this device
                </span>
              </label>
              <span className="text-[11px] text-slate-400">
                Auto-timeout 24h
              </span>
            </div>

            {/* Lockout / Warning Banners */}
            {isLocked && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Account temporarily locked. Try again in {formatLockTime(lockSecondsLeft)}.</span>
              </div>
            )}
            {showWarning && (
              <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 text-[#A44101]" />
                <span>{attemptsLeft} attempt{attemptsLeft === 1 ? '' : 's'} remaining before temporary lockout.</span>
              </div>
            )}

            {/* Submit Primary CTA */}
            <button
              type="submit"
              disabled={isLoading || isLocked}
              className="w-full mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#A44101] to-[#BD4E04] hover:from-[#8C3701] hover:to-[#A44101] text-white text-sm font-bold shadow-md shadow-[#A44101]/25 hover:shadow-lg hover:shadow-[#A44101]/35 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Verifying Credentials...</span>
                </div>
              ) : (
                <>
                  <span>Sign In to Console</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Return to Customer Storefront Link */}
          {onBackToStore && (
            <div className="mt-6 pt-4 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={onBackToStore}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer py-1"
              >
                <Store className="w-3.5 h-3.5" />
                <span>Return to Customer Storefront</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4. Executive Security Footer */}
      <div className="relative z-10 mt-6 flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-[11px] text-slate-500 font-medium">
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Mehta Mart Enterprise v2.4</span>
        </div>
        <span className="hidden sm:inline text-slate-300">•</span>
        <span>Access & Refresh Token Protection</span>
        <span className="hidden sm:inline text-slate-300">•</span>
        <span>Strict Role-Based Guard</span>
      </div>
    </div>
  );
};

export default AdminLogin;
