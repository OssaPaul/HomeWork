import React, { useEffect, useState, useCallback } from 'react';
import { supabase, formatCOP } from '../lib/supabase';
import type { Household, Chore, Product, HouseholdStaff, HouseholdRole } from '../lib/supabase';
import {
  Plus,
  Trash2,
  Save,
  Crown,
  X,
  Users,
  UserPlus,
  Briefcase,
  Calendar,
  ShieldCheck,
} from 'lucide-react';

interface ChoresBudgetTabProps {
  household: Household;
  userRole: HouseholdRole;
  onHouseholdUpdate: (updated: Household) => void;
  onUpgrade: () => void;
}

const FREE_CHORE_LIMIT = 10;
const PRO_STAFF_LIMIT = 5;

const ROLE_TITLE_PRESETS = [
  'Servicio doméstico',
  'Chef / Cocina',
  'Conductor / Chofer',
  'Familiar / Pareja',
  'Jardinería / Mantenimiento',
];

export const ChoresBudgetTab: React.FC<ChoresBudgetTabProps> = ({
  household,
  userRole,
  onHouseholdUpdate,
  onUpgrade,
}) => {
  const [chores, setChores] = useState<Chore[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [staffList, setStaffList] = useState<HouseholdStaff[]>([]);

  const [budgetInput, setBudgetInput] = useState(String(household.monthly_budget || 0));
  const [savingBudget, setSavingBudget] = useState(false);
  const [savedBudget, setSavedBudget] = useState(false);

  // Formulario de oficio
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'aseo' | 'mantenimiento' | 'servicios'>('aseo');
  const [frequencyDays, setFrequencyDays] = useState('7');
  const [nextDueDate, setNextDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [estimatedCost, setEstimatedCost] = useState('0');
  const [linkedProductId, setLinkedProductId] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState('');

  // Formulario de equipo / personal
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffRoleTitle, setStaffRoleTitle] = useState('Servicio doméstico');
  const [staffAccessRole, setStaffAccessRole] = useState<'staff' | 'member'>('staff');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffStartDate, setStaffStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [staffSalary, setStaffSalary] = useState('0');
  const [staffPaymentDay, setStaffPaymentDay] = useState('30');
  const [savingStaff, setSavingStaff] = useState(false);

  const isPro = household.plan_tier === 'pro';
  const isOwner = userRole === 'owner';

  const loadData = useCallback(async () => {
    const [{ data: choresData }, { data: productsData }, { data: staffData }] = await Promise.all([
      supabase
        .from('chores')
        .select('*')
        .eq('household_id', household.id)
        .eq('is_completed', false)
        .order('next_due_date', { ascending: true }),
      supabase.from('products').select('*').eq('household_id', household.id).order('name'),
      supabase
        .from('household_staff')
        .select('*')
        .eq('household_id', household.id)
        .eq('is_active', true)
        .order('created_at', { ascending: true }),
    ]);
    setChores((choresData as Chore[]) || []);
    setProducts((productsData as Product[]) || []);
    setStaffList((staffData as HouseholdStaff[]) || []);
  }, [household.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBudget(true);
    const amount = Math.max(0, Number(budgetInput || 0));
    const { data } = await supabase
      .from('households')
      .update({ monthly_budget: amount })
      .eq('id', household.id)
      .select()
      .single();

    setSavingBudget(false);
    if (data) {
      onHouseholdUpdate(data as Household);
      setSavedBudget(true);
      setTimeout(() => setSavedBudget(false), 2000);
    }
  };

  const handleCreateChore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    await supabase.from('chores').insert({
      household_id: household.id,
      title: title.trim(),
      category,
      frequency_days: Number(frequencyDays) > 0 ? Number(frequencyDays) : null,
      next_due_date: nextDueDate,
      estimated_cost: Math.max(0, Number(estimatedCost || 0)),
      linked_product_id: linkedProductId || null,
      assigned_staff_id: assignedStaffId || null,
    });

    setTitle('');
    setEstimatedCost('0');
    setLinkedProductId('');
    setAssignedStaffId('');
    setShowForm(false);
    await loadData();
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim()) return;
    setSavingStaff(true);

    await supabase.from('household_staff').insert({
      household_id: household.id,
      full_name: staffName.trim(),
      email: staffEmail.trim() || null,
      access_role: staffAccessRole,
      role_title: staffRoleTitle.trim() || 'Servicio doméstico',
      start_date: staffStartDate,
      monthly_salary: Math.max(0, Number(staffSalary || 0)),
      payment_day: Math.min(31, Math.max(1, Number(staffPaymentDay || 30))),
      is_active: true,
    });

    setSavingStaff(false);
    setStaffName('');
    setStaffEmail('');
    setStaffSalary('0');
    setShowStaffForm(false);
    await loadData();
  };

  const handleDeleteStaff = async (id: string) => {
    await supabase.from('household_staff').update({ is_active: false }).eq('id', id);
    await loadData();
  };

  const handleDeleteChore = async (id: string) => {
    await supabase.from('chores').delete().eq('id', id);
    await loadData();
  };

  const atFreeLimit = !isPro && chores.length >= FREE_CHORE_LIMIT;
  const canAddStaff = isPro ? staffList.length < PRO_STAFF_LIMIT : staffList.length < 1;

  const staffMap: Record<string, HouseholdStaff> = {};
  staffList.forEach((s) => {
    staffMap[s.id] = s;
  });

  const totalPayroll = staffList.reduce((acc, s) => acc + Number(s.monthly_salary || 0), 0);

  return (
    <div className="space-y-5">
      {/* 1. Presupuesto mensual */}
      <form
        onSubmit={handleSaveBudget}
        className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-2.5 shadow-sm"
      >
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          Tope de presupuesto mensual del hogar
        </label>
        <div className="flex gap-2">
          <input
            type="number"
            inputMode="numeric"
            value={budgetInput}
            onChange={(e) => setBudgetInput(e.target.value)}
            className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={savingBudget}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 active:scale-95 transition"
          >
            <Save className="w-4 h-4" />
            {savedBudget ? 'Listo' : 'Guardar'}
          </button>
        </div>
      </form>

      {/* 2. Equipo y Personal del Hogar */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Equipo y Personal del Hogar
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Asigna oficios a familiares o personal (Chef, Chofer, Servicio)
            </p>
          </div>
          {totalPayroll > 0 && (
            <span className="text-[10px] font-bold bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 px-2.5 py-1 rounded-full">
              Nómina: {formatCOP(totalPayroll)}
            </span>
          )}
        </div>

        {staffList.length > 0 && (
          <div className="space-y-2">
            {staffList.map((member) => (
              <div
                key={member.id}
                className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200/80 dark:border-slate-800 rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {member.full_name}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                      {member.role_title}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {member.access_role === 'member' ? 'Familiar' : 'Personal'}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Ingreso: {member.start_date}
                    {member.monthly_salary > 0
                      ? ` · Salario: ${formatCOP(member.monthly_salary)} (día ${member.payment_day})`
                      : ''}
                    {member.email
                      ? member.user_id
                        ? ` · Acceso activo (${member.email})`
                        : ` · Invitado (${member.email})`
                      : ''}
                  </p>
                </div>

                {isOwner && (
                  <button
                    type="button"
                    onClick={() => handleDeleteStaff(member.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-500 shrink-0 transition"
                    title="Retirar del hogar"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {!showStaffForm ? (
          <button
            type="button"
            onClick={() => (canAddStaff ? setShowStaffForm(true) : onUpgrade())}
            className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-950 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition"
          >
            {canAddStaff ? (
              <>
                <UserPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Agregar miembro o personal
              </>
            ) : (
              <>
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                Amplía tu equipo hasta 5 personas con Pro
              </>
            )}
          </button>
        ) : (
          <form
            onSubmit={handleCreateStaff}
            className="bg-slate-50 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                Nuevo integrante / empleado
              </span>
              <button
                type="button"
                onClick={() => setShowStaffForm(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">Nombre completo</label>
                <input
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Ej. María Gómez"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-1 flex items-center gap-1">
                  <Briefcase className="w-3 h-3" /> Cargo / Oficio
                </label>
                <select
                  value={staffRoleTitle}
                  onChange={(e) => setStaffRoleTitle(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  {ROLE_TITLE_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500 mb-1 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Nivel de acceso
                </label>
                <select
                  value={staffAccessRole}
                  onChange={(e) => setStaffAccessRole(e.target.value as 'staff' | 'member')}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="staff">Personal (Sin ver finanzas)</option>
                  <option value="member">Familiar (Acceso completo)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-1 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Fecha de ingreso
                </label>
                <input
                  type="date"
                  value={staffStartDate}
                  onChange={(e) => setStaffStartDate(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-[10px] text-slate-500 mb-1">
                  Salario mensual COP (0 si no aplica)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={staffSalary}
                  onChange={(e) => setStaffSalary(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-1">Día pago</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={staffPaymentDay}
                  onChange={(e) => setStaffPaymentDay(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-slate-500 mb-1">
                Correo para acceso desde su celular (opcional)
              </label>
              <input
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="Opcional: si se registra con este correo entra al hogar"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={savingStaff}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 font-extrabold text-xs"
            >
              {savingStaff ? 'Guardando...' : 'Guardar en equipo'}
            </button>
          </form>
        )}
      </div>

      {/* 3. Oficios Programados */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-bold text-lg text-slate-900 dark:text-white">Oficios Programados</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Aseo, cocina, transporte, mantenimiento o pagos
          </p>
        </div>
        {!isPro && (
          <span className="text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1 rounded-full text-slate-600 dark:text-slate-300 font-medium">
            {chores.length}/{FREE_CHORE_LIMIT} oficios
          </span>
        )}
      </div>

      {!showForm ? (
        <button
          type="button"
          onClick={() => (atFreeLimit ? onUpgrade() : setShowForm(true))}
          className="w-full py-3 rounded-2xl bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/90 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 shadow-sm transition"
        >
          {atFreeLimit ? (
            <>
              <Crown className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              Límite alcanzado (10) — Activar Pro
            </>
          ) : (
            <>
              <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Programar nuevo oficio o compromiso
            </>
          )}
        </button>
      ) : (
        <form
          onSubmit={handleCreateChore}
          className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 space-y-3 shadow-lg"
        >
          <div className="flex justify-between items-center">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              Nuevo oficio / compromiso
            </span>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Preparar menú semanal, Tanquear carro, Lavar baños"
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Próxima fecha
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Repetir cada (días)
              </label>
              <input
                type="number"
                min={0}
                value={frequencyDays}
                onChange={(e) => setFrequencyDays(e.target.value)}
                placeholder="0 = única vez"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Categoría
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as 'aseo' | 'mantenimiento' | 'servicios')
                }
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="aseo">Aseo / Cocina</option>
                <option value="mantenimiento">Mantenimiento / Transporte</option>
                <option value="servicios">Servicios / Compromiso</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Costo estimado (COP)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {staffList.length > 0 && (
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Responsable asignado (opcional)
              </label>
              <select
                value={assignedStaffId}
                onChange={(e) => setAssignedStaffId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="">Sin responsable específico</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} — {s.role_title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              Insumo vinculado (opcional, pregunta si se agota al terminar)
            </label>
            <select
              value={linkedProductId}
              onChange={(e) => setLinkedProductId(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="">Sin insumo asociado</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white dark:text-slate-950 font-extrabold text-xs shadow-md shadow-emerald-500/20"
          >
            Guardar oficio
          </button>
        </form>
      )}

      <div className="space-y-2">
        {chores.map((chore) => {
          const assigned = chore.assigned_staff_id ? staffMap[chore.assigned_staff_id] : null;
          return (
            <div
              key={chore.id}
              className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2 shadow-sm"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {chore.title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Fecha:{' '}
                  <span className="text-slate-800 dark:text-slate-200">{chore.next_due_date}</span>
                  {assigned ? ` · Resp: ${assigned.full_name}` : ''}
                  {chore.frequency_days ? ` · Cada ${chore.frequency_days}d` : ' · Única vez'}
                  {chore.estimated_cost > 0 ? ` · ${formatCOP(chore.estimated_cost)}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteChore(chore.id)}
                className="p-1.5 text-slate-400 hover:text-rose-500 shrink-0 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};