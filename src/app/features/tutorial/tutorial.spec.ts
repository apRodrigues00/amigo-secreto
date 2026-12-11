import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PARTICIPANT_DB } from '../../core/firebase/participant-firebase';
import { Celebration } from '../../core/ui/celebrate';
import { SoundService } from '../../core/ui/sound.service';
import { TUTORIAL_STEP_IDS, type TutorialStepId } from '../../core/ui/tutorial-context';
import { Tutorial } from './tutorial';
import { TutorialPreview } from './tutorial-preview';
import { TUTORIAL_STEPS, TUTORIAL_TOTAL, nextIndex, prevIndex, stepIndex } from './tutorial-steps';

describe('passos do tutorial', () => {
  it('são 6, na ordem do fluxo, com título e texto', () => {
    expect(TUTORIAL_TOTAL).toBe(6);
    expect(TUTORIAL_STEPS.map((s) => s.id)).toEqual([...TUTORIAL_STEP_IDS]);
    for (const s of TUTORIAL_STEPS) {
      expect(s.title.length).toBeGreaterThan(5);
      expect(s.text.length).toBeGreaterThan(20);
    }
  });

  it('navegação livre respeita os limites 1..6 e o último passo fecha', () => {
    expect(stepIndex('code')).toBe(0);
    expect(stepIndex('redrawn')).toBe(5);
    expect(prevIndex(0)).toBe(0);
    expect(prevIndex(3)).toBe(2);
    expect(nextIndex(0)).toBe(1);
    expect(nextIndex(4)).toBe(5);
    expect(nextIndex(5)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
/** Serviços "reais" vigiados: a prévia NUNCA pode chegar até eles. */
function setupSpies() {
  const realSound = { enabled: () => false, toggle: vi.fn(), unlock: vi.fn(), playChime: vi.fn() };
  const realCelebration = { preload: vi.fn(), burst: vi.fn(), sparkle: vi.fn() };
  const firestoreTouched = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: SoundService, useValue: realSound },
      { provide: Celebration, useValue: realCelebration },
      {
        provide: PARTICIPANT_DB,
        useFactory: () => {
          firestoreTouched();
          throw new Error('a prévia não pode usar o Firestore');
        },
      },
    ],
  });
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigate');
  const navigateByUrl = vi.spyOn(router, 'navigateByUrl');
  return { realSound, realCelebration, firestoreTouched, navigate, navigateByUrl };
}

async function renderTutorial(here: TutorialStepId) {
  const fixture = TestBed.createComponent(Tutorial);
  fixture.componentRef.setInput('here', here);
  const closed = vi.fn();
  fixture.componentInstance.closed.subscribe(closed);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('.tutorial-foot button, .tutorial-close')].find((b) =>
      b.textContent?.includes(text),
    )!;
  const click = async (text: string) => {
    button(text).click();
    await fixture.whenStable();
  };
  return { fixture, el, closed, button, click };
}

describe('Tutorial (modal)', () => {
  let storage: StorageSpies;

  beforeEach(() => {
    storage = { get: vi.spyOn(Storage.prototype, 'getItem'), set: vi.spyOn(Storage.prototype, 'setItem') };
  });

  afterEach(() => vi.restoreAllMocks());

  it('abre no passo da tela atual, com o selo "Você está aqui"', async () => {
    setupSpies();
    const { el } = await renderTutorial('ready');
    expect(el.querySelector('.tutorial-progress')?.textContent).toContain('Passo 4 de 6');
    expect(el.querySelector('.tutorial-title')?.textContent).toContain('Abrindo o presente');
    expect(el.querySelector('.tutorial-here')?.textContent).toContain('Você está aqui');
  });

  it('navega livremente: Próximo/Anterior, limites e "Entendi, voltar" fecha', async () => {
    setupSpies();
    const { el, closed, button, click } = await renderTutorial('code');
    expect(button('Anterior').disabled).toBe(true);

    await click('Próximo');
    expect(el.querySelector('.tutorial-progress')?.textContent).toContain('Passo 2 de 6');
    expect(el.querySelector('.tutorial-here')).toBeNull(); // não é a tela em que a pessoa está

    await click('Anterior');
    expect(el.querySelector('.tutorial-progress')?.textContent).toContain('Passo 1 de 6');
    expect(el.querySelector('.tutorial-here')).not.toBeNull();

    for (let i = 0; i < 5; i++) await click('Próximo');
    expect(el.querySelector('.tutorial-progress')?.textContent).toContain('Passo 6 de 6');
    expect(button('Próximo')).toBeUndefined();
    expect(closed).not.toHaveBeenCalled();

    await click('Entendi, voltar');
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('fecha pelo botão "Fechar" e pela tecla Esc', async () => {
    setupSpies();
    const a = await renderTutorial('waiting');
    await a.click('Fechar');
    expect(a.closed).toHaveBeenCalledTimes(1);

    TestBed.resetTestingModule();
    setupSpies();
    const b = await renderTutorial('waiting');
    const dialog = b.el.querySelector('dialog')!;
    dialog.dispatchEvent(new Event('cancel', { cancelable: true })); // o que o navegador dispara no Esc
    await b.fixture.whenStable();
    expect(b.closed).toHaveBeenCalledTimes(1);
  });

  it('trava a rolagem do fundo enquanto está aberto', async () => {
    setupSpies();
    const { fixture } = await renderTutorial('code');
    expect(document.documentElement.classList.contains('scroll-locked')).toBe(true);
    fixture.destroy();
    expect(document.documentElement.classList.contains('scroll-locked')).toBe(false);
  });

  it('a moldura é de TREINO (interativa, com selo claro) e percorrer os 6 passos não tem efeitos colaterais', async () => {
    const spies = setupSpies();
    const { el, fixture, click } = await renderTutorial('code');

    for (const id of TUTORIAL_STEP_IDS) {
      const frame = el.querySelector<HTMLElement>('.tutorial-frame-content')!;
      expect(frame.hasAttribute('inert'), id).toBe(false);
      expect(frame.getAttribute('aria-hidden'), id).toBeNull();
      expect(frame.classList.contains('pointer-events-none'), id).toBe(false);
      const label = el.querySelector('.tutorial-frame-label')?.textContent ?? '';
      expect(label).toContain('MODO TREINO');
      expect(label).toContain('Pode tocar e testar à vontade! Nada aqui altera o sorteio real.');
      expect(label).toContain('Reiniciar exemplo');
      expect(el.querySelector('.tutorial-try')?.textContent).toContain('Experimente');
      // a navegação do guia fica FORA da moldura de treino
      expect(el.querySelector('.tutorial-frame')?.contains(el.querySelector('.tutorial-foot'))).toBe(false);
      expect(frame.querySelector('app-tutorial-preview'), id).not.toBeNull();
      if (id !== 'redrawn') await click('Próximo');
    }
    await fixture.whenStable();
    expectNoSideEffects(spies, storage);
  });
});

// ---------------------------------------------------------------------------
type Spies = ReturnType<typeof setupSpies>;
type StorageSpies = { get: ReturnType<typeof vi.spyOn>; set: ReturnType<typeof vi.spyOn> };

function expectNoSideEffects(spies: Spies, storage: StorageSpies) {
  expect(spies.firestoreTouched).not.toHaveBeenCalled();
  expect(spies.navigate).not.toHaveBeenCalled();
  expect(spies.navigateByUrl).not.toHaveBeenCalled();
  expect(storage.set).not.toHaveBeenCalled();
  expect(storage.get).not.toHaveBeenCalled();
  expect(spies.realSound.toggle).not.toHaveBeenCalled();
  expect(spies.realSound.playChime).not.toHaveBeenCalled();
  expect(spies.realSound.unlock).not.toHaveBeenCalled();
  expect(spies.realCelebration.preload).not.toHaveBeenCalled();
  expect(spies.realCelebration.burst).not.toHaveBeenCalled();
  expect(spies.realCelebration.sparkle).not.toHaveBeenCalled();
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Modo treino (tocar e testar dentro da moldura)', () => {
  let storage: StorageSpies;
  let spies: Spies;

  beforeEach(() => {
    storage = { get: vi.spyOn(Storage.prototype, 'getItem'), set: vi.spyOn(Storage.prototype, 'setItem') };
    // "reduzir movimento": animações curtas e nenhum confete (o treino respeita a preferência)
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
    spies = setupSpies();
  });

  afterEach(() => {
    expectNoSideEffects(spies, storage);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function open(here: TutorialStepId) {
    const t = await renderTutorial(here);
    const frame = () => t.el.querySelector<HTMLElement>('.tutorial-frame-content')!;
    const text = () => frame().textContent ?? '';
    const tap = async (label: string, root: ParentNode = frame()) => {
      const target = [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(label));
      expect(target, label).toBeDefined();
      target!.click();
      await t.fixture.whenStable();
    };
    return { ...t, frame, text, tap };
  }

  it('passo 1: código errado avisa, "Preencher exemplo" + "Entrar" dá os parabéns, sem sair da página', async () => {
    const t = await open('code');
    expect(t.text()).toContain('Experimente digitar 1225');

    const field = t.frame().querySelector<HTMLInputElement>('input')!;
    field.value = '9999';
    field.dispatchEvent(new Event('input'));
    await sleep(450);
    await t.fixture.whenStable();
    expect(t.text()).toContain('Não encontramos esse código');

    await t.tap('Preencher exemplo');
    expect(t.frame().querySelector<HTMLInputElement>('input')!.value).toBe('1225');
    await t.tap('Entrar');
    await sleep(450);
    await t.fixture.whenStable();
    expect(t.text()).toContain('Muito bem!');
    expect(t.text()).toContain('isso abriria a confirmação do seu nome');
    expect(document.activeElement?.classList.contains('practice-feedback')).toBe(true);

    await t.tap('Testar de novo');
    expect(t.text()).not.toContain('Muito bem!');
    expect(t.frame().querySelector<HTMLInputElement>('input')!.value).toBe('');
  });

  it('passo 2: "Sim, sou eu!" e "Não sou eu" respondem com carinho e dá para testar de novo', async () => {
    const t = await open('confirm');
    expect(t.text()).toContain('Papai Noel');

    await t.tap('Sim, sou eu!');
    expect(t.text()).toContain('Ótimo!');
    await t.tap('Testar de novo');
    expect(t.text()).toContain('É você?');

    await t.tap('Não sou eu');
    expect(t.text()).toContain('Tudo bem!');
    expect(t.text()).toContain('voltaria para digitar o seu código');
  });

  it('passo 4: tocar no presente abre de verdade, revela a Rena Rodolfo e "Fechar e testar de novo" repete', async () => {
    const t = await open('ready');
    t.frame().querySelector<HTMLButtonElement>('.giftbox')!.click();
    await t.fixture.whenStable();
    await sleep(500);
    await t.fixture.whenStable();

    expect(t.text()).toContain('Você conseguiu!');
    expect(t.text()).toContain('Rena Rodolfo');
    expect(t.text()).toContain('Meias vermelhas quentinhas');
    expect(document.querySelector('.practice-confetti')).toBeNull(); // reduzir movimento: sem confete

    await t.tap('Fechar e testar de novo');
    expect(t.text()).toContain('Abrir meu Amigo Secreto');
    expect(t.text()).not.toContain('Você conseguiu!');
  });

  it('passo 5: "Esconder nome" e "Toque para mostrar" funcionam no exemplo', async () => {
    const t = await open('result');
    expect(t.text()).toContain('Rena Rodolfo');

    await t.tap('Esconder nome');
    expect(t.text()).toContain('Toque para mostrar quem você tirou');
    expect(t.frame().querySelector('.result-name')).toBeNull(); // nome escondido dos curiosos

    await t.tap('Toque para mostrar');
    expect(t.frame().querySelector('.result-name')?.textContent).toContain('Rena Rodolfo');
  });

  it('passo 6: "Sortear meu novo Amigo Secreto" leva à caixa de presente e ao novo resultado', async () => {
    const t = await open('redrawn');
    await t.tap('Sortear meu novo Amigo Secreto');
    expect(t.text()).toContain('Abrir meu Amigo Secreto');

    await t.tap('Abrir meu Amigo Secreto');
    await sleep(500);
    await t.fixture.whenStable();
    expect(t.text()).toContain('Você conseguiu!');
    expect(t.text()).toContain('Rena Rodolfo');
  });

  it('"Reiniciar exemplo" e a troca de passo deixam o treino limpo', async () => {
    const t = await open('confirm');
    await t.tap('Sim, sou eu!');
    expect(t.text()).toContain('Ótimo!');

    await t.tap('Reiniciar exemplo', t.el.querySelector('.tutorial-frame-label')!);
    expect(t.text()).toContain('É você?');

    await t.tap('Não sou eu');
    await t.click('Próximo');
    await t.click('Anterior');
    expect(t.text()).toContain('É você?'); // voltou limpo, sem a resposta anterior
  });

  it('o som do treino liga só ali, sem gravar no aparelho', async () => {
    const t = await open('ready');
    await t.tap('Ligar som');
    expect(t.text()).toContain('Desligar som');
    await t.click('Próximo');
    await t.click('Anterior');
    expect(t.text()).toContain('Ligar som'); // exemplo novo: desligado de novo
  });

  it('Esc continua fechando, mesmo com o foco dentro do exemplo', async () => {
    const t = await open('code');
    t.frame().querySelector<HTMLInputElement>('input')!.focus();
    t.el.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await t.fixture.whenStable();
    expect(t.closed).toHaveBeenCalledTimes(1);
  });
});

describe('TutorialPreview (telas reais com personagens fictícios)', () => {
  afterEach(() => vi.restoreAllMocks());

  async function preview(step: TutorialStepId) {
    setupSpies();
    const fixture = TestBed.createComponent(TutorialPreview);
    fixture.componentRef.setInput('step', step);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('mostra cada tela real com os personagens natalinos', async () => {
    expect(await preview('code')).toContain('Digite o seu código de 4 números');
    TestBed.resetTestingModule();
    expect(await preview('confirm')).toContain('Papai Noel');
    TestBed.resetTestingModule();
    const waiting = await preview('waiting');
    expect(waiting).toContain('Quem vai participar (5)');
    expect(waiting).toContain('Quem comer o último biscoito lava a louça!');
    TestBed.resetTestingModule();
    expect(await preview('ready')).toContain('Abrir meu Amigo Secreto');
    TestBed.resetTestingModule();
    const result = await preview('result');
    expect(result).toContain('Rena Rodolfo');
    expect(result).toContain('Meias vermelhas quentinhas');
    expect(result).not.toContain('Toque para mostrar'); // já aparece revelado
    TestBed.resetTestingModule();
    expect(await preview('redrawn')).toContain('O sorteio foi refeito!');
  });
});
