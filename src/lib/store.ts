import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import {
  emptyData, type AppData, type Food, type MealEntry, type MealLock,
  type Measurement, type Profile, type WeightLog, type Workout,
} from './types';

// Camada de dados do VanFit.
// - Com Supabase configurado (.env): auth por email/senha e tabelas com RLS,
//   cada conta só enxerga os próprios dados.
// - Sem Supabase configurado: modo local no aparelho (AsyncStorage), para
//   testar no Expo Go antes de criar o projeto no Supabase. Mesma interface.

export interface SessionUser { id: string; email: string; name: string }

const localKey = (email: string) => `vanfit:local:${email.toLowerCase()}`;
const localUsersKey = 'vanfit:local:users';

interface LocalUser { email: string; password: string; name: string }

async function localUsers(): Promise<LocalUser[]> {
  const raw = await AsyncStorage.getItem(localUsersKey);
  return raw ? (JSON.parse(raw) as LocalUser[]) : [];
}

export async function signUp(name: string, email: string, password: string): Promise<SessionUser> {
  if (supabase) {
    const { data, error } = await supabase.auth.signUp({
      email, password, options: { data: { name } },
    });
    if (error) throw new Error(error.message);
    if (!data.session || !data.user) {
      throw new Error('Conta criada! Confirme o email que o Supabase enviou e depois entre.');
    }
    await supabase.from('profiles').upsert({ id: data.user.id, name });
    return { id: data.user.id, email, name };
  }
  const users = await localUsers();
  if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    throw new Error('Já existe uma conta com esse email.');
  }
  users.push({ email, password, name });
  await AsyncStorage.setItem(localUsersKey, JSON.stringify(users));
  const data = emptyData(name);
  await AsyncStorage.setItem(localKey(email), JSON.stringify(data));
  await AsyncStorage.setItem('vanfit:local:session', email);
  return { id: email, email, name };
}

export async function signIn(email: string, password: string): Promise<SessionUser> {
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new Error('Email ou senha incorretos.');
    const name =
      (data.user.user_metadata?.name as string | undefined) || email.split('@')[0];
    return { id: data.user.id, email, name };
  }
  const users = await localUsers();
  const found = users.find(
    (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password,
  );
  if (!found) throw new Error('Email ou senha incorretos.');
  await AsyncStorage.setItem('vanfit:local:session', found.email);
  return { id: found.email, email: found.email, name: found.name };
}

export async function signOut(): Promise<void> {
  if (supabase) await supabase.auth.signOut();
  await AsyncStorage.removeItem('vanfit:local:session');
}

export async function currentUser(): Promise<SessionUser | null> {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const u = data.session?.user;
    if (!u || !u.email) return null;
    return {
      id: u.id, email: u.email,
      name: (u.user_metadata?.name as string | undefined) || u.email.split('@')[0],
    };
  }
  const email = await AsyncStorage.getItem('vanfit:local:session');
  if (!email) return null;
  const users = await localUsers();
  const found = users.find((u) => u.email === email);
  return found ? { id: found.email, email: found.email, name: found.name } : null;
}

// ---------- leitura ----------
export async function loadData(user: SessionUser): Promise<AppData> {
  if (!supabase) {
    const raw = await AsyncStorage.getItem(localKey(user.email));
    if (!raw) return emptyData(user.name);
    const parsed = JSON.parse(raw) as AppData;
    // dados salvos por versões anteriores não têm mealLocks
    return {
      ...emptyData(user.name), ...parsed,
      profile: { ...emptyData(user.name).profile, ...parsed.profile, goal: parsed.profile?.goal ?? 'manter' },
      mealLocks: parsed.mealLocks ?? [],
    };
  }
  const [profile, measurements, weights, workouts, exercises, sets, meals, foods, mealLocks] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('measurement_logs').select('*').eq('user_id', user.id).order('date'),
      supabase.from('weight_logs').select('*').eq('user_id', user.id).order('date'),
      supabase.from('workouts').select('*').eq('user_id', user.id).order('date'),
      supabase.from('workout_exercises').select('*').eq('user_id', user.id),
      supabase.from('workout_sets').select('*').eq('user_id', user.id),
      supabase.from('meal_entries').select('*').eq('user_id', user.id).order('date'),
      supabase.from('custom_foods').select('*').eq('user_id', user.id),
      // se o schema.sql atualizado ainda não foi rodado, vem vazio sem quebrar
      supabase.from('meal_locks').select('*').eq('user_id', user.id).order('date'),
    ]);
  const data = emptyData(user.name);
  if (profile.data) {
    data.profile = {
      name: profile.data.name || user.name,
      sex: profile.data.sex,
      age: profile.data.age,
      heightCm: profile.data.height_cm ? Number(profile.data.height_cm) : null,
      goal: profile.data.goal ?? 'manter',
      onboarded: Boolean(profile.data.onboarded),
    };
  }
  data.measurements = (measurements.data ?? []).map((m) => ({
    id: m.id, date: m.date,
    neck: m.neck_cm, waist: m.waist_cm, abdomen: m.abdomen_cm, hip: m.hip_cm,
    armRelaxed: m.arm_relaxed_cm, armFlexed: m.arm_flexed_cm,
    thigh: m.thigh_cm, calf: m.calf_cm, chest: m.chest_cm,
  }));
  data.weights = (weights.data ?? []).map((w) => ({ id: w.id, date: w.date, kg: Number(w.kg) }));
  data.workouts = (workouts.data ?? []).map((w) => ({
    id: w.id, date: w.date, category: w.category,
    title: w.title ?? undefined, notes: w.notes ?? undefined,
    exercises: (exercises.data ?? [])
      .filter((e) => e.workout_id === w.id)
      .map((e) => ({
        id: e.id, name: e.name,
        durationMinutes: e.duration_minutes != null ? Number(e.duration_minutes) : null,
        sets: (sets.data ?? [])
          .filter((s) => s.exercise_id === e.id)
          .map((s) => ({ id: s.id, loadKg: Number(s.load_kg), reps: s.reps })),
      })),
  }));
  data.mealLocks = (mealLocks.data ?? []).map((l) => ({
    id: l.id, date: l.date, meal: l.meal,
  }));
  data.meals = (meals.data ?? []).map((m) => ({
    id: m.id, date: m.date, meal: m.meal, foodName: m.food_name,
    grams: Number(m.grams), kcal: Number(m.kcal), protein: Number(m.protein_g),
    fat: Number(m.fat_g), carbs: Number(m.carbs_g),
  }));
  data.customFoods = (foods.data ?? []).map((f) => ({
    id: f.id, name: f.name, kcal: Number(f.kcal), protein: Number(f.protein_g),
    fat: Number(f.fat_g), carbs: Number(f.carbs_g), custom: true,
  }));
  return data;
}

async function saveLocal(user: SessionUser, data: AppData) {
  await AsyncStorage.setItem(localKey(user.email), JSON.stringify(data));
}

// ---------- escrita (cada função recebe o estado já atualizado) ----------
export async function persistProfile(user: SessionUser, data: AppData) {
  if (!supabase) return saveLocal(user, data);
  const p: Profile = data.profile;
  const { error } = await supabase.from('profiles').upsert({
    id: user.id, name: p.name, sex: p.sex, age: p.age,
    height_cm: p.heightCm, goal: p.goal ?? 'manter', onboarded: p.onboarded,
  });
  if (error) throw new Error(error.message);
}

export async function persistMeasurement(user: SessionUser, data: AppData, m: Measurement) {
  if (!supabase) return saveLocal(user, data);
  const { error } = await supabase.from('measurement_logs').upsert({
    id: m.id, user_id: user.id, date: m.date, neck_cm: m.neck, waist_cm: m.waist,
    abdomen_cm: m.abdomen, hip_cm: m.hip, arm_relaxed_cm: m.armRelaxed,
    arm_flexed_cm: m.armFlexed, thigh_cm: m.thigh, calf_cm: m.calf, chest_cm: m.chest,
  });
  if (error) throw new Error(error.message);
}

export async function persistWeight(user: SessionUser, data: AppData, w: WeightLog) {
  if (!supabase) return saveLocal(user, data);
  const { error } = await supabase.from('weight_logs').upsert({
    id: w.id, user_id: user.id, date: w.date, kg: w.kg,
  });
  if (error) throw new Error(error.message);
}

export async function persistWorkout(user: SessionUser, data: AppData, w: Workout) {
  if (!supabase) return saveLocal(user, data);
  let r = await supabase.from('workouts').upsert({
    id: w.id, user_id: user.id, date: w.date, category: w.category,
    title: w.title ?? null, notes: w.notes ?? null,
  });
  if (r.error) throw new Error(r.error.message);
  for (const ex of w.exercises) {
    r = await supabase.from('workout_exercises').upsert({
      id: ex.id, workout_id: w.id, user_id: user.id, name: ex.name,
      duration_minutes: ex.durationMinutes ?? null,
    });
    if (r.error) throw new Error(r.error.message);
    for (const s of ex.sets) {
      r = await supabase.from('workout_sets').upsert({
        id: s.id, exercise_id: ex.id, user_id: user.id, load_kg: s.loadKg, reps: s.reps,
      });
      if (r.error) throw new Error(r.error.message);
    }
  }
  // edição que removeu exercício/série: apaga o que não está mais no treino
  const keepExercises = w.exercises.map((e) => e.id);
  const keepSets = w.exercises.flatMap((e) => e.sets.map((x) => x.id));
  const oldSets = await supabase.from('workout_sets').select('id')
    .eq('user_id', user.id).in('exercise_id', keepExercises.length ? keepExercises : ['00000000-0000-0000-0000-000000000000']);
  for (const row of oldSets.data ?? []) {
    if (!keepSets.includes(row.id)) {
      await supabase.from('workout_sets').delete().eq('id', row.id).eq('user_id', user.id);
    }
  }
  const oldExercises = await supabase.from('workout_exercises').select('id')
    .eq('user_id', user.id).eq('workout_id', w.id);
  for (const row of oldExercises.data ?? []) {
    if (!keepExercises.includes(row.id)) {
      await supabase.from('workout_exercises').delete().eq('id', row.id).eq('user_id', user.id);
    }
  }
}

export async function persistMealLock(user: SessionUser, data: AppData, lock: MealLock) {
  if (!supabase) return saveLocal(user, data);
  const { error } = await supabase.from('meal_locks').upsert({
    id: lock.id, user_id: user.id, date: lock.date, meal: lock.meal,
  }, { onConflict: 'user_id,date,meal' });
  if (error) throw new Error(error.message);
}

export async function persistMeal(user: SessionUser, data: AppData, m: MealEntry) {
  if (!supabase) return saveLocal(user, data);
  const { error } = await supabase.from('meal_entries').upsert({
    id: m.id, user_id: user.id, date: m.date, meal: m.meal, food_name: m.foodName,
    grams: m.grams, kcal: m.kcal, protein_g: m.protein, fat_g: m.fat, carbs_g: m.carbs,
  });
  if (error) throw new Error(error.message);
}

export async function persistCustomFood(user: SessionUser, data: AppData, f: Food) {
  if (!supabase) return saveLocal(user, data);
  const { error } = await supabase.from('custom_foods').upsert({
    id: f.id, user_id: user.id, name: f.name, kcal: f.kcal,
    protein_g: f.protein, fat_g: f.fat, carbs_g: f.carbs,
  });
  if (error) throw new Error(error.message);
}

export async function deleteRow(
  user: SessionUser, data: AppData,
  table: 'workouts' | 'meal_entries' | 'meal_locks' | 'weight_logs' | 'measurement_logs' | 'custom_foods',
  id: string,
) {
  if (!supabase) return saveLocal(user, data);
  const { error } = await supabase.from(table).delete().eq('id', id).eq('user_id', user.id);
  if (error) throw new Error(error.message);
}
