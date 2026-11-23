import {
  type Alca,
  aplicarProporcao,
  type Dimensoes,
  mover,
  type NomeDeProporcao,
  PROPORCOES,
  proporcaoDe,
  type Retangulo,
  recorteInicial,
  redimensionar,
} from '@minime/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import './Recorte.css';
import './Texto.css';

/**
 * Classes com prefixo `recorte-`: o CSS do site é global e nomes curtos já
 * existem em outras ferramentas.
 */

const ALCAS: Alca[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

const FORMATOS = [
  { chave: 'image/png', rotulo: 'PNG', extensao: 'png' },
  { chave: 'image/jpeg', rotulo: 'JPEG', extensao: 'jpg' },
  { chave: 'image/webp', rotulo: 'WebP', extensao: 'webp' },
] as const;

type Formato = (typeof FORMATOS)[number]['chave'];

type Arrasto = {
  alca: Alca | 'mover';
  partidaX: number;
  partidaY: number;
  inicial: Retangulo;
};

type Imagem = {
  elemento: HTMLImageElement;
  dimensoes: Dimensoes;
  nome: string;
  url: string;
};

export default function Recorte() {
  const [imagem, setImagem] = useState<Imagem | null>(null);
  const [recorte, setRecorte] = useState<Retangulo | null>(null);
  const [proporcao, setProporcao] = useState<NomeDeProporcao>('livre');
  const [formato, setFormato] = useState<Formato>('image/png');
  const [arrastando, setArrastando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const palcoRef = useRef<HTMLDivElement>(null);
  const imagemRef = useRef<HTMLImageElement>(null);
  const arrastoRef = useRef<Arrasto | null>(null);
  const urlRef = useRef<string | null>(null);

  // Revoga a URL da imagem anterior ao trocar e ao desmontar: cada
  // createObjectURL segura o arquivo inteiro na memória até ser revogado.
  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  const carregar = useCallback((arquivo: File) => {
    if (!arquivo.type.startsWith('image/')) {
      setErro('Esse arquivo não é uma imagem.');

      return;
    }

    const url = URL.createObjectURL(arquivo);
    const elemento = new Image();

    elemento.onload = () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = url;

      const dimensoes = { largura: elemento.naturalWidth, altura: elemento.naturalHeight };

      setImagem({ elemento, dimensoes, nome: arquivo.name, url });
      setRecorte(recorteInicial(dimensoes));
      setProporcao('livre');
      setErro(null);
    };

    elemento.onerror = () => {
      URL.revokeObjectURL(url);
      setErro('Não consegui abrir essa imagem.');
    };

    elemento.src = url;
  }, []);

  // Colar do clipboard: é como a maioria das capturas de tela chega aqui.
  useEffect(() => {
    const aoColar = (evento: ClipboardEvent) => {
      const arquivo = [...(evento.clipboardData?.items ?? [])]
        .find((item) => item.type.startsWith('image/'))
        ?.getAsFile();

      if (arquivo) carregar(arquivo);
    };

    document.addEventListener('paste', aoColar);

    return () => document.removeEventListener('paste', aoColar);
  }, [carregar]);

  /**
   * Quantos pixels da imagem cabem em um pixel da tela.
   *
   * A medida sai do próprio `img`, não do palco. O palco é um bloco e pode ser
   * mais largo que a imagem; medir por ele fazia o arrasto andar menos do que
   * o ponteiro sempre que sobrava espaço na coluna.
   */
  const escala = (): number => {
    const elemento = imagemRef.current;

    if (!elemento || !imagem || elemento.clientWidth === 0) return 1;

    return imagem.dimensoes.largura / elemento.clientWidth;
  };

  const comecarArrasto = (evento: React.PointerEvent, alca: Alca | 'mover') => {
    if (!recorte) return;

    evento.preventDefault();
    evento.stopPropagation();
    (evento.target as Element).setPointerCapture(evento.pointerId);

    arrastoRef.current = {
      alca,
      partidaX: evento.clientX,
      partidaY: evento.clientY,
      inicial: recorte,
    };
    setArrastando(true);
  };

  const seguirArrasto = (evento: React.PointerEvent) => {
    const arrasto = arrastoRef.current;

    if (!arrasto || !imagem) return;

    // O deslocamento é medido desde o começo do arrasto, não entre quadros
    // seguidos: somar passos acumula o erro do arredondamento e a caixa vai
    // ficando para trás do ponteiro.
    const fator = escala();
    const dx = (evento.clientX - arrasto.partidaX) * fator;
    const dy = (evento.clientY - arrasto.partidaY) * fator;
    const trava = PROPORCOES[proporcao];

    setRecorte(
      arrasto.alca === 'mover'
        ? mover(arrasto.inicial, dx, dy, imagem.dimensoes)
        : redimensionar(arrasto.inicial, arrasto.alca, dx, dy, imagem.dimensoes, trava),
    );
  };

  const terminarArrasto = () => {
    arrastoRef.current = null;
    setArrastando(false);
  };

  const trocarProporcao = (nome: NomeDeProporcao) => {
    setProporcao(nome);

    if (recorte && imagem) {
      setRecorte(aplicarProporcao(recorte, PROPORCOES[nome], imagem.dimensoes));
    }
  };

  const baixar = () => {
    if (!imagem || !recorte) return;

    const tela = document.createElement('canvas');

    tela.width = recorte.largura;
    tela.height = recorte.altura;

    const pincel = tela.getContext('2d');

    if (!pincel) {
      setErro('Este navegador não deixou usar o canvas para gerar o recorte.');

      return;
    }

    // JPEG não tem transparência: sem o fundo branco, área transparente sairia
    // preta.
    if (formato === 'image/jpeg') {
      pincel.fillStyle = '#ffffff';
      pincel.fillRect(0, 0, tela.width, tela.height);
    }

    pincel.drawImage(
      imagem.elemento,
      recorte.x,
      recorte.y,
      recorte.largura,
      recorte.altura,
      0,
      0,
      recorte.largura,
      recorte.altura,
    );

    tela.toBlob(
      (blob) => {
        if (!blob) return;

        const url = URL.createObjectURL(blob);
        const elo = document.createElement('a');
        const extensao = FORMATOS.find((f) => f.chave === formato)?.extensao ?? 'png';
        const base = imagem.nome.replace(/\.[^.]+$/, '') || 'imagem';

        elo.href = url;
        elo.download = `${base}-recortada.${extensao}`;
        elo.click();

        URL.revokeObjectURL(url);
      },
      formato,
      formato === 'image/png' ? undefined : 0.92,
    );
  };

  // Posição da seleção em porcentagem do palco, usada pelo véu e pela caixa.
  const esquerda = imagem && recorte ? (recorte.x / imagem.dimensoes.largura) * 100 : 0;
  const cima = imagem && recorte ? (recorte.y / imagem.dimensoes.altura) * 100 : 0;
  const largo = imagem && recorte ? (recorte.largura / imagem.dimensoes.largura) * 100 : 0;
  const alto = imagem && recorte ? (recorte.altura / imagem.dimensoes.altura) * 100 : 0;

  const limpar = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setImagem(null);
    setRecorte(null);
    setErro(null);
  };

  return (
    <div className="recorte-ferramenta">
      <div className="acoes">
        <label className="botao botao-primario recorte-escolher">
          Escolher imagem
          <input
            type="file"
            accept="image/*"
            className="recorte-arquivo"
            onChange={(evento) => {
              const arquivo = evento.target.files?.[0];

              if (arquivo) carregar(arquivo);
              evento.target.value = '';
            }}
          />
        </label>

        {imagem && (
          <>
            <span className="rotulo">Proporção</span>
            <div className="recorte-grupo">
              {(Object.keys(PROPORCOES) as NomeDeProporcao[]).map((nome) => (
                <button
                  key={nome}
                  type="button"
                  className={`aba${proporcao === nome ? ' ativa' : ''}`}
                  aria-pressed={proporcao === nome}
                  onClick={() => trocarProporcao(nome)}
                >
                  {nome === 'livre' ? 'Livre' : nome}
                </button>
              ))}
            </div>

            <button type="button" className="botao botao-discreto" onClick={limpar}>
              Trocar imagem
            </button>
          </>
        )}
      </div>

      {erro && (
        <div className="erro-bloco" role="alert">
          <p className="erro-mensagem">{erro}</p>
        </div>
      )}

      {!imagem && (
        // biome-ignore lint/a11y/noStaticElementInteractions: arrastar-soltar não tem equivalente de teclado; quem usa teclado tem o botão "Escolher imagem" acima, e o Ctrl+V vale para a página inteira
        <div
          className="recorte-vazio"
          onDragOver={(evento) => evento.preventDefault()}
          onDrop={(evento) => {
            evento.preventDefault();
            const arquivo = evento.dataTransfer.files[0];

            if (arquivo) carregar(arquivo);
          }}
        >
          <p className="recorte-convite">
            Arraste uma imagem aqui, cole com Ctrl+V ou escolha um arquivo.
          </p>
          <p className="recorte-promessa">
            A imagem fica no seu navegador. Nada é enviado para servidor nenhum.
          </p>
        </div>
      )}

      {imagem && recorte && (
        <>
          <div
            className="recorte-palco"
            ref={palcoRef}
            onPointerMove={seguirArrasto}
            onPointerUp={terminarArrasto}
            onPointerCancel={terminarArrasto}
          >
            <img
              className="recorte-imagem"
              ref={imagemRef}
              src={imagem.url}
              alt=""
              draggable={false}
            />

            {/* O véu é feito de quatro painéis em vez de uma sombra gigante na
                caixa. A sombra exigia `overflow: hidden` no palco para não
                lavar a página inteira, e o recorte cortava as alças justamente
                quando a seleção encostava na borda da imagem. */}
            <div className="recorte-veu" aria-hidden="true">
              <span style={{ top: 0, left: 0, right: 0, height: `${cima}%` }} />
              <span style={{ bottom: 0, left: 0, right: 0, height: `${100 - cima - alto}%` }} />
              <span
                style={{ top: `${cima}%`, left: 0, width: `${esquerda}%`, height: `${alto}%` }}
              />
              <span
                style={{
                  top: `${cima}%`,
                  left: `${esquerda + largo}%`,
                  right: 0,
                  height: `${alto}%`,
                }}
              />
            </div>

            <div
              className={`recorte-caixa${arrastando ? ' recorte-ativa' : ''}`}
              style={{
                left: `${esquerda}%`,
                top: `${cima}%`,
                width: `${largo}%`,
                height: `${alto}%`,
              }}
              onPointerDown={(evento) => comecarArrasto(evento, 'mover')}
            >
              {ALCAS.map((alca) => (
                <span
                  key={alca}
                  className={`recorte-alca recorte-alca-${alca}`}
                  onPointerDown={(evento) => comecarArrasto(evento, alca)}
                />
              ))}
            </div>
          </div>

          <div className="recorte-rodape">
            <dl className="recorte-medidas">
              <div>
                <dt>Recorte</dt>
                <dd className="assenta">
                  {recorte.largura} × {recorte.altura}
                </dd>
              </div>
              <div>
                <dt>Proporção</dt>
                <dd className="assenta">{proporcaoDe(recorte)}</dd>
              </div>
              <div>
                <dt>Original</dt>
                <dd className="assenta">
                  {imagem.dimensoes.largura} × {imagem.dimensoes.altura}
                </dd>
              </div>
            </dl>

            <div className="acoes">
              <span className="rotulo">Formato</span>
              <div className="recorte-grupo">
                {FORMATOS.map(({ chave, rotulo }) => (
                  <button
                    key={chave}
                    type="button"
                    className={`aba${formato === chave ? ' ativa' : ''}`}
                    aria-pressed={formato === chave}
                    onClick={() => setFormato(chave)}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>

              <button type="button" className="botao botao-primario" onClick={baixar}>
                Baixar recorte
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
