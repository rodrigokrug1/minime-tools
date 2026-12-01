import { describe, expect, it } from 'vitest';
import {
  calcularCobranca,
  duracaoParaMinutos,
  type Lancamento,
  minutosParaDuracao,
  valorParaCentavos,
} from './index.js';

describe('duracaoParaMinutos', () => {
  it('lê horas e minutos com os separadores usuais', () => {
    for (const entrada of ['8:30', '8h30', '8.30', '8H30']) {
      expect(duracaoParaMinutos(entrada), entrada).toBe(510);
    }
  });

  it('trata a vírgula como decimal de horas', () => {
    expect(duracaoParaMinutos('8,5')).toBe(510);
    expect(duracaoParaMinutos('0,25')).toBe(15);
    expect(duracaoParaMinutos('1,75h')).toBe(105);
  });

  it('não confunde ponto com decimal', () => {
    // Em português o ponto não separa decimal. "8.30" é oito e meia, e ler
    // isso como 8,3 horas daria 8h18 — dezoito minutos a menos na fatura,
    // todo dia, sem ninguém perceber.
    expect(duracaoParaMinutos('8.30')).toBe(510);
    expect(duracaoParaMinutos('8,30')).toBe(498);
  });

  it('lê dígitos soltos como hora cheia ou HHMM', () => {
    expect(duracaoParaMinutos('8')).toBe(480);
    expect(duracaoParaMinutos('12')).toBe(720);
    expect(duracaoParaMinutos('830')).toBe(510);
    expect(duracaoParaMinutos('1230')).toBe(750);
  });

  it('lê minutos avulsos', () => {
    expect(duracaoParaMinutos('45min')).toBe(45);
    expect(duracaoParaMinutos('90m')).toBe(90);
    expect(duracaoParaMinutos('30 min')).toBe(30);
  });

  it('aceita hora cheia com o separador digitado', () => {
    expect(duracaoParaMinutos('8h')).toBe(480);
    expect(duracaoParaMinutos('8:')).toBe(480);
  });

  it('aguenta total grande, de fechamento de mês', () => {
    expect(duracaoParaMinutos('176:00')).toBe(10560);
    expect(duracaoParaMinutos('176h')).toBe(10560);
  });

  it('cai para "tudo é hora" quando a leitura HHMM não existe', () => {
    // "176" só pode ser 176 horas: 1h76 não existe. Já "830" continua sendo
    // oito e meia, que é a leitura natural.
    expect(duracaoParaMinutos('176')).toBe(176 * 60);
    expect(duracaoParaMinutos('830')).toBe(510);
    expect(duracaoParaMinutos('199')).toBe(199 * 60);
  });

  it('recusa o que não é duração', () => {
    for (const entrada of ['', '   ', 'abc', '8:75', '-3', '8:aa', '1:2:3', '8..30']) {
      expect(duracaoParaMinutos(entrada), JSON.stringify(entrada)).toBeNull();
    }
  });
});

describe('minutosParaDuracao', () => {
  it('escreve no formato curto', () => {
    expect(minutosParaDuracao(510)).toBe('8h30');
    expect(minutosParaDuracao(480)).toBe('8h');
    expect(minutosParaDuracao(45)).toBe('45min');
    expect(minutosParaDuracao(65)).toBe('1h05');
    expect(minutosParaDuracao(0)).toBe('0min');
  });

  it('é o caminho de volta de duracaoParaMinutos', () => {
    for (const minutos of [1, 45, 60, 65, 510, 10560]) {
      expect(duracaoParaMinutos(minutosParaDuracao(minutos)), `${minutos}`).toBe(minutos);
    }
  });
});

describe('valorParaCentavos', () => {
  it('aceita os formatos que aparecem na vida real', () => {
    expect(valorParaCentavos('150')).toBe(15000);
    expect(valorParaCentavos('150,50')).toBe(15050);
    expect(valorParaCentavos('R$ 150,50')).toBe(15050);
    expect(valorParaCentavos('1.250,00')).toBe(125000);
    expect(valorParaCentavos('150.50')).toBe(15050);
  });

  it('recusa o que não é valor', () => {
    for (const entrada of ['', 'abc', '-10', '10,999', 'R$']) {
      expect(valorParaCentavos(entrada), JSON.stringify(entrada)).toBeNull();
    }
  });
});

describe('calcularCobranca', () => {
  const linhas = (...duracoes: string[]): Lancamento[] =>
    duracoes.map((duracao) => ({ descricao: '', duracao }));

  it('soma as durações válidas', () => {
    const resultado = calcularCobranca(linhas('8:30', '2h15', '45min'), null);

    expect(resultado.totalMinutos).toBe(510 + 135 + 45);
    expect(resultado.horasDecimais).toBeCloseTo(11.5, 5);
    expect(resultado.totalCentavos).toBeNull();
  });

  it('multiplica pelo valor-hora sem perder centavo', () => {
    // 11h30 a R$ 150,00 = R$ 1.725,00 exatos.
    const resultado = calcularCobranca(linhas('8:30', '3h'), 15000);

    expect(resultado.totalMinutos).toBe(690);
    expect(resultado.totalCentavos).toBe(172500);
  });

  it('acerta o arredondamento em minuto quebrado', () => {
    // 1 minuto a R$ 100/h = R$ 1,6666… → R$ 1,67.
    expect(calcularCobranca(linhas('1min'), 10000).totalCentavos).toBe(167);

    // 20 minutos a R$ 0,01/h não chega a um centavo.
    expect(calcularCobranca(linhas('20min'), 1).totalCentavos).toBe(0);
  });

  it('não acumula erro de ponto flutuante em muitas linhas', () => {
    // Trinta lançamentos de 1h07 a R$ 83,33: a conta feita em reais com
    // casas decimais erra centavos aqui.
    const trinta = linhas(...Array.from({ length: 30 }, () => '1h07'));
    const resultado = calcularCobranca(trinta, 8333);

    expect(resultado.totalMinutos).toBe(30 * 67);
    expect(resultado.totalCentavos).toBe(Math.round((30 * 67 * 8333) / 60));
  });

  it('linha vazia não é erro; linha ilegível é', () => {
    const resultado = calcularCobranca(linhas('8:30', '', 'abc', '2h'), null);

    expect(resultado.totalMinutos).toBe(510 + 120);
    expect(resultado.invalidas).toEqual([2]);
    expect(resultado.linhas[1]?.vazia).toBe(true);
    expect(resultado.linhas[2]?.vazia).toBe(false);
  });

  it('lista vazia devolve zero, não erro', () => {
    const resultado = calcularCobranca([], 15000);

    expect(resultado.totalMinutos).toBe(0);
    expect(resultado.totalCentavos).toBe(0);
    expect(resultado.invalidas).toEqual([]);
  });
});
