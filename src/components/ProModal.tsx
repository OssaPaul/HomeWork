import React, { useState } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household } from '../lib/supabase';
import { Crown, X, Check, Sparkles } from 'lucide-react';

interface ProModalProps {
  household: Household;
  onClose: () => void;
  onActivated: (updated: Household) => void;
}

export const ProModal: React.FC<ProModalProps> = ({
  household,
  onClose,
  onActivated,
}) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const monthlyPrice = 12900;
  const annualPrice = 119000;

  const handleActivatePlan = async () => {
    if (saving) return;
    setSaving(true);
    setErrorMsg(null);

    try {
      const expiresAt = new Date();
      if (billingCycle === 'annual') {
        expiresAt.setFullYear(expiresAt.getFullYear() + 1);
      } else {
        expiresAt.setMonth(expiresAt.getMonth() + 1);
      }

      const { data, error } = await supabase
        .from('households')
        .update({
          plan_tier: 'pro',
          plan_expires_at: expiresAt.toISOString(),
        })
        .eq('id', household.id)
        .select()
        .single();

      if (error) throw error;

      onActivated((data as Household) || {
        ...household,
        plan_tier: 'pro',
        plan_expires_at: expiresAt.toISOString(),
      });
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudo activar HomeWork Pro.';
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDowngradeToFree = async () => {
    if (saving) return;
    setSaving(true);
    setErrorMsg(null);

    try {
      const { data, error } = await supabase
        .from('households')
        .update({
          plan_tier: 'free',
          plan_expires_at: null,
        })
        .eq('id', household.id)
        .select()
        .single();

      if (error) throw error;

      onActivated((data as Household) || {
        ...household,
        plan_tier: 'free',
        plan_expires_at: null,
      });
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudo cambiar al plan gratuito.';
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const benefits = [
    'Hasta 5 personas entre familiares y personal del hogar',
    'Historial completo de tirillas y compras del hogar',
    'Control de nómina, días de pago y asignaciones de oficios',
    'Base lista para importación inteligente de facturas PDF con IA',
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-600 dark:text-amber-300">
              <Crown className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white leading-tight">
                HomeWork Pro
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {household.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-950 p-1 rounded-2xl border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`py-2 rounded-xl text-xs font-bold transition ${
              billingCycle === 'monthly'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Mensual ({formatCOP(monthlyPrice)})
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('annual')}
            className={`py-2 rounded-xl text-xs font-bold transition ${
              billingCycle === 'annual'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Anual ({formatCOP(annualPrice)})
          </button>
        </div>

        <ul className="space-y-2">
          {benefits.map((text) => (
            <li
              key={text}
              className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
            >
              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>{text}</span>
            </li>
          ))}
        </ul>

        {errorMsg && (
          <p className="text-[11px] text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-2.5">
            {errorMsg}
          </p>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={handleActivatePlan}
            disabled={saving}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition"
          >
            <Sparkles className="w-4 h-4" />
            {saving
              ? 'Activando Pro...'
              : `Activar Plan Pro (${formatCOP(billingCycle === 'annual' ? annualPrice : monthlyPrice)})`}
          </button>

          {household.plan_tier === 'pro' && (
            <button
              type="button"
              onClick={handleDowngradeToFree}
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold transition"
            >
              Volver a Plan Gratuito
            </button>
          )}
        </div>
      </div>
    </div>
  );
};