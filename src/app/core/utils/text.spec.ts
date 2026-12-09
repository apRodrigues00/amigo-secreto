import { matchesSearch, normalizeForSearch } from './text';

describe('busca por nome', () => {
  it('normaliza acentos, maiúsculas e espaços', () => {
    expect(normalizeForSearch('  João   Conceição ')).toBe('joao conceicao');
    expect(normalizeForSearch('ANDRÉ')).toBe('andre');
    expect(normalizeForSearch('Ñandú Über')).toBe('nandu uber');
  });

  it('é insensível a acentos e maiúsculas nos dois sentidos', () => {
    expect(matchesSearch('João', 'joao')).toBe(true);
    expect(matchesSearch('André', 'andre')).toBe(true);
    expect(matchesSearch('Andre', 'ANDRÉ')).toBe(true);
    expect(matchesSearch('Vó Conceição', 'conceic')).toBe(true);
  });

  it('acha por qualquer trecho do nome', () => {
    expect(matchesSearch('Maria Clara', 'clara')).toBe(true);
    expect(matchesSearch('Maria Clara', 'ria cl')).toBe(true);
    expect(matchesSearch('Maria Clara', 'pedro')).toBe(false);
  });

  it('busca vazia (ou só espaços) mostra todo mundo', () => {
    expect(matchesSearch('Qualquer', '')).toBe(true);
    expect(matchesSearch('Qualquer', '   ')).toBe(true);
  });
});
