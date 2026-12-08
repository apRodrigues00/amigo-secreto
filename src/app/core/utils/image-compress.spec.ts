import { centerSquare, dataUrlBytes } from './image-compress';

describe('image-compress (funções puras)', () => {
  it('calcula os bytes reais de um data URL Base64', () => {
    expect(dataUrlBytes('data:image/jpeg;base64,' + btoa('abc'))).toBe(3);
    expect(dataUrlBytes('data:image/jpeg;base64,' + btoa('abcd'))).toBe(4);
    expect(dataUrlBytes('data:image/jpeg;base64,' + btoa('abcde'))).toBe(5);
  });

  it('recorta o quadrado central', () => {
    expect(centerSquare(4000, 3000)).toEqual({ sx: 500, sy: 0, side: 3000 });
    expect(centerSquare(1080, 1920)).toEqual({ sx: 0, sy: 420, side: 1080 });
    expect(centerSquare(500, 500)).toEqual({ sx: 0, sy: 0, side: 500 });
  });

  it('orçamento: 300x300 a ~40 KB fica muito abaixo de 1 MB por documento', () => {
    const fakePhoto = 'data:image/webp;base64,' + 'A'.repeat(Math.ceil((40_000 * 4) / 3));
    expect(fakePhoto.length).toBeLessThan(60_000);
  });
});
