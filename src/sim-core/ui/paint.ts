// Cores das mensagens na tela. O trace guarda o hex original (as impressões digitais de tests/sim-core/golden.json
// dependem dele); na hora de desenhar, cada hex conhecido vira a variável do tema (simnet.css), que tem um valor no
// tema claro (paleta UnB, contraste AA sobre branco) e outro no tema escuro (o próprio hex original).
const TEMA: Record<string, string> = {
  '#f2a65a': 'var(--amber)',
  '#e6a23c': 'var(--amber-2)',
  '#5fd4c0': 'var(--teal)',
  '#7bd88f': 'var(--green)',
  '#e2574c': 'var(--red)',
  '#6fb8e8': 'var(--blue)',
  '#b48ef0': 'var(--purple)',
  '#8fa9c7': 'var(--muted)',
  '#5b7399': 'var(--muted-2)',
  '#eaf2fb': 'var(--ink)',
};

/** Cor de uma mensagem ou legenda para o tema atual. Valores que não são hex conhecidos (como var(--x)) passam sem mudança. */
export const paint = (cor: string | undefined): string => (cor ? TEMA[cor.toLowerCase()] ?? cor : '');
