import React, { useEffect, useState, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, Chore, Product } from '../lib/supabase';
import { Plus, Crown, Trash2, Save } from 'lucide-react';

interface ChoresBudgetTabProps {
  household: Household;
  onHouseholdUpdate: (updated: Household) => void;
  onUpgrade: () => void;
}

const FREE_CHORE_LIMIT = 10;

export const ChoresBudgetTab: React.FC<ChoresBudgetTabProps> = ({
  household,
  onHouseholdUpdate,
  onUpgrade,
}) => {
  const [chores, setChores] = useState<Chore[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [budgetInput, setBudgetInput] = useState(String(household.monthly_budget || 0));
  const [savedBudget, setSavedBudget] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'aseo' | 'mantenimiento' | 'servicios'>('aseo');
  const [frequencyDays, setFrequencyDays] = useState('15');
  const [nextDueDate, setNextDueDate] = useState(new Date().toISOString().split('T')[0]);
  const [estimatedCost, setEstimatedCost] = useState('');
  const [linkedProductId, setLinkedProductId] = useState('');

  const loadData = useCallback(async () => {
    const [{ data: cData }, { data: pData }] = await Promise.all([
      supabase
        .from('chores')
        .select('*')
        .eq('household_id', household.id)
        .order('next_due_date', { ascending: true }),
      supabase
        .from('products')
        .select('*')
        .eq('household_id', household.id)
        .order('name', { ascending: true }),
    ]);

    if (cData) setChores(cData as Chore[]);
    if (pData) setProducts(pData as Product[]);
  }, [household.id]);

  useEffect(() => {
    setBudgetInput(String(household.monthly_budget || 0));
    loadData();
  }, [household.monthly_budget, loadData]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Math.max(0, Number(budgetInput) || 0);
    const { data } = await supabase
      .from('households')
      .update({ monthly_budget: numeric })
      .eq('id', household.id)
      .select()
      .single();

    if (data) {
      onHouseholdUpdate(data as Household);
      setSavedBudget(true);
      setTimeout(() => setSavedBudget(false), 1800);
    }
  };

  const atFreeLimit = household.plan_tier === 'free' && chores.length >= FREE_CHORE_LIMIT;

  const handleCreateChore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (atFreeLimit) {
      onUpgrade();
      return;
    }

    const freq = Number(frequencyDays);
    const { data, error } = await supabase
      .from('chores')
      .insert({
        household_id: household.id,
        title: title.trim(),
        category,
        frequency_days: freq > 0 ? freq : null,
        next_due_date: nextDueDate,
        estimated_cost: Number(estimatedCost) || 0,
        linked_product_id: linkedProductId || null,
        is_done: false,
      })
      .select()
      .single();

    if (!error && data) {
      setChores((prev) =>
        [...prev, data as Chore].sort((a, b) => a.next_due_date.localeCompare(b.next_due_date))
      );
      setTitle('');
      setEstimatedCost('');
      setLinkedProductId('');
      setShowForm(false);
    }
  };

  const handleDeleteChore = async (id: string) => {
    setChores((prev) => prev.filter((c) => c.id !== id));
    await supabase.from('chores').delete().eq('id', id);
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSaveBudget}
        className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-2.5 shadow-sm"
      >
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          Tope de presupuesto mensual del hogar
        </label>
        <div className="flex gap-2">
          <input
            type="number"
            inputMode="decimal"
            value={budgetInput}
            onChange={(e) => setBudgetInput(e.target.value)}
            className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-extrabold text-emerald-700 dark:text-emerald-400 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            className="px-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white dark:text-slate-950 font-extrabold rounded-xl text-xs flex items-center gap-1.5 transition"
          >
            <Save className="w-4 h-4" />
            {savedBudget ? 'Listo' : 'Guardar'}
          </button>
        </div>
      </form>

      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-bold text-lg text-slate-900 dark:text-white">Oficios Programados</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Aseo, filtros, mantenimiento o pagos recurrentes
          </p>
        </div>
        {household.plan_tier === 'free' && (
          <span className="text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1 rounded-full text-slate-600 dark:text-slate-300 font-semibold">
            {chores.length}/{FREE_CHORE_LIMIT} oficios
          </span>
        )}
      </div>

      {!showForm ? (
        <button
          type="button"
          onClick={() => (atFreeLimit ? onUpgrade() : setShowForm(true))}
          className="w-full py-3 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-bold rounded-2xl text-xs flex items-center justify-center gap-2 transition"
        >
          {atFreeLimit ? (
            <>
              <Crown className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              Límite alcanzado (10) — Activar Pro
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" />
              Programar nuevo oficio
            </>
          )}
        </button>
      ) : (
        <form
          onSubmit={handleCreateChore}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 shadow-xl"
        >
          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              Nuevo oficio
            </span>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Cancelar
            </button>
          </div>

          <input
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej: Aseo profundo baños, Lavar tanque..."
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Próxima fecha
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Repetir cada (días)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={frequencyDays}
                onChange={(e) => setFrequencyDays(e.target.value)}
                placeholder="0 = única vez"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-center"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Tipo
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as 'aseo' | 'mantenimiento' | 'servicios')
                }
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs"
              >
                <option value="aseo">Aseo</option>
                <option value="mantenimiento">Mantenimiento</option>
                <option value="servicios">Servicios</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Costo estimado
              </label>
              <input
                type="number"
                inputMode="decimal"
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                placeholder="Ej. 50000"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              Insumo vinculado (opcional, pregunta si se agota al terminar)
            </label>
            <select
              value={linkedProductId}
              onChange={(e) => setLinkedProductId(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs"
            >
              <option value="">Sin insumo asociado</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 font-extrabold rounded-xl text-xs"
          >
            Guardar oficio
          </button>
        </form>
      )}

      <div className="space-y-2">
        {chores.map((chore) => (
          <div
            key={chore.id}
            className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2 shadow-sm"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{chore.title}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Fecha: <span className="text-slate-800 dark:text-slate-200">{chore.next_due_date}</span>
                {chore.frequency_days ? ` · Cada ${chore.frequency_days}d` : ' · Única vez'}
                {chore.estimated_cost > 0 ? ` · ${formatCOP(chore.estimated_cost)}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDeleteChore(chore.id)}
              className="p-2 text-slate-400 hover:text-rose-500 shrink-0 transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};