import React, { useEffect, useState, useCallback } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import type { Household, HouseholdRole } from './lib/supabase';
import { TodayTab } from './components/TodayTab';
import { MarketTab } from './components/MarketTab';
import { PantryTab } from './components/PantryTab';
import { ChoresBudgetTab } from './components/ChoresBudgetTab';
import { AuthScreen } from './components/AuthScreen';
import { ProModal } from './components/ProModal';
import { HelpModal } from './components/HelpModal';
import {
  CalendarCheck,
  ShoppingCart,
  Package,
  Wallet,
  Crown,
  LogOut,
  Sun,
  Moon,
  HelpCircle,
  Sparkles,
  X,
} from 'lucide-react';

type TabKey = 'today' | 'market' | 'pantry' | 'chores';
type ThemeMode = 'dark' | 'light';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [household, setHousehold] = useState<Household | null>(null);
  const [userRole, setUserRole] = useState<HouseholdRole>('owner');
  const [staffRecordId, setStaffRecordId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [showProModal, setShowProModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('hw_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('hw_theme', theme);
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadHousehold = useCallback(async (currentSession: Session) => {
    const userId = currentSession.user.id;
    const userEmail = (currentSession.user.email || '').trim().toLowerCase();

    setDataLoading(true);
    try {
      const { data: memberships, error: memError } = await supabase
        .from('household_members')
        .select('household_id, role')
        .eq('user_id', userId);

      if (memError) {
        console.error('Error cargando membresía:', memError);
      }

      let chosenMembership = memberships?.[0] as
        | { household_id: string; role: HouseholdRole }
        | undefined;

      if (memberships && memberships.length > 1) {
        const nonOwner = memberships.find(
          (m) => (m as { role: HouseholdRole }).role !== 'owner'
        );
        if (nonOwner) {
          chosenMembership = nonOwner as { household_id: string; role: HouseholdRole };
        }
      }

      if (!chosenMembership) {
        const { data: owned } = await supabase
          .from('households')
          .select('*')
          .limit(1)
          .maybeSingle();

        if (owned) {
          setHousehold(owned as Household);
          setUserRole('owner');
        } else {
          setHousehold(null);
          setUserRole('owner');
        }
        setStaffRecordId(null);
        setCurrentUserName(currentSession.user.email || null);
        return;
      }

      const resolvedRole: HouseholdRole = chosenMembership.role || 'owner';
      setUserRole(resolvedRole);

      const [{ data: hData }, { data: staffRow }] = await Promise.all([
        supabase
          .from('households')
          .select('*')
          .eq('id', chosenMembership.household_id)
          .single(),
        supabase
          .from('household_staff')
          .select('id, full_name, email')
          .eq('household_id', chosenMembership.household_id)
          .or(
            userEmail
              ? `user_id.eq.${userId},email.ilike.${userEmail}`
              : `user_id.eq.${userId}`
          )
          .limit(1)
          .maybeSingle(),
      ]);

      const resolvedHousehold = (hData as Household) || null;
      setHousehold(resolvedHousehold);
      setStaffRecordId((staffRow as { id?: string } | null)?.id || null);

      const staffFullName = (staffRow as { full_name?: string } | null)?.full_name?.trim();
      const metaName =
        typeof currentSession.user.user_metadata?.full_name === 'string'
          ? currentSession.user.user_metadata.full_name.trim()
          : '';

      setCurrentUserName(staffFullName || metaName || currentSession.user.email || null);

      if (resolvedHousehold) {
        try {
          const seenKey = `hw_seen_guide_${userId}_${resolvedHousehold.id}`;
          if (!localStorage.getItem(seenKey)) {
            setShowWelcomeBanner(true);
          }
        } catch {
          setShowWelcomeBanner(true);
        }
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session?.user) {
      loadHousehold(session);
    } else {
      setHousehold(null);
      setUserRole('owner');
      setStaffRecordId(null);
      setCurrentUserName(null);
      setShowWelcomeBanner(false);
    }
  }, [session, loadHousehold]);

  useEffect(() => {
    if (userRole === 'staff' && activeTab === 'chores') {
      setActiveTab('today');
    }
  }, [userRole, activeTab]);

  const dismissWelcomeBanner = () => {
    setShowWelcomeBanner(false);
    if (session?.user && household) {
      try {
        localStorage.setItem(`hw_seen_guide_${session.user.id}_${household.id}`, '1');
      } catch {
        // Ignorar
      }
    }
  };

  const openHelpFromBanner = () => {
    dismissWelcomeBanner();
    setShowHelpModal(true);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setHousehold(null);
    setStaffRecordId(null);
    setCurrentUserName(null);
    setShowWelcomeBanner(false);
    setActiveTab('today');
  };

  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-slate-900 border border-amber-500/40 rounded-3xl p-6 space-y-3">
          <h1 className="text-lg font-bold text-amber-300">Configuración pendiente de Supabase</h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            Crea el archivo <code className="text-emerald-300">.env</code> en la raíz del proyecto
            con tus credenciales reales de Supabase:
          </p>
          <pre className="bg-slate-950 border border-slate-800 rounded-2xl p-3 text-[11px] text-emerald-300 overflow-x-auto">
{`VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu_anon_key`}
          </pre>
        </div>
      </div>
    );
  }

  if (authLoading || (session && dataLoading && !household)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center gap-3 transition-colors">
        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center font-black text-slate-950 shadow-lg shadow-emerald-500/20">
          HW
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 tracking-wide animate-pulse">
          Cargando HomeWork...
        </p>
      </div>
    );
  }

  if (!session) {
    return <AuthScreen />;
  }

  if (!household) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-5">
        <div className="max-w-sm w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-xl">
          <p className="text-sm font-semibold">No se encontró un hogar asociado a tu cuenta.</p>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold transition"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  const isStaff = userRole === 'staff';
  const isPro =
    household.plan_tier === 'pro' &&
    (!household.plan_expires_at || new Date(household.plan_expires_at) > new Date());

  const roleLabel =
    userRole === 'owner' ? 'ADMIN' : userRole === 'member' ? 'FAMILIAR' : 'PERSONAL';

  const navItems: {
    key: TabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = isStaff
    ? [
        { key: 'today', label: 'Mis Oficios', icon: CalendarCheck },
        { key: 'market', label: 'Mercado', icon: ShoppingCart },
        { key: 'pantry', label: 'Despensa', icon: Package },
      ]
    : [
        { key: 'today', label: 'Hoy', icon: CalendarCheck },
        { key: 'market', label: 'Mercado', icon: ShoppingCart },
        { key: 'pantry', label: 'Despensa', icon: Package },
        { key: 'chores', label: 'Oficios', icon: Wallet },
      ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col selection:bg-emerald-500/30 transition-colors">
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-950/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 px-4 py-3 transition-colors">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center font-black text-slate-950 text-sm shrink-0 shadow-md shadow-emerald-500/20">
              HW
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-bold">
                  Hogar Activo · {roleLabel}
                </span>
                {currentUserName && (
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/90 px-2 py-0.5 rounded-full truncate max-w-[140px]">
                    {currentUserName}
                  </span>
                )}
              </div>
              <h1 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {household.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHelpModal(true)}
              title="Ayuda y recorrido rápido"
              aria-label="Abrir ayuda"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-emerald-600 dark:text-emerald-400 transition"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              aria-label="Cambiar tema claro u oscuro"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-amber-500 dark:text-amber-300 transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {!isStaff && (
              <button
                type="button"
                onClick={() => setShowProModal(true)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                  isPro
                    ? 'bg-amber-400/15 text-amber-600 dark:text-amber-300 border border-amber-400/40'
                    : 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-md shadow-amber-500/20'
                }`}
              >
                <Crown className="w-3.5 h-3.5" />
                {isPro ? 'Pro' : 'Activar Pro'}
              </button>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              title="Cerrar sesión"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-md w-full mx-auto px-4 pt-4 pb-24 space-y-3">
        {showWelcomeBanner && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3.5 flex items-start justify-between gap-2.5 shadow-sm">
            <div className="flex items-start gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                  {isStaff
                    ? '¡Bienvenido! Aquí ves tus oficios, avisos de despensa y cierre de mercado.'
                    : '¡Bienvenido! Marca faltantes en Despensa, arma el Mercado y cierra con tirilla.'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openHelpFromBanner}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white dark:text-slate-950 text-[11px] font-extrabold transition"
                  >
                    Ver guía rápida
                  </button>
                  <button
                    type="button"
                    onClick={dismissWelcomeBanner}
                    className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:underline"
                  >
                    Ya entiendo
                  </button>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissWelcomeBanner}
              aria-label="Cerrar aviso de bienvenida"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {activeTab === 'today' && (
          <TodayTab
            household={household}
            userRole={userRole}
            staffRecordId={staffRecordId}
            onNavigateMarket={() => setActiveTab('market')}
          />
        )}
        {activeTab === 'market' && <MarketTab household={household} hidePrices={isStaff} />}
        {activeTab === 'pantry' && (
          <PantryTab
            household={household}
            hidePrices={isStaff}
            onUpgrade={() => setShowProModal(true)}
          />
        )}
        {activeTab === 'chores' && !isStaff && (
          <ChoresBudgetTab
            household={household}
            userRole={userRole}
            onHouseholdUpdate={setHousehold}
            onUpgrade={() => setShowProModal(true)}
          />
        )}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-950/90 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800/90 transition-colors">
        <div
          className={`max-w-md mx-auto grid ${
            isStaff ? 'grid-cols-3' : 'grid-cols-4'
          } px-2 py-1.5`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className={`w-5 h-5 mb-0.5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                <span className="text-[11px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {showHelpModal && (
        <HelpModal
          householdName={household.name}
          userRole={userRole}
          userName={currentUserName}
          onClose={() => setShowHelpModal(false)}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      )}

      {showProModal && !isStaff && (
        <ProModal
          household={household}
          onClose={() => setShowProModal(false)}
          onActivated={(updated) => {
            setHousehold(updated);
            setShowProModal(false);
          }}
        />
      )}
    </div>
  );
}

export default App;
