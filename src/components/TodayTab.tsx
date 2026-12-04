import React, { useEffect, useState, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, HouseholdRole } from '../lib/supabase';
import { FieldHelp } from './FieldHelp';
import {
  CalendarCheck,
  CheckCircle2,
  Circle,
  ShoppingCart,
  Sparkles,
  RefreshCw,
} from 'lucide-react';

interface ChoreItem {
  id: string;
  household_id: string;
  title: string;
  category?: string | null;
  frequency_days?: number | null;
  next_due_date?: string | null;
  estimated_cost?: number | null;
  assigned_staff_id?: string | null;
}

interface TodayTabProps {
  household: Household;
  userRole: HouseholdRole;
  staffRecordId?: string | null;
  onNavigateMarket?: () => void;
}

function getLocalDateISO(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  return `${year}-${month}-${day}`;
}

function addDaysToISODate(dateStr: string, daysToAdd: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const base = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  base.setUTCDate(base.getUTCDate() + Math.max(1, daysToAdd));
  return base.toISOString().slice(0, 10);
}

export const TodayTab: React.FC<TodayTabProps> = ({
  household,
  userRole,
  staffRecordId,
  onNavigateMarket,
}) => {
  const [chores, setChores] = useState<ChoreItem[]>([]);
  const [completedIds, setCompletedIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const todayISO = getLocalDateISO();
  const [currentYearStr, currentMonthStr] = todayISO.split('-');
  const [selectedYear, setSelectedYear] = useState<string>(currentYearStr || '2026');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthStr || '12');
  const [historyByPeriod, setHistoryByPeriod] = useState<
    Record<string, { marketSpent: number; choresSpent: number; executedTotal: number }>
  >({});
  const [availableYears, setAvailableYears] = useState<string[]>([currentYearStr || '2026']);
  
  const isStaff = userRole === 'staff';

  const loadTodayChores = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      let query = supabase
        .from('chores')
        .select('*')
        .eq('household_id', household.id)
        .lte('next_due_date', todayISO)
        .order('next_due_date', { ascending: true });

      if (isStaff && staffRecordId) {
        query = query.or(`assigned_staff_id.eq.${staffRecordId},assigned_staff_id.is.null`);
      }

      const { data, error } = await query;
      if (error) throw error;

      setChores((data as ChoreItem[]) || []);

      if (!isStaff) {
        const [{ data: tripsData }, { data: execData }] = await Promise.all([
          supabase
            .from('shopping_trips')
            .select('actual_total, completed_at')
            .eq('household_id', household.id)
            .eq('status', 'completed'),
          supabase
            .from('chore_executions')
            .select('estimated_cost, executed_date')
            .eq('household_id', household.id),
        ]);

        const grouped: Record<
          string,
          { marketSpent: number; choresSpent: number; executedTotal: number }
        > = {};
        const yearsSet = new Set<string>([currentYearStr || '2026']);

        const ensureBucket = (ym: string) => {
          if (!grouped[ym]) {
            grouped[ym] = { marketSpent: 0, choresSpent: 0, executedTotal: 0 };
          }
          const yr = ym.split('-')[0];
          if (yr) yearsSet.add(yr);
          return grouped[ym];
        };

        (tripsData || []).forEach((t) => {
          const row = t as { actual_total?: number | null; completed_at?: string | null };
          if (!row.completed_at) return;
          const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Bogota',
            year: 'numeric',
            month: '2-digit',
          }).formatToParts(new Date(row.completed_at));
          const y = parts.find((p) => p.type === 'year')?.value;
          const m = parts.find((p) => p.type === 'month')?.value;
          if (y && m) {
            const bucket = ensureBucket(`${y}-${m}`);
            const val = Number(row.actual_total || 0);
            bucket.marketSpent += val;
            bucket.executedTotal += val;
          }
        });

        (execData || []).forEach((c) => {
          const row = c as { estimated_cost?: number | null; executed_date?: string | null };
          if (!row.executed_date || row.executed_date.length < 7) return;
          const ym = row.executed_date.slice(0, 7);
          const bucket = ensureBucket(ym);
          const val = Number(row.estimated_cost || 0);
          bucket.choresSpent += val;
          bucket.executedTotal += val;
        });

        setHistoryByPeriod(grouped);
        setAvailableYears(Array.from(yearsSet).sort((a, b) => b.localeCompare(a)));
      }
    } catch (err: unknown) {
		
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudieron cargar los oficios de hoy.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [household.id, todayISO, isStaff, staffRecordId]);

  useEffect(() => {
    loadTodayChores();
  }, [loadTodayChores]);

  const handleCompleteChore = async (chore: ChoreItem) => {
    if (completedIds[chore.id]) return;
    setCompletedIds((prev) => ({ ...prev, [chore.id]: true }));

    const nextFreq = Number(chore.frequency_days) || 7;
    const nextDate = addDaysToISODate(todayISO, nextFreq);

    try {
      const { error } = await supabase
        .from('chores')
        .update({ next_due_date: nextDate })
        .eq('id', chore.id)
        .eq('household_id', household.id);

      if (error) throw error;

      const {
        data: { user },
      } = await supabase.auth.getUser();

      await supabase.from('chore_executions').insert({
        household_id: household.id,
        chore_id: chore.id,
        chore_title: chore.title,
        category: chore.category || 'Hogar',
        executed_date: todayISO,
        estimated_cost: Number(chore.estimated_cost || 0),
        executed_by_name:
          (typeof user?.user_metadata?.full_name === 'string' &&
            user.user_metadata.full_name.trim()) ||
          user?.email ||
          null,
      });

      setTimeout(() => {
        setChores((prev) => prev.filter((item) => item.id !== chore.id));
        setCompletedIds((prev) => {
          const copy = { ...prev };
          delete copy[chore.id];
          return copy;
        });
      }, 450);
    } catch {
      setCompletedIds((prev) => ({ ...prev, [chore.id]: false }));
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-sm flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            {isStaff ? 'Mis Oficios · Hoy' : 'Agenda del Día'} · {todayISO}
          </p>
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {loading
                ? 'Consultando oficios...'
                : `${chores.length} ${chores.length === 1 ? 'oficio para hoy' : 'oficios para hoy'}`}
            </h2>
            <FieldHelp
              title={isStaff ? 'Mis Oficios del Día' : 'Agenda del Día'}
              description="Muestra las tareas programadas cuya fecha de vencimiento es hoy o está atrasada. Al tocar una tarea se registra como ejecutada y se calcula su próxima fecha."
              example="Ej: tocar 'Limpiar cocina' hoy la pasa a la siguiente fecha según su frecuencia en días."
            />
          </div>
		  
        </div>

        <button
          type="button"
          onClick={loadTodayChores}
          title="Actualizar lista de hoy"
          className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {!isStaff && (() => {
        const periodKey = `${selectedYear}-${selectedMonth}`;
        const periodData = historyByPeriod[periodKey] || {
          marketSpent: 0,
          choresSpent: 0,
          executedTotal: 0,
        };
        const budgeted = Number(household.monthly_budget || 0);
        const executed = periodData.executedTotal;
        const pct = budgeted > 0 ? Math.round((executed / budgeted) * 100) : 0;
        const remaining = budgeted - executed;
        const overBudget = budgeted > 0 && executed > budgeted;

        const sortedPeriods = Object.entries(historyByPeriod).sort((a, b) =>
          b[0].localeCompare(a[0])
        );

        return (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Presupuesto y Ejecución ({periodKey})
                </p>
                <FieldHelp
                  title="Histórico por mes y año"
                  description="Cambia el mes o el año para consultar lo ejecutado en mercados cerrados y oficios con costo frente al presupuesto mensual configurado."
                  example="Ej: selecciona 2026 y 12 para ver diciembre de 2026 o cambia de mes para revisar el histórico."
                />
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Seleccionar mes"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2 py-1 text-[11px] font-bold text-slate-900 dark:text-white"
                >
                  <option value="01">Ene (01)</option>
                  <option value="02">Feb (02)</option>
                  <option value="03">Mar (03)</option>
                  <option value="04">Abr (04)</option>
                  <option value="05">May (05)</option>
                  <option value="06">Jun (06)</option>
                  <option value="07">Jul (07)</option>
                  <option value="08">Ago (08)</option>
                  <option value="09">Sep (09)</option>
                  <option value="10">Oct (10)</option>
                  <option value="11">Nov (11)</option>
                  <option value="12">Dic (12)</option>
                </select>

                <select
                  aria-label="Seleccionar año"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2 py-1 text-[11px] font-bold text-slate-900 dark:text-white"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-slate-50 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-2">
                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                  Presupuestado
                </span>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {formatCOP(budgeted)}
                </span>
              </div>
              <div className="bg-slate-50 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-2">
                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                  Ejecutado
                </span>
                <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatCOP(executed)}
                </span>
              </div>
              <div className="bg-slate-50 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-2">
                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                  % Ejecución
                </span>
                <span
                  className={`text-xs font-extrabold ${
                    overBudget
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {pct}%
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-600 dark:text-slate-300 font-semibold">
                Disponible:{' '}
                <strong
                  className={
                    overBudget
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }
                >
                  {formatCOP(remaining)}
                </strong>{' '}
                · Mercados: {formatCOP(periodData.marketSpent)} · Oficios:{' '}
                {formatCOP(periodData.choresSpent)}
              </span>
              {onNavigateMarket && (
                <button
                  type="button"
                  onClick={onNavigateMarket}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition"
                >
                  <ShoppingCart className="w-3 h-3" />
                  Mercado
                </button>
              )}
            </div>

            {budgeted > 0 && (
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    overBudget ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
            )}

            {sortedPeriods.length > 0 && (
              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Histórico mensual registrado
                </p>
                <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                  {sortedPeriods.map(([ym, stats]) => {
                    const rowPct =
                      budgeted > 0 ? Math.round((stats.executedTotal / budgeted) * 100) : 0;
                    const isSelected = ym === periodKey;
                    return (
                      <button
                        key={ym}
                        type="button"
                        onClick={() => {
                          const [yPart, mPart] = ym.split('-');
                          if (yPart) setSelectedYear(yPart);
                          if (mPart) setSelectedMonth(mPart);
                        }}
                        className={`w-full flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-xl border transition ${
                          isSelected
                            ? 'bg-emerald-500/10 border-emerald-500/40 text-slate-900 dark:text-white font-bold'
                            : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200/70 dark:border-slate-800/70 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <span>{ym}</span>
                        <span>
                          {formatCOP(stats.executedTotal)} ({rowPct}%)
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {errorMsg && (
        <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-2xl p-3 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {!loading && chores.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center space-y-2">
          <Sparkles className="w-6 h-6 text-emerald-500 mx-auto" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            No hay oficios pendientes para hoy ({todayISO})
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Los oficios con fecha posterior aparecerán cuando llegue su día programado.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {chores.map((chore) => {
            const done = Boolean(completedIds[chore.id]);
            return (
              <button
                key={chore.id}
                type="button"
                onClick={() => handleCompleteChore(chore)}
                className={`w-full text-left bg-white dark:bg-slate-900 border rounded-2xl p-3.5 flex items-center justify-between gap-3 transition ${
                  done
                    ? 'border-emerald-500/60 bg-emerald-500/10 opacity-75'
                    : 'border-slate-200 dark:border-slate-800 hover:border-emerald-500/40'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-bold truncate ${
                        done
                          ? 'line-through text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {chore.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {chore.category || 'Hogar'} · Cada {chore.frequency_days || 7} días · Vence:{' '}
                      {chore.next_due_date || todayISO}
                    </p>
                  </div>
                </div>

                {!isStaff && Number(chore.estimated_cost || 0) > 0 && (
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                    {formatCOP(Number(chore.estimated_cost))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 justify-center pt-1">
        <CalendarCheck className="w-3.5 h-3.5 text-emerald-500" />
        <span>Toca un oficio para marcarlo realizado y reprogramar su siguiente fecha.</span>
      </div>
    </div>
  );
};