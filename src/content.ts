export type CoffeeId = 'faisca' | 'mansa' | 'ticao';

export interface Coffee {
  id: CoffeeId;
  name: string;
  roast: string;
  notes: string;
  price: number;
  /** Paper colour of the bag, on the page and in the 3D scene. */
  paper: string;
}

export const coffees: Coffee[] = [
  { id: 'faisca', name: 'Faísca', roast: 'Torra clara, 205 °C', notes: 'Laranja, mel e chá preto', price: 42, paper: '#cf9a3c' },
  { id: 'mansa', name: 'Mansa', roast: 'Torra média, 214 °C', notes: 'Caramelo, castanha e cacau', price: 38, paper: '#d9622b' },
  { id: 'ticao', name: 'Tição', roast: 'Torra escura, 224 °C', notes: 'Chocolate amargo e melado', price: 36, paper: '#6a3a24' },
];

export const sizes = [
  { id: '250', label: '250 g', factor: 1 },
  { id: '500', label: '500 g', factor: 1.9 },
  { id: '1000', label: '1 kg', factor: 3.6 },
] as const;

export const grinds = ['Em grãos', 'Coador de pano ou papel', 'Prensa francesa', 'Cafeteira italiana', 'Espresso'] as const;

export const counter = [
  { id: 'espresso', name: 'Espresso', detail: 'Mansa, 36 ml, com crema', price: 7 },
  { id: 'coado', name: 'Coado na hora', detail: 'Faísca no coador de pano, 300 ml', price: 12 },
  { id: 'capuccino', name: 'Cappuccino', detail: 'Leite vaporizado, sem açúcar e sem canela', price: 14 },
  { id: 'gelado', name: 'Café gelado', detail: 'Passado direto no gelo, com casca de laranja', price: 15 },
  { id: 'queijo', name: 'Pão de queijo', detail: 'Três unidades, forno a cada meia hora', price: 9 },
  { id: 'broa', name: 'Broa de fubá', detail: 'Com erva-doce, assada de manhã', price: 8 },
  { id: 'bolo', name: 'Bolo de cenoura', detail: 'Fatia com calda de chocolate que racha', price: 13 },
] as const;

export const pickupTimes = ['8h às 10h', '10h às 12h', '12h às 15h', '15h às 18h'] as const;

export const roastSteps = [
  { at: 0, temp: 25, title: 'Cru', text: 'O grão chega verde e duro, com cheiro de capim seco. Ainda não tem gosto de café.' },
  { at: 0.24, temp: 160, title: 'Palha', text: 'A água vai embora, a cor amarela e o tambor começa a cheirar a pão no forno.' },
  { at: 0.46, temp: 196, title: 'Primeiro estalo', text: 'O grão incha e estala feito pipoca. Poucos graus depois, a Faísca sai do fogo.' },
  { at: 0.68, temp: 214, title: 'Ponto da Mansa', text: 'Treze minutos de fogo baixo. O açúcar já caramelou e o ar frio segura tudo ali.' },
  { at: 0.88, temp: 224, title: 'Tição', text: 'O óleo aparece na casca. Mais um minuto e seria carvão, então paramos antes.' },
];

export const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
