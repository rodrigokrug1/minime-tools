import { lerPix, MENSAGEM_LEITURA_PIX, MENSAGEM_PIX, montarPix, type PixLido } from '@minime/core';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import './Pix.css';
import './Texto.css';

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

type LeituraPix = ReturnType<typeof lerPix> | null;

function Linha({ rotulo, valor }: { rotulo: string; valor: string | null }) {
  if (!valor) return null;

  return (
    <div>
      <dt>{rotulo}</dt>
      <dd className="assenta">{valor}</dd>
    </div>
  );
}

/**
 * Painel de leitura do código recebido.
 *
 * O campo mais importante é o nome do recebedor, e por isso ele vem primeiro e
 * maior: é o único dado do código que diz para quem o dinheiro vai de verdade.
 */
function Leitor({
  texto,
  aoMudar,
  leitura,
}: {
  texto: string;
  aoMudar: (valor: string) => void;
  leitura: LeituraPix;
}) {
  const dados: PixLido | null = leitura?.ok ? leitura.dados : null;

  return (
    <div className="pix-leitor">
      <div className="painel-texto">
        <label className="rotulo" htmlFor="pix-colado">
          Código copia e cola
        </label>
        <textarea
          id="pix-colado"
          className="campo area area-curta"
          spellCheck={false}
          placeholder="Cole aqui o código que você recebeu"
          value={texto}
          onChange={(evento) => aoMudar(evento.target.value)}
        />
      </div>

      {leitura && !leitura.ok && (
        <div className="erro-bloco" role="alert">
          <p className="erro-mensagem">{MENSAGEM_LEITURA_PIX[leitura.motivo]}</p>
        </div>
      )}

      {dados && (
        <>
          <div className="pix-recebedor">
            <span className="rotulo">Quem vai receber</span>
            <strong className="pix-nome assenta">{dados.nome ?? 'não informado'}</strong>
          </div>

          <dl className="pix-dados">
            <Linha rotulo="Cidade" valor={dados.cidade} />
            <Linha rotulo="Chave" valor={dados.chave} />
            <div>
              <dt>Valor</dt>
              <dd className="assenta">
                {dados.valor === null ? 'livre — você escolhe' : REAIS.format(dados.valor)}
              </dd>
            </div>
            <Linha rotulo="Descrição" valor={dados.descricao} />
            <Linha rotulo="Identificador" valor={dados.identificador} />
            <div>
              <dt>Tipo</dt>
              <dd className="assenta">{dados.estatico ? 'estático' : 'dinâmico'}</dd>
            </div>
            <Linha rotulo="URL do payload" valor={dados.url} />
          </dl>

          {dados.crcValido ? (
            <p className="aviso">
              O código está íntegro: não foi cortado nem alterado depois de gerado. Isso não diz
              nada sobre quem é o recebedor — <strong>confira o nome acima</strong> antes de pagar.
            </p>
          ) : (
            <div className="erro-bloco" role="alert">
              <p className="erro-mensagem">
                O dígito verificador não confere ({dados.crcInformado} informado,{' '}
                {dados.crcCalculado} calculado). O texto foi alterado ou copiado pela metade. Não
                pague sem pedir o código de novo.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function Pix() {
  const [chave, setChave] = useState('');
  const [nome, setNome] = useState('');
  const [cidade, setCidade] = useState('');
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [codigo, setCodigo] = useState('');
  const [avisos, setAvisos] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [modo, setModo] = useState<'gerar' | 'ler'>('gerar');
  const [colado, setColado] = useState('');

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const gerar = () => {
    setCopiado(false);

    const numerico = valor.trim() === '' ? undefined : Number(valor.replace(',', '.'));

    if (numerico !== undefined && Number.isNaN(numerico)) {
      setErro('O valor precisa ser um número, como 49,90.');
      setCodigo('');
      return;
    }

    const resultado = montarPix({
      chave,
      nome,
      cidade,
      ...(numerico !== undefined ? { valor: numerico } : {}),
      ...(descricao.trim() !== '' ? { descricao } : {}),
    });

    if (!resultado.ok) {
      setErro(MENSAGEM_PIX[resultado.motivo]);
      setCodigo('');
      setAvisos([]);
      return;
    }

    setErro(null);
    setCodigo(resultado.codigo);
    setAvisos(resultado.avisos);
  };

  // O QR é desenhado no canvas depois que o código existe. A biblioteca roda
  // no navegador: a chave PIX não passa por servidor nenhum.
  useEffect(() => {
    if (codigo === '' || !canvasRef.current) return;

    QRCode.toCanvas(canvasRef.current, codigo, {
      width: 220,
      margin: 1,
      color: { dark: '#15141b', light: '#ffffff' },
    }).catch(() => setErro('Não consegui desenhar o QR Code, mas o código copia e cola é válido.'));
  }, [codigo]);

  const copiar = async () => {
    await navigator.clipboard.writeText(codigo);
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 2000);
  };

  const leitura = colado.trim() === '' ? null : lerPix(colado);

  return (
    <div className="texto-ferramenta">
      <div className="abas" role="tablist" aria-label="O que fazer com o código">
        <button
          type="button"
          role="tab"
          aria-selected={modo === 'gerar'}
          className={`aba${modo === 'gerar' ? ' ativa' : ''}`}
          onClick={() => setModo('gerar')}
        >
          Gerar código
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={modo === 'ler'}
          className={`aba${modo === 'ler' ? ' ativa' : ''}`}
          onClick={() => setModo('ler')}
        >
          Ler código recebido
        </button>
      </div>

      {modo === 'ler' && <Leitor texto={colado} aoMudar={setColado} leitura={leitura} />}

      <div hidden={modo !== 'gerar'}>
        <div className="formulario-pix">
          <div className="painel-texto">
            <label className="rotulo" htmlFor="pix-chave">
              Chave PIX
            </label>
            <input
              id="pix-chave"
              className="campo"
              type="text"
              autoComplete="off"
              placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória"
              value={chave}
              onChange={(evento) => setChave(evento.target.value)}
            />
          </div>

          <div className="painel-texto">
            <label className="rotulo" htmlFor="pix-nome">
              Nome do recebedor
            </label>
            <input
              id="pix-nome"
              className="campo"
              type="text"
              maxLength={25}
              autoComplete="off"
              placeholder="Como aparece na conta"
              value={nome}
              onChange={(evento) => setNome(evento.target.value)}
            />
          </div>

          <div className="painel-texto">
            <label className="rotulo" htmlFor="pix-cidade">
              Cidade
            </label>
            <input
              id="pix-cidade"
              className="campo"
              type="text"
              maxLength={15}
              autoComplete="off"
              placeholder="Novo Hamburgo"
              value={cidade}
              onChange={(evento) => setCidade(evento.target.value)}
            />
          </div>

          <div className="painel-texto">
            <label className="rotulo" htmlFor="pix-valor">
              Valor (opcional)
            </label>
            <input
              id="pix-valor"
              className="campo"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="Em branco, o pagador escolhe"
              value={valor}
              onChange={(evento) => setValor(evento.target.value)}
            />
          </div>

          <div className="painel-texto campo-largo">
            <label className="rotulo" htmlFor="pix-descricao">
              Descrição (opcional)
            </label>
            <input
              id="pix-descricao"
              className="campo"
              type="text"
              maxLength={72}
              autoComplete="off"
              placeholder="Aparece para quem paga"
              value={descricao}
              onChange={(evento) => setDescricao(evento.target.value)}
            />
          </div>
        </div>

        <button type="button" className="botao botao-primario auto" onClick={gerar}>
          Gerar código
        </button>

        {erro && (
          <div className="erro-bloco" role="alert">
            <p className="erro-mensagem">{erro}</p>
          </div>
        )}

        {codigo !== '' && (
          <div className="resultado-pix assenta">
            <div className="qr-caixa">
              <canvas ref={canvasRef} aria-label="QR Code do PIX" />
            </div>

            <div className="codigo-caixa">
              <div className="painel-topo">
                <span className="rotulo">Copia e cola</span>
                <button type="button" className="botao botao-discreto mini" onClick={copiar}>
                  {copiado ? 'Copiado' : 'Copiar'}
                </button>
              </div>
              <textarea className="campo area area-curta" readOnly value={codigo} />

              {avisos.map((aviso) => (
                <p className="aviso" key={aviso}>
                  {aviso}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
