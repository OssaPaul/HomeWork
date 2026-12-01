import React, { useEffect, useState, useCallback } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import type { Household } from './lib/supabase';
import { useTheme } from './lib/theme';
import { AuthScreen } from './components/AuthScreen';
import { UpgradeModal } from './components/UpgradeModal';
import { TodayTab } from './components/TodayTab';
import { MarketTab } from './components/MarketTab';
import { PantryTab } from './components/PantryTab';
import { ChoresBudgetTab } from './components/ChoresBudgetTab';
import {
  CalendarCheck,
  ShoppingCart,
  Package,
  Wallet,
  Crown,
  LogOut,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';

type TabKey = 'today' | 'market' | 'pantry' | 'chores';

export function App() {
  const { theme, toggleTheme } = useTheme();
  const [session, setSession] = useState<Session | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadHousehold = useCallback(async (currentSession: Session) => {
    const userId = currentSession.user.id;
    const metaLocation = (
      currentSession.user.user_metadata?.household_name as string | undefined
    )?.trim();

    try {
      const { data: member } = await supabase
        .from('household_members')
        .select('household_id')
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle();

      if (member?.household_id) {
        const { data: hh } = await supabase
          .from('households')
          .select('*')
          .eq('id', member.household_id)
          .maybeSingle();

        if (hh) {
          let resolvedHh = hh as Household;
          if (
            metaLocation &&
            (!resolvedHh.name || resolvedHh.name.trim().toLowerCase() === 'mi hogar')
          ) {
            const { data: updatedHh } = await supabase
              .from('households')
              .update({ name: metaLocation })
              .eq('id', resolvedHh.id)
              .select()
              .maybeSingle();
            if (updatedHh) resolvedHh = updatedHh as Household;
          }
          setHousehold(resolvedHh);
        } else {
          setHousehold(null);
        }
      } else {
        setHousehold(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data: { session: currentSession } }) => {
        if (!mounted) return;
        setSession(currentSession);
        if (currentSession?.user) {
          loadHousehold(currentSession);
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession?.user) {
        setLoading(true);
        loadHousehold(newSession);
      } else {
        setHousehold(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadHousehold]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-2xl border-2 border-emerald-500/30 border-t-emerald-500 animate-spin" />
        <span className="text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
          Sincronizando tu hogar...
        </span>
      </div>
    );
  }

  if (!session) return <AuthScreen />;

  if (!household) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 flex flex-col items-center justify-center p-6 text-center gap-4 max-w-md mx-auto">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3 shadow-xl">
          <p className="text-sm font-semibold">No se encontró un hogar asociado a tu cuenta.</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Verifica que el trigger de creación automática de hogar esté activo en Supabase.
          </p>
          <button
            onClick={() => supabase.auth.signOut()}
            className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl text-xs font-semibold transition"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  const navItems: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'today', label: 'Hoy', icon: <CalendarCheck className="w-5 h-5" /> },
    { key: 'market', label: 'Mercado', icon: <ShoppingCart className="w-5 h-5" /> },
    { key: 'pantry', label: 'Despensa', icon: <Package className="w-5 h-5" /> },
    { key: 'chores', label: 'Oficios', icon: <Wallet className="w-5 h-5" /> },
  ];

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden transition-colors">
      <div className="pointer-events-none fixed -top-32 left-1/2 -translate-x-1/2 w-[480px] h-72 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none fixed bottom-0 left-1/2 -translate-x-1/2 w-[420px] h-56 rounded-full bg-cyan-500/10 blur-3xl" />

      <div className="relative z-10 max-w-md mx-auto min-h-screen flex flex-col pb-28">
        <header className="sticky top-0 z-30 bg-white/85 dark:bg-slate-950/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 p-[1px] shadow-md shadow-emerald-500/20 shrink-0">
              <div
                translate="no"
                className="w-full h-full bg-white dark:bg-slate-950 rounded-[11px] flex items-center justify-center font-black text-xs text-emerald-600 dark:text-emerald-400"
              >
                HW
              </div>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block leading-none mb-0.5">
                Hogar activo
              </span>
              <h1 className="font-bold text-base tracking-tight text-slate-900 dark:text-white truncate">
                {household.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-amber-300 transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {household.plan_tier === 'free' ? (
              <button
                onClick={() => setShowUpgrade(true)}
                className="flex items-center gap-1 bg-amber-100 hover:bg-amber-200/80 dark:bg-amber-400/15 dark:hover:bg-amber-400/25 border border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-300 px-2.5 py-1.5 rounded-full text-xs font-bold active:scale-95 transition"
              >
                <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Pro
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/35 px-2.5 py-1 rounded-full text-[11px] font-bold">
                <Sparkles className="w-3 h-3" />
                PRO
              </span>
            )}

            <button
              onClick={() => supabase.auth.signOut()}
              title="Salir"
              className="p-2 rounded-xl bg-slate-100 hover:bg-rose-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 pt-4">
          {activeTab === 'today' && (
            <TodayTab household={household} onNavigateMarket={() => setActiveTab('market')} />
          )}
          {activeTab === 'market' && <MarketTab household={household} />}
          {activeTab === 'pantry' && (
            <PantryTab household={household} onUpgrade={() => setShowUpgrade(true)} />
          )}
          {activeTab === 'chores' && (
            <ChoresBudgetTab
              household={household}
              onHouseholdUpdate={setHousehold}
              onUpgrade={() => setShowUpgrade(true)}
            />
          )}
        </main>

        <nav className="fixed bottom-3 left-3 right-3 z-40 max-w-md mx-auto">
          <div className="bg-white/95 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200 dark:border-slate-800/90 rounded-2xl shadow-xl shadow-slate-300/50 dark:shadow-black/70 grid grid-cols-4 p-1.5">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveTab(item.key)}
                  className={`relative flex flex-col items-center justify-center gap-1 py-2 rounded-xl transition-all ${
                    active
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-bold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {item.icon}
                  <span className="text-[11px] font-semibold tracking-tight">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {showUpgrade && (
          <UpgradeModal household={household} onClose={() => setShowUpgrade(false)} />
        )}
      </div>
    </div>
  );
}

export default App;