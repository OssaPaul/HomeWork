import React, { useState, useEffect, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, HouseholdRole } from '../lib/supabase';
import { ExecutedChoresHistory } from './ExecutedChoresHistory';
import {
  Wallet,
  Users,
  CalendarPlus,
  Trash2,
  UserPlus,
  Plus,
  X,
  Save,
} from 'lucide-react';

interface StaffMemberRow {
  id: string;
  household_id: string;
  full_name: string;
  role_title?: string | null;
  member_type?: string | null;
  salary_cop?: number | null;
  pay_day?: number | null;
  email?: string | null;
  start_date?: string | null;
}

interface ChoreProgrammedRow {
  id: string;
  household_id: string;
  title: string;
  category?: string | null;
  frequency_days?: number | null;
  next_due_date?: string | null;
  estimated_cost?: number | null;
}

interface ChoresBudgetTabProps {
  household: Household;
  userRole: HouseholdRole;
  onHouseholdUpdate: (updated: Household) => void;
  onUpgrade?: () => void;
}

function getLocalBogotaDate(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '12';
  const day = parts.find((p) => p.type === 'day')?.value || '02';
  return `${year}-${month}-${day}`;
}

export const ChoresBudgetTab: React.FC<ChoresBudgetTabProps> = ({
  household,
  userRole,
  onHouseholdUpdate,
}) => {
  const todayISO = getLocalBogotaDate();

  const [budgetInput, setBudgetInput] = useState<string>(
    String(Number(household.monthly_budget || 0))
  );
  const [savingBudget, setSavingBudget] = useState(false);

  const [staffList, setStaffList] = useState<StaffMemberRow[]>([]);
  const [choresList, setChoresList] = useState<ChoreProgrammedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal / formulario rápido para agregar miembro o personal
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffRoleTitle, setStaffRoleTitle] = useState('Servicio doméstico');
  const [staffMemberType, setStaffMemberType] = useState<'personal' | 'familiar'>('personal');
  const [staffSalary, setStaffSalary] = useState('0');
  const [staffPayDay, setStaffPayDay] = useState('30');
  const [staffEmail, setStaffEmail] = useState('');
  const [savingStaff, setSavingStaff] = useState(false);

  // Formulario rápido para programar nuevo oficio
  const [showAddChore, setShowAddChore] = useState(false);
  const [choreTitle, setChoreTitle] = useState('');
  const [choreCategory, setChoreCategory] = useState('aseo');
  const [choreFreq, setChoreFreq] = useState('7');
  const [choreDueDate, setChoreDueDate] = useState(todayISO);
  const [choreCost, setChoreCost] = useState('0');
  const [savingChore, setSavingChore] = useState(false);

  useEffect(() => {
    setBudgetInput(String(Number(household.monthly_budget || 0)));
  }, [household.monthly_budget]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [{ data: staffData, error: staffErr }, { data: choresData, error: choresErr }] =
        await Promise.all([
          supabase
            .from('household_staff')
            .select('*')
            .eq('household_id', household.id)
            .order('created_at', { ascending: true }),
          supabase
            .from('chores')
            .select('*')
            .eq('household_id', household.id)
            .order('next_due_date', { ascending: true }),
        ]);

      if (staffErr) throw staffErr;
      if (choresErr) throw choresErr;

      setStaffList((staffData as StaffMemberRow[]) || []);
      setChoresList((choresData as ChoreProgrammedRow[]) || []);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudieron cargar los datos del hogar.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [household.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingBudget) return;
    const numericBudget = Number(String(budgetInput).replace(/[^0-9.]/g, '')) || 0;
    setSavingBudget(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase
        .from('households')
        .update({ monthly_budget: numericBudget })
        .eq('id', household.id)
        .select()
        .single();

      if (error) throw error;
      onHouseholdUpdate(
        (data as Household) || { ...household, monthly_budget: numericBudget }
      );
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudo guardar el tope de presupuesto.';
      setErrorMsg(msg);
    } finally {
      setSavingBudget(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingStaff || !staffName.trim()) return;
    setSavingStaff(true);
    setErrorMsg(null);

    try {
      const cleanEmail = staffEmail.trim().toLowerCase() || null;
      const salaryNum = Number(String(staffSalary).replace(/[^0-9.]/g, '')) || 0;
      const payDayNum = Math.min(31, Math.max(1, Number(staffPayDay) || 30));

      const { data, error } = await supabase
        .from('household_staff')
        .insert({
          household_id: household.id,
          full_name: staffName.trim(),
          role_title: staffRoleTitle.trim() || 'Servicio doméstico',
          member_type: staffMemberType,
          salary_cop: salaryNum,
          pay_day: payDayNum,
          email: cleanEmail,
          start_date: todayISO,
        })
        .select()
        .single();

      if (error) throw error;

      if (data) {
        setStaffList((prev) => [...prev, data as StaffMemberRow]);
      } else {
        await loadData();
      }

      setStaffName('');
      setStaffEmail('');
      setStaffSalary('0');
      setShowAddStaff(false);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudo agregar el miembro o personal.';
      setErrorMsg(msg);
    } finally {
      setSavingStaff(false);
    }
  };

  const handleDeleteStaff = async (id: string) => {
    try {
      const { error } = await supabase
        .from('household_staff')
        .delete()
        .eq('id', id)
        .eq('household_id', household.id);
      if (error) throw error;
      setStaffList((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setErrorMsg('No se pudo eliminar el registro de personal.');
    }
  };

  const handleAddChore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingChore || !choreTitle.trim()) return;
    setSavingChore(true);
    setErrorMsg(null);

    try {
      const freqNum = Math.max(1, Number(choreFreq) || 7);
      const costNum = Number(String(choreCost).replace(/[^0-9.]/g, '')) || 0;

      const { data, error } = await supabase
        .from('chores')
        .insert({
          household_id: household.id,
          title: choreTitle.trim(),
          category: choreCategory.trim() || 'aseo',
          frequency_days: freqNum,
          next_due_date: choreDueDate || todayISO,
          estimated_cost: costNum,
        })
        .select()
        .single();

      if (error) throw error;

      if (data) {
        setChoresList((prev) => [...prev, data as ChoreProgrammedRow]);
      } else {
        await loadData();
      }

      setChoreTitle('');
      setChoreCost('0');
      setChoreDueDate(todayISO);
      setShowAddChore(false);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'No se pudo programar el oficio.';
      setErrorMsg(msg);
    } finally {
      setSavingChore(false);
    }
  };

  const handleDeleteChore = async (id: string) => {
    try {
      const { error } = await supabase
        .from('chores')
        .delete()
        .eq('id', id)
        .eq('household_id', household.id);
      if (error) throw error;
      setChoresList((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setErrorMsg('No se pudo eliminar el oficio programado.');
    }
  };

  const totalPayroll = staffList.reduce(
    (sum, person) => sum + Number(person.salary_cop || 0),
    0
  );

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-2xl p-3 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-500 font-bold"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tope de presupuesto mensual del hogar */}
      <form
        onSubmit={handleSaveBudget}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-2.5 shadow-sm"
      >
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <label className="text-xs font-extrabold text-slate-900 dark:text-white">
            Tope de presupuesto mensual del hogar
          </label>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="number"
            value={budgetInput}
            onChange={(e) => setBudgetInput(e.target.value)}
            placeholder="1900000"
            className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={savingBudget}
            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {savingBudget ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>

      {/* Equipo y Personal del Hogar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                Equipo y Personal del Hogar
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Asigna oficios a familiares o personal (Chef, Chofer, Servicio)
              </p>
            </div>
          </div>

          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shrink-0">
            Nómina: {formatCOP(totalPayroll)}
          </span>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-2">Cargando equipo...</p>
        ) : (
          <div className="space-y-2">
            {staffList.map((person) => {
              const isPersonal = (person.member_type || 'personal') === 'personal';
              return (
                <div
                  key={person.id}
                  className="bg-slate-50 dark:bg-slate-950/75 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 flex items-start justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {person.full_name}
                      </span>
                      {person.role_title && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                          {person.role_title}
                        </span>
                      )}
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {isPersonal ? 'Personal' : 'Familiar'}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words">
                      Ingreso: {person.start_date || todayISO}
                      {Number(person.salary_cop || 0) > 0 ? (
                        <>
                          {' '}
                          · Salario: <strong>{formatCOP(Number(person.salary_cop))}</strong> (día{' '}
                          {person.pay_day || 30})
                        </>
                      ) : null}
                      {person.email ? <> · Invitado ({person.email})</> : null}
                    </p>
                  </div>

                  {userRole === 'owner' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteStaff(person.id)}
                      aria-label={`Eliminar a ${person.full_name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {showAddStaff ? (
          <form
            onSubmit={handleAddStaff}
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Nuevo miembro o personal
              </span>
              <button
                type="button"
                onClick={() => setShowAddStaff(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Nombre completo (ej. Claudia)"
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={staffRoleTitle}
                onChange={(e) => setStaffRoleTitle(e.target.value)}
                placeholder="Cargo (Servicio, Jardinería...)"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <select
                value={staffMemberType}
                onChange={(e) =>
                  setStaffMemberType(e.target.value as 'personal' | 'familiar')
                }
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="personal">Personal</option>
                <option value="familiar">Familiar</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={staffSalary}
                onChange={(e) => setStaffSalary(e.target.value)}
                placeholder="Salario COP (0 si no aplica)"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={1}
                max={31}
                value={staffPayDay}
                onChange={(e) => setStaffPayDay(e.target.value)}
                placeholder="Día de pago (1-31)"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <input
              type="email"
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="Correo para vincular acceso (opcional)"
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
            />

            <button
              type="submit"
              disabled={savingStaff}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-extrabold transition"
            >
              {savingStaff ? 'Guardando...' : 'Guardar en el equipo'}
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowAddStaff(true)}
            className="w-full py-2.5 px-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-950/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition"
          >
            <UserPlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Agregar miembro o personal
          </button>
        )}
      </div>

      {/* Oficios Programados */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 shadow-sm">
        <div className="flex items-start gap-2">
          <CalendarPlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
              Oficios Programados
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Aseo, cocina, transporte, mantenimiento o pagos
            </p>
          </div>
        </div>

        {choresList.length > 0 && (
          <div className="space-y-2">
            {choresList.map((chore) => (
              <div
                key={chore.id}
                className="bg-slate-50 dark:bg-slate-950/75 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {chore.title}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {chore.category || 'aseo'} · Cada {chore.frequency_days || 7} días · Próximo:{' '}
                    {chore.next_due_date || todayISO}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {Number(chore.estimated_cost || 0) > 0 && (
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCOP(Number(chore.estimated_cost))}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteChore(chore.id)}
                    aria-label={`Eliminar oficio ${chore.title}`}
                    className="p-1 text-slate-400 hover:text-rose-500 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {showAddChore ? (
          <form
            onSubmit={handleAddChore}
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Programar nuevo oficio
              </span>
              <button
                type="button"
                onClick={() => setShowAddChore(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              required
              value={choreTitle}
              onChange={(e) => setChoreTitle(e.target.value)}
              placeholder="Ej. Lavar ventanas o arreglo jardín"
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={choreCategory}
                onChange={(e) => setChoreCategory(e.target.value)}
                placeholder="Categoría (aseo, mantenimiento...)"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={1}
                value={choreFreq}
                onChange={(e) => setChoreFreq(e.target.value)}
                placeholder="Frecuencia en días"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={choreDueDate}
                onChange={(e) => setChoreDueDate(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                value={choreCost}
                onChange={(e) => setChoreCost(e.target.value)}
                placeholder="Costo estimado COP"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={savingChore}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-extrabold transition"
            >
              {savingChore ? 'Guardando oficio...' : 'Guardar oficio programado'}
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowAddChore(true)}
            className="w-full py-2.5 px-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-950/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Programar nuevo oficio o compromiso
          </button>
        )}
      </div>

      {/* Consulta entre fechas de oficios ejecutados */}
      <ExecutedChoresHistory householdId={household.id} showCosts={true} />
    </div>
  );
};