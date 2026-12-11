import { describe, expect, it } from 'vitest';
import type { InviteScreen } from '../../features/participant/invite-screen';
import { TUTORIAL_STEP_IDS, TutorialContext, stepForScreen } from './tutorial-context';

describe('tutorial "Como usar": tela → passo inicial', () => {
  it('cada tela do participante abre no passo certo', () => {
    const expected: Record<InviteScreen | 'home', (typeof TUTORIAL_STEP_IDS)[number]> = {
      home: 'code',
      loading: 'code',
      offline: 'code',
      'not-found': 'code',
      error: 'code',
      confirm: 'confirm',
      waiting: 'waiting',
      ready: 'ready',
      reveal: 'ready',
      result: 'result',
      redrawn: 'redrawn',
    };
    for (const [screen, step] of Object.entries(expected)) {
      expect(stepForScreen(screen as InviteScreen | 'home'), screen).toBe(step);
    }
  });

  it('os 6 passos estão na ordem do fluxo', () => {
    expect(TUTORIAL_STEP_IDS).toEqual(['code', 'confirm', 'waiting', 'ready', 'result', 'redrawn']);
  });

  it('sem tela registrada (tela inicial) fica no passo 1; ao sair da tela volta para ele', () => {
    const ctx = new TutorialContext();
    expect(ctx.here()).toBe('code');

    let onDestroy: () => void = () => undefined;
    ctx.track(() => 'result', { onDestroy: (fn) => ((onDestroy = fn), () => undefined) });
    expect(ctx.here()).toBe('result');

    onDestroy();
    expect(ctx.here()).toBe('code');
  });
});
