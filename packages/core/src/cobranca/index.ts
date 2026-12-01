/**
 * Soma de horas trabalhadas e cálculo do valor a cobrar.
 *
 * Separado da calculadora de jornada de propósito: lá a entrada é um par de
 * horários do relógio e a pergunta é o saldo do dia; aqui a entrada é uma lista
 * de durações, e a pergunta é quanto somou e quanto isso vale.
 */

export type Lancamento = {
  descricao: string;
  duracao: string;
};

export type LinhaCalculada = {
  /** Minutos reconhecidos, ou null quando o texto não é uma duração. */
  minutos: number | null;
  /** Vazio não é erro: é linha que a pessoa ainda não preencheu. */
  vazia: boolean;
};

export type Cobranca = {
  linhas: LinhaCalculada[];
  totalMinutos: number;
  /** Horas em decimal, que é como a maioria dos contratos fala. */
  horasDecimais: number;
  /** Total em centavos, ou null quando não há valor-hora informado. */
  totalCentavos: number | null;
  /** Índices das linhas preenchidas que não deram para ler. */
  invalidas: number[];
};

const MINUTOS_MAXIMOS = 60 * 24 * 365 * 10;

/**
 * Interpreta a duração que a pessoa digitou.
 *
 * As regras seguem a convenção brasileira, e a vírgula é o que separa os dois
 * mundos:
 *
 * - `8,5` e `0,25` são decimal de horas — vírgula é separador decimal aqui.
 * - `8:30`, `8h30` e `8.30` são horas e minutos; o ponto fica do lado do
 *   relógio porque, em português, ponto não é separador decimal.
 * - `8` é oito horas; `830` é oito e meia, igual à calculadora de jornada.
 * - `176` são cento e setenta e seis horas: quando os dois últimos dígitos
 *   passam de 59, a leitura HHMM não existe e o número inteiro vira horas.
 * - `45min` e `90m` são minutos.
 *
 * Devolve null para o que não encaixa, em vez de chutar: a tela mostra a linha
 * como não reconhecida e a pessoa corrige, o que é melhor do que somar errado
 * em silêncio.
 */
export function duracaoParaMinutos(texto: string): number | null {
  const limpo = texto.trim().toLowerCase().replace(/\s+/g, '');

  if (limpo === '') return null;

  const minutosSoltos = limpo.match(/^(\d+(?:[.,]\d+)?)(?:min|m)$/);
  if (minutosSoltos?.[1]) {
    return arredondar(Number(minutosSoltos[1].replace(',', '.')));
  }

  const decimal = limpo.match(/^(\d+),(\d+)h?$/);
  if (decimal) {
    return arredondar(Number(`${decimal[1]}.${decimal[2]}`) * 60);
  }

  const comSeparador = limpo.match(/^(\d+)[:.h](\d{1,2})$/);
  if (comSeparador?.[1] && comSeparador[2]) {
    const minutos = Number(comSeparador[2].padEnd(2, '0'));

    if (minutos > 59) return null;

    return arredondar(Number(comSeparador[1]) * 60 + minutos);
  }

  // "8h" e "8:" — hora cheia com o separador digitado e os minutos ainda não.
  const horaCheia = limpo.match(/^(\d+)[:h]$/);
  if (horaCheia?.[1]) return arredondar(Number(horaCheia[1]) * 60);

  const digitos = limpo.match(/^\d{1,6}$/);
  if (digitos) {
    // Até dois dígitos é hora cheia; de três em diante os dois últimos são os
    // minutos, como na calculadora de jornada.
    if (limpo.length <= 2) return arredondar(Number(limpo) * 60);

    const minutos = Number(limpo.slice(-2));

    // Quando a leitura HHMM é impossível, o número inteiro são horas. Aqui
    // isso importa mais que na calculadora de jornada: "176" é um total de
    // mês perfeitamente comum, e recusá-lo por causa de um "1h76" que não
    // existe deixaria a pessoa sem saída.
    if (minutos > 59) return arredondar(Number(limpo) * 60);

    return arredondar(Number(limpo.slice(0, -2)) * 60 + minutos);
  }

  return null;
}

function arredondar(minutos: number): number | null {
  if (!Number.isFinite(minutos) || minutos < 0 || minutos > MINUTOS_MAXIMOS) return null;

  return Math.round(minutos);
}

/** Escreve minutos de volta no formato curto: "8h30", "45min", "2h". */
export function minutosParaDuracao(minutos: number): string {
  if (minutos <= 0) return '0min';

  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;

  if (horas === 0) return `${resto}min`;
  if (resto === 0) return `${horas}h`;

  return `${horas}h${String(resto).padStart(2, '0')}`;
}

/**
 * Converte o valor-hora digitado para centavos.
 *
 * Em centavos, e não em reais com casas decimais, porque o total é uma
 * multiplicação seguida de divisão — e em ponto flutuante isso rende o clássico
 * centavo a menos que ninguém consegue explicar para o cliente.
 */
export function valorParaCentavos(texto: string): number | null {
  const limpo = texto
    .trim()
    .replace(/^r\$\s*/i, '')
    .replace(/\s/g, '');

  if (limpo === '') return null;

  // Ponto como separador de milhar é comum em valor colado de planilha.
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;

  if (!/^\d+(\.\d{1,2})?$/.test(normalizado)) return null;

  const centavos = Math.round(Number(normalizado) * 100);

  return Number.isFinite(centavos) && centavos >= 0 ? centavos : null;
}

export function calcularCobranca(
  lancamentos: Lancamento[],
  valorHoraCentavos: number | null,
): Cobranca {
  const linhas: LinhaCalculada[] = lancamentos.map(({ duracao }) => {
    const vazia = duracao.trim() === '';

    return { vazia, minutos: vazia ? null : duracaoParaMinutos(duracao) };
  });

  const totalMinutos = linhas.reduce((soma, linha) => soma + (linha.minutos ?? 0), 0);

  const invalidas = linhas.flatMap((linha, indice) =>
    !linha.vazia && linha.minutos === null ? [indice] : [],
  );

  return {
    linhas,
    totalMinutos,
    horasDecimais: totalMinutos / 60,
    // A conta fica inteira do começo ao fim: minutos × centavos ÷ 60, com um
    // único arredondamento no final.
    totalCentavos:
      valorHoraCentavos === null ? null : Math.round((totalMinutos * valorHoraCentavos) / 60),
    invalidas,
  };
}
