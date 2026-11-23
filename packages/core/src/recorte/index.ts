/**
 * Geometria do recorte de imagem.
 *
 * Tudo aqui é aritmética pura sobre retângulos, sem DOM e sem canvas: a ilha
 * cuida de ponteiro e de pixel, e esta parte cuida de onde a caixa pode estar.
 * É o pedaço que dá para provar sem abrir navegador, e é onde moram os erros
 * chatos — alça que inverte o retângulo, caixa que escapa da imagem, proporção
 * que some depois de dois arrastos.
 */

export type Retangulo = {
  x: number;
  y: number;
  largura: number;
  altura: number;
};

export type Dimensoes = {
  largura: number;
  altura: number;
};

export type Alca = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/** Lado mínimo do recorte, em pixels da imagem. */
export const LADO_MINIMO = 16;

export const PROPORCOES = {
  livre: null,
  '1:1': 1,
  '4:3': 4 / 3,
  '3:2': 3 / 2,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
} as const;

export type NomeDeProporcao = keyof typeof PROPORCOES;

function entre(valor: number, minimo: number, maximo: number): number {
  return Math.min(Math.max(valor, minimo), maximo);
}

/** Arredonda para pixel inteiro: meio pixel de recorte não existe no destino. */
function inteiro(retangulo: Retangulo): Retangulo {
  return {
    x: Math.round(retangulo.x),
    y: Math.round(retangulo.y),
    largura: Math.round(retangulo.largura),
    altura: Math.round(retangulo.altura),
  };
}

/**
 * Empurra o retângulo para dentro da imagem sem mudar o tamanho dele, e só
 * encolhe quando o tamanho não couber de jeito nenhum.
 */
export function limitar(retangulo: Retangulo, imagem: Dimensoes): Retangulo {
  const largura = entre(retangulo.largura, LADO_MINIMO, imagem.largura);
  const altura = entre(retangulo.altura, LADO_MINIMO, imagem.altura);

  return inteiro({
    x: entre(retangulo.x, 0, imagem.largura - largura),
    y: entre(retangulo.y, 0, imagem.altura - altura),
    largura,
    altura,
  });
}

/** Recorte inicial: oito décimos da imagem, centralizado. */
export function recorteInicial(imagem: Dimensoes): Retangulo {
  const largura = Math.max(LADO_MINIMO, Math.round(imagem.largura * 0.8));
  const altura = Math.max(LADO_MINIMO, Math.round(imagem.altura * 0.8));

  return limitar(
    {
      x: Math.round((imagem.largura - largura) / 2),
      y: Math.round((imagem.altura - altura) / 2),
      largura,
      altura,
    },
    imagem,
  );
}

export function mover(retangulo: Retangulo, dx: number, dy: number, imagem: Dimensoes): Retangulo {
  return limitar({ ...retangulo, x: retangulo.x + dx, y: retangulo.y + dy }, imagem);
}

const PUXA_ESQUERDA: Alca[] = ['nw', 'w', 'sw'];
const PUXA_DIREITA: Alca[] = ['ne', 'e', 'se'];
const PUXA_TOPO: Alca[] = ['nw', 'n', 'ne'];
const PUXA_BASE: Alca[] = ['sw', 's', 'se'];

/**
 * Redimensiona pela alça, em coordenadas da imagem.
 *
 * As bordas são calculadas primeiro e o retângulo é remontado delas no fim.
 * Mexer em `x` e `largura` ao mesmo tempo é o caminho curto para a caixa
 * "fugir" quando a alça passa do lado oposto — aqui ela simplesmente para no
 * lado mínimo, porque cada borda é comparada com a borda fixa oposta.
 */
export function redimensionar(
  retangulo: Retangulo,
  alca: Alca,
  dx: number,
  dy: number,
  imagem: Dimensoes,
  proporcao: number | null = null,
): Retangulo {
  let esquerda = retangulo.x;
  let direita = retangulo.x + retangulo.largura;
  let topo = retangulo.y;
  let base = retangulo.y + retangulo.altura;

  if (PUXA_ESQUERDA.includes(alca)) {
    esquerda = entre(esquerda + dx, 0, direita - LADO_MINIMO);
  }

  if (PUXA_DIREITA.includes(alca)) {
    direita = entre(direita + dx, esquerda + LADO_MINIMO, imagem.largura);
  }

  if (PUXA_TOPO.includes(alca)) {
    topo = entre(topo + dy, 0, base - LADO_MINIMO);
  }

  if (PUXA_BASE.includes(alca)) {
    base = entre(base + dy, topo + LADO_MINIMO, imagem.altura);
  }

  const solto: Retangulo = {
    x: esquerda,
    y: topo,
    largura: direita - esquerda,
    altura: base - topo,
  };

  if (proporcao === null) return inteiro(solto);

  return ajustarProporcao(solto, alca, proporcao, imagem);
}

/**
 * Força a proporção mantendo parada a borda oposta à alça, para que o lado que
 * a pessoa não está puxando não saia do lugar debaixo do dedo dela.
 */
function ajustarProporcao(
  retangulo: Retangulo,
  alca: Alca,
  proporcao: number,
  imagem: Dimensoes,
): Retangulo {
  const ancoraDireita = PUXA_ESQUERDA.includes(alca);
  const ancoraBase = PUXA_TOPO.includes(alca);

  // Nas alças de lado, manda a dimensão que a pessoa está puxando; nas de
  // canto, a maior das duas, que é a que ela percebe como intenção.
  const mandaLargura =
    alca === 'e' || alca === 'w' || retangulo.largura / proporcao >= retangulo.altura;

  let largura = mandaLargura ? retangulo.largura : retangulo.altura * proporcao;
  let altura = mandaLargura ? retangulo.largura / proporcao : retangulo.altura;

  // Encolhe até caber na imagem, mantendo a proporção.
  const escala = Math.min(1, imagem.largura / largura, imagem.altura / altura);

  largura *= escala;
  altura *= escala;

  const x = ancoraDireita ? retangulo.x + retangulo.largura - largura : retangulo.x;
  const y = ancoraBase ? retangulo.y + retangulo.altura - altura : retangulo.y;

  return limitar(inteiro({ x, y, largura, altura }), imagem);
}

/**
 * Reencaixa um recorte existente numa proporção nova, mantendo o centro. Usado
 * quando a pessoa troca de proporção com a caixa já posicionada.
 */
export function aplicarProporcao(
  retangulo: Retangulo,
  proporcao: number | null,
  imagem: Dimensoes,
): Retangulo {
  if (proporcao === null) return limitar(retangulo, imagem);

  const centroX = retangulo.x + retangulo.largura / 2;
  const centroY = retangulo.y + retangulo.altura / 2;

  // Parte da área atual para que a caixa não dê um salto de tamanho ao trocar
  // de proporção — só muda o formato.
  const area = retangulo.largura * retangulo.altura;

  let largura = Math.sqrt(area * proporcao);
  let altura = largura / proporcao;

  const escala = Math.min(1, imagem.largura / largura, imagem.altura / altura);

  largura *= escala;
  altura *= escala;

  return limitar(
    inteiro({ x: centroX - largura / 2, y: centroY - altura / 2, largura, altura }),
    imagem,
  );
}

/** Proporção do retângulo arredondada, para exibir ao lado das medidas. */
export function proporcaoDe(retangulo: Retangulo): string {
  const divisor = mdc(retangulo.largura, retangulo.altura);

  if (divisor === 0) return '—';

  const a = retangulo.largura / divisor;
  const b = retangulo.altura / divisor;

  // Razão feia (1234:567) não ajuda ninguém; acima de 50 vira decimal.
  if (a > 50 || b > 50) return `${(retangulo.largura / retangulo.altura).toFixed(2)}:1`;

  return `${a}:${b}`;
}

function mdc(a: number, b: number): number {
  return b === 0 ? a : mdc(b, a % b);
}
