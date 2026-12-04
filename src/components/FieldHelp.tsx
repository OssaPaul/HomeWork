import React, { useState, useRef, useEffect } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface FieldHelpProps {
  title: string;
  description: string;
  example?: string;
}

export function FieldHelp({ title, description, example }: FieldHelpProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={`Ayuda sobre ${title}`}
        className="p-0.5 rounded-full text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition focus:outline-none"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="tooltip"
          className="fixed sm:absolute left-4 right-4 sm:left-0 sm:right-auto sm:w-72 bottom-20 sm:bottom-auto sm:top-6 z-50 bg-white dark:bg-slate-900 border border-emerald-500/40 rounded-2xl p-3.5 shadow-2xl text-left space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
              {title}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar ayuda"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
            {description}
          </p>
          {example && (
            <p className="text-[10px] bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 rounded-xl px-2.5 py-1.5 font-medium">
              {example}
            </p>
          )}
        </div>
      )}
    </div>
  );
}