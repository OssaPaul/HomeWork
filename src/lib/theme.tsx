import React, { createContext, useContext, useEffect, useState } from 'react';
import { Sun, Moon, Sparkles, ArrowRight, Home } from 'lucide-react';

export type ThemeMode = 'light' | 'dark';

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'homework_theme_mode';

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
});

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode | null>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'light' || saved === 'dark' ? saved : null;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const handleSelectTheme = (mode: ThemeMode) => {
    localStorage.setItem(STORAGE_KEY, mode);
    setThemeState(mode);
  };

  const toggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    handleSelectTheme(next);
  };

  // Primera visita: pregunta qué ambiente prefiere el usuario
  if (!theme) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/40 to-slate-100 text-slate-900 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 text-[11px] font-bold uppercase tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              Personaliza tu experiencia
            </div>

            <div className="flex items-center justify-center gap-2.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/25">
                <Home className="w-6 h-6 text-white" />
              </div>
              <span translate="no" className="text-3xl font-black tracking-tight text-slate-900">
                HomeWork
              </span>
            </div>

            <h1 className="text-lg font-bold text-slate-800">
              ¿Con qué ambiente visual prefieres trabajar?
            </h1>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Podrás cambiar entre modo claro y modo oscuro en cualquier momento desde la barra
              superior.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            {/* Opción Modo Claro */}
            <button
              type="button"
              onClick={() => handleSelectTheme('light')}
              className="group text-left bg-white hover:bg-emerald-50/40 border-2 border-slate-200 hover:border-emerald-500 rounded-3xl p-5 shadow-lg shadow-slate-200/70 transition-all active:scale-[0.99]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-600">
                    <Sun className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="block font-extrabold text-base text-slate-900">
                      Ambiente Claro
                    </span>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      Fondo blanco luminoso, alto contraste y lectura cómoda de día
                    </span>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition" />
              </div>
            </button>

            {/* Opción Modo Oscuro */}
            <button
              type="button"
              onClick={() => handleSelectTheme('dark')}
              className="group text-left bg-slate-900 hover:bg-slate-900/95 border-2 border-slate-800 hover:border-emerald-400 rounded-3xl p-5 shadow-xl shadow-slate-900/25 transition-all active:scale-[0.99]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-emerald-400">
                    <Moon className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="block font-extrabold text-base text-white">
                      Ambiente Oscuro
                    </span>
                    <span className="block text-xs text-slate-400 mt-0.5">
                      Elegante, descansado para la vista y con acentos neón
                    </span>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-500 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition" />
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme: handleSelectTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};