export type Sex = 'homem' | 'mulher';
export type Goal = 'perder' | 'manter' | 'ganhar';
export type MealType = 'cafe' | 'almoco' | 'janta';

export interface Profile {
  name: string;
  sex: Sex | null;
  age: number | null;
  heightCm: number | null;
  goal: Goal;
  onboarded: boolean;
}

export interface Measurement {
  id: string;
  date: string; // YYYY-MM-DD
  neck: number | null;
  waist: number | null;
  abdomen: number | null;
  hip: number | null;
  armRelaxed: number | null;
  armFlexed: number | null;
  thigh: number | null;
  calf: number | null;
  chest: number | null;
}

export interface WeightLog {
  id: string;
  date: string;
  kg: number;
}

export interface WorkoutSet {
  id: string;
  loadKg: number;
  reps: number;
}

export interface WorkoutExercise {
  id: string;
  name: string;
  sets: WorkoutSet[];
  // Cardio é registrado só em minutos, sem série e sem carga (como no oficial).
  durationMinutes?: number | null;
}

export interface Workout {
  id: string;
  date: string;
  category: string;
  title?: string;
  notes?: string;
  exercises: WorkoutExercise[];
}

export interface Food {
  id: string;
  name: string;
  kcal: number; // por 100 g
  protein: number;
  fat: number;
  carbs: number;
  custom?: boolean;
}

export interface MealEntry {
  id: string;
  date: string;
  meal: MealType;
  foodName: string;
  grams: number;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
}

// Refeição concluída e bloqueada num dia: não dá para adicionar alimento
// nela nesse dia, só ver o que foi comido; desbloqueia no dia seguinte.
export interface MealLock {
  id: string;
  date: string;
  meal: MealType;
}

export interface AppData {
  profile: Profile;
  measurements: Measurement[];
  weights: WeightLog[];
  workouts: Workout[];
  meals: MealEntry[];
  mealLocks: MealLock[];
  customFoods: Food[];
}

export const emptyData = (name = ''): AppData => ({
  profile: { name, sex: null, age: null, heightCm: null, goal: 'manter', onboarded: false },
  measurements: [],
  weights: [],
  workouts: [],
  meals: [],
  mealLocks: [],
  customFoods: [],
});

export const uid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });

export const todayISO = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const addDays = (iso: string, days: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
};

export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

export const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const weekdayOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
};

export const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const num = (v: string) => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
export const fmt = (n: number, dec = 0) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
