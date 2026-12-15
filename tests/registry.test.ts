import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, DOCS_BASE, SIMS, docUrl } from '../src/sims/registry';

const root = join(__dirname, '..');
// Travessão longo e meia-risca (escritos por código para o próprio arquivo não conter os caracteres).
const FORBIDDEN_DASHES = new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']');

describe('registro de simuladores', () => {
  it('tem identificadores únicos em kebab-case', () => {
    const ids = SIMS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/));
  });

  it('todo simulador disponível tem o documento em docs/simuladores, apontado por docUrl', () => {
    SIMS.filter((s) => s.status === 'available').forEach((s) => {
      expect(existsSync(join(root, 'docs', 'simuladores', s.id + '.md')), s.id + ': documento ausente (npm run docs:simuladores)').toBe(true);
      expect(docUrl(s)).toBe(DOCS_BASE + s.id + '.md');
    });
  });

  it('nos documentos de docs/simuladores, toda RFC e todo BCP citados são links', () => {
    const dir = join(root, 'docs', 'simuladores');
    readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .forEach((f) => {
        // Fora de blocos de código, código em linha e links já formados, não pode sobrar citação sem link.
        const text = readFileSync(join(dir, f), 'utf8')
          .replace(/```[\s\S]*?```/g, '')
          .replace(/`[^`\n]*`/g, '')
          .replace(/\[[^\]\n]*\]\([^)\n]*\)/g, '');
        const bare = text.match(/\b(RFC|BCP) \d+\b/g) ?? [];
        expect(bare, `${f}: citações sem link (rode npm run docs:simuladores)`).toEqual([]);
      });
  });

  it('todo simulador disponível cita pelo menos uma RFC ou padrão', () => {
    SIMS.filter((s) => s.status === 'available').forEach((s) => {
      expect(s.rfcs.length, `${s.id}: sem RFC ou padrão em rfcs`).toBeGreaterThan(0);
    });
  });

  it('usa somente categorias existentes', () => {
    const cats = new Set(CATEGORIES.map((c) => c.id));
    SIMS.forEach((s) => expect(cats.has(s.category)).toBe(true));
    CATEGORIES.forEach((c) => expect(SIMS.some((s) => s.category === c.id)).toBe(true));
  });

  it('simuladores disponíveis têm arquivo, motor e não repetem arquivos', () => {
    const files: string[] = [];
    SIMS.filter((s) => s.status === 'available').forEach((s) => {
      expect(s.engine, s.id).toBeDefined();
      if (s.engine === 'legado') {
        expect(s.file, s.id).toMatch(/^[a-z0-9-]+\.html$/);
        expect(existsSync(join(root, 'public', 'sims', s.file!)), `${s.id}: arquivo ausente`).toBe(true);
        files.push(s.file!);
      }
    });
    expect(new Set(files).size).toBe(files.length);
  });

  it('simuladores em preparação não apontam para arquivos', () => {
    SIMS.filter((s) => s.status === 'planned').forEach((s) => {
      expect(s.file).toBeUndefined();
      expect(s.engine).toBeUndefined();
    });
  });

  it('marca "novo" em no máximo 3 simuladores, todos disponíveis', () => {
    const novos = SIMS.filter((s) => s.novo);
    expect(novos.length).toBeLessThanOrEqual(3);
    novos.forEach((s) => expect(s.status, s.id).toBe('available'));
  });

  it('não usa travessão longo nem meia-risca nos textos', () => {
    expect(FORBIDDEN_DASHES.test(JSON.stringify({ CATEGORIES, SIMS }))).toBe(false);
  });
});

// Exceção decidida pelo autor: a página original do Dial-up 56K fica como página autônoma, só com o visual do Simul-Net.
const LEGADOS_PERMITIDOS: Record<string, string> = { 'modem-dialup-56k': 'modem-dialup-56k.html' };

describe('motor dos simuladores', () => {
  it('todos os simuladores disponíveis são nativos e nenhum aponta para página autônoma (exceto as exceções nomeadas)', () => {
    SIMS.filter((s) => s.status === 'available').forEach((s) => {
      if (LEGADOS_PERMITIDOS[s.id]) {
        expect(s.engine, s.id).toBe('legado');
        expect(s.file, s.id).toBe(LEGADOS_PERMITIDOS[s.id]);
        return;
      }
      expect(s.engine, s.id).toBe('nativo');
      expect(s.file, s.id).toBeUndefined();
    });
  });

  it('em public/sims só existem as páginas autônomas permitidas', () => {
    const dir = join(root, 'public', 'sims');
    const files = existsSync(dir) ? readdirSync(dir).sort() : [];
    expect(files).toEqual(Object.values(LEGADOS_PERMITIDOS).sort());
  });

  it('as páginas autônomas têm o rodapé de crédito e não usam travessão longo nem meia-risca', () => {
    Object.values(LEGADOS_PERMITIDOS).forEach((f) => {
      const html = readFileSync(join(root, 'public', 'sims', f), 'utf8');
      expect(html, f).toContain('Simulador desenvolvido pelo Prof. Dr. Laerte Peotta de Melo. Conteúdo elaborado com apoio de IA generativa, sob revisão do autor. Uso exclusivo para fins de ensino e pesquisa.');
      expect(FORBIDDEN_DASHES.test(html), f).toBe(false);
    });
  });
});
