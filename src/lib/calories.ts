import { addDays, type AppData, type Goal } from './types';

// Gasto calórico e meta — fórmulas e constantes copiadas literalmente da
// versão de teste aprovada (calorieEstimate/workoutBurnKcal/cardioMet).
// Não "corrigir" a soma atividade + treino do dia sem aprovação: é o
// comportamento aprovado.

export const GOALS: { key: Goal; label: string; metaLabel: string }[] = [
  { key: 'perder', label: 'Perder peso', metaLabel: 'perder peso' },
  { key: 'manter', label: 'Manter', metaLabel: 'manutenção' },
  { key: 'ganhar', label: 'Ganhar massa', metaLabel: 'ganhar massa' },
];

export const normalizeName = (name: string) =>
  name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const CARDIO_NAME_HINTS = [
  'corrida', 'correr', 'esteira', 'bicicleta', 'bike', 'eliptico',
  'caminhada', 'escada', 'natacao', 'remo ergometrico', 'pular corda',
];

export const isCardioExerciseName = (name: string) => {
  const n = normalizeName(name);
  return CARDIO_NAME_HINTS.some((h) => n.includes(h));
};

export function cardioMet(name: string): number {
  const n = normalizeName(name);
  if (n.includes('corrida') || n.includes('correr')) return 9.8;
  if (n.includes('escada')) return 9;
  if (n.includes('natacao')) return 8;
  if (n.includes('esteira')) return 7.5;
  if (n.includes('bicicleta') || n.includes('bike')) return 7.5;
  if (n.includes('pular corda')) return 10;
  if (n.includes('eliptico')) return 5;
  if (n.includes('caminhada')) return 3.8;
  return 7;
}

// Gasto dos treinos registrados no dia: cardio pelos minutos e peso,
// musculação pelas séries (2,5 min estimados por série; carga/reps não entram).
export function workoutBurnKcal(data: AppData, date: string, weightKg: number): number {
  let kcal = 0;
  for (const w of data.workouts) {
    if (w.date !== date) continue;
    for (const e of w.exercises) {
      if (e.durationMinutes != null) {
        const netMet = Math.max(cardioMet(e.name) - 1, 0);
        kcal += (netMet * 3.5 * weightKg * e.durationMinutes) / 200;
      } else if (e.sets.length > 0) {
        const minutes = e.sets.length * 2.5;
        kcal += ((5 - 1) * 3.5 * weightKg * minutes) / 200;
      }
    }
  }
  return Math.round(kcal);
}

export interface CalorieEstimate {
  tmb: number;
  baseBurn: number;
  workoutBurn: number;
  dailyBurn: number;
  target: number;
  activityLabel: string;
  workoutDays: number;
}

export function calorieEstimate(data: AppData, date: string): CalorieEstimate | null {
  const { sex, age, heightCm, goal } = data.profile;
  const weights = [...data.weights].sort((a, b) => a.date.localeCompare(b.date));
  const weight = [...weights].reverse().find((w) => w.date <= date);
  if (!sex || !age || !heightCm || !weight) return null;

  const tmbRaw = 10 * weight.kg + 6.25 * heightCm - 5 * age + (sex === 'homem' ? 5 : -161);
  const from = addDays(date, -6);
  const workoutDays = new Set(
    data.workouts.filter((w) => w.date >= from && w.date <= date).map((w) => w.date),
  ).size;
  const [factor, activityLabel] =
    workoutDays === 0 ? [1.2, 'sedentário']
    : workoutDays <= 2 ? [1.375, 'leve']
    : workoutDays <= 4 ? [1.55, 'moderado']
    : workoutDays <= 6 ? [1.725, 'intenso']
    : [1.9, 'muito intenso'];

  const baseBurn = Math.round(tmbRaw * (factor as number));
  const workoutBurn = workoutBurnKcal(data, date, weight.kg);
  const dailyBurn = baseBurn + workoutBurn;
  const target = dailyBurn + (goal === 'perder' ? -500 : goal === 'ganhar' ? 300 : 0);
  return {
    tmb: Math.round(tmbRaw),
    baseBurn,
    workoutBurn,
    dailyBurn,
    target,
    activityLabel: activityLabel as string,
    workoutDays,
  };
}

// Gasto acumulado até a hora atual: base proporcional às horas passadas
// do dia (arredondado) + treino de hoje por inteiro.
export function burnSoFar(estimate: CalorieEstimate, now: Date): number {
  const dayFraction =
    (now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60) / (24 * 60);
  return Math.round(estimate.baseBurn * dayFraction) + estimate.workoutBurn;
}
