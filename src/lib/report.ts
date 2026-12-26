import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { MONTHS, fmt, type AppData } from './types';

export interface MonthReport {
  label: string;
  workoutsCount: number;
  loads: { exercise: string; first: number; last: number; diff: number }[];
  weightFirst: number | null;
  weightLast: number | null;
  weightDiff: number | null;
  waistDiff: number | null;
  abdomenDiff: number | null;
  avgKcal: number | null;
  avgProtein: number | null;
  mealDays: number;
  reading: string;
}

export function buildReport(data: AppData, year: number, month: number): MonthReport {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const inMonth = (d: string) => d.startsWith(prefix);
  const workouts = data.workouts.filter((w) => inMonth(w.date));
  const weights = data.weights.filter((w) => inMonth(w.date));
  const measurements = data.measurements.filter((m) => inMonth(m.date));
  const meals = data.meals.filter((m) => inMonth(m.date));

  const byExercise = new Map<string, { date: string; max: number }[]>();
  for (const w of [...workouts].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const ex of w.exercises) {
      const max = Math.max(0, ...ex.sets.map((s) => s.loadKg));
      if (max > 0) {
        const arr = byExercise.get(ex.name) ?? [];
        arr.push({ date: w.date, max });
        byExercise.set(ex.name, arr);
      }
    }
  }
  const loads = [...byExercise.entries()].map(([exercise, arr]) => ({
    exercise, first: arr[0].max, last: arr[arr.length - 1].max,
    diff: arr[arr.length - 1].max - arr[0].max,
  }));

  const weightFirst = weights.length ? weights[0].kg : null;
  const weightLast = weights.length ? weights[weights.length - 1].kg : null;
  const waist = measurements.filter((m) => m.waist != null);
  const abdomen = measurements.filter((m) => m.abdomen != null);
  const mealDays = new Set(meals.map((m) => m.date)).size;
  const avgKcal = mealDays ? meals.reduce((s, m) => s + m.kcal, 0) / mealDays : null;
  const avgProtein = mealDays ? meals.reduce((s, m) => s + m.protein, 0) / mealDays : null;

  const parts: string[] = [];
  if (workouts.length) parts.push(`Você treinou ${workouts.length} vez(es) no mês.`);
  const up = loads.filter((l) => l.diff > 0);
  if (up.length) parts.push(`Suas cargas subiram em ${up.length} exercício(s) — constância funcionando.`);
  if (weightFirst != null && weightLast != null && weights.length > 1) {
    const d = weightLast - weightFirst;
    parts.push(`Seu peso foi de ${fmt(weightFirst, 1)} kg para ${fmt(weightLast, 1)} kg (${d > 0 ? '+' : ''}${fmt(d, 1)} kg).`);
  }
  if (avgProtein != null) parts.push(`Proteína média de ${fmt(avgProtein)} g por dia registrado.`);
  if (!parts.length) parts.push('Ainda há poucos registros neste mês. Registre treinos, refeições e peso para o relatório ficar completo.');

  return {
    label: `${MONTHS[month]} de ${year}`,
    workoutsCount: workouts.length,
    loads,
    weightFirst, weightLast,
    weightDiff: weightFirst != null && weightLast != null ? weightLast - weightFirst : null,
    waistDiff: waist.length > 1 ? (waist[waist.length - 1].waist as number) - (waist[0].waist as number) : null,
    abdomenDiff: abdomen.length > 1 ? (abdomen[abdomen.length - 1].abdomen as number) - (abdomen[0].abdomen as number) : null,
    avgKcal, avgProtein, mealDays,
    reading: parts.join(' '),
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export async function generateReportPdf(data: AppData, year: number, month: number) {
  const r = buildReport(data, year, month);
  const name = esc(data.profile.name || 'Você');
  const loadRows = r.loads.length
    ? r.loads.map((l) => `<tr><td>${esc(l.exercise)}</td><td>${fmt(l.first)} kg</td><td><b>${fmt(l.last)} kg</b></td><td>${l.diff > 0 ? '+' : ''}${fmt(l.diff)} kg</td></tr>`).join('')
    : '<tr><td colspan="4">Sem treinos com carga neste mês.</td></tr>';
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:Helvetica,Arial,sans-serif;background:#111;color:#fff;margin:0;padding:36px}
    h1{font-size:30px;margin:0} h2{font-size:19px;margin:26px 0 10px}
    .sub{color:#bbb;margin-top:6px}
    .cards{display:flex;gap:12px;margin-top:20px}
    .card{flex:1;background:#000;border:1px solid #333;border-radius:20px;padding:16px}
    .card b{font-size:24px;display:block} .card span{color:#bbb;font-size:12px}
    table{width:100%;border-collapse:collapse;background:#000;border-radius:16px;overflow:hidden}
    td,th{padding:11px 14px;border-bottom:1px solid #2a2a2a;text-align:left;font-size:14px}
    th{color:#bbb;font-weight:normal}
    .reading{background:#000;border:1px solid #333;border-radius:20px;padding:18px;line-height:1.55}
    .note{color:#999;font-size:12px;margin-top:24px;line-height:1.5}
  </style></head><body>
    <h1>Relatório do mês</h1>
    <div class="sub">${name} · ${r.label} · VanFit</div>
    <div class="cards">
      <div class="card"><b>${r.workoutsCount}</b><span>treinos no mês</span></div>
      <div class="card"><b>${r.weightDiff == null ? '—' : `${r.weightDiff > 0 ? '+' : ''}${fmt(r.weightDiff, 1)} kg`}</b><span>variação de peso</span></div>
      <div class="card"><b>${r.avgKcal == null ? '—' : fmt(r.avgKcal)}</b><span>kcal/dia (média)</span></div>
      <div class="card"><b>${r.avgProtein == null ? '—' : `${fmt(r.avgProtein)} g`}</b><span>proteína/dia (média)</span></div>
    </div>
    <h2>🏋️ Treinos e cargas</h2>
    <table><tr><th>Exercício</th><th>Início</th><th>Fim</th><th>Evolução</th></tr>${loadRows}</table>
    <h2>⚖️ Peso e medidas</h2>
    <div class="reading">
      Peso: ${r.weightFirst == null ? 'sem pesagens no mês' : `${fmt(r.weightFirst, 1)} kg → ${fmt(r.weightLast as number, 1)} kg`}<br>
      Cintura: ${r.waistDiff == null ? 'sem comparação no mês' : `${r.waistDiff > 0 ? '+' : ''}${fmt(r.waistDiff, 1)} cm`} ·
      Abdômen: ${r.abdomenDiff == null ? 'sem comparação no mês' : `${r.abdomenDiff > 0 ? '+' : ''}${fmt(r.abdomenDiff, 1)} cm`}
    </div>
    <h2>🍽️ Alimentação</h2>
    <div class="reading">Refeições registradas em ${r.mealDays} dia(s). Média de ${r.avgKcal == null ? '—' : fmt(r.avgKcal)} kcal e ${r.avgProtein == null ? '—' : fmt(r.avgProtein)} g de proteína por dia registrado.</div>
    <h2>📊 Leitura do mês</h2>
    <div class="reading">${esc(r.reading)}</div>
    <p class="note">Esse relatório é um acompanhamento para te ajudar a evoluir. Ele não substitui um nutricionista ou personal trainer.</p>
  </body></html>`;

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Relatório VanFit — ${r.label}`,
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}
