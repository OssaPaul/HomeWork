import React, { useEffect, useState, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, Product, ShoppingTrip, ShoppingTripItem } from '../lib/supabase';
import {
  ShoppingCart,
  Sparkles,
  CheckCircle2,
  Circle,
  Plus,
  Play,
  CheckCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface MarketTabProps {
  household: Household;
}

export const MarketTab: React.FC<MarketTabProps> = ({ household }) => {
  const [trip, setTrip] = useState<ShoppingTrip | null>(null);
  const [items, setItems] = useState<ShoppingTripItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [quickName, setQuickName] = useState('');
  const [quickPrice, setQuickPrice] = useState('');
  const [showCartItems, setShowCartItems] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const loadOrCreateActiveTrip = useCallback(async () => {
    setLoading(true);
    const { data: activeTrips } = await supabase
      .from('shopping_trips')
      .select('*')
      .eq('household_id', household.id)
      .in('status', ['planned', 'shopping'])
      .order('planned_date', { ascending: false })
      .limit(1);

    let currentTrip = activeTrips?.[0] as ShoppingTrip | undefined;

    if (!currentTrip) {
      const { data: created } = await supabase
        .from('shopping_trips')
        .insert({
          household_id: household.id,
          title: 'Próximo Mercado',
          status: 'planned',
          projected_total: 0,
          actual_total: 0,
        })
        .select()
        .single();
      currentTrip = created as ShoppingTrip;
    }

    if (currentTrip) {
      setTrip(currentTrip);
      const { data: tripItems } = await supabase
        .from('shopping_trip_items')
        .select('*')
        .eq('trip_id', currentTrip.id)
        .order('id', { ascending: true });
      setItems((tripItems as ShoppingTripItem[]) || []);
    }
    setLoading(false);
  }, [household.id]);

  useEffect(() => {
    loadOrCreateActiveTrip();
  }, [loadOrCreateActiveTrip]);

  const projectedTotal = items.reduce(
    (sum, it) => sum + Number(it.quantity) * Number(it.projected_unit_price),
    0
  );

  const inCartTotal = items
    .filter((it) => it.in_cart)
    .reduce(
      (sum, it) =>
        sum +
        Number(it.quantity) *
          Number(it.actual_unit_price !== null ? it.actual_unit_price : it.projected_unit_price),
      0
    );

  const diff = inCartTotal - projectedTotal;

  const handleAutoProjectFromPantry = async () => {
    if (!trip) return;
    const { data: lowProducts } = await supabase
      .from('products')
      .select('*')
      .eq('household_id', household.id)
      .in('stock_status', ['yellow', 'red']);

    if (!lowProducts || lowProducts.length === 0) return;

    const existingProductIds = new Set(items.map((i) => i.product_id).filter(Boolean));
    const newRows = (lowProducts as Product[])
      .filter((p) => !existingProductIds.has(p.id))
      .map((p) => ({
        trip_id: trip.id,
        product_id: p.id,
        custom_name: p.name,
        quantity: 1,
        projected_unit_price: p.reference_price,
        actual_unit_price: p.reference_price,
        in_cart: false,
      }));

    if (newRows.length === 0) return;

    const { data: inserted } = await supabase
      .from('shopping_trip_items')
      .insert(newRows)
      .select();

    if (inserted) {
      const updated = [...items, ...(inserted as ShoppingTripItem[])];
      setItems(updated);
      const newProj = updated.reduce(
        (acc, x) => acc + Number(x.quantity) * Number(x.projected_unit_price),
        0
      );
      await supabase.from('shopping_trips').update({ projected_total: newProj }).eq('id', trip.id);
    }
  };

  const handleAddQuickItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trip || !quickName.trim()) return;
    const unitPrice = Number(quickPrice) || 0;

    const { data: inserted } = await supabase
      .from('shopping_trip_items')
      .insert({
        trip_id: trip.id,
        product_id: null,
        custom_name: quickName.trim(),
        quantity: 1,
        projected_unit_price: unitPrice,
        actual_unit_price: unitPrice,
        in_cart: false,
      })
      .select()
      .single();

    if (inserted) {
      const updated = [...items, inserted as ShoppingTripItem];
      setItems(updated);
      setQuickName('');
      setQuickPrice('');
      const newProj = updated.reduce(
        (acc, x) => acc + Number(x.quantity) * Number(x.projected_unit_price),
        0
      );
      await supabase.from('shopping_trips').update({ projected_total: newProj }).eq('id', trip.id);
    }
  };

  const handleStartShopping = async () => {
    if (!trip) return;
    setTrip({ ...trip, status: 'shopping' });
    await supabase
      .from('shopping_trips')
      .update({ status: 'shopping', projected_total: projectedTotal })
      .eq('id', trip.id);
  };

  const toggleInCart = async (item: ShoppingTripItem) => {
    const nextInCart = !item.in_cart;
    const nextActual =
      item.actual_unit_price !== null ? item.actual_unit_price : item.projected_unit_price;

    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id ? { ...x, in_cart: nextInCart, actual_unit_price: nextActual } : x
      )
    );

    await supabase
      .from('shopping_trip_items')
      .update({ in_cart: nextInCart, actual_unit_price: nextActual })
      .eq('id', item.id);
  };

  const updateItemField = async (
    itemId: string,
    field: 'quantity' | 'actual_unit_price' | 'projected_unit_price',
    rawValue: string
  ) => {
    const val = Math.max(0, Number(rawValue) || 0);
    setItems((prev) =>
      prev.map((x) =>
        x.id === itemId
          ? {
              ...x,
              [field]: val,
              ...(field === 'projected_unit_price' && x.actual_unit_price === null
                ? { actual_unit_price: val }
                : {}),
            }
          : x
      )
    );

    await supabase
      .from('shopping_trip_items')
      .update({ [field]: val })
      .eq('id', itemId);
  };

  const handleFinishMarket = async () => {
    if (!trip) return;
    setFinishing(true);

    const boughtItems = items.filter((i) => i.in_cart);
    for (const bought of boughtItems) {
      if (bought.product_id) {
        const finalPrice =
          bought.actual_unit_price !== null
            ? bought.actual_unit_price
            : bought.projected_unit_price;
        await supabase
          .from('products')
          .update({
            reference_price: finalPrice,
            stock_status: 'green',
            last_purchased_at: new Date().toISOString(),
          })
          .eq('id', bought.product_id);
      }
    }

    await supabase
      .from('shopping_trips')
      .update({
        status: 'completed',
        projected_total: projectedTotal,
        actual_total: inCartTotal,
        completed_at: new Date().toISOString(),
      })
      .eq('id', trip.id);

    setFinishing(false);
    await loadOrCreateActiveTrip();
  };

  if (loading || !trip) {
    return <p className="text-xs text-slate-500 text-center py-8">Preparando lista de mercado...</p>;
  }

  const isShopping = trip.status === 'shopping';
  const pendingItems = items.filter((i) => !i.in_cart);
  const cartItems = items.filter((i) => i.in_cart);

  return (
    <div className="space-y-4">
      <div className="sticky top-[62px] z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-lg shadow-slate-200/60 dark:shadow-black/50">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-[11px] uppercase tracking-wider font-extrabold text-emerald-600 dark:text-emerald-400">
            {isShopping ? 'Modo Pasillo Activo' : 'Proyección Siguiente Mercado'}
          </span>
          <span className="text-[11px] bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-0.5 rounded-full text-slate-600 dark:text-slate-300 font-medium">
            {cartItems.length}/{items.length} en carrito
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-slate-50 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800/70 rounded-2xl p-2.5">
            <span className="block text-[10px] text-slate-500 dark:text-slate-400">Proyectado</span>
            <span className="font-bold text-xs text-slate-800 dark:text-slate-200">
              {formatCOP(projectedTotal)}
            </span>
          </div>
          <div className="bg-emerald-50/70 dark:bg-slate-950/90 border border-emerald-200 dark:border-emerald-500/20 rounded-2xl p-2.5">
            <span className="block text-[10px] text-slate-500 dark:text-slate-400">En Carrito</span>
            <span className="font-bold text-xs text-emerald-700 dark:text-emerald-400">
              {formatCOP(inCartTotal)}
            </span>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800/70 rounded-2xl p-2.5">
            <span className="block text-[10px] text-slate-500 dark:text-slate-400">Diferencia</span>
            <span
              className={`font-bold text-xs ${
                diff > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {diff > 0 ? `+${formatCOP(diff)}` : formatCOP(diff)}
            </span>
          </div>
        </div>
      </div>

      {!isShopping && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleAutoProjectFromPantry}
            className="py-3 px-3 bg-white hover:bg-amber-50 dark:bg-slate-900 dark:hover:bg-slate-800 border border-amber-300 dark:border-amber-400/30 rounded-2xl text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            Traer bajos de despensa
          </button>

          <button
            type="button"
            onClick={handleStartShopping}
            disabled={items.length === 0}
            className="py-3 px-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 text-white dark:text-slate-950 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 active:scale-95 transition"
          >
            <Play className="w-4 h-4 shrink-0" />
            Iniciar Mercado
          </button>
        </div>
      )}

      <form onSubmit={handleAddQuickItem} className="flex gap-2">
        <input
          type="text"
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          placeholder="Añadir ítem rápido..."
          className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-emerald-500"
        />
        <input
          type="number"
          inputMode="decimal"
          value={quickPrice}
          onChange={(e) => setQuickPrice(e.target.value)}
          placeholder="$ Precio"
          className="w-24 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-2xl px-2.5 py-2.5 text-xs focus:outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          className="px-3.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl text-emerald-700 dark:text-emerald-400 active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      <div className="space-y-2">
        {pendingItems.length === 0 && cartItems.length === 0 ? (
          <div className="text-center py-9 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-3xl p-5 shadow-sm">
            <ShoppingCart className="w-7 h-7 text-slate-400 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Tu lista está vacía. Toca <strong>"Traer bajos de despensa"</strong> o añade ítems
              arriba.
            </p>
          </div>
        ) : (
          pendingItems.map((item) => {
            const activeUnitPrice =
              item.actual_unit_price !== null
                ? item.actual_unit_price
                : item.projected_unit_price;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex items-center gap-3 shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => toggleInCart(item)}
                  className="p-1 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 active:scale-90 shrink-0 transition"
                >
                  <Circle className="w-6 h-6" />
                </button>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{item.custom_name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ref: {formatCOP(item.projected_unit_price)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={item.quantity}
                    onChange={(e) => updateItemField(item.id, 'quantity', e.target.value)}
                    className="w-12 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl py-1.5 text-center text-xs"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    value={activeUnitPrice}
                    onChange={(e) =>
                      updateItemField(
                        item.id,
                        isShopping ? 'actual_unit_price' : 'projected_unit_price',
                        e.target.value
                      )
                    }
                    className="w-24 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-2 py-1.5 text-right text-xs font-bold text-emerald-700 dark:text-emerald-300"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {cartItems.length > 0 && (
        <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setShowCartItems(!showCartItems)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            <span>En el carrito ({cartItems.length})</span>
            {showCartItems ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showCartItems && (
            <div className="px-3 pb-3 space-y-2">
              {cartItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => toggleInCart(item)}
                  className="bg-slate-50 dark:bg-slate-950/85 rounded-xl px-3 py-2 flex items-center justify-between text-xs opacity-85 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="line-through text-slate-500 dark:text-slate-400">
                      {item.custom_name}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                    {formatCOP(
                      Number(item.quantity) *
                        Number(item.actual_unit_price ?? item.projected_unit_price)
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isShopping && cartItems.length > 0 && (
        <button
          type="button"
          onClick={handleFinishMarket}
          disabled={finishing}
          className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white dark:text-slate-950 font-extrabold rounded-2xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 active:scale-[0.99] transition"
        >
          <CheckCheck className="w-5 h-5" />
          {finishing ? 'Guardando precios...' : 'Finalizar y guardar precios reales'}
        </button>
      )}
    </div>
  );
};