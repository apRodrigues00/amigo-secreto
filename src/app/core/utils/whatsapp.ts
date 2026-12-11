import type { EventDoc } from '../models';

export function inviteLink(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/convite/${encodeURIComponent(token)}`;
}

/** Mensagem carinhosa e clara para o convite pelo WhatsApp. */
export function inviteMessage(params: {
  name: string;
  origin: string;
  token: string;
  shortCode: string;
  event: Pick<EventDoc, 'title' | 'partyDate' | 'partyPlace' | 'budget'>;
}): string {
  const { name, origin, token, shortCode, event } = params;
  const firstName = name.trim().split(/\s+/)[0] ?? name;
  const lines = [
    `🎄 Olá, ${firstName}! 🎁`,
    '',
    `Você está participando do *${event.title}*!`,
    '',
    '👉 Toque no link abaixo para descobrir quem é o seu Amigo Secreto:',
    inviteLink(origin, token),
    '',
    `Se o link não abrir, entre em ${origin.replace(/^https?:\/\//, '').replace(/\/$/, '')} e digite o seu código: *${shortCode}*`,
  ];
  const details = [
    event.partyDate.trim() && `📅 Quando: ${event.partyDate.trim()}`,
    event.partyPlace.trim() && `📍 Onde: ${event.partyPlace.trim()}`,
    event.budget.trim() && `💰 Valor sugerido: ${event.budget.trim()}`,
  ].filter(Boolean) as string[];
  if (details.length) lines.push('', ...details);
  lines.push('', 'Guarde segredo, hein? 🤫 Feliz Natal! ✨');
  return lines.join('\n');
}

/** Tem pelo menos uma sugestão de presente de verdade (ignora itens em branco). */
export function hasGifts(gifts: readonly string[] | null | undefined): boolean {
  return (gifts ?? []).some((g) => g.trim() !== '');
}

/** Lembrete para o grupo da família: quem ainda não tem sugestões de presente. */
export function missingGiftsMessage(params: { names: readonly string[]; eventTitle: string }): string {
  const names = params.names.map((n) => n.trim()).filter(Boolean);
  const title = params.eventTitle.trim() || 'Amigo Secreto';
  if (!names.length) return '';
  const one = names.length === 1;
  return [
    `🎄 *${title}* 🎁`,
    '',
    one ? 'Oi, família! Ainda falta a sugestão de presente de:' : 'Oi, família! Ainda faltam as sugestões de presente de:',
    '',
    ...names.map((n) => `• ${n}`),
    '',
    one
      ? 'Me manda 2 ou 3 ideias (pode ser no privado 😉) que eu coloco no site.'
      : 'Me mandem 2 ou 3 ideias (pode ser no privado 😉) que eu coloco no site.',
    one ? 'Assim fica mais fácil para quem tirar você! 🎅' : 'Assim fica mais fácil para quem tirar vocês! 🎅',
  ].join('\n');
}

export function whatsappUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
