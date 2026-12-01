import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  '';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  supabaseUrl.startsWith('https://') &&
  !supabaseUrl.includes('placeholder');

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);

export type HouseholdRole = 'owner' | 'member' | 'staff';

export interface Household {
  id: string;
  name: string;
  monthly_budget: number;
  plan_tier: 'free' | 'pro';
  plan_expires_at: string | null;
}

export interface HouseholdStaff {
  id: string;
  household_id: string;
  user_id: string | null;
  full_name: string;
  email: string | null;
  access_role: 'member' | 'staff';
  role_title: string;
  start_date: string;
  monthly_salary: number;
  payment_day: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  household_id: string;
  name: string;
  category: 'alimentos' | 'aseo' | 'mantenimiento';
  unit: string;
  reference_price: number;
  stock_status: 'green' | 'yellow' | 'red';
  restock_days: number | null;
  last_purchased_at: string | null;
}

export interface ShoppingTrip {
  id: string;
  household_id: string;
  title?: string;
  store_name?: string | null;
  receipt_url?: string | null;
  status: 'planning' | 'shopping' | 'completed';
  projected_total: number;
  actual_total: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ShoppingTripItem {
  id: string;
  trip_id: string;
  product_id: string | null;
  custom_name: string;
  quantity: number;
  projected_unit_price: number;
  actual_unit_price: number | null;
  in_cart: boolean;
}

export interface Chore {
  id: string;
  household_id: string;
  title: string;
  category: 'aseo' | 'mantenimiento' | 'servicios';
  frequency_days: number | null;
  next_due_date: string;
  estimated_cost: number;
  linked_product_id: string | null;
  assigned_staff_id: string | null;
  is_completed: boolean;
}

export function formatCOP(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}