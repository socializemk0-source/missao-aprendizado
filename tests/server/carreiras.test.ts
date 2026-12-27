// Matérias e carreiras são conteúdo versionado (content/disciplinas.ts e
// content/carreiras.ts): estes testes impedem id repetido, carreira que
// aponta para matéria inexistente, id fora do padrão etc.
import { describe, expect, it } from 'vitest';
import { CARREIRAS, carreira, isCarreira } from '../../content/carreiras.js';
import { DISCIPLINAS, DISCIPLINA_IDS, GRUPOS, disciplina, isDisciplina, nomeDisciplina } from '../../content/disciplinas.js';
import { DISCIPLINAS_TRILHA, TRILHA } from '../../content/trilha.js';

describe('matérias', () => {
  it('ids únicos, em minúsculas com hífen; nomes únicos; grupo conhecido', () => {
    expect(new Set(DISCIPLINA_IDS).size).toBe(DISCIPLINAS.length);
    expect(new Set(DISCIPLINAS.map((d) => d.nome)).size).toBe(DISCIPLINAS.length);
    const grupos = new Set(GRUPOS.map((g) => g.id));
    for (const d of DISCIPLINAS) {
      expect(d.id, d.id).toMatch(/^[a-z][a-z0-9-]{1,40}$/);
      expect(grupos.has(d.grupo), d.id).toBe(true);
      expect(d.nome.trim().length, d.id).toBeGreaterThan(2);
    }
  });

  it('as 5 da trilha vêm primeiro, na ordem da trilha (painéis e testes contam com isso)', () => {
    expect(DISCIPLINA_IDS.slice(0, 5)).toEqual(['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo']);
    expect(DISCIPLINAS_TRILHA.map((d) => d.id)).toEqual(DISCIPLINA_IDS.slice(0, 5));
    for (const c of TRILHA) expect(isDisciplina(c.disciplina), c.id).toBe(true);
  });

  it('consultas', () => {
    expect(disciplina('penal')?.nome).toBe('Direito Penal');
    expect(nomeDisciplina('portugues')).toBe('Português');
    expect(nomeDisciplina('inexistente')).toBe('inexistente');
    expect(isDisciplina('astrologia')).toBe(false);
    expect(isDisciplina(null)).toBe(false);
    expect(isDisciplina('__proto__')).toBe(false);
  });
});

describe('carreiras', () => {
  it('ids e nomes únicos; toda matéria de carreira existe; nenhuma repetida na mesma carreira', () => {
    expect(new Set(CARREIRAS.map((c) => c.id)).size).toBe(CARREIRAS.length);
    expect(new Set(CARREIRAS.map((c) => c.nome)).size).toBe(CARREIRAS.length);
    for (const c of CARREIRAS) {
      expect(c.disciplinas.length, c.id).toBeGreaterThanOrEqual(3);
      expect(new Set(c.disciplinas).size, c.id).toBe(c.disciplinas.length);
      for (const d of c.disciplinas) expect(isDisciplina(d), `${c.id}: ${d}`).toBe(true);
      expect(c.descricao.length, c.id).toBeGreaterThan(10);
    }
  });

  it('"outra" é a última e começa pelas matérias da trilha; policial traz penal e processo penal', () => {
    expect(CARREIRAS.at(-1)?.id).toBe('outra');
    expect(carreira('outra')?.disciplinas).toEqual(DISCIPLINAS_TRILHA.map((d) => d.id));
    expect(carreira('policial')?.disciplinas).toEqual(expect.arrayContaining(['penal', 'processo-penal', 'portugues']));
    expect(isCarreira('policial')).toBe(true);
    expect(isCarreira('astronauta')).toBe(false);
    expect(isCarreira('constructor')).toBe(false);
  });
});
