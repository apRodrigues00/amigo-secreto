export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '';
  return (first + last).toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function byName<T extends { name: string }>(a: T, b: T): number {
  return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
}

/** Forma "pesquisável" de um texto: sem acentos, minúsculas e espaços simples ("  João " → "joao"). */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Busca por trecho do nome, ignorando maiúsculas e acentos. Busca vazia = tudo combina. */
export function matchesSearch(name: string, search: string): boolean {
  const q = normalizeForSearch(search);
  return !q || normalizeForSearch(name).includes(q);
}
