/**
 * Testes das firestore.rules no emulador (npm run test:rules).
 * Cobrem a blindagem contra spoilers, o acesso por token e o registro de "já sorteou".
 */
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'demo-amigo-secreto';
const ADMIN_EMAIL = 'dev.aprodrigues@gmail.com';
const TOKEN_A = 'TokenAnaAAAAAAAAAAAAAA';
const TOKEN_B = 'TokenBiaBBBBBBBBBBBBBB';
const TOKEN_C = 'TokenCaioCCCCCCCCCCCCC';

let env: RulesTestEnvironment;

const db = (ctx: RulesTestContext) => ctx.firestore() as unknown as Firestore;
const guest = () => db(env.unauthenticatedContext());
const admin = () => db(env.authenticatedContext('admin-uid', { email: ADMIN_EMAIL, email_verified: true }));
const adminUnverified = () => db(env.authenticatedContext('fake-uid', { email: ADMIN_EMAIL, email_verified: false }));
const stranger = () => db(env.authenticatedContext('outro', { email: 'curioso@gmail.com', email_verified: true }));

const event = (status: string, round: number) => ({
  status,
  round,
  title: 'Natal da Família',
  partyDate: '24/12',
  partyPlace: 'Casa da vó',
  budget: 'R$ 100',
});
const person = (name: string) => ({ name, photo: null, gifts: ['Livro'], createdAt: Timestamp.now() });

async function seed(status = 'active', round = 1): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = db(ctx);
    await setDoc(doc(d, 'event/current'), event(status, round));
    await setDoc(doc(d, 'participants/ana'), person('Ana'));
    await setDoc(doc(d, 'participants/bia'), person('Bia'));
    await setDoc(doc(d, 'participants/caio'), person('Caio'));
    await setDoc(doc(d, `invites/${TOKEN_A}`), { participantId: 'ana', shortCode: '1111', viewedRound: 0, viewedAt: null });
    await setDoc(doc(d, `invites/${TOKEN_B}`), { participantId: 'bia', shortCode: '2222', viewedRound: 0, viewedAt: null });
    await setDoc(doc(d, `invites/${TOKEN_C}`), { participantId: 'caio', shortCode: '3333', viewedRound: 0, viewedAt: null });
    await setDoc(doc(d, 'codes/1111'), { token: TOKEN_A });
    if (round > 0) {
      await setDoc(doc(d, `draws/${TOKEN_A}`), { receiverId: 'bia', round });
      await setDoc(doc(d, `draws/${TOKEN_B}`), { receiverId: 'caio', round });
      await setDoc(doc(d, `draws/${TOKEN_C}`), { receiverId: 'ana', round });
    }
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

// ---------------------------------------------------------------------------
describe('draws — blindagem contra spoilers', () => {
  beforeEach(() => seed());

  it('participante (sem login) lê o PRÓPRIO par pelo token', async () => {
    await assertSucceeds(getDoc(doc(guest(), `draws/${TOKEN_A}`)));
  });

  it('ninguém lista os pares — nem visitante, nem admin', async () => {
    await assertFails(getDocs(collection(guest(), 'draws')));
    await assertFails(getDocs(collection(admin(), 'draws')));
  });

  it('ADMIN LOGADO NÃO CONSEGUE LER nenhum par, mesmo sabendo o token', async () => {
    await assertFails(getDoc(doc(admin(), `draws/${TOKEN_A}`)));
    await assertFails(getDoc(doc(admin(), `draws/${TOKEN_B}`)));
  });

  it('outros usuários logados também não leem', async () => {
    await assertFails(getDoc(doc(stranger(), `draws/${TOKEN_A}`)));
  });

  it('visitante não grava nem apaga pares', async () => {
    await assertFails(setDoc(doc(guest(), `draws/${TOKEN_A}`), { receiverId: 'caio', round: 1 }));
    await assertFails(deleteDoc(doc(guest(), `draws/${TOKEN_A}`)));
  });

  it('admin apaga um par sem lê-lo (remoção de participante)', async () => {
    await assertSucceeds(deleteDoc(doc(admin(), `draws/${TOKEN_C}`)));
  });
});

// ---------------------------------------------------------------------------
describe('sorteio pelo admin (writeBatch atômico)', () => {
  it('inicia: evento vira active/round 1 + pares no mesmo batch', async () => {
    await seed('preparing', 0);
    const d = admin();
    const batch = writeBatch(d);
    batch.update(doc(d, 'event/current'), { status: 'active', round: 1, updatedAt: serverTimestamp() });
    batch.set(doc(d, `draws/${TOKEN_A}`), { receiverId: 'bia', round: 1 });
    batch.set(doc(d, `draws/${TOKEN_B}`), { receiverId: 'caio', round: 1 });
    batch.set(doc(d, `draws/${TOKEN_C}`), { receiverId: 'ana', round: 1 });
    await assertSucceeds(batch.commit());
  });

  it('refaz: sobrescreve pares existentes (round 1 → 2) sem precisar lê-los', async () => {
    await seed('paused', 1);
    const d = admin();
    const batch = writeBatch(d);
    batch.update(doc(d, 'event/current'), { status: 'active', round: 2, updatedAt: serverTimestamp() });
    batch.set(doc(d, `draws/${TOKEN_A}`), { receiverId: 'caio', round: 2 });
    batch.set(doc(d, `draws/${TOKEN_B}`), { receiverId: 'ana', round: 2 });
    batch.set(doc(d, `draws/${TOKEN_C}`), { receiverId: 'bia', round: 2 });
    await assertSucceeds(batch.commit());
  });

  it('sorteio grande (120 pessoas) cabe nos limites das regras', async () => {
    await seed('preparing', 0);
    const d = admin();
    const batch = writeBatch(d);
    batch.update(doc(d, 'event/current'), { status: 'active', round: 1 });
    for (let i = 0; i < 120; i++) {
      batch.set(doc(d, `draws/TokenGrandeXXXXXXXX${String(i).padStart(3, '0')}`), {
        receiverId: `p${(i + 1) % 120}`,
        round: 1,
      });
    }
    await assertSucceeds(batch.commit());
  });

  it('par com formato inválido é recusado', async () => {
    await seed('active', 1);
    const d = admin();
    await assertFails(setDoc(doc(d, `draws/${TOKEN_A}`), { receiverId: 'bia', round: 0 }));
    await assertFails(setDoc(doc(d, `draws/${TOKEN_A}`), { receiverId: '', round: 1 }));
    await assertFails(setDoc(doc(d, `draws/${TOKEN_A}`), { receiverId: 'bia', round: 1, extra: true }));
  });

  it('a rodada nunca diminui', async () => {
    await seed('active', 3);
    await assertFails(updateDoc(doc(admin(), 'event/current'), { round: 2 }));
  });

  it('e-mail do admin não verificado e outras contas não sorteiam', async () => {
    await seed('preparing', 0);
    for (const d of [adminUnverified(), stranger(), guest()]) {
      const batch = writeBatch(d);
      batch.update(doc(d, 'event/current'), { status: 'active', round: 1 });
      batch.set(doc(d, `draws/${TOKEN_A}`), { receiverId: 'bia', round: 1 });
      await assertFails(batch.commit());
    }
  });
});

// ---------------------------------------------------------------------------
describe('invites — token e "já sorteou"', () => {
  beforeEach(() => seed('active', 1));

  it('participante abre o próprio convite pelo token; ninguém lista sem ser admin', async () => {
    await assertSucceeds(getDoc(doc(guest(), `invites/${TOKEN_A}`)));
    await assertFails(getDocs(collection(guest(), 'invites')));
    await assertFails(getDocs(collection(stranger(), 'invites')));
  });

  it('admin lista os convites (progresso, sem nenhum par)', async () => {
    await assertSucceeds(getDocs(collection(admin(), 'invites')));
  });

  it('participante registra que viu a rodada ATUAL', async () => {
    await assertSucceeds(updateDoc(doc(guest(), `invites/${TOKEN_A}`), { viewedRound: 1, viewedAt: serverTimestamp() }));
  });

  it('não registra rodada errada, horário falso nem muda outros campos', async () => {
    const ref = doc(guest(), `invites/${TOKEN_A}`);
    await assertFails(updateDoc(ref, { viewedRound: 2, viewedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { viewedRound: 1, viewedAt: Timestamp.fromDate(new Date(2020, 1, 1)) }));
    await assertFails(updateDoc(ref, { viewedRound: 1, viewedAt: serverTimestamp(), participantId: 'bia' }));
    await assertFails(updateDoc(ref, { shortCode: '9999' }));
  });

  it('não registra com o sorteio pausado', async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(db(ctx), 'event/current'), { status: 'paused' }));
    await assertFails(updateDoc(doc(guest(), `invites/${TOKEN_A}`), { viewedRound: 1, viewedAt: serverTimestamp() }));
  });

  it('admin logado não marca "já sorteou" no lugar de ninguém', async () => {
    await assertFails(updateDoc(doc(admin(), `invites/${TOKEN_A}`), { viewedRound: 1, viewedAt: serverTimestamp() }));
  });

  it('visitante não cria nem apaga convites', async () => {
    await assertFails(
      setDoc(doc(guest(), 'invites/NovoTokenNNNNNNNNNNNNNN'), {
        participantId: 'x',
        shortCode: '5555',
        viewedRound: 0,
        viewedAt: null,
      }),
    );
    await assertFails(deleteDoc(doc(guest(), `invites/${TOKEN_A}`)));
  });

  it('admin cria convite válido', async () => {
    await assertSucceeds(
      setDoc(doc(admin(), 'invites/NovoTokenNNNNNNNNNNNNNN'), {
        participantId: 'ana',
        shortCode: '5555',
        viewedRound: 0,
        viewedAt: null,
      }),
    );
  });
});

// ---------------------------------------------------------------------------
describe('codes — código de 4 dígitos', () => {
  beforeEach(() => seed());

  it('get por código funciona; listar não', async () => {
    await assertSucceeds(getDoc(doc(guest(), 'codes/1111')));
    await assertFails(getDocs(collection(guest(), 'codes')));
    await assertFails(getDocs(collection(admin(), 'codes')));
  });

  it('admin cria código novo, mas não sobrescreve um existente', async () => {
    await assertSucceeds(setDoc(doc(admin(), 'codes/4444'), { token: TOKEN_B }));
    await assertFails(setDoc(doc(admin(), 'codes/1111'), { token: TOKEN_B }));
  });

  it('formato inválido é recusado', async () => {
    await assertFails(setDoc(doc(admin(), 'codes/12345'), { token: TOKEN_B }));
    await assertFails(setDoc(doc(admin(), 'codes/abcd'), { token: TOKEN_B }));
  });
});

// ---------------------------------------------------------------------------
describe('participants — perfis públicos', () => {
  beforeEach(() => seed());

  it('qualquer um lê e lista (tela "Quem vai participar")', async () => {
    await assertSucceeds(getDoc(doc(guest(), 'participants/ana')));
    await assertSucceeds(getDocs(collection(guest(), 'participants')));
  });

  it('só o admin cria/edita/apaga', async () => {
    await assertFails(setDoc(doc(guest(), 'participants/novo'), person('Zé')));
    await assertFails(updateDoc(doc(guest(), 'participants/ana'), { name: 'Hacker' }));
    await assertFails(updateDoc(doc(guest(), 'participants/ana'), { gifts: ['Carro'] }));
    await assertFails(deleteDoc(doc(guest(), 'participants/ana')));
    await assertSucceeds(setDoc(doc(admin(), 'participants/novo'), person('Zé')));
    await assertSucceeds(deleteDoc(doc(admin(), 'participants/novo')));
  });

  it('foto: aceita webp/jpeg Base64 dentro do limite; recusa o resto', async () => {
    const ok = 'data:image/webp;base64,' + 'A'.repeat(50_000);
    const tooBig = 'data:image/jpeg;base64,' + 'A'.repeat(210_000);
    const png = 'data:image/png;base64,AAAA';
    const script = 'javascript:alert(1)';
    await assertSucceeds(setDoc(doc(admin(), 'participants/foto'), { ...person('Foto'), photo: ok }));
    await assertFails(setDoc(doc(admin(), 'participants/grande'), { ...person('Grande'), photo: tooBig }));
    await assertFails(setDoc(doc(admin(), 'participants/png'), { ...person('Png'), photo: png }));
    await assertFails(setDoc(doc(admin(), 'participants/js'), { ...person('Js'), photo: script }));
  });

  it('não aceita campos extras (ex.: tentar guardar token ou par no perfil)', async () => {
    await assertFails(setDoc(doc(admin(), 'participants/x'), { ...person('X'), token: TOKEN_A }));
    await assertFails(setDoc(doc(admin(), 'participants/y'), { ...person('Y'), receiverId: 'ana' }));
  });

  it('nome vazio ou muitos presentes são recusados', async () => {
    await assertFails(setDoc(doc(admin(), 'participants/v'), { ...person(''), name: '' }));
    await assertFails(
      setDoc(doc(admin(), 'participants/w'), { ...person('W'), gifts: Array.from({ length: 21 }, (_, i) => `g${i}`) }),
    );
  });
});

// ---------------------------------------------------------------------------
describe('event', () => {
  it('todos leem; só o admin escreve, com dados válidos', async () => {
    await seed('preparing', 0);
    await assertSucceeds(getDoc(doc(guest(), 'event/current')));
    await assertFails(updateDoc(doc(guest(), 'event/current'), { status: 'active' }));
    await assertFails(updateDoc(doc(stranger(), 'event/current'), { title: 'Hack' }));
    await assertSucceeds(updateDoc(doc(admin(), 'event/current'), { title: 'Natal 2026' }));
    await assertFails(updateDoc(doc(admin(), 'event/current'), { status: 'finished' }));
    await assertFails(updateDoc(doc(admin(), 'event/current'), { hacked: true }));
  });

  it('avisos: lista opcional de até 10 itens', async () => {
    await seed('preparing', 0);
    const ref = () => doc(admin(), 'event/current');
    await assertSucceeds(updateDoc(ref(), { notices: ['Quem chegar atrasado lava a louça 🍽️', 'Tio Zé, nada de pavê!'] }));
    await assertSucceeds(updateDoc(ref(), { notices: [] }));
    await assertFails(updateDoc(ref(), { notices: Array.from({ length: 11 }, (_, i) => `Aviso ${i}`) }));
    await assertFails(updateDoc(ref(), { notices: 'não é lista' }));
    await assertFails(updateDoc(doc(guest(), 'event/current'), { notices: ['Hack'] }));
  });

  it('admin cria o evento inicial', async () => {
    await assertSucceeds(setDoc(doc(admin(), 'event/current'), event('preparing', 0)));
    await assertFails(setDoc(doc(admin(), 'event/outro'), event('preparing', 0)));
  });

  it('caminhos desconhecidos são negados', async () => {
    await assertFails(setDoc(doc(admin(), 'segredos/x'), { a: 1 }));
    await assertFails(getDoc(doc(guest(), 'segredos/x')));
  });
});
