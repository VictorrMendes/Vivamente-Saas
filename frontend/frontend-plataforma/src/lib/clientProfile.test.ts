import { describe, expect, it } from 'vitest';
import { ageFrom, dayParts, initialsOf, phoneHref } from './clientProfile';

describe('initialsOf', () => {
  it('usa as duas primeiras palavras, em maiúsculas', () => {
    expect(initialsOf('maria souza lima')).toBe('MS');
    expect(initialsOf('  ana ')).toBe('A');
    expect(initialsOf('')).toBe('');
  });
});

describe('ageFrom', () => {
  const today = new Date(2026, 8, 24); // 24/09/2026

  it('conta o aniversário só depois que ele passa', () => {
    expect(ageFrom('1991-09-24', today)).toBe(35); // faz 35 hoje
    expect(ageFrom('1991-09-25', today)).toBe(34); // amanhã
    expect(ageFrom('1991-01-01', today)).toBe(35);
  });

  it('sem data ou data no futuro: null', () => {
    expect(ageFrom(undefined, today)).toBeNull();
    expect(ageFrom('2030-01-01', today)).toBeNull();
  });
});

describe('phoneHref', () => {
  it('acrescenta +55 quando o número vem só com DDD e mantém quando já tem o código do país', () => {
    expect(phoneHref('(11) 98888-1111')).toBe('tel:+5511988881111');
    expect(phoneHref('+55 11 98888-1111')).toBe('tel:+5511988881111');
  });
});

describe('dayParts', () => {
  it('dia com dois dígitos e mês curto em português, sem ponto', () => {
    const { day, month } = dayParts(new Date(2026, 8, 5, 12).toISOString());
    expect(day).toBe('05');
    expect(month).toBe('set');
  });
});
