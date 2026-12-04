import React, { useState, useEffect, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import { FieldHelp } from './FieldHelp';
import { CalendarRange, Search, CheckCircle2 } from 'lucide-react';

interface ExecutedChoreRow {
  id: string;
  chore_title: string;
  category?: string | null;
  executed_date: string;
  estimated_cost?: number | null;
  executed_by_name?: string | null;
}

interface ExecutedChoresHistoryProps {
  householdId: string;
  showCosts?: boolean;
}

function getBogotaMonthStart(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '12';
  return `${year}-${month}-01`;
}

function getBogotaToday(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '12';
  const day = parts.find((p) => p.type === 'day')?.value || '02';
  return `${year}-${month}-${day}`;
}

export const ExecutedChoresHistory: React.FC<ExecutedChoresHistoryProps> = ({
  householdId,
  showCosts = true,
}) => {
  const [fromDate, setFromDate] = useState<string>(getBogotaMonthStart);
  const [toDate, setToDate] = useState<string>(getBogotaToday);
  const [rows, setRows] = useState<ExecutedChoreRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchExecutedChores = useCallback(async () => {
    if (!householdId || !fromDate || !toDate) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase
        .from('chore_executions')
        .select('*')
        .eq('household_id', householdId)
        .gte('executed_date', fromDate)
        .lte('executed_date', toDate)
        .order('executed_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRows((data as ExecutedChoreRow[]) || []);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudo consultar los oficios ejecutados.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [householdId, fromDate, toDate]);

  useEffect(() => {
    fetchExecutedChores();
  }, [fetchExecutedChores]);

  const totalExecutedCost = rows.reduce(
    (acc, item) => acc + Number(item.estimated_cost || 0),
    0
  );

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <CalendarRange className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              Oficios Ejecutados
            </h3>
			<FieldHelp
              title="Oficios Ejecutados"
              description="Historial de tareas o compromisos del hogar ya marcados como realizados dentro del rango de fechas seleccionado, con responsable y costo estimado."
              example="Ej: filtra desde el día 1 del mes para ver lo ejecutado este mes o el mes pasado."
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Consulta entre fechas de tareas realizadas
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shrink-0">
          {rows.length} {rows.length === 1 ? 'registro' : 'registros'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="flex items-center gap-1 mb-1">
            <label
              htmlFor="hw-history-from"
              className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Desde
            </label>
            <FieldHelp
              title="Fecha inicial (Desde)"
              description="Primer día del rango de fechas a consultar en el historial de oficios ejecutados."
              example="Ej: 2026-12-01 para consultar desde el inicio del mes."
            />
          </div>
          <input
            id="hw-history-from"
            type="date"
            value={fromDate}	
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <div className="flex items-center gap-1 mb-1">
            <label
              htmlFor="hw-history-to"
              className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Hasta
            </label>
            <FieldHelp
              title="Fecha final (Hasta)"
              description="Último día del rango de fechas a consultar en el historial de oficios ejecutados."
              example="Ej: la fecha de hoy o el último día del mes que quieres revisar."
            />
          </div>
          <input
            id="hw-history-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={fetchExecutedChores}
        disabled={loading}
        className="w-full py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
      >
        <Search className="w-3.5 h-3.5" />
        {loading ? 'Consultando...' : 'Consultar rango de fechas'}
      </button>

      {errorMsg && (
        <p className="text-[11px] text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-2.5">
          {errorMsg}
        </p>
      )}

      {loading ? (
        <p className="text-xs text-center text-slate-500 py-3">Cargando historial...</p>
      ) : rows.length === 0 ? (
        <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 text-center text-xs text-slate-500 dark:text-slate-400">
          No hay oficios ejecutados entre {fromDate} y {toDate}.
        </div>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
          {rows.map((item) => (
            <div
              key={item.id}
              className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {item.chore_title}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Ejecutado: {item.executed_date}
                    {item.category ? ` · ${item.category}` : ''}
                    {item.executed_by_name ? ` · ${item.executed_by_name}` : ''}
                  </p>
                </div>
              </div>
              {showCosts && Number(item.estimated_cost || 0) > 0 && (
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                  {formatCOP(Number(item.estimated_cost))}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {showCosts && rows.length > 0 && (
        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-semibold">
            Total estimado en rango:
          </span>
          <span className="font-extrabold text-slate-900 dark:text-white">
            {formatCOP(totalExecutedCost)}
          </span>
        </div>
      )}
    </div>
  );
};