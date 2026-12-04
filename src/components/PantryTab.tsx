import React, { useEffect, useState, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, Product } from '../lib/supabase';
import { FieldHelp } from './FieldHelp';
import { Plus, Search, Trash2, Crown, X } from 'lucide-react';

interface PantryTabProps {
  household: Household;
  hidePrices?: boolean;
  onUpgrade: () => void;
}

const FREE_PRODUCT_LIMIT = 25;

export const PantryTab: React.FC<PantryTabProps> = ({
  household,
  hidePrices = false,
  onUpgrade,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<'alimentos' | 'aseo' | 'mantenimiento'>('alimentos');
  const [price, setPrice] = useState('');
  const [restockDays, setRestockDays] = useState('15');
  const [saving, setSaving] = useState(false);

  const isPro = household.plan_tier === 'pro';

  const loadProducts = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('products')
      .select('*')
      .eq('household_id', household.id)
      .order('name', { ascending: true });
    setProducts((data as Product[]) || []);
    setLoading(false);
  }, [household.id]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleStatusChange = async (productId: string, status: 'green' | 'yellow' | 'red') => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, stock_status: status } : p))
    );
    await supabase.from('products').update({ stock_status: status }).eq('id', productId);
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    await supabase.from('products').insert({
      household_id: household.id,
      name: name.trim(),
      category,
      unit: 'unidad',
      reference_price: Math.max(0, Number(price || 0)),
      stock_status: 'green',
      restock_days: Number(restockDays) > 0 ? Number(restockDays) : null,
    });

    setSaving(false);
    setName('');
    setPrice('');
    setShowAdd(false);
    await loadProducts();
  };

  const handleDelete = async (productId: string) => {
    await supabase.from('products').delete().eq('id', productId);
    setProducts((prev) => prev.filter((p) => p.id !== productId));
  };

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(query.trim().toLowerCase())
  );
  const atFreeLimit = !isPro && products.length >= FREE_PRODUCT_LIMIT;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-bold text-lg text-slate-900 dark:text-white">Despensa y Semáforo</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Amarillo o Rojo entran directo al próximo mercado
          </p>
        </div>
        {!isPro && (
          <span className="text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1 rounded-full text-slate-600 dark:text-slate-300 font-medium">
            {products.length}/{FREE_PRODUCT_LIMIT} ítems
          </span>
        )}
      </div>

      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-3.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar producto (ej. Arroz, Detergente...)"
          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl pl-10 pr-9 py-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
        <div className="absolute right-3">
          <FieldHelp
            title="Buscar en despensa"
            description="Filtra al instante los productos registrados de tu hogar por nombre para cambiar su color en el semáforo o revisarlos."
            example="Ej: escribe Arroz o Jabón para ubicarlo rápido."
          />
        </div>
      </div>

      {!showAdd ? (
        <button
          type="button"
          onClick={() => (atFreeLimit ? onUpgrade() : setShowAdd(true))}
          className="w-full py-3 rounded-2xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/90 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 shadow-sm transition"
        >
          {atFreeLimit ? (
            <>
              <Crown className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              Límite alcanzado (25) — Activar Pro
            </>
          ) : (
            <>
              <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Agregar producto a despensa
            </>
          )}
        </button>
      ) : (
        <form
          onSubmit={handleCreateProduct}
          className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 shadow-lg"
        >
          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              Nuevo producto
            </span>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label
                htmlFor="hw-pantry-name"
                className="block text-[11px] text-slate-500 dark:text-slate-400"
              >
                Nombre del producto
              </label>
              <FieldHelp
                title="Nombre del producto"
                description="Nombre claro del insumo o alimento en la despensa, incluyendo presentación o tamaño si ayuda a diferenciarlo."
                example="Ej: Arroz Diana 500g o Aceite de oliva 500ml."
              />
            </div>
            <input
              id="hw-pantry-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre (ej. Aceite de oliva 500ml)"
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="flex items-center gap-1 mb-1">
                <label
                  htmlFor="hw-pantry-category"
                  className="block text-[11px] text-slate-500 dark:text-slate-400"
                >
                  Categoría
                </label>
                <FieldHelp
                  title="Categoría del producto"
                  description="Clasifica el ítem para distinguir entre comida, limpieza del hogar o reparaciones/insumos."
                  example="Ej: Alimentos para arroz, Aseo para detergente, Mantenimiento para bombillos."
                />
              </div>
              <select
                id="hw-pantry-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as 'alimentos' | 'aseo' | 'mantenimiento')
                }
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="alimentos">Alimentos</option>
                <option value="aseo">Aseo</option>
                <option value="mantenimiento">Mantenimiento</option>
              </select>
            </div>

            {!hidePrices && (
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label
                    htmlFor="hw-pantry-price"
                    className="block text-[11px] text-slate-500 dark:text-slate-400"
                  >
                    Precio ref. (COP)
                  </label>
                  <FieldHelp
                    title="Precio de referencia (COP)"
                    description="Precio unitario estimado en pesos. Se usa para proyectar el costo en Mercado y se actualiza al cerrar una compra."
                    example="Ej: 12000 para $12.000 COP."
                  />
                </div>
                <input
                  id="hw-pantry-price"
                  type="number"
                  inputMode="numeric"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="12000"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <label
                htmlFor="hw-pantry-restock"
                className="text-[11px] text-slate-500 dark:text-slate-400"
              >
                Cada cuántos días se compra:
              </label>
              <FieldHelp
                title="Frecuencia de reposición (días)"
                description="Intervalo estimado en días entre compras de este producto según el consumo normal del hogar."
                example="Ej: 7 para compra semanal, 15 para quincenal o 30 para mensual."
              />
            </div>
            <input
              id="hw-pantry-restock"
              type="number"
              min={1}
              value={restockDays}
              onChange={(e) => setRestockDays(e.target.value)}
              className="w-20 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-center text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 font-extrabold text-xs shadow-md shadow-emerald-500/20"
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
                <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                  {item.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {!hidePrices && <>{formatCOP(item.reference_price)} · </>}
                  <span className="capitalize">{item.category}</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  title="Hay suficiente (Verde)"
                  onClick={() => handleStatusChange(item.id, 'green')}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 ${
                    item.stock_status === 'green'
                      ? 'bg-emerald-500 border-emerald-400 scale-110 shadow-md shadow-emerald-500/40'
                      : 'bg-emerald-500/15 border-emerald-500/30 opacity-60'
                  }`}
                />
                <button
                  type="button"
                  title="Queda poco (Amarillo)"
                  onClick={() => handleStatusChange(item.id, 'yellow')}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 ${
                    item.stock_status === 'yellow'
                      ? 'bg-amber-400 border-amber-300 scale-110 shadow-md shadow-amber-400/40'
                      : 'bg-amber-400/15 border-amber-400/30 opacity-60'
                  }`}
                />
                <button
                  type="button"
                  title="Agotado (Rojo)"
                  onClick={() => handleStatusChange(item.id, 'red')}
                  className={`w-8 h-8 rounded-full border-2 transition active:scale-90 ${
                    item.stock_status === 'red'
                      ? 'bg-rose-500 border-rose-400 scale-110 shadow-md shadow-rose-500/40'
                      : 'bg-rose-500/15 border-rose-500/30 opacity-60'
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