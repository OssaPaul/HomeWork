import React, { useEffect, useState, useCallback } from 'react';
import { supabase, Household, Product, StockStatus, formatCOP } from '../lib/supabase';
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

  // Formulario rápido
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
      {/* Cabecera y contador Free */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-bold text-lg">Despensa y Semáforo</h2>
          <p className="text-xs text-slate-400">
            Amarillo o Rojo entran directo al próximo mercado
          </p>
        </div>
        {household.plan_tier === 'free' && (
          <span className="text-[11px] bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-full text-slate-300">
            {products.length}/{FREE_PRODUCT_LIMIT} ítems
          </span>
        )}
      </div>

      {/* Buscador instantáneo */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar arroz, café, cloro..."
          className="w-full bg-slate-900 border border-slate-800 rounded-2xl py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:border-emerald-500"
        />
      </div>

      {/* Botón / Formulario agregar producto */}
      {!showAdd ? (
        <button
          onClick={() => (atFreeLimit ? onUpgrade() : setShowAdd(true))}
          className="w-full py-3 bg-emerald-500/15 hover:bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-semibold rounded-2xl text-xs flex items-center justify-center gap-2 active:scale-[0.99]"
        >
          {atFreeLimit ? (
            <>
              <Crown className="w-4 h-4 text-amber-400" />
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
          className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3"
        >
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold text-emerald-400">Nuevo producto</span>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="text-xs text-slate-400"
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
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2.5 text-xs"
              >
                <option value="alimentos">Alimentos</option>
                <option value="aseo">Aseo</option>
                <option value="mantenimiento">Mantenimiento</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Precio ref. (COP)</label>
              <input
                type="number"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Ej. 8500"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] text-slate-400">Cada cuántos días se compra:</label>
            <input
              type="number"
              inputMode="numeric"
              value={restockDays}
              onChange={(e) => setRestockDays(e.target.value)}
              className="w-20 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-center"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 bg-emerald-500 text-slate-950 font-bold rounded-xl text-xs"
          >
            {saving ? 'Guardando...' : 'Guardar producto'}
          </button>
        </form>
      )}

      {/* Listado con Semáforo a 1 toque */}
      {loading ? (
        <p className="text-xs text-slate-500 text-center py-8">Cargando despensa...</p>
      ) : filtered.length === 0 ? (
        <div className="text-center py-10 bg-slate-900/50 border border-slate-900 rounded-2xl p-4">
          <p className="text-xs text-slate-400">
            No hay productos aún. Agrega los básicos de tu hogar para proyectar tu mercado.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-slate-900 border border-slate-800/90 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm truncate">{item.name}</p>
                <p className="text-[11px] text-slate-400">
                  {formatCOP(item.reference_price)} · <span className="capitalize">{item.category}</span>
                </p>
              </div>

              {/* Botones circulares táctiles del semáforo */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  title="Hay suficiente"
                  onClick={() => handleStatusChange(item.id, 'green')}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 ${
                    item.stock_status === 'green'
                      ? 'bg-emerald-500 border-emerald-300 shadow-md shadow-emerald-500/30'
                      : 'bg-emerald-500/15 border-emerald-500/30'
                  }`}
                />
                <button
                  type="button"
                  title="Queda poco"
                  onClick={() => handleStatusChange(item.id, 'yellow')}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 ${
                    item.stock_status === 'yellow'
                      ? 'bg-amber-400 border-amber-200 shadow-md shadow-amber-400/30'
                      : 'bg-amber-400/15 border-amber-400/30'
                  }`}
                />
                <button
                  type="button"
                  title="Agotado"
                  onClick={() => handleStatusChange(item.id, 'red')}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 ${
                    item.stock_status === 'red'
                      ? 'bg-rose-500 border-rose-300 shadow-md shadow-rose-500/30'
                      : 'bg-rose-500/15 border-rose-500/30'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 text-slate-600 hover:text-rose-400 ml-1"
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