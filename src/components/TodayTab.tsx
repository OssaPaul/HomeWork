import React, { useEffect, useState, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, HouseholdRole } from '../lib/supabase';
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
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {loading
              ? 'Consultando oficios...'
              : `${chores.length} ${chores.length === 1 ? 'oficio para hoy' : 'oficios para hoy'}`}
          </h2>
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

      {!isStaff && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Presupuesto mensual configurado
            </p>
            <p className="text-sm font-extrabold text-slate-900 dark:text-white">
              {formatCOP(Number(household.monthly_budget || 0))}
            </p>
          </div>
          {onNavigateMarket && (
            <button
              type="button"
              onClick={onNavigateMarket}
              className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              Ir a Mercado
            </button>
          )}
        </div>
      )}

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