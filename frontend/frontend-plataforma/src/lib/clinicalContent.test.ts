import { describe, expect, it } from 'vitest';
import { ApiError } from '@/services/api/errors';
import { clinicalSaveError, displayClinicalContent, parseClinicalContent } from './clinicalContent';

describe('clinicalContent — 4 blocos do prontuário (padrão Psique)', () => {
  it('lê os 4 blocos de um JSON salvo', () => {
    const raw = JSON.stringify({ evolucao: 'e', pontosImportantes: 'p', anotacoesCorriqueiras: 'a', pontosAtencao: 't' });
    expect(parseClinicalContent(raw)).toEqual({ evolucao: 'e', pontosImportantes: 'p', anotacoesCorriqueiras: 'a', pontosAtencao: 't' });
  });

  it('nota antiga em texto puro continua legível na evolução', () => {
    expect(parseClinicalContent('texto antigo').evolucao).toBe('texto antigo');
  });

  it('JSON sem nenhum bloco conhecido é tratado como texto puro, não perdido', () => {
    expect(parseClinicalContent('{"x":1}').evolucao).toBe('{"x":1}');
  });

  it('exibição omite blocos vazios e rotula os preenchidos', () => {
    const raw = JSON.stringify({ evolucao: 'e', pontosAtencao: 't' });
    expect(displayClinicalContent(raw)).toBe('Evolução da sessão\ne\n\nPontos de atenção\nt');
  });
});

describe('clinicalSaveError — recusa do Back ao salvar', () => {
  it('400: tira o nome interno do campo e troca a chave do bloco pelo rótulo da tela', () => {
    expect(clinicalSaveError(new ApiError(400, 'content: O bloco "pontosAtencao" pode ter no máximo 50000 caracteres.')))
      .toBe('O bloco "Pontos de atenção" pode ter no máximo 50000 caracteres.');
  });

  it('400 de outro campo não mostra o nome interno: fica a mensagem genérica', () => {
    expect(clinicalSaveError(new ApiError(400, 'client: Cliente não pertence a este profissional.'))).toBeNull();
  });

  it('outros erros: nada específico (a tela usa a mensagem genérica)', () => {
    expect(clinicalSaveError(new ApiError(500, 'Ocorreu um erro inesperado.'))).toBeNull();
    expect(clinicalSaveError(new TypeError('Failed to fetch'))).toBeNull();
  });
});
