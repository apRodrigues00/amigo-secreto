import { TUTORIAL_STEP_IDS, type TutorialStepId } from '../../core/ui/tutorial-context';

export interface TutorialStep {
  id: TutorialStepId;
  title: string;
  text: string;
  /** O que dá para treinar no exemplo deste passo. */
  tryIt: string;
}

const CONTENT: Record<TutorialStepId, Omit<TutorialStep, 'id'>> = {
  code: {
    title: 'Entrando com seu código',
    text: 'O mais fácil é tocar no link que chegou pelo WhatsApp. Se preferir, digite aqui os 4 números do seu código, que também estão na mensagem.',
    tryIt: 'digite 1225 no campo do exemplo, ou toque em “Preencher exemplo” e depois em “Entrar”.',
  },
  confirm: {
    title: 'Confirmando quem é você',
    text: 'Confira a foto e o nome que aparecem na tela. Se for você mesmo, toque no botão verde “Sim, sou eu!”.',
    tryIt: 'toque em “Sim, sou eu!” ou em “Não sou eu” e veja o que acontece.',
  },
  waiting: {
    title: 'Aguardando o sorteio',
    text: 'Agora é só esperar: quem organiza ainda vai liberar o sorteio, e a tela muda sozinha. Enquanto isso, veja quem vai participar e os recados da festa.',
    tryIt: 'role o exemplo para ler os recados da festa e ver quem vai participar.',
  },
  ready: {
    title: 'Abrindo o presente',
    text: 'Chegou a hora! Dê um toque na caixa de presente, ou no botão “Abrir meu Amigo Secreto”, para descobrir quem você tirou.',
    tryIt: 'toque na caixa de presente do exemplo para abrir!',
  },
  result: {
    title: 'Vendo seu amigo e os presentes',
    text: 'Aparece quem você tirou e as sugestões de presente dessa pessoa. Toque em “Esconder nome” para ninguém espiar e em “Toque para mostrar” para ver de novo.',
    tryIt: 'toque em “Esconder nome” e depois em “Toque para mostrar” para ver de novo.',
  },
  redrawn: {
    title: 'Se o sorteio for refeito',
    text: 'Se alguém entrar ou sair de última hora, o sorteio é feito de novo. Fique tranquilo: é só tocar no botão para sortear o seu novo Amigo Secreto.',
    tryIt: 'toque em “Sortear meu novo Amigo Secreto” e depois abra o presente.',
  },
};

export const TUTORIAL_STEPS: readonly TutorialStep[] = TUTORIAL_STEP_IDS.map((id) => ({ id, ...CONTENT[id] }));
export const TUTORIAL_TOTAL = TUTORIAL_STEPS.length;

/** Posição (0..5) de um passo; desconhecido → primeiro passo. */
export function stepIndex(id: TutorialStepId): number {
  return Math.max(0, TUTORIAL_STEPS.findIndex((s) => s.id === id));
}

/** Próximo passo; no último, `null` = fechar o tutorial. */
export function nextIndex(index: number): number | null {
  return index >= TUTORIAL_TOTAL - 1 ? null : Math.max(0, index + 1);
}

/** Passo anterior (fica no primeiro). */
export function prevIndex(index: number): number {
  return Math.min(TUTORIAL_TOTAL - 1, Math.max(0, index - 1));
}
