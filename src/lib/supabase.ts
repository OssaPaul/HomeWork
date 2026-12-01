import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string)?.trim() || '';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  supabaseUrl.startsWith('http');

if (!isSupabaseConfigured) {
  console.warn(
    'Faltan variables válidas de Supabase (VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY) en .env'
  );
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);

export type StockStatus = 'green' | 'yellow' | 'red';

export interface Household {
  id: string;
  name: string;
  monthly_budget: number;
  plan_tier: 'free' | 'pro';
  plan_expires_at: string | null;
}

export interface Product {
  id: string;
  household_id: string;
  name: string;
  category: 'alimentos' | 'aseo' | 'mantenimiento';
  unit: string;
  reference_price: number;
  stock_status: StockStatus;
  restock_days: number;
}

export interface ShoppingTrip {
  id: string;
  household_id: string;
  title: string;
  status: 'planned' | 'shopping' | 'completed';
  projected_total: number;
  actual_total: number;
  planned_date: string;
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
  is_done: boolean;
}

export const StockStatus = {} as StockStatus;
export const Household = {} as Household;
export const Product = {} as Product;
export const ShoppingTrip = {} as ShoppingTrip;
export const ShoppingTripItem = {} as ShoppingTripItem;
export const Chore = {} as Chore;

export const formatCOP = (value: number) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value || 0);