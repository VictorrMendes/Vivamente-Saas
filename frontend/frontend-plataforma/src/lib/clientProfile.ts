/** Iniciais para o avatar: as duas primeiras palavras do nome. */
export function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('');
}

/** Idade em anos a partir de uma data de nascimento `YYYY-MM-DD`; null se não houver data ou for futura. */
export function ageFrom(birthDate: string | undefined, today = new Date()): number | null {
  if (!birthDate) return null;
  const [year, month, day] = birthDate.split('-').map(Number);
  const birthdayPassed = today.getMonth() + 1 > month! || (today.getMonth() + 1 === month! && today.getDate() >= day!);
  const years = today.getFullYear() - year! - (birthdayPassed ? 0 : 1);
  return years >= 0 ? years : null;
}

/** Link `tel:` com o código do Brasil (+55) quando o número vem só com DDD. */
export function phoneHref(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `tel:+${digits.length <= 11 ? '55' : ''}${digits}`;
}

/** Dia e mês curto ("25", "set") para o bloco de data das listas de consulta. */
export function dayParts(iso: string) {
  const date = new Date(iso);
  return {
    day: String(date.getDate()).padStart(2, '0'),
    month: new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(date).replace('.', ''),
  };
}
