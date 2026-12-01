import { describe, expect, it } from 'vitest';
import { conferirCrc, crc16, lerPix, montarPix } from './index.js';

describe('crc16', () => {
  // Vetor de teste clássico do CRC-16/CCITT-FALSE.
  it('produz 29B1 para "123456789"', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('sempre devolve quatro caracteres', () => {
    expect(crc16('a')).toHaveLength(4);
    expect(crc16('')).toBe('FFFF');
  });
});

describe('montarPix', () => {
  const base = {
    chave: 'teste@exemplo.com',
    nome: 'Fulano de Tal',
    cidade: 'Novo Hamburgo',
  };

  it('monta um código que passa na própria conferência de CRC', () => {
    const resultado = montarPix(base);

    expect(resultado.ok).toBe(true);
    if (resultado.ok) expect(conferirCrc(resultado.codigo)).toBe(true);
  });

  it('começa com a versão do payload e o tipo estático', () => {
    const resultado = montarPix(base);

    if (!resultado.ok) throw new Error('esperava sucesso');
    expect(resultado.codigo.startsWith('000201010211')).toBe(true);
  });

  it('inclui o GUI do PIX e a chave', () => {
    const resultado = montarPix(base);

    if (!resultado.ok) throw new Error('esperava sucesso');
    expect(resultado.codigo).toContain('0014br.gov.bcb.pix');
    expect(resultado.codigo).toContain('teste@exemplo.com');
  });

  it('inclui o valor com duas casas quando informado', () => {
    const resultado = montarPix({ ...base, valor: 12.5 });

    if (!resultado.ok) throw new Error('esperava sucesso');
    expect(resultado.codigo).toContain('540512.50');
  });

  it('omite o campo de valor quando ausente ou zero', () => {
    for (const valor of [undefined, 0]) {
      const resultado = montarPix({ ...base, valor });

      if (!resultado.ok) throw new Error('esperava sucesso');
      expect(resultado.codigo).not.toContain('5405');
      expect(resultado.codigo).not.toContain('5404');
    }
  });

  it('remove acentos do nome e da cidade, e avisa', () => {
    const resultado = montarPix({ ...base, nome: 'João Araújo', cidade: 'São Paulo' });

    if (!resultado.ok) throw new Error('esperava sucesso');
    expect(resultado.codigo).toContain('JOAO ARAUJO');
    expect(resultado.codigo).toContain('SAO PAULO');
    expect(resultado.avisos).toHaveLength(2);
  });

  it('não avisa quando nada precisou ser ajustado', () => {
    const resultado = montarPix(base);

    if (!resultado.ok) throw new Error('esperava sucesso');
    expect(resultado.avisos).toHaveLength(0);
  });

  it('usa *** como identificador padrão', () => {
    const resultado = montarPix(base);

    if (!resultado.ok) throw new Error('esperava sucesso');
    expect(resultado.codigo).toContain('62070503***');
  });

  it.each([
    ['chave', { ...base, chave: '  ' }, 'chave-vazia'],
    ['nome', { ...base, nome: '' }, 'nome-vazio'],
    ['cidade', { ...base, cidade: '' }, 'cidade-vazia'],
  ])('recusa %s em branco', (_rotulo, dados, motivo) => {
    const resultado = montarPix(dados);

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.motivo).toBe(motivo);
  });

  it('recusa valor negativo', () => {
    const resultado = montarPix({ ...base, valor: -1 });

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.motivo).toBe('valor-negativo');
  });
});

describe('conferirCrc', () => {
  it('recusa um código adulterado', () => {
    const resultado = montarPix({ chave: 'a@b.com', nome: 'Teste', cidade: 'Porto Alegre' });

    if (!resultado.ok) throw new Error('esperava sucesso');
    const adulterado = resultado.codigo.replace('Teste'.toUpperCase(), 'OUTRO');

    expect(conferirCrc(adulterado)).toBe(false);
  });

  it('recusa texto curto demais', () => {
    expect(conferirCrc('123')).toBe(false);
  });
});

describe('lerPix', () => {
  // Montado com o próprio gerador: se as duas pontas divergirem, este teste
  // quebra, que é exatamente o que se quer de um par escrever/ler.
  const gerado = montarPix({
    chave: 'contato@exemplo.com.br',
    nome: 'Maria da Silva',
    cidade: 'Novo Hamburgo',
    valor: 49.9,
    descricao: 'Mensalidade',
  });

  const codigo = gerado.ok ? gerado.codigo : '';

  it('lê de volta o que o gerador escreveu', () => {
    const lido = lerPix(codigo);

    expect(lido.ok).toBe(true);
    if (!lido.ok) return;

    expect(lido.dados.chave).toBe('contato@exemplo.com.br');
    expect(lido.dados.nome).toBe('MARIA DA SILVA');
    expect(lido.dados.cidade).toBe('NOVO HAMBURGO');
    expect(lido.dados.valor).toBe(49.9);
    expect(lido.dados.descricao).toBe('MENSALIDADE');
    expect(lido.dados.estatico).toBe(true);
    expect(lido.dados.crcValido).toBe(true);
  });

  it('reconhece código sem valor definido', () => {
    const semValor = montarPix({ chave: '11999998888', nome: 'Jose', cidade: 'Sao Paulo' });

    expect(semValor.ok).toBe(true);
    if (!semValor.ok) return;

    const lido = lerPix(semValor.codigo);

    expect(lido.ok).toBe(true);
    if (!lido.ok) return;

    expect(lido.dados.valor).toBeNull();
  });

  it('aponta o CRC quebrado sem deixar de ler o resto', () => {
    // Um caractere trocado dentro do nome: mesmo tamanho, código ainda bem
    // formado, e o CRC denuncia que o texto não é o que foi gerado. Mexer em
    // cima do campo de tamanho só produziria lixo malformado, que é outro
    // caso.
    const adulterado = codigo.replace('MARIA', 'MARIO');
    const lido = lerPix(adulterado);

    expect(lido.ok).toBe(true);
    if (!lido.ok) return;

    expect(lido.dados.crcValido).toBe(false);
    expect(lido.dados.crcInformado).not.toBe(lido.dados.crcCalculado);
  });

  it('ignora quebras de linha do copiar e colar', () => {
    const sujo = `  ${codigo.slice(0, 40)}\n${codigo.slice(40)}  `;
    const lido = lerPix(sujo);

    expect(lido.ok).toBe(true);
    if (!lido.ok) return;

    expect(lido.dados.crcValido).toBe(true);
  });

  it('preserva o espaço que faz parte do nome', () => {
    // Tirar todo espaço em branco quebraria os tamanhos declarados a partir
    // do primeiro nome composto — e quase todo recebedor tem um.
    const lido = lerPix(codigo);

    expect(lido.ok).toBe(true);
    if (!lido.ok) return;

    expect(lido.dados.nome).toBe('MARIA DA SILVA');
  });

  it('acha a conta mesmo fora do campo 26', () => {
    // O padrão permite de 26 a 51, e adquirente costuma usar outro.
    const no27 = codigo.replace('26', '27');
    const lido = lerPix(no27);

    expect(lido.ok).toBe(true);
    if (!lido.ok) return;

    expect(lido.dados.chave).toBe('contato@exemplo.com.br');
  });

  it('recusa texto que não é BR Code', () => {
    expect(lerPix('')).toEqual({ ok: false, motivo: 'vazio' });
    expect(lerPix('   ')).toEqual({ ok: false, motivo: 'vazio' });
    expect(lerPix('conversa qualquer')).toEqual({ ok: false, motivo: 'formato' });
  });

  it('recusa código truncado em vez de mostrar recebedor pela metade', () => {
    // Copiar o texto pela metade é o erro mais comum de quem cola aqui.
    expect(lerPix(codigo.slice(0, 50)).ok).toBe(false);
  });

  it('distingue BR Code que não é PIX', () => {
    // Mesmo comprimento de 'br.gov.bcb.pix', para o código seguir bem
    // formado e a recusa ser por não ser PIX, não por estar quebrado.
    const outroArranjo = codigo.replace('br.gov.bcb.pix', 'br.com.outro.a');

    expect(lerPix(outroArranjo)).toEqual({ ok: false, motivo: 'sem-pix' });
  });
});
