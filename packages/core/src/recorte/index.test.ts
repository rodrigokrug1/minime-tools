import { describe, expect, it } from 'vitest';
import {
  type Alca,
  aplicarProporcao,
  type Dimensoes,
  LADO_MINIMO,
  limitar,
  mover,
  proporcaoDe,
  type Retangulo,
  recorteInicial,
  redimensionar,
} from './index.js';

const IMAGEM: Dimensoes = { largura: 1000, altura: 600 };
const CENTRO: Retangulo = { x: 200, y: 100, largura: 400, altura: 300 };

const TODAS_AS_ALCAS: Alca[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

function dentroDaImagem(retangulo: Retangulo, imagem: Dimensoes): boolean {
  return (
    retangulo.x >= 0 &&
    retangulo.y >= 0 &&
    retangulo.x + retangulo.largura <= imagem.largura &&
    retangulo.y + retangulo.altura <= imagem.altura
  );
}

describe('limitar', () => {
  it('empurra para dentro sem encolher quando o tamanho cabe', () => {
    const resultado = limitar({ x: -50, y: -80, largura: 400, altura: 300 }, IMAGEM);

    expect(resultado).toEqual({ x: 0, y: 0, largura: 400, altura: 300 });
  });

  it('encolhe só quando o tamanho não cabe', () => {
    const resultado = limitar({ x: 0, y: 0, largura: 5000, altura: 5000 }, IMAGEM);

    expect(resultado).toEqual({ x: 0, y: 0, largura: 1000, altura: 600 });
  });

  it('respeita o lado mínimo', () => {
    const resultado = limitar({ x: 10, y: 10, largura: 1, altura: 1 }, IMAGEM);

    expect(resultado.largura).toBe(LADO_MINIMO);
    expect(resultado.altura).toBe(LADO_MINIMO);
  });
});

describe('recorteInicial', () => {
  it('fica centralizado e dentro da imagem', () => {
    const inicial = recorteInicial(IMAGEM);

    expect(dentroDaImagem(inicial, IMAGEM)).toBe(true);
    expect(inicial.x + inicial.largura / 2).toBeCloseTo(IMAGEM.largura / 2, 0);
    expect(inicial.y + inicial.altura / 2).toBeCloseTo(IMAGEM.altura / 2, 0);
  });

  it('aguenta imagem minúscula sem virar retângulo inválido', () => {
    const inicial = recorteInicial({ largura: 8, altura: 8 });

    expect(inicial.largura).toBeGreaterThan(0);
    expect(inicial.altura).toBeGreaterThan(0);
    expect(dentroDaImagem(inicial, { largura: 8, altura: 8 })).toBe(true);
  });
});

describe('mover', () => {
  it('desloca e para na borda em vez de sair', () => {
    expect(mover(CENTRO, 50, 50, IMAGEM)).toMatchObject({ x: 250, y: 150 });
    expect(mover(CENTRO, -9999, -9999, IMAGEM)).toMatchObject({ x: 0, y: 0 });

    const encostado = mover(CENTRO, 9999, 9999, IMAGEM);

    expect(encostado.x + encostado.largura).toBe(IMAGEM.largura);
    expect(encostado.y + encostado.altura).toBe(IMAGEM.altura);
  });

  it('não muda o tamanho ao esbarrar na borda', () => {
    const encostado = mover(CENTRO, 9999, 9999, IMAGEM);

    expect(encostado.largura).toBe(CENTRO.largura);
    expect(encostado.altura).toBe(CENTRO.altura);
  });
});

describe('redimensionar', () => {
  it('cada alça mexe só nas bordas que lhe cabem', () => {
    const direita = redimensionar(CENTRO, 'e', 100, 0, IMAGEM);

    expect(direita).toEqual({ x: 200, y: 100, largura: 500, altura: 300 });

    const topo = redimensionar(CENTRO, 'n', 0, -50, IMAGEM);

    expect(topo).toEqual({ x: 200, y: 50, largura: 400, altura: 350 });

    const canto = redimensionar(CENTRO, 'nw', -50, -50, IMAGEM);

    expect(canto).toEqual({ x: 150, y: 50, largura: 450, altura: 350 });
  });

  it('nunca inverte o retângulo, por mais que a alça passe do lado oposto', () => {
    // O erro clássico: puxar a alça esquerda para além da direita e a caixa
    // "virar do avesso", com largura negativa.
    for (const alca of TODAS_AS_ALCAS) {
      for (const [dx, dy] of [
        [9999, 9999],
        [-9999, -9999],
        [9999, -9999],
        [-9999, 9999],
      ]) {
        const resultado = redimensionar(CENTRO, alca, dx as number, dy as number, IMAGEM);

        expect(resultado.largura, `alça ${alca}`).toBeGreaterThanOrEqual(LADO_MINIMO);
        expect(resultado.altura, `alça ${alca}`).toBeGreaterThanOrEqual(LADO_MINIMO);
        expect(dentroDaImagem(resultado, IMAGEM), `alça ${alca}`).toBe(true);
      }
    }
  });

  it('não deixa a caixa escapar da imagem em nenhuma alça', () => {
    for (const alca of TODAS_AS_ALCAS) {
      for (let passo = -400; passo <= 400; passo += 80) {
        const resultado = redimensionar(CENTRO, alca, passo, passo, IMAGEM);

        expect(dentroDaImagem(resultado, IMAGEM), `alça ${alca}, passo ${passo}`).toBe(true);
      }
    }
  });

  it('mantém a proporção pedida enquanto arrasta', () => {
    for (const alca of TODAS_AS_ALCAS) {
      for (const passo of [-200, -60, 60, 200]) {
        const resultado = redimensionar(CENTRO, alca, passo, passo, IMAGEM, 1);

        // Um pixel de folga: o retângulo final é arredondado para inteiro.
        expect(
          Math.abs(resultado.largura - resultado.altura),
          `alça ${alca}, passo ${passo}`,
        ).toBeLessThanOrEqual(1);
        expect(dentroDaImagem(resultado, IMAGEM)).toBe(true);
      }
    }
  });

  it('com proporção travada, a borda oposta à alça fica parada', () => {
    // É o que faz o arrasto parecer natural: o lado que a pessoa não está
    // puxando não deve escorregar debaixo do dedo dela.
    const puxandoEsquerda = redimensionar(CENTRO, 'w', -80, 0, IMAGEM, 1);

    expect(puxandoEsquerda.x + puxandoEsquerda.largura).toBe(CENTRO.x + CENTRO.largura);

    const puxandoTopo = redimensionar(CENTRO, 'n', 0, -80, IMAGEM, 1);

    expect(puxandoTopo.y + puxandoTopo.altura).toBe(CENTRO.y + CENTRO.altura);
  });

  it('devolve pixels inteiros', () => {
    const resultado = redimensionar(CENTRO, 'se', 33.7, 12.2, IMAGEM, 16 / 9);

    for (const valor of Object.values(resultado)) {
      expect(Number.isInteger(valor)).toBe(true);
    }
  });
});

describe('aplicarProporcao', () => {
  it('troca o formato mantendo o centro', () => {
    const quadrado = aplicarProporcao(CENTRO, 1, IMAGEM);

    expect(Math.abs(quadrado.largura - quadrado.altura)).toBeLessThanOrEqual(1);
    expect(quadrado.x + quadrado.largura / 2).toBeCloseTo(CENTRO.x + CENTRO.largura / 2, 0);
    expect(quadrado.y + quadrado.altura / 2).toBeCloseTo(CENTRO.y + CENTRO.altura / 2, 0);
  });

  it('não dá salto de tamanho ao trocar de proporção', () => {
    const area = CENTRO.largura * CENTRO.altura;
    const novo = aplicarProporcao(CENTRO, 16 / 9, IMAGEM);

    expect(novo.largura * novo.altura).toBeGreaterThan(area * 0.8);
    expect(novo.largura * novo.altura).toBeLessThan(area * 1.2);
  });

  it('encolhe quando a proporção não cabe na imagem', () => {
    const estreita: Dimensoes = { largura: 100, altura: 1000 };
    const novo = aplicarProporcao({ x: 0, y: 0, largura: 100, altura: 1000 }, 16 / 9, estreita);

    expect(dentroDaImagem(novo, estreita)).toBe(true);
    expect(novo.largura).toBeLessThanOrEqual(100);
  });

  it('em proporção livre apenas mantém o retângulo válido', () => {
    expect(aplicarProporcao({ x: -10, y: -10, largura: 400, altura: 300 }, null, IMAGEM)).toEqual({
      x: 0,
      y: 0,
      largura: 400,
      altura: 300,
    });
  });
});

describe('proporcaoDe', () => {
  it('reduz à fração mais simples', () => {
    expect(proporcaoDe({ x: 0, y: 0, largura: 1920, altura: 1080 })).toBe('16:9');
    expect(proporcaoDe({ x: 0, y: 0, largura: 400, altura: 400 })).toBe('1:1');
    expect(proporcaoDe({ x: 0, y: 0, largura: 800, altura: 600 })).toBe('4:3');
  });

  it('vira decimal quando a fração fica ilegível', () => {
    // "1234:567" não diz nada a ninguém.
    expect(proporcaoDe({ x: 0, y: 0, largura: 1234, altura: 567 })).toBe('2.18:1');
  });
});
