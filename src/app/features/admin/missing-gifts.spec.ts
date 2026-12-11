import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../shared/ui/toast';
import { MissingGifts, type GiftsPerson } from './missing-gifts';

const PEOPLE: GiftsPerson[] = [
  { id: 'a', name: 'Vó Lurdes', gifts: [] },
  { id: 'b', name: 'Bia', gifts: ['Livro'] },
  { id: 'c', name: 'Tio Zé', gifts: ['  '] },
];

describe('MissingGifts (lembrete de presentes no painel)', () => {
  let writeText: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  });

  afterEach(() => vi.restoreAllMocks());

  async function render(people: GiftsPerson[]) {
    const fixture = TestBed.createComponent(MissingGifts);
    fixture.componentRef.setInput('people', people);
    fixture.componentRef.setInput('eventTitle', 'Natal da Família');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement;
    return { fixture, el, button };
  }

  it('lista só quem não tem presentes (itens em branco não contam), em ordem alfabética', async () => {
    const { el } = await render(PEOPLE);
    expect(el.textContent).toContain('Ainda sem sugestões de presente (2)');
    expect([...el.querySelectorAll('.missing-gifts-names li')].map((li) => li.textContent?.trim())).toEqual([
      'Tio Zé',
      'Vó Lurdes',
    ]);
    expect(el.querySelector('.missing-gifts-message')?.textContent).toContain('• Tio Zé\n• Vó Lurdes');
  });

  it('copia a mensagem pronta e também só os nomes', async () => {
    const toast = vi.spyOn(TestBed.inject(ToastService), 'show');
    const { button, fixture } = await render(PEOPLE);

    button('Copiar mensagem').click();
    await fixture.whenStable();
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('*Natal da Família*'));
    expect(writeText.mock.lastCall?.[0]).toContain('• Tio Zé\n• Vó Lurdes');
    expect(toast).toHaveBeenLastCalledWith(expect.stringContaining('Mensagem copiada'), 'success');

    button('Copiar só os nomes').click();
    await fixture.whenStable();
    expect(writeText).toHaveBeenLastCalledWith('Tio Zé\nVó Lurdes');
  });

  it('abre o WhatsApp com a mensagem (a pessoa escolhe o grupo)', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const { button } = await render(PEOPLE);
    button('Enviar no WhatsApp').click();
    const url = open.mock.calls[0][0] as string;
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toContain('• Vó Lurdes');
  });

  it('com todo mundo em dia, só comemora (sem botões)', async () => {
    const { el } = await render([{ id: 'b', name: 'Bia', gifts: ['Livro'] }]);
    expect(el.textContent).toContain('Todo mundo já tem sugestões de presente cadastradas!');
    expect(el.querySelectorAll('button')).toHaveLength(0);
  });
});
