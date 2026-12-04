import React, { useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { FieldHelp } from './FieldHelp';
import {
  Home,
  Mail,
  Lock,
  ArrowRight,
  Sparkles,
  ShoppingBag,
  CalendarClock,
  TrendingDown,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Sun,
  Moon,
} from 'lucide-react';

export const AuthScreen: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [householdName, setHouseholdName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isSupabaseConfigured) {
      setErrorMsg(
        'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el archivo .env de la raíz y reiniciar Vite.'
      );
      return;
    }

    setLoading(true);

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              household_name: householdName.trim() || 'Mi Hogar',
            },
          },
        });
        if (error) throw error;

        if (data.user && !data.session) {
          setSuccessMsg(
            'Cuenta creada. Revisa tu bandeja de entrada para confirmar tu correo e iniciar sesión.'
          );
        }
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Error de autenticación con el servidor.';
      if (message.includes('Failed to fetch')) {
        setErrorMsg(
          'No se pudo conectar con Supabase (Failed to fetch). Revisa que tu proyecto en Supabase no esté pausado y que VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env estén correctos.'
        );
      } else {
        setErrorMsg(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden flex items-center justify-center px-4 py-10 transition-colors">
      <div className="pointer-events-none absolute -top-32 -left-24 w-96 h-96 rounded-full bg-emerald-500/15 dark:bg-emerald-500/20 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 -right-28 w-96 h-96 rounded-full bg-amber-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 left-1/3 w-80 h-80 rounded-full bg-cyan-500/15 blur-3xl" />

      {/* Botón flotante cambio Claro / Oscuro */}
      <button
        type="button"
        onClick={toggleTheme}
        className="fixed top-4 right-4 z-30 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-md backdrop-blur-md transition"
      >
        {theme === 'dark' ? (
          <>
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span>Modo Claro</span>
          </>
        ) : (
          <>
            <Moon className="w-3.5 h-3.5 text-slate-600" />
            <span>Modo Oscuro</span>
          </>
        )}
      </button>

      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            Control Inteligente del Hogar
          </div>

          <div className="flex items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-0.5 shadow-lg shadow-emerald-500/25">
              <div className="w-full h-full bg-white dark:bg-slate-950/90 rounded-[14px] flex items-center justify-center">
                <Home className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
            <div className="text-left">
              <h1
                translate="no"
                className="text-3xl font-extrabold tracking-tight text-slate-900 dark:bg-gradient-to-r dark:from-white dark:via-slate-100 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent"
              >
                HomeWork
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mercado exacto, despensa viva y oficios al día
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="bg-white/90 dark:bg-slate-900/75 backdrop-blur-md border border-slate-200/90 dark:border-slate-800/80 rounded-2xl p-2.5 text-center shadow-sm">
            <ShoppingBag className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto mb-1" />
            <span className="block text-[11px] font-bold text-slate-800 dark:text-slate-200">
              Mercado
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">Sin sobrecostos</span>
          </div>
          <div className="bg-white/90 dark:bg-slate-900/75 backdrop-blur-md border border-slate-200/90 dark:border-slate-800/80 rounded-2xl p-2.5 text-center shadow-sm">
            <TrendingDown className="w-4 h-4 text-amber-500 dark:text-amber-400 mx-auto mb-1" />
            <span className="block text-[11px] font-bold text-slate-800 dark:text-slate-200">
              Inflación
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">Precios reales</span>
          </div>
          <div className="bg-white/90 dark:bg-slate-900/75 backdrop-blur-md border border-slate-200/90 dark:border-slate-800/80 rounded-2xl p-2.5 text-center shadow-sm">
            <CalendarClock className="w-4 h-4 text-cyan-600 dark:text-cyan-400 mx-auto mb-1" />
            <span className="block text-[11px] font-bold text-slate-800 dark:text-slate-200">
              Oficios
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              Alertas a tiempo
            </span>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/85 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl shadow-slate-200/70 dark:shadow-black/60 space-y-5">
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-950/90 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setIsLogin(true);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-2.5 text-xs font-bold rounded-xl transition-all ${
                isLogin
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setIsLogin(false);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-2.5 text-xs font-bold rounded-xl transition-all ${
                !isLogin
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Crear cuenta gratis
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <div>
                <div className="flex items-center gap-1 mb-1.5">
                  <label
                    htmlFor="hw-auth-household"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Nombre de tu hogar
                  </label>
                  <FieldHelp
                    title="Nombre de tu hogar"
                    description="Identifica este espacio familiar o de administración para separar sus datos, presupuesto, despensa y oficios."
                    example="Ej: Casa Medellín, Apto 402 o Finca El Reposo."
                  />
                </div>
                <div className="relative">
                  <Home className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="hw-auth-household"
                    type="text"
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                    placeholder="Ej. Hogar Principal / Apto 402"
                    className="w-full bg-slate-50 dark:bg-slate-950/90 border border-slate-300 dark:border-slate-800 rounded-xl pl-10 pr-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center gap-1 mb-1.5">
                <label
                  htmlFor="hw-auth-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Correo electrónico
                </label>
                <FieldHelp
                  title="Correo electrónico"
                  description="Dirección de correo con la que entras a tu cuenta o recibes la confirmación de registro para sincronizar tu hogar en todos tus dispositivos."
                  example="Ej: tu.nombre@correo.com."
                />
              </div>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="hw-auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  className="w-full bg-slate-50 dark:bg-slate-950/90 border border-slate-300 dark:border-slate-800 rounded-xl pl-10 pr-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1 mb-1.5">
                <label
                  htmlFor="hw-auth-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Contraseña
                </label>
                <FieldHelp
                  title="Contraseña de acceso"
                  description="Clave personal de al menos 6 caracteres para proteger el acceso a tu cuenta y los registros del hogar."
                  example="Ej: usa una clave segura de 6 o más caracteres."
                />
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="hw-auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full bg-slate-50 dark:bg-slate-950/90 border border-slate-300 dark:border-slate-800 rounded-xl pl-10 pr-10 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2.5 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 rounded-2xl p-3 text-xs leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2.5 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 rounded-2xl p-3 text-xs leading-relaxed">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-60 text-white dark:text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 transition active:scale-[0.99]"
            >
              <span>
                {loading
                  ? 'Conectando...'
                  : isLogin
                  ? 'Entrar a mi hogar'
                  : 'Crear cuenta gratis'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        <p className="text-center text-[11px] text-slate-500">
          Plan gratuito incluido · Actualiza a{' '}
          <span translate="no" className="text-amber-600 dark:text-amber-400 font-bold">
            HomeWork Pro
          </span>{' '}
          cuando quieras
        </p>
      </div>
    </div>
  );
};
