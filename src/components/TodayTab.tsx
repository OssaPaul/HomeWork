import React, { useEffect, useState, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, Chore, Product, HouseholdRole, HouseholdStaff } from '../lib/supabase';
import {
  CheckCircle2,
  Circle,
  AlertTriangle,
  ShoppingCart,
  Calendar,
  TrendingUp,
  Sparkles,
  UserCheck,
} from 'lucide-react';

interface TodayTabProps {
  household: Household;
  userRole: HouseholdRole;
  staffRecordId: string | null;
  onNavigateMarket: () => void;
}

interface PendingExhaustion {
  chore: Chore;
  product: Product;
}

export const TodayTab: React.FC<TodayTabProps> = ({
  household,
  userRole,
  staffRecordId,
  onNavigateMarket,
}) => {
  const [chores, setChores] = useState<Chore[]>([]);
  const [productsMap, setProductsMap] = useState<Record<string, Product>>({});
  const [staffMap, setStaffMap] = useState<Record<string, HouseholdStaff>>({});
  const [activeStaffPayroll, setActiveStaffPayroll] = useState(0);
  const [spentMarkets, setSpentMarkets] = useState(0);
  const [projectedMarket, setProjectedMarket] = useState(0);
  const [loading, setLoading] = useState(true);
  const [onlyMyTasks, setOnlyMyTasks] = useState(userRole === 'staff');
  const [pendingExhaustion, setPendingExhaustion] = useState<PendingExhaustion | null>(null);

  const isStaff = userRole === 'staff';
  const todayStr = new Date().toISOString().slice(0, 10);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [
      { data: choresData },
      { data: productsData },
      { data: tripsData },
      { data: staffData },
    ] = await Promise.all([
      supabase
        .from('chores')
        .select('*')
        .eq('household_id', household.id)
        .eq('is_completed', false)
        .order('next_due_date', { ascending: true }),
      supabase.from('products').select('*').eq('household_id', household.id),
      supabase
        .from('shopping_trips')
        .select('status, actual_total, projected_total, completed_at')
        .eq('household_id', household.id),
      supabase
        .from('household_staff')
        .select('*')
        .eq('household_id', household.id)
        .eq('is_active', true),
    ]);

    const pMap: Record<string, Product> = {};
    (productsData || []).forEach((p: Product) => {
      pMap[p.id] = p;
    });
    setProductsMap(pMap);

    const sMap: Record<string, HouseholdStaff> = {};
    let payrollSum = 0;
    (staffData || []).forEach((s: HouseholdStaff) => {
      sMap[s.id] = s;
      payrollSum += Number(s.monthly_salary || 0);
    });
    setStaffMap(sMap);
    setActiveStaffPayroll(payrollSum);

    setChores((choresData as Chore[]) || []);

    let spent = 0;
    let projected = 0;
    (tripsData || []).forEach((t) => {
      if (
        t.status === 'completed' &&
        t.completed_at &&
        new Date(t.completed_at) >= startOfMonth
      ) {
        spent += Number(t.actual_total || 0);
      } else if (t.status === 'planning' || t.status === 'shopping') {
        projected += Number(t.projected_total || 0);
      }
    });

    setSpentMarkets(spent);
    setProjectedMarket(projected);
    setLoading(false);
  }, [household.id]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleCompleteClick = async (chore: Chore) => {
    const linkedProduct = chore.linked_product_id ? productsMap[chore.linked_product_id] : null;
    if (linkedProduct) {
      setPendingExhaustion({ chore, product: linkedProduct });
      return;
    }
    await completeChoreInDb(chore);
  };

  const completeChoreInDb = async (chore: Chore) => {
    if (chore.frequency_days && chore.frequency_days > 0) {
      const nextDate = new Date();
      nextDate.setDate(nextDate.getDate() + chore.frequency_days);
      await supabase
        .from('chores')
        .update({ next_due_date: nextDate.toISOString().slice(0, 10) })
        .eq('id', chore.id);
    } else {
      await supabase.from('chores').update({ is_completed: true }).eq('id', chore.id);
    }
    await loadDashboardData();
  };

  const resolveExhaustion = async (exhausted: boolean) => {
    if (!pendingExhaustion) return;
    const { chore, product } = pendingExhaustion;

    if (exhausted) {
      await supabase.from('products').update({ stock_status: 'red' }).eq('id', product.id);
    }
    setPendingExhaustion(null);
    await completeChoreInDb(chore);
  };

  const visibleChores = chores.filter((c) => {
    if (onlyMyTasks && staffRecordId) {
      return c.assigned_staff_id === staffRecordId;
    }
    return true;
  });

  const dueChores = visibleChores.filter((c) => c.next_due_date <= todayStr);
  const upcomingChores = visibleChores.filter((c) => c.next_due_date > todayStr);

  const upcomingChoresCost = chores
    .filter((c) => c.next_due_date <= todayStr)
    .reduce((acc, c) => acc + Number(c.estimated_cost || 0), 0);

  const totalBudget = Number(household.monthly_budget || 0);
  const availableBudget = totalBudget - spentMarkets;
  const fixedAndChoresEst = upcomingChoresCost + activeStaffPayroll;
  const projectedCommitments = projectedMarket + fixedAndChoresEst;
  const overBudgetRisk = totalBudget > 0 && projectedCommitments > availableBudget;
  const usagePercent =
    totalBudget > 0 ? Math.min(100, Math.round((spentMarkets / totalBudget) * 100)) : 0;

  return (
    <div className="space-y-4">
      {!isStaff && (
        <div className="relative overflow-hidden bg-gradient-to-br from-white via-slate-50 to-emerald-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 space-y-4 shadow-lg shadow-slate-200/60 dark:shadow-xl">
          <div className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 blur-2xl" />

          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Saldo disponible del mes
            </span>
            <span className="text-[11px] bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 px-2.5 py-1 rounded-full text-slate-600 dark:text-slate-400">
              Tope:{' '}
              <strong className="text-slate-900 dark:text-slate-200">
                {formatCOP(totalBudget)}
              </strong>
            </span>
          </div>

          <div>
            <div
              className={`text-3xl font-black tracking-tight ${
                availableBudget < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {formatCOP(availableBudget)}
            </div>

            {totalBudget > 0 && (
              <div className="mt-3 space-y-1">
                <div className="h-2 w-full bg-slate-200 dark:bg-slate-950 rounded-full overflow-hidden border border-slate-300/60 dark:border-slate-800/80">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      usagePercent > 90
                        ? 'bg-rose-500'
                        : usagePercent > 70
                        ? 'bg-amber-400'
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
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                Gastado mes
              </span>
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {formatCOP(spentMarkets)}
              </span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950/85 border border-slate-200/80 dark:border-slate-800/70 rounded-2xl p-2.5">
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                Próx. mercado
              </span>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-300">
                {formatCOP(projectedMarket)}
              </span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950/85 border border-slate-200/80 dark:border-slate-800/70 rounded-2xl p-2.5">
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                {activeStaffPayroll > 0 ? 'Oficios + Pers.' : 'Oficios est.'}
              </span>
              <span className="text-xs font-bold text-cyan-700 dark:text-cyan-300">
                {formatCOP(fixedAndChoresEst)}
              </span>
            </div>
          </div>

          {overBudgetRisk && (
            <div className="flex items-center gap-2 text-[11px] text-amber-900 dark:text-amber-200 bg-amber-100/90 dark:bg-amber-400/10 border border-amber-300 dark:border-amber-400/30 rounded-2xl px-3 py-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Compromisos proyectados ({formatCOP(projectedCommitments)}) superan tu saldo
                disponible.
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onNavigateMarket}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white dark:text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 active:scale-[0.99] transition"
          >
            <ShoppingCart className="w-4 h-4" />
            Revisar proyección de mercado
          </button>
        </div>
      )}

      {pendingExhaustion && (
        <div className="bg-white dark:bg-slate-900 border-2 border-amber-400 rounded-3xl p-4 space-y-3 shadow-xl">
          <p className="text-xs font-semibold text-amber-600 dark:text-amber-300">
            Oficio completado: "{pendingExhaustion.chore.title}"
          </p>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            ¿Se agotó "{pendingExhaustion.product.name}"?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => resolveExhaustion(true)}
              className="py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200 font-bold text-xs"
            >
              Sí, pasar a Rojo
            </button>
            <button
              type="button"
              onClick={() => resolveExhaustion(false)}
              className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs"
            >
              No, aún hay
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1 gap-2">
          <h2 className="font-bold text-sm text-slate-800 dark:text-slate-200">
            {isStaff ? 'Mis oficios asignados' : 'Oficios para hoy / vencidos'}
          </h2>
          <div className="flex items-center gap-1.5">
            {staffRecordId && (
              <button
                type="button"
                onClick={() => setOnlyMyTasks(!onlyMyTasks)}
                className={`text-[10px] px-2.5 py-0.5 rounded-full border font-semibold transition ${
                  onlyMyTasks
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500'
                }`}
              >
                {onlyMyTasks ? 'Solo míos' : 'Todos'}
              </button>
            )}
            <span className="text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-0.5 rounded-full text-slate-500 dark:text-slate-400">
              {dueChores.length} pendientes
            </span>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-6 text-center">Cargando tareas...</p>
        ) : dueChores.length === 0 ? (
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-3xl p-5 text-center space-y-1.5 shadow-sm">
            <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mx-auto" />
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              ¡Todo al día por hoy!
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tienes {upcomingChores.length} oficio(s) programado(s) más adelante.
            </p>
          </div>
        ) : (
          dueChores.map((chore) => {
            const assignedPerson = chore.assigned_staff_id
              ? staffMap[chore.assigned_staff_id]
              : null;

            return (
              <div
                key={chore.id}
                className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm transition"
              >
                <button
                  type="button"
                  onClick={() => handleCompleteClick(chore)}
                  className="flex items-center gap-3 text-left flex-1 min-w-0"
                >
                  <Circle className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {chore.title}
                    </p>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                        {chore.next_due_date}
                      </span>
                      {assignedPerson && (
                        <span className="inline-flex items-center gap-1 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 px-1.5 py-0.2 rounded-md font-medium">
                          <UserCheck className="w-3 h-3" />
                          {assignedPerson.full_name} ({assignedPerson.role_title})
                        </span>
                      )}
                      {!isStaff && chore.estimated_cost > 0 && (
                        <span>· {formatCOP(chore.estimated_cost)}</span>
                      )}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleCompleteClick(chore)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0 active:scale-95 transition"
                >
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Listo
                  </span>
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};