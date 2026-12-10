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
  let storage: { get: ReturnType<typeof vi.spyOn>; set: ReturnType<typeof vi.spyOn> };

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

  it('a prévia de TODOS os passos é inerte e não tem efeitos colaterais', async () => {
    const spies = setupSpies();
    const { el, fixture, click } = await renderTutorial('code');
    const before = document.activeElement;

    for (const id of TUTORIAL_STEP_IDS) {
      const frame = el.querySelector<HTMLElement>('.tutorial-frame-content')!;
      expect(frame.hasAttribute('inert'), id).toBe(true);
      expect(frame.classList.contains('pointer-events-none'), id).toBe(true);
      expect(frame.classList.contains('select-none'), id).toBe(true);
      expect(el.querySelector('.tutorial-frame-label')?.textContent).toContain('EXEMPLO — Tela ilustrativa');
      expect(frame.querySelector('app-tutorial-preview'), id).not.toBeNull();
      if (id !== 'redrawn') await click('Próximo');
    }
    await fixture.whenStable();

    expect(spies.firestoreTouched).not.toHaveBeenCalled();
    expect(spies.navigate).not.toHaveBeenCalled();
    expect(spies.navigateByUrl).not.toHaveBeenCalled();
    expect(storage.set).not.toHaveBeenCalled();
    expect(storage.get).not.toHaveBeenCalled();
    expect(spies.realSound.playChime).not.toHaveBeenCalled();
    expect(spies.realSound.unlock).not.toHaveBeenCalled();
    expect(spies.realCelebration.preload).not.toHaveBeenCalled();
    expect(spies.realCelebration.burst).not.toHaveBeenCalled();
    expect(spies.realCelebration.sparkle).not.toHaveBeenCalled();
    // o título da tela de exemplo não rouba o foco do tutorial
    expect(document.activeElement === before || !el.querySelector('.tutorial-frame')?.contains(document.activeElement)).toBe(true);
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
