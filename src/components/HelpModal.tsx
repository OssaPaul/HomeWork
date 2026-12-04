import React, { useState } from 'react';
import type { HouseholdRole } from '../lib/supabase';
import { FieldHelp } from './FieldHelp';
import {
  HelpCircle,
  X,
  Package,
  ShoppingCart,
  CalendarCheck,
  Users,
  Receipt,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  PlayCircle,
} from 'lucide-react';

// Pega aquí tu enlace de video corto (YouTube o Google Drive) cuando lo tengas listo
const HELP_VIDEO_URL = '';

interface HelpModalProps {
  householdName: string;
  userRole: HouseholdRole;
  userName?: string | null;
  onClose: () => void;
  onNavigateTab?: (tab: 'today' | 'market' | 'pantry' | 'chores') => void;
}

interface HelpStep {
  title: string;
  badge: string;
  summary: string;
  bullets: string[];
  targetTab?: 'today' | 'market' | 'pantry' | 'chores';
  ctaLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const HelpModal: React.FC<HelpModalProps> = ({
  householdName,
  userRole,
  userName,
  onClose,
  onNavigateTab,
}) => {
  const isStaff = userRole === 'staff';
  const [stepIndex, setStepIndex] = useState(0);

  const steps: HelpStep[] = isStaff
    ? [
        {
          title: '1. Revisa tus oficios del día',
          badge: 'Mis Oficios',
          summary:
            'Aquí ves únicamente las tareas asignadas a ti en el hogar, sin datos financieros ni presupuestos.',
          bullets: [
            'Marca cada oficio como completado cuando termines.',
            'Si un oficio está vinculado a un insumo (por ejemplo, aseo o detergente), podrás avisar al instante si se agotó.',
          ],
          targetTab: 'today',
          ctaLabel: 'Ir a Mis Oficios',
          icon: CalendarCheck,
        },
        {
          title: '2. Avisa qué falta en Despensa',
          badge: 'Despensa',
          summary:
            'Usa el semáforo de colores para reportar el estado de los productos sin necesidad de digitar precios.',
          bullets: [
            'Amarillo: queda poco y conviene pedirlo pronto.',
            'Rojo: se acabó; entrará al próximo mercado cuando se preparen los bajos.',
          ],
          targetTab: 'pantry',
          ctaLabel: 'Ir a Despensa',
          icon: Package,
        },
        {
          title: '3. Compra y cierra con tu tirilla',
          badge: 'Mercado',
          summary:
            'Sigue la lista de compra, marca lo que metes al carrito y al pagar registra el cierre.',
          bullets: [
            'Toca el círculo de cada producto a medida que lo echas al carrito.',
            'Al terminar, digita el total pagado en caja, el comercio (opcional) y adjunta la foto de la tirilla para respaldo.',
          ],
          targetTab: 'market',
          ctaLabel: 'Ir a Mercado',
          icon: ShoppingCart,
        },
      ]
    : [
        {
          title: '1. Marca lo que falta en Despensa',
          badge: 'Paso 1 · Despensa',
          summary:
            'En Despensa mantienes el control de lo que hay en casa usando un semáforo rápido por producto.',
          bullets: [
            'Amarillo significa que queda poco; Rojo significa que se agotó.',
            'También puedes crear productos nuevos o ajustar sus precios de referencia.',
          ],
          targetTab: 'pantry',
          ctaLabel: 'Abrir Despensa',
          icon: Package,
        },
        {
          title: '2. Arma y cierra tu Mercado',
          badge: 'Paso 2 · Mercado',
          summary:
            'Convierte los faltantes de despensa en una lista de compra real y registra lo que pagaste.',
          bullets: [
            'Pulsa "Traer bajos de despensa" para cargar automáticamente lo que está en Amarillo o Rojo.',
            'Usa "Añadir ítem rápido" para compras puntuales y "Iniciar Mercado" cuando estés comprando.',
            'Al pagar, abre el cierre para guardar el total real, el comercio y la foto de la tirilla en el historial.',
          ],
          targetTab: 'market',
          ctaLabel: 'Abrir Mercado',
          icon: ShoppingCart,
        },
        {
          title: '3. Revisa Hoy, Oficios y Equipo',
          badge: 'Paso 3 · Hogar y Equipo',
          summary:
            'Desde Hoy y Oficios administras el saldo mensual, las rutinas del hogar y el acceso del personal.',
          bullets: [
            'En Hoy ves el resumen de lo que resta del mes y las tareas pendientes.',
            'En Oficios puedes registrar personal por correo para que entre como PERSONAL sin ver presupuestos ni nóminas.',
          ],
		  targetTab: 'chores',
          ctaLabel: 'Abrir Oficios',
          icon: Users,
        },
        {
          title: '4. Referencia por rol y pestañas',
          badge: 'Guía de referencia',
          summary:
            'Cada rol ve exactamente lo que necesita para operar el hogar con orden y trazabilidad:',
          bullets: [
            'ADMIN / FAMILIAR: gestiona Despensa, Mercado, cierre con tirilla, Oficios programados, equipo y presupuesto mensual.',
            'PERSONAL: ve Mis Oficios, reporta faltantes en Despensa y cierra compras en Mercado sin ver presupuestos ni nóminas.',
            'Presupuesto y ejecución: compara lo planeado en el mes frente a lo ejecutado y consulta el historial entre fechas en Oficios Ejecutados.',
          ],
          targetTab: 'today',
          ctaLabel: 'Ir a Hoy',
          icon: HelpCircle,
        },
      ];

  const activeStep = steps[stepIndex] || steps[0];
  const StepIcon = activeStep.icon;

  const handleGoToTab = () => {
    if (onNavigateTab && activeStep.targetTab) {
      onNavigateTab(activeStep.targetTab);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                  Guía rápida de HomeWork
                </h3>
                <FieldHelp
                  title="Guía rápida y video tutorial"
                  description="Muestra los pasos clave según tu rol (ADMIN, FAMILIAR o PERSONAL). Si defines una URL en HELP_VIDEO_URL dentro de HelpModal.tsx, también aparecerá el botón para abrir el video corto de recorrido."
                  example="Ej: pega tu enlace de YouTube o Drive en const HELP_VIDEO_URL = 'https://...'."
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {householdName}
                {userName ? ` · ${userName}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ayuda"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {HELP_VIDEO_URL.trim() !== '' && (
            <a
              href={HELP_VIDEO_URL.trim()}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2.5 px-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/15 to-teal-500/15 hover:from-emerald-500/25 hover:to-teal-500/25 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-between transition"
            >
              <span className="inline-flex items-center gap-2">
                <PlayCircle className="w-4 h-4 shrink-0" />
                Ver video corto del recorrido (1–2 min)
              </span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </a>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              <Sparkles className="w-3 h-3" />
              {activeStep.badge}
            </span>
            <span className="text-[11px] font-semibold text-slate-400">
              Paso {stepIndex + 1} de {steps.length}
            </span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <StepIcon className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                {activeStep.title}
              </h4>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeStep.summary}
            </p>

            <ul className="space-y-2 pt-1">
              {activeStep.bullets.map((bullet) => (
                <li
                  key={bullet}
                  className="text-xs text-slate-700 dark:text-slate-200 flex items-start gap-2 leading-relaxed"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-cyan-500/10 border border-cyan-500/25 rounded-2xl p-3 flex items-start gap-2.5">
            <Receipt className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong>Consejo al cerrar mercado:</strong> guarda el total pagado y la foto de la
              tirilla (desde galería o cámara cuando estés en HTTPS/APK) para llevar el control sin
              enredos.
            </p>
          </div>

          <div className="flex items-center justify-center gap-1.5 pt-1">
            {steps.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Ir al paso ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-6 bg-emerald-500'
                    : 'w-2 bg-slate-300 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
            disabled={stepIndex === 0}
            className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </button>

          {activeStep.targetTab && onNavigateTab && (
            <button
              type="button"
              onClick={handleGoToTab}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition"
            >
              {activeStep.ctaLabel || 'Ir'}
            </button>
          )}

          {stepIndex < steps.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIndex((prev) => Math.min(steps.length - 1, prev + 1))}
              className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 shadow-md shadow-emerald-500/20 transition"
            >
              Siguiente
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 text-xs font-extrabold shadow-md shadow-emerald-500/20 transition"
            >
              Entendido
            </button>
          )}
        </div>
      </div>
    </div>
  );
};