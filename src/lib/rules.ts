import { addDays, todayISO, type AppData, type MealType } from './types';

// Regras espelhadas do VanFit oficial (2026-12-26):
// - Um grupo de treino só pode ser registrado uma vez por dia; depois de
//   registrado, fica bloqueado até o dia seguinte. Editar o treino salvo
//   continua possível, e outro grupo no mesmo dia continua liberado.
// - Refeição concluída fica bloqueada naquele dia (não adiciona alimento,
//   só vê o que comeu); desbloqueia no dia seguinte.
// - Dias de ofensiva contam só dias com treino; treinar 2 vezes no mesmo
//   dia conta 1 dia só.

export const workoutGroupDoneOn = (data: AppData, date: string, category: string) =>
  data.workouts.some((w) => w.date === date && w.category === category);

export const isMealLocked = (data: AppData, date: string, meal: MealType) =>
  (data.mealLocks ?? []).some((l) => l.date === date && l.meal === meal);

export function streakDays(data: AppData): number {
  const days = new Set(data.workouts.map((w) => w.date));
  let streak = 0;
  let cursor = todayISO();
  if (!days.has(cursor)) cursor = addDays(cursor, -1);
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
