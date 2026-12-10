import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SimulatedInviteStore } from './simulated-invite.store';
import { FICTIONAL_CAST, SimulationEngine } from './simulation-engine';

function setup() {
  TestBed.configureTestingModule({ providers: [provideRouter([]), SimulationEngine, SimulatedInviteStore] });
  const engine = TestBed.inject(SimulationEngine);
  const store = TestBed.inject(SimulatedInviteStore);
  engine.load('fictional', FICTIONAL_CAST);
  return { engine, store };
}

describe('SimulationEngine (sandbox em memória)', () => {
  beforeEach(() => localStorage.clear());

  it('começa com 5 personagens fictícios, códigos únicos e nada sorteado', () => {
    const { engine } = setup();
    const people = engine.people();
    expect(people).toHaveLength(5);
    expect(new Set(people.map((p) => p.shortCode)).size).toBe(5);
    expect(people.every((p) => /^[1-9]\d{3}$/.test(p.shortCode))).toBe(true);
    expect(engine.event()).toMatchObject({ status: 'preparing', round: 0 });
  });

  it('sorteio simulado passa pela mesma validação e incrementa a rodada', async () => {
    const { engine } = setup();
    const report = await engine.draw('start');
    expect(report.ok).toBe(true);
    expect(report.total).toBe(5);
    expect(engine.event()).toMatchObject({ status: 'active', round: 1 });
    // cada pessoa tem exatamente um par, ninguém tirou a si mesmo
    const receivers = engine.people().map((p) => engine.drawOf(p.token)!.receiverId);
    expect(new Set(receivers).size).toBe(5);
    engine.people().forEach((p, i) => expect(receivers[i]).not.toBe(p.id));
    expect(engine.lastDraw()?.kind).toBe('start');
  });

  it('com menos de 3 pessoas o sorteio é recusado e nada muda', async () => {
    const { engine } = setup();
    engine.load('clone', [
      { name: 'A', photo: null, gifts: [] },
      { name: 'B', photo: null, gifts: [] },
    ]);
    const report = await engine.draw('start');
    expect(report.failure).toBe('min-participants');
    expect(engine.event()).toMatchObject({ status: 'preparing', round: 0 });
  });

  it('adicionar ou remover com sorteio ativo pausa (como no app real)', async () => {
    const { engine } = setup();
    await engine.draw('start');
    engine.addFictional();
    expect(engine.event().status).toBe('paused');
    expect(engine.total()).toBe(6);

    await engine.draw('redo');
    expect(engine.event()).toMatchObject({ status: 'active', round: 2 });
    engine.remove(engine.people()[0].id);
    expect(engine.event().status).toBe('paused');
    expect(engine.total()).toBe(5);
  });

  it('"Reiniciar simulação" volta ao zero com a mesma base', async () => {
    const { engine } = setup();
    await engine.draw('start');
    engine.addFictional();
    engine.restart();
    expect(engine.total()).toBe(5);
    expect(engine.event()).toMatchObject({ status: 'preparing', round: 0 });
    expect(engine.lastDraw()).toBeNull();
    expect(engine.people().every((p) => engine.drawOf(p.token) === null)).toBe(true);
  });

  it('a cópia dos participantes usa só nome, foto e presentes (sem IDs reais)', () => {
    const { engine } = setup();
    engine.load('clone', [{ name: 'Vó Lurdes', photo: 'data:image/webp;base64,AAAA', gifts: ['Tricô'] }]);
    const [p] = engine.people();
    expect(p).toMatchObject({ name: 'Vó Lurdes', photo: 'data:image/webp;base64,AAAA', gifts: ['Tricô'], viewedRound: 0 });
    expect(p.id.startsWith('sim-')).toBe(true);
    expect(p.token.startsWith('sim-')).toBe(true);
  });

  it('mural: autor real aponta para a pessoa copiada; sem correspondência vira aviso geral', () => {
    const { engine, store } = setup();
    const details = {
      title: 'Natal',
      partyDate: '',
      partyPlace: '',
      budget: '',
      notices: [
        'Tudo na conta do Piau!!!',
        { id: 'n1', text: 'Eu pago a cerveja!', authorParticipantId: 'real-santinho' },
        { id: 'n2', text: 'Cadê meu latão?', authorParticipantId: 'real-que-saiu' },
      ],
    };
    engine.load('clone', [{ name: 'Tio Santinho', photo: null, gifts: [], sourceId: 'real-santinho' }], details);
    const [santinho] = engine.people();
    expect(store.notices().map((n) => n.authorParticipantId)).toEqual([null, santinho.id, null]);
    expect(store.noticeAuthors().get(santinho.id)?.name).toBe('Tio Santinho');

    engine.load('fictional', FICTIONAL_CAST, details);
    expect(store.notices().every((n) => n.authorParticipantId === null)).toBe(true);
  });

  it('mural: autor removido na simulação some do mapa (a tela mostra como aviso geral)', () => {
    const { engine, store } = setup();
    engine.load('clone', [{ name: 'Dé', photo: null, gifts: [], sourceId: 'real-de' }], {
      title: 'Natal',
      partyDate: '',
      partyPlace: '',
      budget: '',
      notices: [{ id: 'n1', text: 'Um latão para o Dé', authorParticipantId: 'real-de' }],
    });
    const [de] = engine.people();
    engine.remove(de.id);
    expect(store.notices()[0].authorParticipantId).toBe(de.id);
    expect(store.noticeAuthors().has(de.id)).toBe(false);
  });
});

describe('SimulatedInviteStore (telas reais do participante, dados simulados)', () => {
  beforeEach(() => localStorage.clear());

  it('percorre o fluxo completo: código → É você? → espera → presente → resultado → refeito', async () => {
    const { engine, store } = setup();
    const ana = engine.people()[0];

    // entrada pelo código (ou link) → "Olá, [Nome]! É você?"
    expect(store.stage()).toBe('entry');
    store.open(engine.byCode(ana.shortCode)!.token);
    expect(store.stage()).toBe('flow');
    expect(store.screen()).toBe('confirm');
    expect(store.meData()?.name).toBe(ana.name);

    // confirmou → sorteio ainda não começou
    store.confirmIdentity();
    expect(store.view()).toEqual({ screen: 'waiting', waitingReason: 'preparing' });
    expect(store.everyone()).toHaveLength(5);

    // sorteio iniciado → caixa de presente
    await engine.draw('start');
    expect(store.screen()).toBe('ready');

    // abriu o presente → animação → resultado com o amigo secreto
    await store.startReveal();
    expect(store.screen()).toBe('reveal');
    store.finishReveal();
    expect(store.screen()).toBe('result');
    expect(store.justRevealed()).toBe(true);
    const friendId = engine.drawOf(ana.token)!.receiverId;
    expect(store.receiverData()?.name).toBe(engine.byId(friendId)!.name);
    expect(engine.viewedCount()).toBe(1);

    // pausado → "estamos ajustando"
    engine.pause();
    expect(store.view()).toEqual({ screen: 'waiting', waitingReason: 'adjusting' });

    // refeito → alerta "O sorteio foi refeito!" → confirma → presente de novo
    await engine.draw('redo');
    expect(store.screen()).toBe('redrawn');
    store.ackRedraw();
    expect(store.screen()).toBe('ready');
  });

  it('"Não sou eu" volta para o código, e a confirmação fica só na memória', () => {
    const { engine, store } = setup();
    const p = engine.people()[1];
    store.open(p.token);
    store.confirmIdentity();
    store.open(p.token);
    expect(store.screen()).not.toBe('confirm'); // lembrado nesta simulação

    store.rejectIdentity();
    expect(store.stage()).toBe('entry');
    expect(store.notice()).toContain('Digite o seu código');
    expect(localStorage.length).toBe(0); // nada salvo no aparelho
  });

  it('pessoa removida enquanto via a tela → "não encontramos" e o botão volta ao código', () => {
    const { engine, store } = setup();
    const p = engine.people()[2];
    store.open(p.token);
    engine.remove(p.id);
    expect(store.screen()).toBe('not-found');
    store.goHome();
    expect(store.stage()).toBe('entry');
  });

  it('não marca "já sorteou" fora da rodada atual (mesma regra do servidor)', async () => {
    const { engine } = setup();
    const p = engine.people()[0];
    expect(() => engine.markViewed(p.token, 1)).toThrow();
    await engine.draw('start');
    engine.markViewed(p.token, 1);
    expect(engine.byToken(p.token)?.viewedRound).toBe(1);
  });
});
