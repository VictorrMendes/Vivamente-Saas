import { describe, expect, it } from 'vitest';
import { photoCrop, photoFileProblem } from './photo';

describe('photoFileProblem', () => {
  it('aceita JPEG, PNG e WebP até 10 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(photoFileProblem({ type, size: 1024 })).toBeNull();
    }
    expect(photoFileProblem({ type: 'image/jpeg', size: 10 * 1024 * 1024 })).toBeNull();
  });

  it('recusa SVG, GIF, outros tipos e arquivos grandes demais', () => {
    for (const type of ['image/svg+xml', 'image/gif', 'application/pdf', '']) {
      expect(photoFileProblem({ type, size: 1024 })).toContain('JPEG, PNG ou WebP');
    }
    expect(photoFileProblem({ type: 'image/png', size: 10 * 1024 * 1024 + 1 })).toContain('10 MB');
  });
});

describe('photoCrop', () => {
  it('recorta o centro no formato 4:5 e reduz ao máximo de 480x600', () => {
    // paisagem 4000x3000: usa a altura toda, largura = 3000 * 0.8 = 2400, centrada
    expect(photoCrop(4000, 3000)).toEqual({ sx: 800, sy: 0, sw: 2400, sh: 3000, w: 480, h: 600 });
    // retrato 3000x4000: usa a largura toda, altura = 3000 / 0.8 = 3750, centrada
    expect(photoCrop(3000, 4000)).toEqual({ sx: 0, sy: 125, sw: 3000, sh: 3750, w: 480, h: 600 });
  });

  it('não amplia imagem pequena e mantém a proporção', () => {
    const crop = photoCrop(200, 250);
    expect(crop).toMatchObject({ sx: 0, sy: 0, sw: 200, sh: 250, w: 200, h: 250 });
  });
});
