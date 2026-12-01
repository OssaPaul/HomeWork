import React, { useEffect, useState, useCallback } from 'react';
import {
  supabase,
  Household,
  Chore,
  Product,
  ShoppingTrip,
  formatCOP,
} from '../lib/supabase';
import { CheckCircle2, Circle, ShoppingCart, AlertTriangle, Calendar } from 'lucide-react';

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

  // Estado para confirmar si un insumo vinculado se agotó al completar un oficio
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
        supabase
          .from('products')
          .select('*')
          .eq('household_id', household.id),
        supabase
          .from('shopping_trips')
          .select('*')
          .eq('household_id', household.id),
      ]);

    const pMap: Record<string, Product> = {};
    (productsData || []).forEach((p: any) => {
      pMap[p.id] = p as Product;
    });
    setProductsMap(pMap);
    setChores((choresData as Chore[]) || []);

    const activeTrip = (tripsData || []).find(
      (t: any) => t.status === 'planned' || t.status === 'shopping'
    ) as ShoppingTrip | undefined;
    setProjectedMarket(Number(activeTrip?.projected_total || 0));

    // Suma de mercados completados en el mes actual
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const completedMonthTotal = (tripsData || [])
      .filter(
        (t: any) =>
          t.status === 'completed' && t.completed_at && t.completed_at >= monthStart
      )
      .reduce((acc: number, t: any) => acc + Number(t.actual_total || 0), 0);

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
      await supabase
        .from('products')
        .update({ stock_status: 'red' })
        .eq('id', product.id);
    }
    await advanceChoreDate(chore);
    await loadDashboard();
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const dueChores = chores.filter((c) => c.next_due_date <= todayStr);
  const upcomingChores = chores.filter((c) => c.next_due_date > todayStr);
  const upcomingChoresCost = chores.reduce(
    (sum, c) => sum + Number(c.estimated_cost || 0),
    0
  );

  const remainingBudget = Number(household.monthly_budget || 0) - spentMarkets;
  const projectedCommitments = projectedMarket + upcomingChoresCost;

  return (
    <div className="space-y-4">
      {/* Tarjeta superior de flujo mensual */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-900/70 border border-slate-800 rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">Saldo disponible del mes</span>
          <span className="text-[11px] text-slate-400">
            Tope: {formatCOP(household.monthly_budget)}
          </span>
        </div>

        <div
          className={`text-2xl font-extrabold tracking-tight ${
            remainingBudget < 0 ? 'text-rose-400' : 'text-emerald-400'
          }`}
        >
          {formatCOP(remainingBudget)}
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="bg-slate-950/80 rounded-xl p-2">
            <span className="block text-[10px] text-slate-400">Gastado mes</span>
            <span className="text-xs font-bold text-slate-200">{formatCOP(spentMarkets)}</span>
          </div>
          <div className="bg-slate-950/80 rounded-xl p-2">
            <span className="block text-[10px] text-slate-400">Próx. mercado</span>
            <span className="text-xs font-bold text-amber-300">{formatCOP(projectedMarket)}</span>
          </div>
          <div className="bg-slate-950/80 rounded-xl p-2">
            <span className="block text-[10px] text-slate-400">Oficios est.</span>
            <span className="text-xs font-bold text-sky-300">{formatCOP(upcomingChoresCost)}</span>
          </div>
        </div>

        {projectedCommitments > remainingBudget && remainingBudget >= 0 && (
          <div className="flex items-center gap-2 text-[11px] text-amber-300 bg-amber-400/10 border border-amber-400/25 rounded-xl px-3 py-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Mercado + oficios proyectados ({formatCOP(projectedCommitments)}) superan tu saldo restante.
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onNavigateMarket}
          className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-semibold text-emerald-300 flex items-center justify-center gap-2"
        >
          <ShoppingCart className="w-4 h-4" />
          Revisar proyección de mercado
        </button>
      </div>

      {/* Modal rápido de 1 toque si el oficio tenía insumo vinculado */}
      {pendingExhaustion && (
        <div className="bg-slate-900 border-2 border-amber-400/60 rounded-2xl p-4 space-y-3 shadow-xl">
          <p className="text-xs font-semibold text-amber-300">
            Oficio completado: "{pendingExhaustion.chore.title}"
          </p>
          <p className="text-sm font-bold text-white">
            ¿Se agotó "{pendingExhaustion.product.name}"?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => resolveExhaustion(true)}
              className="py-2.5 bg-rose-500 text-white font-bold rounded-xl text-xs active:scale-95"
            >
              Sí, pasar a Rojo
            </button>
            <button
              type="button"
              onClick={() => resolveExhaustion(false)}
              className="py-2.5 bg-slate-800 text-slate-200 font-semibold rounded-xl text-xs active:scale-95"
            >
              No, aún hay
            </button>
          </div>
        </div>
      )}

      {/* Oficios de hoy o vencidos */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm text-slate-200">Oficios para hoy / vencidos</h2>
          <span className="text-[11px] text-slate-400">{dueChores.length} pendientes</span>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-4 text-center">Cargando tareas...</p>
        ) : dueChores.length === 0 ? (
          <div className="bg-slate-900/50 border border-slate-900 rounded-2xl p-4 text-center">
            <p className="text-xs text-slate-400">
              ¡Todo al día por hoy! Tienes {upcomingChores.length} oficio(s) programado(s) más adelante.
            </p>
          </div>
        ) : (
          dueChores.map((chore) => (
            <div
              key={chore.id}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => handleCompleteClick(chore)}
                className="flex items-center gap-3 text-left flex-1 min-w-0 active:scale-[0.99]"
              >
                <Circle className="w-6 h-6 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{chore.title}</p>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {chore.next_due_date}
                    {chore.estimated_cost > 0 && ` · ${formatCOP(chore.estimated_cost)}`}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleCompleteClick(chore)}
                className="px-3 py-1.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-semibold shrink-0"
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