/**
 * Blindagem contra spoilers (verificação estática do código-fonte).
 * Garante que o painel do admin nunca LÊ a coleção `draws`, que não há
 * console.* no app (nada de pares em logs), que o sorteio é validado antes de
 * gravar e que o simulador não tem nenhum caminho até dados reais.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', 'src', 'app');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : full.endsWith('.ts') && !full.endsWith('.spec.ts') ? [full] : [];
  });
}

// Caminhos sempre com "/" (no Windows o relative() devolve "\").
const files = walk(ROOT).map((path) => ({ path: relative(ROOT, path).split(sep).join('/'), src: readFileSync(path, 'utf8') }));
const adminFiles = files.filter((f) => f.path.startsWith('features/admin/'));
const simulatorFiles = files.filter((f) => f.path.startsWith('features/simulator/'));
const source = (path: string) => {
  const file = files.find((f) => f.path === path);
  if (!file) throw new Error(`Arquivo não encontrado: ${path}`);
  return file.src;
};

describe('blindagem contra spoilers', () => {
  it('encontrou os arquivos do app', () => {
    expect(files.length).toBeGreaterThan(20);
    expect(adminFiles.length).toBeGreaterThan(5);
    expect(simulatorFiles.length).toBeGreaterThanOrEqual(4);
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
    const lines = source('features/admin/admin-data.ts')
      .split('\n')
      .filter((l) => l.includes("'draws'"));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toMatch(/batch\.delete\(doc\(this\.db, 'draws'/);
  });

  it('o motor do sorteio valida antes de gravar, só grava (batch.set) e não devolve os pares', () => {
    const src = source('features/admin/draw-engine.ts');
    expect(src).toMatch(/batch\.set\(doc\(db, 'draws'/);
    expect(src).not.toMatch(/getDoc|getDocs|onSnapshot/);
    expect(src).toMatch(/runValidatedDraw\(/); // gera → valida → grava
    expect(src).toMatch(/persist: async \(cycle\) =>/); // a gravação só existe dentro do passo validado
    expect(src).toMatch(/Promise<DrawReport>/); // só o relatório agregado sai da função
  });

  it('o relatório do sorteio não tem campos de IDs, nomes, tokens ou pares', () => {
    const src = source('core/utils/draw-check.ts');
    const body = src.match(/export interface DrawReport \{([\s\S]*?)\n\}/)?.[1] ?? '';
    const fields = [...body.matchAll(/readonly (\w+):/g)].map((m) => m[1]).sort();
    expect(fields).toEqual(['checks', 'failure', 'finishedAt', 'ok', 'persistReason', 'round', 'total']);
    expect(src).not.toMatch(/firebase\//); // função pura: não fala com o banco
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

describe('simulador: sandbox sem nenhum acesso de escrita', () => {
  it('não importa o Firebase nem as instâncias/serviços que gravam', () => {
    const forbidden =
      /from ['"](firebase\/|[^'"]*\/(participant-firebase|admin-firebase|draw-engine|invite\.store|remembered-guest|storage)['"])/;
    for (const f of simulatorFiles) {
      expect(forbidden.test(f.src), `${f.path} importa algo que fala com dados reais`).toBe(false);
    }
  });

  it('do painel real, só LÊ (nunca chama métodos que gravam)', () => {
    const writers =
      /\.(createParticipant|updateParticipant|removeParticipant|drawNewRound|saveEventDetails|ensureEvent)\(|commitNewRound|writeBatch|setDoc|updateDoc|deleteDoc|addDoc/;
    for (const f of simulatorFiles) {
      expect(writers.test(f.src), `${f.path} chama algo que grava`).toBe(false);
    }
  });

  it('não mexe no armazenamento do aparelho (localStorage/sessionStorage)', () => {
    for (const f of simulatorFiles) {
      expect(f.src, f.path).not.toMatch(/\b(localStorage|sessionStorage)\.|\b(writeJson|writeSessionJson|removeKey|removeSessionKey)\(/);
    }
  });

  it('o som do simulador não salva a preferência', () => {
    const src = source('features/simulator/sandbox-sound.ts');
    expect(src).toMatch(/override toggle\(\)/);
    expect(src).not.toMatch(/\bwriteJson\(|\blocalStorage\./);
  });

  it('a rota fica protegida pelo login do organizador (filha dos guards do admin)', () => {
    const routes = source('features/admin/admin.routes.ts');
    const guarded = routes.slice(routes.indexOf('canMatch: [adminCanMatch]'));
    expect(guarded).toMatch(/path: 'simulador'/);
  });
});

describe('rotas do painel blindadas', () => {
  const routes = source('features/admin/admin.routes.ts');

  it('a área do painel usa canMatch + canActivate + canActivateChild', () => {
    expect(routes).toMatch(/canMatch: \[adminCanMatch\]/);
    expect(routes).toMatch(/canActivate: \[adminCanActivate\]/);
    expect(routes).toMatch(/canActivateChild: \[adminCanActivateChild\]/);
  });

  it('só a tela de login fica fora dos guards; todas as outras são filhas protegidas', () => {
    const guardIndex = routes.indexOf('canMatch: [adminCanMatch]');
    const paths = [...routes.matchAll(/path: '([^']*)'/g)].map((m) => ({ path: m[1], at: m.index ?? 0 }));
    const before = paths.filter((p) => p.at < guardIndex);
    // o último path antes dos guards é a própria rota pai protegida ('')
    expect(before.at(-1)?.path).toBe('');
    expect(before.slice(0, -1).map((p) => p.path)).toEqual(['entrar']);
    for (const expected of ['participante/novo', 'participante/:id', 'simulador', 'festa']) {
      expect(paths.find((p) => p.path === expected)?.at ?? -1, expected).toBeGreaterThan(guardIndex);
    }
  });

  it('o guard exige o admin exato (não basta estar logado) e espera o Auth', () => {
    const auth = source('features/admin/admin-auth.ts');
    expect(auth).toMatch(/authStateReady\(\)/);
    expect(auth).toMatch(/await auth\.ready;\s*return auth\.isAdmin\(\)/);
    expect(auth).toMatch(/emailVerified === true/);
    expect(auth).not.toMatch(/return !!user\s*;/);
  });

  it('as telas públicas e do participante não têm link para o /admin', () => {
    const publicFiles = files.filter(
      (f) => !f.path.startsWith('features/admin/') && !f.path.startsWith('features/simulator/'),
    );
    const offenders = publicFiles.filter((f) => /routerLink="\/admin|href="\/admin|navigate(ByUrl)?\(\[?'\/admin/.test(f.src));
    expect(offenders.map((f) => f.path)).toEqual([]);
  });

  it('o /admin é carregado sob demanda (lazy), separado do app do participante', () => {
    const app = source('app.routes.ts');
    expect(app).toMatch(/path: 'admin',\s*loadChildren: \(\) => import\('\.\/features\/admin\/admin\.routes'\)/);
    for (const f of files.filter((x) => !x.path.startsWith('features/admin/') && !x.path.startsWith('features/simulator/'))) {
      expect(f.src, f.path).not.toMatch(/from '.*features\/admin\/|from 'firebase\/auth'/);
    }
  });
});
