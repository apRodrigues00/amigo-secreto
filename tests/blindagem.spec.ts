/**
 * Blindagem contra spoilers (verificação estática do código-fonte).
 * Garante que o painel do admin nunca LÊ a coleção `draws` e que não há
 * console.* no app (nada de pares em logs).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', 'src', 'app');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : full.endsWith('.ts') && !full.endsWith('.spec.ts') ? [full] : [];
  });
}

const files = walk(ROOT).map((path) => ({ path: relative(ROOT, path), src: readFileSync(path, 'utf8') }));
const adminFiles = files.filter((f) => f.path.startsWith('features/admin/'));

describe('blindagem contra spoilers', () => {
  it('encontrou os arquivos do app', () => {
    expect(files.length).toBeGreaterThan(20);
    expect(adminFiles.length).toBeGreaterThan(5);
  });

  it("no painel, 'draws' só aparece no motor do sorteio (gravar) e na remoção (apagar)", () => {
    const allowed = new Set(['features/admin/draw-engine.ts', 'features/admin/admin-data.ts']);
    const offenders = adminFiles.filter((f) => f.src.includes("'draws'") && !allowed.has(f.path));
    expect(offenders.map((f) => f.path)).toEqual([]);
  });

  it('o painel nunca lê draws (sem getDoc/getDocs/onSnapshot/query/collection em draws)', () => {
    const readPatterns = [
      /getDocs?\([^)]*'draws'/,
      /onSnapshot\([^)]*'draws'/,
      /collection\([^)]*'draws'/,
      /collectionGroup\([^)]*'draws'/,
      /liveDoc[^;]*'draws'/,
      /liveQuery[^;]*'draws'/,
    ];
    for (const f of adminFiles) {
      for (const pattern of readPatterns) {
        expect(pattern.test(f.src), `${f.path} parece ler draws (${pattern})`).toBe(false);
      }
    }
  });

  it("em admin-data.ts, 'draws' só é usado em batch.delete", () => {
    const src = adminFiles.find((f) => f.path === 'features/admin/admin-data.ts')!.src;
    const lines = src.split('\n').filter((l) => l.includes("'draws'"));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toMatch(/batch\.delete\(doc\(this\.db, 'draws'/);
  });

  it('o motor do sorteio só grava (batch.set) e não devolve os pares', () => {
    const src = adminFiles.find((f) => f.path === 'features/admin/draw-engine.ts')!.src;
    expect(src).toMatch(/batch\.set\(doc\(db, 'draws'/);
    expect(src).not.toMatch(/getDoc|getDocs|onSnapshot/);
    expect(src).toMatch(/Promise<number>/); // só o número da rodada sai da função
  });

  it('o painel não importa nada do fluxo do participante (instância sem Auth)', () => {
    for (const f of adminFiles) {
      expect(f.src, f.path).not.toMatch(/participant-firebase|features\/participant/);
    }
  });

  it('nenhum console.* no app', () => {
    const offenders = files.filter((f) => /\bconsole\.(log|info|debug|warn|error|table|dir)\b/.test(f.src));
    expect(offenders.map((f) => f.path)).toEqual([]);
  });
});
