import { hasGifts, inviteLink, inviteMessage, missingGiftsMessage, whatsappUrl } from './whatsapp';

describe('convite pelo WhatsApp', () => {
  const event = { title: 'Amigo Secreto da Família', partyDate: '24/12 às 19h', partyPlace: '', budget: 'R$ 100' };

  it('monta o link mágico', () => {
    expect(inviteLink('https://amigo-secreto-01.web.app/', 'Tok3n')).toBe(
      'https://amigo-secreto-01.web.app/convite/Tok3n',
    );
  });

  it('mensagem tem primeiro nome, link, código e só os detalhes preenchidos', () => {
    const msg = inviteMessage({
      name: 'Maria das Dores',
      origin: 'https://amigo-secreto-01.web.app',
      token: 'abcDEF123',
      shortCode: '4821',
      event,
    });
    expect(msg).toContain('Olá, Maria!');
    expect(msg).toContain('https://amigo-secreto-01.web.app/convite/abcDEF123');
    expect(msg).toContain('*4821*');
    expect(msg).toContain('amigo-secreto-01.web.app e digite');
    expect(msg).toContain('24/12 às 19h');
    expect(msg).toContain('R$ 100');
    expect(msg).not.toContain('Onde:');
  });

  it('codifica a mensagem para o wa.me', () => {
    expect(whatsappUrl('Olá & tchau')).toBe('https://wa.me/?text=Ol%C3%A1%20%26%20tchau');
  });
});

describe('lembrete de presentes para o grupo', () => {
  it('só conta como "tem presente" quem tem pelo menos um item preenchido', () => {
    expect(hasGifts(['Livro'])).toBe(true);
    expect(hasGifts([])).toBe(false);
    expect(hasGifts(['  ', ''])).toBe(false);
    expect(hasGifts(undefined)).toBe(false);
  });

  it('lista os nomes, um por linha, com o título da festa', () => {
    const msg = missingGiftsMessage({ names: ['Tio Zé', 'Vó Lurdes'], eventTitle: 'Natal da Família' });
    expect(msg).toContain('*Natal da Família*');
    expect(msg).toContain('Ainda faltam as sugestões de presente de:');
    expect(msg).toContain('• Tio Zé\n• Vó Lurdes');
    expect(msg).toContain('Me mandem 2 ou 3 ideias');
    expect(msg).toContain('quem tirar vocês!');
  });

  it('fala no singular quando falta só uma pessoa', () => {
    const msg = missingGiftsMessage({ names: ['Bia'], eventTitle: 'Natal' });
    expect(msg).toContain('Ainda falta a sugestão de presente de:');
    expect(msg).toContain('• Bia');
    expect(msg).toContain('Me manda 2 ou 3 ideias');
    expect(msg).toContain('quem tirar você!');
  });

  it('sem ninguém faltando não há mensagem; título vazio vira "Amigo Secreto"', () => {
    expect(missingGiftsMessage({ names: [], eventTitle: 'Natal' })).toBe('');
    expect(missingGiftsMessage({ names: ['Bia'], eventTitle: '  ' })).toContain('*Amigo Secreto*');
  });
});
