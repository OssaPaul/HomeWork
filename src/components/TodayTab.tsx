import React, { useEffect, useState, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, Chore, Product, ShoppingTrip } from '../lib/supabase';
import {
  CheckCircle2,
  Circle,
  ShoppingCart,
  AlertTriangle,
  Calendar,
  TrendingUp,
  Sparkles,
} from 'lucide-react';

interface TodayTabProps {
  household: Household;
  onNavigateMarket: () => void;
}

export const TodayTab: React.FC<TodayTabProps> = ({ household, onNavigateMarket }) => {
  const [chores, setChores] = useState<Chore[]>([]);
  const [productsMap, setProductsMap] = useState<Record<string, Product>>({});
  const [projectedMarket, setProjectedMarket] = useState(0);
  const [spentMarkets, setSpentMarkets] = useState(0);
  const [loading, setLoading] = useState(true);

  const [pendingExhaustion, setPendingExhaustion] = useState<{
    chore: Chore;
    product: Product;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);

    const [{ data: choresData }, { data: productsData }, { data: tripsData }] =
      await Promise.all([
        supabase
          .from('chores')
          .select('*')
          .eq('household_id', household.id)
          .eq('is_done', false)
          .order('next_due_date', { ascending: true }),
        supabase.from('products').select('*').eq('household_id', household.id),
        supabase.from('shopping_trips').select('*').eq('household_id', household.id),
      ]);

    const pMap: Record<string, Product> = {};
    (productsData || []).forEach((p: Product) => {
      pMap[p.id] = p;
    });
    setProductsMap(pMap);
    setChores((choresData as Chore[]) || []);

    const activeTrip = (tripsData || []).find(
      (t: ShoppingTrip) => t.status === 'planned' || t.status === 'shopping'
    );
    setProjectedMarket(Number(activeTrip?.projected_total || 0));

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const completedMonthTotal = (tripsData || [])
      .filter(
        (t: ShoppingTrip & { completed_at?: string }) =>
          t.status === 'completed' && t.completed_at && t.completed_at >= monthStart
      )
      .reduce((acc: number, t: ShoppingTrip) => acc + Number(t.actual_total || 0), 0);

    setSpentMarkets(completedMonthTotal);
    setLoading(false);
  }, [household.id]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const advanceChoreDate = async (chore: Chore) => {
    setChores((prev) => prev.filter((c) => c.id !== chore.id));

    if (chore.frequency_days && chore.frequency_days > 0) {
      const base = new Date(chore.next_due_date + 'T12:00:00');
      base.setDate(base.getDate() + chore.frequency_days);
      const nextDate = base.toISOString().split('T')[0];

      await supabase
        .from('chores')
        .update({ next_due_date: nextDate, is_done: false })
        .eq('id', chore.id);
    } else {
      await supabase.from('chores').update({ is_done: true }).eq('id', chore.id);
    }
  };

  const handleCompleteClick = async (chore: Chore) => {
    if (chore.linked_product_id && productsMap[chore.linked_product_id]) {
      setPendingExhaustion({
        chore,
        product: productsMap[chore.linked_product_id],
      });
      return;
    }
    await advanceChoreDate(chore);
  };

  const resolveExhaustion = async (exhausted: boolean) => {
    if (!pendingExhaustion) return;
    const { chore, product } = pendingExhaustion;
    setPendingExhaustion(null);

    if (exhausted) {
      await supabase.from('products').update({ stock_status: 'red' }).eq('id', product.id);
    }
    await advanceChoreDate(chore);
    await loadDashboard();
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const dueChores = chores.filter((c) => c.next_due_date <= todayStr);
  const upcomingChores = chores.filter((c) => c.next_due_date > todayStr);
  const upcomingChoresCost = chores.reduce((sum, c) => sum + Number(c.estimated_cost || 0), 0);

  const totalBudget = Number(household.monthly_budget || 0);
  const remainingBudget = totalBudget - spentMarkets;
  const projectedCommitments = projectedMarket + upcomingChoresCost;
  const usagePercent =
    totalBudget > 0 ? Math.min(100, Math.round((spentMarkets / totalBudget) * 100)) : 0;

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4 shadow-lg shadow-slate-200/70 dark:shadow-xl">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Saldo disponible del mes
          </span>
          <span className="text-[11px] bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 px-2.5 py-1 rounded-full text-slate-500 dark:text-slate-400">
            Tope: <strong className="text-slate-800 dark:text-slate-200">{formatCOP(totalBudget)}</strong>
          </span>
        </div>

        <div>
          <div
            className={`text-3xl font-black tracking-tight ${
              remainingBudget < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatCOP(remainingBudget)}
          </div>

          {totalBudget > 0 && (
            <div className="mt-3 space-y-1">
              <div className="h-2 w-full bg-slate-100 dark:bg-slate-950 rounded-full overflow-hidden border border-slate-200 dark:border-slate-800/80">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    usagePercent >= 90
                      ? 'bg-gradient-to-r from-amber-400 to-rose-500'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-400'
                  }`}
                  style={{ width: `${usagePercent}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400">
                <span>Ejecutado: {usagePercent}%</span>
                <span>Comprometido est.: {formatCOP(projectedCommitments)}</span>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="bg-slate-50 dark:bg-slate-950/85 border border-slate-200/80 dark:border-slate-800/70 rounded-2xl p-2.5">
            <span className="block text-[10px] text-slate-500 dark:text-slate-400">Gastado mes</span>
            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              {formatCOP(spentMarkets)}
            </span>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/85 border border-slate-200/80 dark:border-slate-800/70 rounded-2xl p-2.5">
            <span className="block text-[10px] text-slate-500 dark:text-slate-400">Próx. mercado</span>
            <span className="text-xs font-extrabold text-amber-600 dark:text-amber-300">
              {formatCOP(projectedMarket)}
            </span>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/85 border border-slate-200/80 dark:border-slate-800/70 rounded-2xl p-2.5">
            <span className="block text-[10px] text-slate-500 dark:text-slate-400">Oficios est.</span>
            <span className="text-xs font-extrabold text-cyan-700 dark:text-cyan-300">
              {formatCOP(upcomingChoresCost)}
            </span>
          </div>
        </div>

        {projectedCommitments > remainingBudget && remainingBudget >= 0 && (
          <div className="flex items-center gap-2 text-[11px] text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-400/10 border border-amber-200 dark:border-amber-400/30 rounded-2xl px-3 py-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              Mercado + oficios proyectados ({formatCOP(projectedCommitments)}) superan tu saldo
              restante.
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onNavigateMarket}
          className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 rounded-2xl text-xs font-extrabold text-white dark:text-slate-950 shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition active:scale-[0.99]"
        >
          <ShoppingCart className="w-4 h-4" />
          Revisar proyección de mercado
        </button>
      </div>

      {pendingExhaustion && (
        <div className="bg-white dark:bg-slate-900 border-2 border-amber-400 rounded-3xl p-4 space-y-3 shadow-2xl">
          <p className="text-xs font-bold text-amber-600 dark:text-amber-300">
            Oficio completado: "{pendingExhaustion.chore.title}"
          </p>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            ¿Se agotó "{pendingExhaustion.product.name}"?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => resolveExhaustion(true)}
              className="py-2.5 bg-rose-500 hover:bg-rose-400 text-white font-bold rounded-xl text-xs active:scale-95 transition"
            >
              Sí, pasar a Rojo
            </button>
            <button
              type="button"
              onClick={() => resolveExhaustion(false)}
              className="py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl text-xs active:scale-95 transition"
            >
              No, aún hay
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-bold text-sm text-slate-800 dark:text-slate-200">
            Oficios para hoy / vencidos
          </h2>
          <span className="text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-0.5 rounded-full text-slate-500 dark:text-slate-400">
            {dueChores.length} pendientes
          </span>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-6 text-center">Cargando tareas...</p>
        ) : dueChores.length === 0 ? (
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-3xl p-5 text-center space-y-1.5 shadow-sm">
            <Sparkles className="w-5 h-5 text-emerald-500 dark:text-emerald-400 mx-auto" />
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              ¡Todo al día por hoy!
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tienes {upcomingChores.length} oficio(s) programado(s) más adelante.
            </p>
          </div>
        ) : (
          dueChores.map((chore) => (
            <div
              key={chore.id}
              className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm transition"
            >
              <button
                type="button"
                onClick={() => handleCompleteClick(chore)}
                className="flex items-center gap-3 text-left flex-1 min-w-0 active:scale-[0.99]"
              >
                <Circle className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {chore.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    {chore.next_due_date}
                    {chore.estimated_cost > 0 && ` · ${formatCOP(chore.estimated_cost)}`}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleCompleteClick(chore)}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-xs font-bold shrink-0 transition"
              >
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Listo
                </span>
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};