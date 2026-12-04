import React, { useEffect, useState, useCallback, useRef } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, Product, ShoppingTrip, ShoppingTripItem } from '../lib/supabase';
import { FieldHelp } from './FieldHelp';
import {
  Plus,
  Play,
  CheckCheck,
  Sparkles,
  Circle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShoppingCart,
  AlertTriangle,
  RefreshCw,
  Camera,
  Image as ImageIcon,
  Receipt,
  X,
  Store,
  History,
  ExternalLink,
} from 'lucide-react';

interface MarketTabProps {
  household: Household;
  hidePrices?: boolean;
}

interface DraftCloseState {
  tripId: string;
  finalPaid: string;
  storeName: string;
}

const CLOSE_MODAL_DRAFT_KEY = 'hw_close_market_draft_v1';

async function compressReceiptImage(file: File): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxWidth = 1200;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const targetW = Math.round(img.width * scale);
      const targetH = Math.round(img.height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const compressed = new File([blob], `tirilla_${Date.now()}.jpg`, {
            type: 'image/jpeg',
          });
          resolve(compressed);
        },
        'image/jpeg',
        0.82
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export const MarketTab: React.FC<MarketTabProps> = ({ household, hidePrices = false }) => {
  const [trip, setTrip] = useState<ShoppingTrip | null>(null);
  const [items, setItems] = useState<ShoppingTripItem[]>([]);
  const [completedTrips, setCompletedTrips] = useState<ShoppingTrip[]>([]);
  const [quickName, setQuickName] = useState('');
  const [quickPrice, setQuickPrice] = useState('');
  const [showCartItems, setShowCartItems] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado del Modal de Cierre de Mercado
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [finalPaidInput, setFinalPaidInput] = useState('');
  const [storeNameInput, setStoreNameInput] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  // Cámara integrada en vivo dentro de la app
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Visor rápido de tirilla en historial
  const [viewingReceiptUrl, setViewingReceiptUrl] = useState<string | null>(null);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  const loadOrCreateActiveTrip = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      const [{ data: existing, error: fetchError }, { data: historyData }] = await Promise.all([
        supabase
          .from('shopping_trips')
          .select('*')
          .eq('household_id', household.id)
          .in('status', ['planning', 'shopping'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('shopping_trips')
          .select('*')
          .eq('household_id', household.id)
          .eq('status', 'completed')
          .order('completed_at', { ascending: false })
          .limit(10),
      ]);

      if (fetchError) throw fetchError;

      setCompletedTrips((historyData as ShoppingTrip[]) || []);

      let activeTrip = existing as ShoppingTrip | null;

      if (!activeTrip) {
        const { data: created, error: createError } = await supabase
          .from('shopping_trips')
          .insert({
            household_id: household.id,
            status: 'planning',
            projected_total: 0,
            actual_total: 0,
          })
          .select()
          .single();

        if (createError) throw createError;
        activeTrip = created as ShoppingTrip;
      }

      setTrip(activeTrip);

      if (activeTrip) {
        const { data: tripItems, error: itemsError } = await supabase
          .from('shopping_trip_items')
          .select('*')
          .eq('trip_id', activeTrip.id)
          .order('id', { ascending: true });

        if (itemsError) throw itemsError;
        setItems((tripItems as ShoppingTripItem[]) || []);

        try {
          const rawDraft = sessionStorage.getItem(CLOSE_MODAL_DRAFT_KEY);
          if (rawDraft) {
            const parsed = JSON.parse(rawDraft) as DraftCloseState;
            if (parsed.tripId === activeTrip.id) {
              setFinalPaidInput(parsed.finalPaid || '');
              setStoreNameInput(parsed.storeName || '');
              setShowCloseModal(true);
            }
          }
        } catch {
          // Ignorar errores de almacenamiento
        }
      }
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudo cargar o crear la lista de mercado.';
      setErrorMsg(msg);
      setTrip(null);
    } finally {
      setLoading(false);
    }
  }, [household.id]);

  useEffect(() => {
    loadOrCreateActiveTrip();
  }, [loadOrCreateActiveTrip]);

  useEffect(() => {
    if (!showCloseModal || !trip) return;
    try {
      const draft: DraftCloseState = {
        tripId: trip.id,
        finalPaid: finalPaidInput,
        storeName: storeNameInput,
      };
      sessionStorage.setItem(CLOSE_MODAL_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Ignorar
    }
  }, [showCloseModal, trip, finalPaidInput, storeNameInput]);

  const clearDraftState = () => {
    try {
      sessionStorage.removeItem(CLOSE_MODAL_DRAFT_KEY);
    } catch {
      // Ignorar
    }
  };

  const syncTripTotals = async (tripId: string, updatedItems: ShoppingTripItem[]) => {
    const projected = updatedItems.reduce(
      (acc, i) => acc + Number(i.quantity) * Number(i.projected_unit_price || 0),
      0
    );
    const actual = updatedItems
      .filter((i) => i.in_cart)
      .reduce(
        (acc, i) =>
          acc + Number(i.quantity) * Number(i.actual_unit_price ?? i.projected_unit_price ?? 0),
        0
      );

    await supabase
      .from('shopping_trips')
      .update({ projected_total: projected, actual_total: actual })
      .eq('id', tripId);

    setTrip((prev) => (prev ? { ...prev, projected_total: projected, actual_total: actual } : null));
  };

  const handleImportLowStock = async () => {
    if (!trip) return;
    const { data: lowProducts } = await supabase
      .from('products')
      .select('*')
      .eq('household_id', household.id)
      .in('stock_status', ['yellow', 'red']);

    if (!lowProducts || lowProducts.length === 0) return;

    const existingProductIds = new Set(items.map((i) => i.product_id).filter(Boolean));
    const toInsert = (lowProducts as Product[])
      .filter((p) => !existingProductIds.has(p.id))
      .map((p) => ({
        trip_id: trip.id,
        product_id: p.id,
        custom_name: p.name,
        quantity: 1,
        projected_unit_price: p.reference_price,
        actual_unit_price: null,
        in_cart: false,
      }));

    if (toInsert.length === 0) return;

    const { data: inserted } = await supabase
      .from('shopping_trip_items')
      .insert(toInsert)
      .select();

    const nextItems = [...items, ...((inserted as ShoppingTripItem[]) || [])];
    setItems(nextItems);
    await syncTripTotals(trip.id, nextItems);
  };

  const handleAddQuickItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trip || !quickName.trim()) return;

    const { data: inserted } = await supabase
      .from('shopping_trip_items')
      .insert({
        trip_id: trip.id,
        product_id: null,
        custom_name: quickName.trim(),
        quantity: 1,
        projected_unit_price: Math.max(0, Number(quickPrice || 0)),
        actual_unit_price: null,
        in_cart: false,
      })
      .select()
      .single();

    if (inserted) {
      const nextItems = [...items, inserted as ShoppingTripItem];
      setItems(nextItems);
      setQuickName('');
      setQuickPrice('');
      await syncTripTotals(trip.id, nextItems);
    }
  };

  const handleStartShopping = async () => {
    if (!trip) return;
    const now = new Date().toISOString();
    await supabase
      .from('shopping_trips')
      .update({ status: 'shopping', started_at: now })
      .eq('id', trip.id);
    setTrip({ ...trip, status: 'shopping', started_at: now });
  };

  const toggleInCart = async (item: ShoppingTripItem) => {
    if (!trip) return;
    const nextInCart = !item.in_cart;
    const nextActualUnit =
      nextInCart && item.actual_unit_price === null
        ? item.projected_unit_price
        : item.actual_unit_price;

    await supabase
      .from('shopping_trip_items')
      .update({ in_cart: nextInCart, actual_unit_price: nextActualUnit })
      .eq('id', item.id);

    const nextItems = items.map((i) =>
      i.id === item.id ? { ...i, in_cart: nextInCart, actual_unit_price: nextActualUnit } : i
    );
    setItems(nextItems);
    await syncTripTotals(trip.id, nextItems);
  };

  const updateItemField = async (
    itemId: string,
    field: 'quantity' | 'actual_unit_price' | 'projected_unit_price',
    rawValue: string
  ) => {
    if (!trip) return;
    const numeric = Math.max(0, Number(rawValue || 0));

    await supabase
      .from('shopping_trip_items')
      .update({ [field]: numeric })
      .eq('id', itemId);

    const nextItems = items.map((i) => (i.id === itemId ? { ...i, [field]: numeric } : i));
    setItems(nextItems);
    await syncTripTotals(trip.id, nextItems);
  };

  const openCloseModal = () => {
    const calculatedCartTotal = items
      .filter((i) => i.in_cart)
      .reduce(
        (acc, i) =>
          acc + Number(i.quantity) * Number(i.actual_unit_price ?? i.projected_unit_price ?? 0),
        0
      );
    setFinalPaidInput(calculatedCartTotal > 0 ? String(calculatedCartTotal) : '');
    setStoreNameInput('');
    setReceiptFile(null);
    setReceiptPreview(null);
    setCloseError(null);
    setCameraError(null);
    stopCameraStream();
    setShowCloseModal(true);
  };

  const handleCloseModalCancel = () => {
    stopCameraStream();
    clearDraftState();
    setShowCloseModal(false);
  };

  const startLiveCamera = async () => {
    setCameraError(null);
    setCloseError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Tu navegador bloqueó la cámara en conexión local HTTP. Usa el botón "Subir de galería" o abre la app por HTTPS.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setCameraOpen(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        'No se pudo abrir la cámara integrada (permiso denegado o conexión sin HTTPS). Usa "Subir de galería".'
      );
      stopCameraStream();
    }
  };

  const captureFromLiveCamera = () => {
    const video = videoRef.current;
    if (!video) return;

    const rawW = video.videoWidth || 1080;
    const rawH = video.videoHeight || 720;
    const maxWidth = 1200;
    const scale = rawW > maxWidth ? maxWidth / rawW : 1;
    const targetW = Math.round(rawW * scale);
    const targetH = Math.round(rawH * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, targetW, targetH);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `tirilla_${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        setReceiptFile(capturedFile);
        setReceiptPreview(URL.createObjectURL(capturedFile));
        stopCameraStream();
      },
      'image/jpeg',
      0.84
    );
  };

  const handleGallerySelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingPhoto(true);
    setCloseError(null);
    setCameraError(null);

    try {
      const compressed = await compressReceiptImage(file);
      setReceiptFile(compressed);
      setReceiptPreview(URL.createObjectURL(compressed));
    } catch {
      setReceiptFile(file);
      setReceiptPreview(URL.createObjectURL(file));
    } finally {
      setProcessingPhoto(false);
      e.target.value = '';
    }
  };

  const handleConfirmFinishTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trip || finishing || processingPhoto) return;
    setFinishing(true);
    setCloseError(null);

    try {
      const boughtItems = items.filter((i) => i.in_cart);
      const now = new Date().toISOString();

      let uploadedReceiptUrl: string | null = null;

      if (receiptFile) {
        const filePath = `${household.id}/${trip.id}_${Date.now()}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from('receipts')
          .upload(filePath, receiptFile, {
            upsert: true,
            contentType: receiptFile.type || 'image/jpeg',
          });

        if (uploadError) {
          throw new Error(`No se pudo subir la foto de tirilla: ${uploadError.message}`);
        }

        const { data: publicUrlData } = supabase.storage
          .from('receipts')
          .getPublicUrl(filePath);
        uploadedReceiptUrl = publicUrlData.publicUrl;
      }

      for (const item of boughtItems) {
        if (item.product_id) {
          const finalPrice = Number(item.actual_unit_price ?? item.projected_unit_price ?? 0);
          await supabase
            .from('products')
            .update({
              stock_status: 'green',
              reference_price: finalPrice,
              last_purchased_at: now,
            })
            .eq('id', item.product_id);
        }
      }

      const calculatedCartTotal = boughtItems.reduce(
        (acc, i) =>
          acc + Number(i.quantity) * Number(i.actual_unit_price ?? i.projected_unit_price ?? 0),
        0
      );

      const finalActual =
        finalPaidInput.trim() !== ''
          ? Math.max(0, Number(finalPaidInput))
          : calculatedCartTotal;

      const cleanStore = storeNameInput.trim();

      const { error: updateError } = await supabase
        .from('shopping_trips')
        .update({
          status: 'completed',
          actual_total: finalActual,
          store_name: cleanStore || null,
          title: cleanStore ? `Mercado · ${cleanStore}` : 'Mercado',
          receipt_url: uploadedReceiptUrl,
          completed_at: now,
        })
        .eq('id', trip.id);

      if (updateError) throw updateError;

      stopCameraStream();
      clearDraftState();
      setShowCloseModal(false);
      setReceiptFile(null);
      setReceiptPreview(null);
      await loadOrCreateActiveTrip();
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Ocurrió un error al cerrar el mercado.';
      setCloseError(msg);
    } finally {
      setFinishing(false);
    }
  };

  if (loading) {
    return (
      <p className="text-xs text-slate-500 text-center py-8">Preparando lista de mercado...</p>
    );
  }

  if (errorMsg || !trip) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-500/30 rounded-3xl p-5 text-center space-y-3 shadow-sm">
        <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          No se pudo abrir la lista de mercado
        </p>
        {errorMsg && (
          <p className="text-[11px] text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 rounded-xl p-2.5 font-mono break-words">
            {errorMsg}
          </p>
        )}
        <button
          type="button"
          onClick={loadOrCreateActiveTrip}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-white dark:text-slate-950 text-xs font-bold"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Reintentar
        </button>
      </div>
    );
  }

  const pendingItems = items.filter((i) => !i.in_cart);
  const cartItems = items.filter((i) => i.in_cart);
  const projectedTotal = Number(trip.projected_total || 0);
  const inCartTotal = Number(trip.actual_total || 0);
  const diff = inCartTotal - projectedTotal;
  const isShopping = trip.status === 'shopping';

  return (
    <div className="space-y-4">
      <div className="sticky top-[62px] z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-lg shadow-slate-200/70 dark:shadow-2xl dark:shadow-black/50">
        <div className={`flex items-center justify-between ${!hidePrices ? 'mb-2.5' : ''}`}>
          <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-600 dark:text-emerald-400">
            {isShopping ? 'Modo Pasillo Activo' : 'Proyección Siguiente Mercado'}
          </span>
          <span className="text-[11px] bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-0.5 rounded-full text-slate-700 dark:text-slate-300 font-medium">
            {cartItems.length}/{items.length} en carrito
          </span>
        </div>

        {!hidePrices && (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-50 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800/70 rounded-2xl p-2.5">
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                Proyectado
              </span>
              <span className="font-bold text-xs text-slate-900 dark:text-slate-200">
                {formatCOP(projectedTotal)}
              </span>
            </div>
            <div className="bg-emerald-50/70 dark:bg-slate-950/90 border border-emerald-200 dark:border-emerald-500/20 rounded-2xl p-2.5">
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                En Carrito
              </span>
              <span className="font-bold text-xs text-emerald-600 dark:text-emerald-400">
                {formatCOP(inCartTotal)}
              </span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950/90 border border-slate-200/80 dark:border-slate-800/70 rounded-2xl p-2.5">
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                Diferencia
              </span>
              <span
                className={`font-bold text-xs ${
                  diff > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {diff > 0 ? `+${formatCOP(diff)}` : formatCOP(diff)}
              </span>
            </div>
          </div>
        )}
      </div>

      {!isShopping && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleImportLowStock}
            className="py-3 px-3 rounded-2xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/90 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center justify-center gap-1.5 shadow-sm transition"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            Traer bajos de despensa
          </button>

          <button
            type="button"
            onClick={handleStartShopping}
            disabled={items.length === 0}
            className="py-3 px-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 text-white dark:text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 transition"
          >
            <Play className="w-4 h-4 shrink-0" />
            Iniciar Mercado
          </button>
        </div>
      )}

      <form onSubmit={handleAddQuickItem} className="flex items-center gap-2">
        <div className="flex-1 flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 focus-within:border-emerald-500">
          <input
            type="text"
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            placeholder="Añadir ítem rápido (ej. Cilantro)"
            className="flex-1 min-w-0 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />
          <FieldHelp
            title="Ítem rápido de mercado"
            description="Agrega un producto puntual a la lista de compra actual sin necesidad de crearlo antes en la despensa."
            example="Ej: Cilantro, plátano maduro o pan de bono para hoy."
          />
        </div>
        {!hidePrices && (
          <div className="w-28 flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 focus-within:border-emerald-500">
            <input
              type="number"
              inputMode="numeric"
              value={quickPrice}
              onChange={(e) => setQuickPrice(e.target.value)}
              placeholder="Precio"
              className="w-full min-w-0 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
            />
            <FieldHelp
              title="Precio estimado unitario"
              description="Valor de referencia en pesos para calcular el total proyectado del mercado antes de pagar."
              example="Ej: 2500 si estimas que cuesta $2.500 COP."
            />
          </div>
        )}	
        <button
          type="submit"
          className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white dark:text-slate-100 font-bold text-xs transition"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      <div className="space-y-2">
        {pendingItems.length === 0 && cartItems.length === 0 ? (
          <div className="text-center py-9 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-3xl p-5 shadow-sm">
            <ShoppingCart className="w-7 h-7 text-slate-400 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Tu lista está vacía. Toca{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                "Traer bajos de despensa"
              </strong>{' '}
              o añade ítems arriba.
            </p>
          </div>
        ) : (
          pendingItems.map((item) => {
            const activeUnitPrice = isShopping
              ? item.actual_unit_price ?? item.projected_unit_price
              : item.projected_unit_price;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex items-center gap-2.5 shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => toggleInCart(item)}
                  className="p-1 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 active:scale-90 shrink-0 transition"
                >
                  <Circle className="w-6 h-6" />
                </button>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.custom_name}
                  </p>
                  {!hidePrices && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ref: {formatCOP(item.projected_unit_price)}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={item.quantity}
                    onChange={(e) => updateItemField(item.id, 'quantity', e.target.value)}
                    className="w-12 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-1.5 py-1.5 text-center text-xs font-bold text-slate-900 dark:text-slate-100"
                    title="Cantidad"
                  />
                  {!hidePrices && (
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
                      className="w-20 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg px-2 py-1.5 text-right text-xs font-bold text-emerald-700 dark:text-emerald-300"
                      title="Precio unitario"
                    />
                  )}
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
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            <span>En el carrito ({cartItems.length})</span>
            {showCartItems ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {showCartItems && (
            <div className="px-3 pb-3 space-y-2">
              {cartItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => toggleInCart(item)}
                  className="flex items-center justify-between bg-slate-50 dark:bg-slate-950/80 border border-slate-200/80 dark:border-slate-800/70 rounded-xl px-3 py-2 text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="line-through text-slate-500 dark:text-slate-400">
                      {item.custom_name}
                    </span>
                  </div>
                  {!hidePrices && (
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                      {formatCOP(
                        Number(item.quantity) *
                          Number(item.actual_unit_price ?? item.projected_unit_price ?? 0)
                      )}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {cartItems.length > 0 && (
        <button
          type="button"
          onClick={openCloseModal}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white dark:text-slate-950 font-extrabold text-sm shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-2 active:scale-[0.99] transition"
        >
          <CheckCheck className="w-5 h-5" />
          Finalizar mercado y registrar tirilla
        </button>
      )}

      {!hidePrices && completedTrips.length > 0 && (
        <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setShowHistory(!showHistory)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            <span className="inline-flex items-center gap-1.5">
              <History className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Historial de mercados ({completedTrips.length})
            </span>
            {showHistory ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {showHistory && (
            <div className="px-3 pb-3 space-y-2">
              {completedTrips.map((past) => {
                const dateLabel = past.completed_at
                  ? new Date(past.completed_at).toLocaleDateString('es-CO', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })
                  : '';

                return (
                  <div
                    key={past.id}
                    className="bg-slate-50 dark:bg-slate-950/85 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {past.store_name || 'Mercado general'}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {dateLabel} · Proy: {formatCOP(Number(past.projected_total || 0))}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatCOP(Number(past.actual_total || 0))}
                      </span>

                      {past.receipt_url && (
                        <button
                          type="button"
                          onClick={() => setViewingReceiptUrl(past.receipt_url || null)}
                          className="px-2 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300 text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <Receipt className="w-3 h-3" />
                          Tirilla
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal de Cierre de Mercado */}
      {showCloseModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleConfirmFinishTrip}
            className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Cierre de Mercado
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseModalCancel}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label
                    htmlFor="hw-market-final-paid"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    Total pagado en caja (COP)
                  </label>
                  <FieldHelp
                    title="Total pagado en caja (COP)"
                    description="Monto final exacto que quedó en la tirilla al pagar. Se precarga con lo marcado en carrito, pero puedes ajustarlo por bolsas, descuentos o redondeos."
                    example="Ej: 365000 para $365.000 COP."
                  />
                </div>	
                <input
                  id="hw-market-final-paid"
                  type="number"
                  inputMode="numeric"
                  required
                  value={finalPaidInput}  
                  onChange={(e) => setFinalPaidInput(e.target.value)}
                  placeholder="Ej. 365000"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-base font-extrabold text-emerald-700 dark:text-emerald-300 focus:outline-none focus:border-emerald-500"
                />
                {!hidePrices && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Suma calculada en carrito: <strong>{formatCOP(inCartTotal)}</strong> (ajústalo
                    si el total de la tirilla tuvo bolsas o redondeos).
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label
                    htmlFor="hw-market-store"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1"
                  >
                    <Store className="w-3.5 h-3.5 text-slate-400" /> Supermercado / Comercio (opcional)
                  </label>
                  <FieldHelp
                    title="Supermercado o comercio"
                    description="Nombre del lugar donde hiciste la compra para identificarlo fácilmente en el historial de mercados."
                    example="Ej: D1, Ara, Éxito o Plaza Minorista."
                  />
                </div>
                <input
                  id="hw-market-store"
                  type="text"
                  value={storeNameInput}	  
                  onChange={(e) => setStoreNameInput(e.target.value)}
                  placeholder="Ej. D1, Ara, Éxito, Plaza..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <div className="flex items-center gap-1 mb-1.5">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Foto del cierre de tirilla / totales (opcional)
                  </span>
                  <FieldHelp
                    title="Foto de tirilla o comprobante"
                    description="Permite tomar foto desde la cámara o subir una imagen de la galería (se comprime automáticamente) para consultar el soporte luego en el historial."
                    example="Ej: foto del total de la factura o recibo de pago."
                  />
                </div>	
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleGallerySelected}
                  className="hidden"
                />

                {processingPhoto ? (
                  <div className="w-full py-4 px-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-600 dark:text-emerald-300 text-center">
                    Optimizando foto de tirilla...
                  </div>
                ) : cameraOpen ? (
                  <div className="space-y-2 rounded-2xl overflow-hidden border-2 border-emerald-500 bg-slate-950 p-2">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full max-h-56 object-cover rounded-xl bg-black"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={stopCameraStream}
                        className="py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={captureFromLiveCamera}
                        className="py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <Camera className="w-4 h-4" />
                        Capturar foto
                      </button>
                    </div>
                  </div>
                ) : !receiptPreview ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={startLiveCamera}
                      className="py-3 px-2.5 rounded-2xl border-2 border-dashed border-emerald-500/50 hover:border-emerald-500 bg-emerald-500/5 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex flex-col items-center justify-center gap-1 transition"
                    >
                      <Camera className="w-4 h-4" />
                      Abrir cámara aquí
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="py-3 px-2.5 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-slate-400 text-xs font-semibold text-slate-600 dark:text-slate-300 flex flex-col items-center justify-center gap-1 transition"
                    >
                      <ImageIcon className="w-4 h-4" />
                      Subir de galería
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative rounded-2xl overflow-hidden border border-emerald-500/40 bg-slate-950">
                      <img
                        src={receiptPreview}
                        alt="Vista previa de tirilla"
                        className="w-full max-h-40 object-contain mx-auto"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptFile(null);
                          setReceiptPreview(null);
                        }}
                        className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-[11px] font-bold"
                      >
                        Quitar foto
                      </button>
                    </div>
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold text-center">
                      ✓ Foto adjunta y lista para guardar.
                    </p>
                  </div>
                )}

                {cameraError && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-300/60 dark:border-amber-500/30 rounded-xl p-2 mt-2">
                    {cameraError}
                  </p>
                )}
              </div>

              {closeError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-2.5">
                  {closeError}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
              <button
                type="submit"
                disabled={finishing || processingPhoto}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-white dark:text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 transition"
              >
                {finishing
                  ? 'Guardando cierre y tirilla...'
                  : receiptFile
                  ? 'Confirmar y guardar con foto'
                  : 'Confirmar y cerrar mercado'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Visor de tirilla histórica */}
      {viewingReceiptUrl && (
        <div
          onClick={() => setViewingReceiptUrl(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Comprobante de tirilla
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={viewingReceiptUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-cyan-600 dark:text-cyan-400 font-semibold inline-flex items-center gap-1"
                >
                  Abrir original <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setViewingReceiptUrl(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={viewingReceiptUrl}
              alt="Tirilla guardada"
              className="w-full max-h-[70vh] object-contain rounded-2xl bg-slate-950"
            />
          </div>
        </div>
      )}
    </div>
  );
};