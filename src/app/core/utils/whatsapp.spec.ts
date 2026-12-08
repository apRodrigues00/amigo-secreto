import { inviteLink, inviteMessage, whatsappUrl } from './whatsapp';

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
