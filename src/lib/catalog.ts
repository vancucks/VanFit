import type { Food } from './types';

// Valores aproximados por 100 g, baseados na Tabela Brasileira de Composição
// de Alimentos (TACO). O usuário também pode cadastrar os próprios alimentos.
const f = (name: string, kcal: number, protein: number, fat: number, carbs: number): Food => ({
  id: 'taco-' + name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-'),
  name, kcal, protein, fat, carbs,
});

export const FOOD_CATALOG: Food[] = [
  f('Arroz branco cozido', 128, 2.5, 0.2, 28.1),
  f('Arroz integral cozido', 124, 2.6, 1.0, 25.8),
  f('Feijão carioca cozido', 76, 4.8, 0.5, 13.6),
  f('Feijão preto cozido', 77, 4.5, 0.5, 14.0),
  f('Peito de frango grelhado', 159, 32.0, 2.5, 0),
  f('Frango desfiado cozido', 163, 31.5, 3.2, 0),
  f('Carne bovina moída cozida', 212, 26.7, 11.0, 0),
  f('Patinho grelhado', 219, 35.9, 7.3, 0),
  f('Ovo cozido', 146, 13.3, 9.5, 0.6),
  f('Ovo mexido', 182, 12.5, 13.6, 1.2),
  f('Clara de ovo', 52, 10.9, 0.2, 0.7),
  f('Atum em lata drenado', 166, 26.2, 6.0, 0),
  f('Tilápia grelhada', 128, 26.2, 2.4, 0),
  f('Salmão grelhado', 208, 22.1, 12.4, 0),
  f('Leite integral', 61, 3.2, 3.3, 4.8),
  f('Leite desnatado', 35, 3.4, 0.2, 4.9),
  f('Iogurte natural', 63, 3.5, 3.3, 4.7),
  f('Queijo minas frescal', 264, 17.4, 20.2, 3.2),
  f('Queijo muçarela', 330, 22.6, 25.2, 3.0),
  f('Requeijão cremoso', 257, 9.6, 23.0, 2.4),
  f('Pão francês', 300, 8.0, 3.1, 58.6),
  f('Pão de forma integral', 253, 9.4, 3.7, 43.9),
  f('Tapioca (goma hidratada)', 240, 0.1, 0, 59.5),
  f('Cuscuz de milho cozido', 113, 2.2, 0.7, 25.3),
  f('Aveia em flocos', 394, 13.9, 8.5, 66.6),
  f('Granola', 471, 10.0, 20.0, 64.0),
  f('Banana prata', 98, 1.3, 0.1, 26.0),
  f('Maçã', 56, 0.3, 0, 15.2),
  f('Mamão papaia', 40, 0.5, 0.1, 10.4),
  f('Laranja', 37, 1.0, 0.1, 8.9),
  f('Abacate', 96, 1.2, 8.4, 6.0),
  f('Batata-doce cozida', 77, 0.6, 0.1, 18.4),
  f('Batata inglesa cozida', 52, 1.2, 0, 11.9),
  f('Mandioca cozida', 125, 0.6, 0.3, 30.1),
  f('Macarrão cozido', 157, 5.0, 0.7, 31.4),
  f('Azeite de oliva', 884, 0, 100, 0),
  f('Amendoim torrado', 606, 27.2, 51.0, 13.9),
  f('Pasta de amendoim', 588, 25.0, 50.0, 20.0),
  f('Whey protein (pó)', 400, 80.0, 6.7, 6.7),
  f('Café sem açúcar', 2, 0.1, 0, 0.3),
  f('Suco de laranja natural', 45, 0.7, 0.1, 10.4),
  f('Alface', 11, 1.3, 0.2, 1.7),
  f('Tomate', 15, 1.1, 0.2, 3.1),
  f('Cenoura cozida', 30, 0.8, 0.2, 6.7),
  f('Brócolis cozido', 25, 2.1, 0.5, 4.4),
];

export const CATEGORIES = [
  'Peito', 'Costas', 'Pernas', 'Ombros', 'Braços', 'Abdômen', 'Corpo todo', 'Cardio',
];

export const EXERCISE_SUGGESTIONS: Record<string, string[]> = {
  Peito: ['Supino reto', 'Supino inclinado', 'Crucifixo', 'Flexão de braço', 'Crossover'],
  Costas: ['Puxada frontal', 'Remada curvada', 'Remada baixa', 'Barra fixa', 'Levantamento terra'],
  Pernas: ['Agachamento', 'Leg press', 'Cadeira extensora', 'Mesa flexora', 'Panturrilha em pé'],
  Ombros: ['Desenvolvimento', 'Elevação lateral', 'Elevação frontal', 'Encolhimento'],
  Braços: ['Rosca direta', 'Rosca martelo', 'Tríceps pulley', 'Tríceps testa'],
  Abdômen: ['Abdominal supra', 'Prancha', 'Elevação de pernas'],
  'Corpo todo': ['Elevação pélvica', 'Agachamento búlgaro', 'Cadeira abdutora', 'Burpee', 'Swing com kettlebell'],
  // Cardio tem fluxo próprio, só em minutos: nunca entra na lista de
  // exercícios com carga e repetições.
  Cardio: [],
};
