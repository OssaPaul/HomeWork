import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Household } from '../lib/supabase';
import { Crown, X, Copy, Check, Send, AlertCircle } from 'lucide-react';

interface UpgradeModalProps {
  household: Household;
  onClose: () => void;
}

const NEQUI_NUMBER = '3226713089';
const USDT_TRC20_WALLET = 'TFt5vE8hTmYiHZsTXFD7hyWoym6ZvmYDE5';

export const UpgradeModal: React.FC<UpgradeModalProps> = ({ household, onClose }) => {
  const [method, setMethod] = useState<'fiat' | 'crypto'>('fiat');
  const [txReference, setTxReference] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const targetValue = method === 'fiat' ? NEQUI_NUMBER : USDT_TRC20_WALLET;

  const handleMethodChange = (nextMethod: 'fiat' | 'crypto') => {
    setMethod(nextMethod);
    setErrorMsg(null);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetValue);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('No se pudo copiar automáticamente; copia el dato manualmente.');
    }
  };

  const handleReportPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanRef = txReference.trim();
    if (!cleanRef) {
      setErrorMsg('Ingresa el número de comprobante o el hash TXID.');
      return;
    }

    if (!household?.id) {
      setErrorMsg('No se encontró el hogar activo para asociar el pago.');
      return;
    }

    setSubmitting(true);

    const { error } = await supabase
      .from('subscription_payments')
      .insert({
        household_id: household.id,
        provider: method === 'fiat' ? 'nequi_daviplata' : 'manual_usdt',
        currency: method === 'fiat' ? 'COP' : 'USDT',
        amount: method === 'fiat' ? 14000 : 3.5,
        tx_reference: cleanRef,
        status: 'pending',
      })
      .select()
      .single();

    setSubmitting(false);

    if (error) {
      setErrorMsg(error.message || 'No se pudo registrar el comprobante en Supabase.');
      return;
    }

    setDone(true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-end sm:items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-3xl p-5 text-slate-900 dark:text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-500 dark:text-amber-400" />
            <h2 translate="no" className="font-bold text-lg">
              HomeWork Pro
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Desbloquea productos y oficios ilimitados, historial de inflación y hogar compartido.
        </p>

        <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-950 p-1 rounded-2xl mb-4 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => handleMethodChange('fiat')}
            className={`py-2 text-xs font-bold rounded-xl transition ${
              method === 'fiat'
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Nequi / DaviPlata ($14.000)
          </button>
          <button
            type="button"
            onClick={() => handleMethodChange('crypto')}
            className={`py-2 text-xs font-bold rounded-xl transition ${
              method === 'crypto'
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            USDT TRC20 ($3.50)
          </button>
        </div>

        {done ? (
          <div className="bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-4 text-center space-y-2">
            <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
              ¡Comprobante registrado!
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Validaremos la referencia <span className="font-mono">{txReference.trim()}</span> en
              minutos para activar tu plan Pro.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 w-full py-2.5 bg-emerald-500 text-white dark:text-slate-950 font-bold rounded-xl text-xs"
            >
              Volver a la app
            </button>
          </div>
        ) : (
          <form onSubmit={handleReportPayment} className="space-y-3">
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {method === 'fiat'
                  ? 'Transfiere $14.000 COP a Nequi / DaviPlata:'
                  : 'Envía 3.50 USDT (Red Tron TRC20):'}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 break-all">
                  {targetValue}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label="Copiar dato de pago"
                  className="shrink-0 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 active:scale-95 transition"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {method === 'fiat'
                  ? 'Número de comprobante / referencia'
                  : 'Hash de transacción (TXID)'}
              </label>
              <input
                type="text"
                required
                value={txReference}
                onChange={(e) => {
                  setTxReference(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={method === 'fiat' ? 'Ej. M12345678' : 'Ej. 8f9a2c...'}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 rounded-xl p-2.5 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 disabled:opacity-60 text-slate-950 font-extrabold rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Enviando...' : 'Reportar pago y activar Pro'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};