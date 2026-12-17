import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { ArrowRight, ExternalLink, LogIn, LogOut, RefreshCw, ShieldAlert, Smartphone, Users, CalendarCheck2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { auth, googleProvider } from '../firebase';
import { AdminUserStats, fetchAdminUserStats } from '../services/userPresenceService';
import firebaseConfig from '../../firebase-applet-config.json';

const ADMIN_EMAIL = 'mohamed.mahless@gmail.com';

export default function AdminStats() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<AdminUserStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isAdminUser = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  const loadStats = useCallback(async () => {
    if (!isAdminUser) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchAdminUserStats();
      setStats(data);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'تعذر تحميل إحصائيات المستخدمين'
      );
    } finally {
      setLoading(false);
    }
  }, [isAdminUser]);

  useEffect(() => {
    if (authReady && isAdminUser) {
      void loadStats();
    }
  }, [authReady, isAdminUser, loadStats]);

  const handleLogin = async () => {
    setErrorMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'تعذر إتمام تسجيل الدخول'
      );
    }
  };

  const handleLogout = async () => {
    setStats(null);
    await signOut(auth);
  };

  const firestoreConsoleUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data/~2Fapp_users`;

  return (
    <div className="pb-28 pt-24 px-4 max-w-2xl mx-auto">
      <div className="flex items-center justify-between gap-3 mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl glass border border-primary/20 text-sm font-bold text-primary dark:text-emerald-400"
        >
          <ArrowRight size={16} />
          <span>العودة للرئيسية</span>
        </Link>

        {user && (
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold"
          >
            <LogOut size={14} />
            <span>تسجيل الخروج</span>
          </button>
        )}
      </div>

      <div className="glass rounded-3xl p-6 card-shadow border border-primary/15 dark:border-emerald-500/20">
        <h1 className="text-xl font-black text-slate-900 dark:text-white mb-1">
          إحصائيات مستخدمي التطبيق
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
          متابعة خاصة للمشرف لمعرفة عدد الأجهزة المسجلة والنشطة دون أي بيانات شخصية للمستخدمين.
        </p>

        {!authReady ? (
          <div className="flex justify-center py-10">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : !user ? (
          <div className="text-center py-6">
            <button
              type="button"
              onClick={() => void handleLogin()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-primary dark:bg-emerald-500 text-white font-black text-sm shadow-lg active:scale-95 transition-all"
            >
              <LogIn size={18} />
              <span>تسجيل الدخول بحساب المشرف</span>
            </button>
          </div>
        ) : !isAdminUser ? (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3 text-amber-800 dark:text-amber-300">
            <ShieldAlert size={20} className="shrink-0 mt-0.5" />
            <div className="text-sm font-bold">
              هذا الحساب ({user.email}) غير مصرح له بعرض إحصائيات المشرف.
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-primary/5 dark:bg-emerald-500/10 border border-primary/15 dark:border-emerald-500/20 text-center">
                <Users size={20} className="mx-auto mb-1.5 text-primary dark:text-emerald-400" />
                <div className="text-2xl font-black text-slate-900 dark:text-white">
                  {stats ? stats.totalUsers.toLocaleString('ar-EG') : '—'}
                </div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">
                  إجمالي المستخدمين
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center">
                <CalendarCheck2 size={20} className="mx-auto mb-1.5 text-emerald-600 dark:text-emerald-400" />
                <div className="text-2xl font-black text-slate-900 dark:text-white">
                  {stats ? stats.activeToday.toLocaleString('ar-EG') : '—'}
                </div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">
                  النشطون اليوم
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center">
                <Smartphone size={20} className="mx-auto mb-1.5 text-amber-600 dark:text-amber-400" />
                <div className="text-2xl font-black text-slate-900 dark:text-white">
                  {stats ? stats.installedPwaUsers.toLocaleString('ar-EG') : '—'}
                </div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">
                  المثبتون كتطبيق
                </div>
              </div>
            </div>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs font-bold text-rose-700 dark:text-rose-300">
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadStats()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary dark:bg-emerald-500 text-white text-xs font-black active:scale-95 transition-all disabled:opacity-60"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                <span>تحديث الإحصائيات</span>
              </button>

              <a
                href={firestoreConsoleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                <span>فتح في لوحة تحكم Firebase</span>
                <ExternalLink size={13} />
              </a>
            </div>

            {stats && stats.recentDevices.length > 0 && (
              <div>
                <h2 className="text-sm font-black text-slate-700 dark:text-slate-200 mb-2">
                  أحدث الجلسات النشطة ({stats.recentDevices.length})
                </h2>
                <div className="divide-y divide-black/5 dark:divide-white/5 rounded-2xl border border-black/5 dark:border-white/10 overflow-hidden">
                  {stats.recentDevices.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-white/40 dark:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-slate-800 dark:text-slate-100 truncate" dir="ltr">
                          {item.deviceLabel}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                          #{item.id}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary dark:text-emerald-400 font-bold shrink-0">
                          {item.isStandalone ? 'تطبيق مثبت' : 'متصفح'}
                        </span>
                      </div>
                      <span className="text-slate-500 dark:text-slate-400 shrink-0">
                        {item.lastSeenLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
