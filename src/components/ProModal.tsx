import React, { useState, useRef, useEffect, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household } from '../lib/supabase';
import { FieldHelp } from './FieldHelp';
import {
  Crown,
  X,
  Check,
  Smartphone,
  Coins,
  Copy,
  CheckCheck,
  Upload,
  Send,
  Image as ImageIcon,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';

const NEQUI_ACCOUNT_NUMBER = '3226713889';
const NEQUI_HOLDER_NAME = 'Paul Ossa Rendon · HomeWork';
const USDT_TRC20_ADDRESS = 'TFt5vE8hTmYiHZsTXFD7hyWoym6ZvmYDE5';
const USDT_MONTHLY_AMOUNT = 3.5;
const USDT_ANNUAL_AMOUNT = 30;
const SUPPORT_WHATSAPP_NUMBER = '573043913200';

interface ProModalProps {
  household: Household;
  onClose: () => void;
  onActivated: (updated: Household) => void;
}

type PaymentMethod = 'nequi' | 'usdt';

interface SubscriptionPaymentRecord {
  id: string;
  billing_cycle: 'monthly' | 'annual';
  payment_method: 'nequi' | 'usdt';
  amount_cop: number;
  amount_usdt: number | null;
  payment_reference: string | null;
  proof_url: string | null;
  status: string | null;
  created_at: string;
}

async function compressPaymentProof(file: File): Promise<File> {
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
          resolve(
            new File([blob], `comprobante_${Date.now()}.jpg`, {
              type: 'image/jpeg',
            })
          );
        },
        'image/jpeg',
        0.84
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

function computeExpirationFromPayment(payment: SubscriptionPaymentRecord): Date {
  const baseDate = payment.created_at ? new Date(payment.created_at) : new Date();
  const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
  const expires = new Date(safeBase);
  if (payment.billing_cycle === 'annual') {
    expires.setFullYear(expires.getFullYear() + 1);
  } else {
    expires.setMonth(expires.getMonth() + 1);
  }
  return expires;
}

export const ProModal: React.FC<ProModalProps> = ({
  household,
  onClose,
  onActivated,
}) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('nequi');
  const [paymentReference, setPaymentReference] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [processingProof, setProcessingProof] = useState(false);
  const [copiedField, setCopiedField] = useState<'nequi' | 'usdt' | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [checkingSub, setCheckingSub] = useState(true);
  const [latestPayment, setLatestPayment] = useState<SubscriptionPaymentRecord | null>(null);
  const [activeUntil, setActiveUntil] = useState<Date | null>(null);
  const [showPaymentForm, setShowPaymentForm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const monthlyCOP = 12900;
  const annualCOP = 119000;
  const currentCOP = billingCycle === 'annual' ? annualCOP : monthlyCOP;
  const currentUSDT = billingCycle === 'annual' ? USDT_ANNUAL_AMOUNT : USDT_MONTHLY_AMOUNT;

  const verifySubscriptionStatus = useCallback(async () => {
    setCheckingSub(true);
    try {
      const [{ data: hRow }, { data: payments }] = await Promise.all([
        supabase
          .from('households')
          .select('*')
          .eq('id', household.id)
          .maybeSingle(),
        supabase
          .from('subscription_payments')
          .select('*')
          .eq('household_id', household.id)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      const freshHousehold = (hRow as Household | null) || household;
      const validPayments = ((payments as SubscriptionPaymentRecord[]) || []).filter(
        (p) => p.status !== 'rejected'
      );
      const lastPay = validPayments[0] || null;
      setLatestPayment(lastPay);

      const now = new Date();
      const householdExp = freshHousehold.plan_expires_at
        ? new Date(freshHousehold.plan_expires_at)
        : null;

      let effectiveExp: Date | null = null;
      if (
        freshHousehold.plan_tier === 'pro' &&
        householdExp &&
        !Number.isNaN(householdExp.getTime()) &&
        householdExp > now
      ) {
        effectiveExp = householdExp;
      } else if (lastPay) {
        const computedExp = computeExpirationFromPayment(lastPay);
        if (computedExp > now) {
          effectiveExp = computedExp;
          if (
            freshHousehold.plan_tier !== 'pro' ||
            !householdExp ||
            householdExp <= now
          ) {
            const { data: synced } = await supabase
              .from('households')
              .update({
                plan_tier: 'pro',
                plan_expires_at: computedExp.toISOString(),
              })
              .eq('id', household.id)
              .select()
              .single();

            if (synced) {
              onActivated(synced as Household);
            }
          }
        }
      }

      setActiveUntil(effectiveExp);
      setShowPaymentForm(!effectiveExp);
    } catch {
      const now = new Date();
      const exp = household.plan_expires_at ? new Date(household.plan_expires_at) : null;
      const isCurrentlyActive =
        household.plan_tier === 'pro' && exp && !Number.isNaN(exp.getTime()) && exp > now;
      setActiveUntil(isCurrentlyActive ? exp : null);
      setShowPaymentForm(!isCurrentlyActive);
    } finally {
      setCheckingSub(false);
    }
  }, [household, onActivated]);

  useEffect(() => {
    verifySubscriptionStatus();
  }, [verifySubscriptionStatus]);

  const handleCopy = async (value: string, field: 'nequi' | 'usdt') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      setErrorMsg('No se pudo copiar automáticamente; copia el dato manualmente.');
    }
  };

  const handleProofSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingProof(true);
    setErrorMsg(null);

    try {
      const compressed = await compressPaymentProof(file);
      setProofFile(compressed);
      setProofPreview(URL.createObjectURL(compressed));
    } catch {
      setProofFile(file);
      setProofPreview(URL.createObjectURL(file));
    } finally {
      setProcessingProof(false);
      e.target.value = '';
    }
  };

  const handleConfirmPayment = async () => {
    if (saving || processingProof) return;

    if (!proofFile) {
      setErrorMsg('Por favor adjunta la captura del comprobante de pago antes de confirmar.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const filePath = `${household.id}/${Date.now()}_comprobante.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('payment-proofs')
        .upload(filePath, proofFile, {
          upsert: true,
          contentType: proofFile.type || 'image/jpeg',
        });

      if (uploadError) {
        throw new Error(`No se pudo subir la captura del comprobante: ${uploadError.message}`);
      }

      const { data: publicUrlData } = supabase.storage
        .from('payment-proofs')
        .getPublicUrl(filePath);
      const proofUrl = publicUrlData.publicUrl;

      const resolvedCurrency = paymentMethod === 'usdt' ? 'USDT' : 'COP';
      const resolvedAmount = paymentMethod === 'usdt' ? currentUSDT : currentCOP;

      const { data: insertedPayment, error: paymentInsertError } = await supabase
        .from('subscription_payments')
        .insert({
          household_id: household.id,
          user_id: user?.id || null,
          provider: paymentMethod,
          currency: resolvedCurrency,
          amount: resolvedAmount,
          billing_cycle: billingCycle,
          payment_method: paymentMethod,
          amount_cop: currentCOP,
          amount_usdt: paymentMethod === 'usdt' ? currentUSDT : null,
          payment_reference: paymentReference.trim() || null,
          proof_url: proofUrl,
          status: 'pending_verification',
        })
        .select()
        .single();

      if (paymentInsertError) {
        throw new Error(
          `Error registrando soporte en subscription_payments: ${paymentInsertError.message}`
        );
      }

      const expiresAt = new Date();
      if (billingCycle === 'annual') {
        expiresAt.setFullYear(expiresAt.getFullYear() + 1);
      } else {
        expiresAt.setMonth(expiresAt.getMonth() + 1);
      }

      const { data: updatedHousehold, error: updateError } = await supabase
        .from('households')
        .update({
          plan_tier: 'pro',
          plan_expires_at: expiresAt.toISOString(),
        })
        .eq('id', household.id)
        .select()
        .single();

      if (updateError) throw updateError;

      const planText = billingCycle === 'annual' ? 'Anual' : 'Mensual';
      const methodText =
        paymentMethod === 'nequi'
          ? `Nequi (${formatCOP(currentCOP)})`
          : `USDT-TRC20 (${currentUSDT} USDT / ${formatCOP(currentCOP)})`;
      const refLine = paymentReference.trim()
        ? `\n• Referencia / Hash: ${paymentReference.trim()}`
        : '';

      const message = [
        `Hola, envío comprobante de pago para *HomeWork Pro*:`,
        `• Hogar: ${household.name}`,
        `• Usuario: ${user?.email || 'No especificado'}`,
        `• Plan: ${planText}`,
        `• Método y valor: ${methodText}${refLine}`,
        `• Soporte adjunto: ${proofUrl}`,
      ].join('\n');

      const waUrl = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');

      if (insertedPayment) {
        setLatestPayment(insertedPayment as SubscriptionPaymentRecord);
      }
      setActiveUntil(expiresAt);
      setShowPaymentForm(false);

      onActivated(
        (updatedHousehold as Household) || {
          ...household,
          plan_tier: 'pro',
          plan_expires_at: expiresAt.toISOString(),
        }
      );
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudo procesar el comprobante de pago.';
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

      setActiveUntil(null);
      setShowPaymentForm(true);

      onActivated(
        (data as Household) || {
          ...household,
          plan_tier: 'free',
          plan_expires_at: null,
        }
      );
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
  ];

  const isSubscriptionActive = Boolean(activeUntil && activeUntil > new Date());
  const formattedExpiration = activeUntil
    ? activeUntil.toLocaleDateString('es-CO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-md max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-600 dark:text-amber-300 shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base text-slate-900 dark:text-white leading-tight truncate">
                HomeWork Pro
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {household.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de plan Pro"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
          {checkingSub ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Verificando estado de suscripción...
            </div>
          ) : isSubscriptionActive && !showPaymentForm ? (
            <div className="space-y-4">
              <div className="bg-emerald-500/10 border border-emerald-500/40 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-extrabold">
                    Suscripción pagada y activa
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  Tu plan <strong>HomeWork Pro</strong> está vigente para{' '}
                  <strong>{household.name}</strong>
                  {formattedExpiration ? (
                    <>
                      {' '}
                      hasta el <strong>{formattedExpiration}</strong>
                    </>
                  ) : null}
                  .
                </p>

                {latestPayment && (
                  <div className="pt-2 border-t border-emerald-500/20 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <p>
                      <strong>Ciclo:</strong>{' '}
                      {latestPayment.billing_cycle === 'annual' ? 'Anual' : 'Mensual'} ·{' '}
                      <strong>Método:</strong>{' '}
                      {latestPayment.payment_method === 'usdt'
                        ? `USDT-TRC20 (${latestPayment.amount_usdt ?? ''} USDT)`
                        : `Nequi (${formatCOP(Number(latestPayment.amount_cop || currentCOP))})`}
                    </p>
                    {latestPayment.payment_reference && (
                      <p>
                        <strong>Referencia:</strong> {latestPayment.payment_reference}
                      </p>
                    )}
                    {latestPayment.proof_url && (
                      <a
                        href={latestPayment.proof_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-bold hover:underline pt-0.5"
                      >
                        Ver comprobante registrado <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              <ul className="space-y-1.5">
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

              <button
                type="button"
                onClick={() => setShowPaymentForm(true)}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Renovar o registrar otro comprobante
              </button>
            </div>
          ) : (
            <>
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
                  Mensual ({formatCOP(monthlyCOP)})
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
                  Anual ({formatCOP(annualCOP)})
                </button>
              </div>

              <ul className="space-y-1">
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

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-1">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    1. Elige método de pago
                  </span>
                  <FieldHelp
                    title="Método de pago (Nequi o USDT TRC20)"
                    description="Selecciona si transferirás en pesos colombianos por Nequi o en USDT por la red TRC20 (TRON). Usa el botón Copiar para evitar errores al digitar."
                    example="Ej: Nequi al 3226713889 o USDT por red TRC20."
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('nequi')}
                    className={`py-2.5 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      paymentMethod === 'nequi'
                        ? 'bg-fuchsia-500/10 border-fuchsia-500 text-fuchsia-700 dark:text-fuchsia-300'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    Nequi (COP)
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('usdt')}
                    className={`py-2.5 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      paymentMethod === 'usdt'
                        ? 'bg-emerald-500/10 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Coins className="w-4 h-4 shrink-0" />
                    USDT (TRC20)
                  </button>
                </div>

                {paymentMethod === 'nequi' ? (
                  <div className="bg-slate-50 dark:bg-slate-950/85 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider font-bold text-fuchsia-600 dark:text-fuchsia-400">
                          Nequi · {NEQUI_HOLDER_NAME}
                        </p>
                        <p className="text-sm font-mono font-extrabold text-slate-900 dark:text-white break-all">
                          {NEQUI_ACCOUNT_NUMBER}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(NEQUI_ACCOUNT_NUMBER, 'nequi')}
                        className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0"
                      >
                        {copiedField === 'nequi' ? (
                          <>
                            <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copiar
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Valor a transferir: <strong>{formatCOP(currentCOP)}</strong>
                    </p>
                  </div>
                ) : (
                  <div className="bg-slate-50 dark:bg-slate-950/85 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider font-bold text-emerald-600 dark:text-emerald-400">
                          USDT · Red TRC20 (TRON)
                        </p>
                        <p className="text-xs font-mono font-bold text-slate-900 dark:text-white break-all">
                          {USDT_TRC20_ADDRESS}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(USDT_TRC20_ADDRESS, 'usdt')}
                        className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0"
                      >
                        {copiedField === 'usdt' ? (
                          <>
                            <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copiar
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Monto: <strong>{currentUSDT} USDT</strong> ({formatCOP(currentCOP)}) por red{' '}
                      <strong>TRC20</strong>.
                    </p>
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <label
                      htmlFor="hw-pro-reference"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                    >
                      {paymentMethod === 'nequi'
                        ? 'Referencia Nequi (opcional)'
                        : 'Hash / TxID TRC20 (opcional)'}
                    </label>
                    <FieldHelp
                      title="Referencia o Hash de transacción"
                      description="Código de comprobante que arroja Nequi o identificador de transacción (TxID/Hash) de la transferencia USDT para ubicar el pago más rápido."
                      example="Ej: M12345678 en Nequi o el hash de la operación TRC20."
                    />
                  </div>
                  <input
                    id="hw-pro-reference"
                    type="text"
                    value={paymentReference}
				    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder={
                      paymentMethod === 'nequi' ? 'Ej. M12345678' : 'Ej. 9f8a7c6d5e4b...'
                    }
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <div className="flex items-center gap-1 mb-1.5">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      2. Adjunta captura del comprobante (obligatorio)
                    </span>
                    <FieldHelp
                      title="Captura del comprobante de pago"
                      description="Imagen del soporte de transferencia en Nequi o billetera USDT. Se comprime automáticamente y se guarda antes de abrir el mensaje de soporte."
                      example="Ej: captura donde se vea el monto, fecha y destino del pago."
                    />
                  </div>
				  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleProofSelected}
                    className="hidden"
                  />

                  {processingProof ? (
                    <div className="w-full py-3.5 px-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-xs font-semibold text-amber-600 dark:text-amber-300 text-center">
                      Procesando captura del comprobante...
                    </div>
                  ) : !proofPreview ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-3.5 px-3 rounded-2xl border-2 border-dashed border-amber-500/50 hover:border-amber-500 bg-amber-500/5 text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center justify-center gap-2 transition"
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      Subir captura del comprobante de pago
                    </button>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="relative rounded-2xl overflow-hidden border border-emerald-500/50 bg-slate-950">
                        <img
                          src={proofPreview}
                          alt="Comprobante de pago adjunto"
                          className="w-full max-h-36 object-contain mx-auto"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setProofFile(null);
                            setProofPreview(null);
                          }}
                          className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-[11px] font-bold"
                        >
                          Cambiar imagen
                        </button>
                      </div>
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-center gap-1">
                        <ImageIcon className="w-3.5 h-3.5" />
                        Comprobante listo para guardar y enviar por WhatsApp
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {errorMsg && (
            <p className="text-[11px] text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-2.5">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shrink-0">
          {isSubscriptionActive && !showPaymentForm ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white dark:text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition"
            >
              <Check className="w-4 h-4" />
              Continuar con Plan Pro activo
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmPayment}
              disabled={saving || processingProof || !proofFile}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 disabled:opacity-45 text-slate-950 font-extrabold text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition"
            >
              <Send className="w-4 h-4" />
              {saving
                ? 'Guardando soporte y abriendo WhatsApp...'
                : 'Confirmar pago y enviar a WhatsApp'}
            </button>
          )}

          {household.plan_tier === 'pro' && (
            <button
              type="button"
              onClick={handleDowngradeToFree}
              disabled={saving}
              className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold transition"
            >
              Volver a Plan Gratuito
            </button>
          )}
        </div>
      </div>
    </div>
  );
};