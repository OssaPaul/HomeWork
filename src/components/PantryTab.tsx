import React, { useEffect, useState, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, Product, StockStatus } from '../lib/supabase';
import { Search, Plus, Crown, Trash2 } from 'lucide-react';

interface PantryTabProps {
  household: Household;
  onUpgrade: () => void;
}

const FREE_PRODUCT_LIMIT = 25;

export const PantryTab: React.FC<PantryTabProps> = ({ household, onUpgrade }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<'alimentos' | 'aseo' | 'mantenimiento'>('alimentos');
  const [price, setPrice] = useState('');
  const [restockDays, setRestockDays] = useState('15');
  const [saving, setSaving] = useState(false);

  const fetchProducts = useCallback(async () => {
    const { data } = await supabase
      .from('products')
      .select('*')
      .eq('household_id', household.id)
      .order('name', { ascending: true });

    if (data) setProducts(data as Product[]);
    setLoading(false);
  }, [household.id]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleStatusChange = async (productId: string, status: StockStatus) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, stock_status: status } : p))
    );
    await supabase.from('products').update({ stock_status: status }).eq('id', productId);
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (household.plan_tier === 'free' && products.length >= FREE_PRODUCT_LIMIT) {
      onUpgrade();
      return;
    }

    setSaving(true);
    const { data, error } = await supabase
      .from('products')
      .insert({
        household_id: household.id,
        name: name.trim(),
        category,
        reference_price: Number(price) || 0,
        stock_status: 'yellow',
        restock_days: Number(restockDays) || 15,
      })
      .select()
      .single();

    setSaving(false);
    if (!error && data) {
      setProducts((prev) => [...prev, data as Product].sort((a, b) => a.name.localeCompare(b.name)));
      setName('');
      setPrice('');
      setShowAdd(false);
    }
  };

  const handleDelete = async (productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    await supabase.from('products').delete().eq('id', productId);
  };

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(query.toLowerCase().trim())
  );

  const atFreeLimit = household.plan_tier === 'free' && products.length >= FREE_PRODUCT_LIMIT;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-bold text-lg text-slate-900 dark:text-white">Despensa y Semáforo</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Amarillo o Rojo entran directo al próximo mercado
          </p>
        </div>
        {household.plan_tier === 'free' && (
          <span className="text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1 rounded-full text-slate-600 dark:text-slate-300 font-semibold">
            {products.length}/{FREE_PRODUCT_LIMIT} ítems
          </span>
        )}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-3.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar arroz, café, cloro..."
          className="w-full bg-white dark:bg-slate-900/90 border border-slate-300 dark:border-slate-800 rounded-2xl py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:border-emerald-500"
        />
      </div>

      {!showAdd ? (
        <button
          onClick={() => (atFreeLimit ? onUpgrade() : setShowAdd(true))}
          className="w-full py-3 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-bold rounded-2xl text-xs flex items-center justify-center gap-2 active:scale-[0.99] transition"
        >
          {atFreeLimit ? (
            <>
              <Crown className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              Límite alcanzado (25) — Activar Pro
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" />
              Agregar producto a despensa
            </>
          )}
        </button>
      ) : (
        <form
          onSubmit={handleCreateProduct}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 shadow-xl"
        >
          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              Nuevo producto
            </span>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Cancelar
            </button>
          </div>

          <input
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre (Ej: Aceite 1L, Detergente...)"
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Categoría
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as 'alimentos' | 'aseo' | 'mantenimiento')
                }
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2.5 text-xs"
              >
                <option value="alimentos">Alimentos</option>
                <option value="aseo">Aseo</option>
                <option value="mantenimiento">Mantenimiento</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Precio ref. (COP)
              </label>
              <input
                type="number"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Ej. 8500"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] text-slate-500 dark:text-slate-400">
              Cada cuántos días se compra:
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={restockDays}
              onChange={(e) => setRestockDays(e.target.value)}
              className="w-20 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-center"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 font-extrabold rounded-xl text-xs"
          >
            {saving ? 'Guardando...' : 'Guardar producto'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-slate-500 text-center py-8">Cargando despensa...</p>
      ) : filtered.length === 0 ? (
        <div className="text-center py-10 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-3xl p-4 shadow-sm">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No hay productos aún. Agrega los básicos de tu hogar para proyectar tu mercado.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2 shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm truncate">{item.name}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatCOP(item.reference_price)} ·{' '}
                  <span className="capitalize">{item.category}</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  title="Hay suficiente"
                  onClick={() => handleStatusChange(item.id, 'green')}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 ${
                    item.stock_status === 'green'
                      ? 'bg-emerald-500 border-emerald-200 shadow-md shadow-emerald-500/40'
                      : 'bg-emerald-500/15 border-emerald-500/35'
                  }`}
                />
                <button
                  type="button"
                  title="Queda poco"
                  onClick={() => handleStatusChange(item.id, 'yellow')}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 ${
                    item.stock_status === 'yellow'
                      ? 'bg-amber-400 border-amber-100 shadow-md shadow-amber-400/40'
                      : 'bg-amber-400/15 border-amber-400/40'
                  }`}
                />
                <button
                  type="button"
                  title="Agotado"
                  onClick={() => handleStatusChange(item.id, 'red')}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 ${
                    item.stock_status === 'red'
                      ? 'bg-rose-500 border-rose-200 shadow-md shadow-rose-500/40'
                      : 'bg-rose-500/15 border-rose-500/35'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-500 ml-1 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};