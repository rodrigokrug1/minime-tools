import {
  calcularCobranca,
  type Lancamento,
  minutosParaDuracao,
  valorParaCentavos,
} from '@minime/core';
import { useMemo, useState } from 'react';
import './Cobranca.css';
import './Texto.css';

const VAZIO: Lancamento = { descricao: '', duracao: '' };

const EXEMPLO: Lancamento[] = [
  { descricao: 'Ajustes no checkout', duracao: '3h30' },
  { descricao: 'Reunião de alinhamento', duracao: '45min' },
  { descricao: 'Correção do relatório', duracao: '2,25' },
];

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Horas decimais com duas casas: é como contrato e nota fiscal costumam falar. */
const DECIMAL = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export default function Cobranca() {
  const [lancamentos, setLancamentos] = useState<Lancamento[]>([{ ...VAZIO }, { ...VAZIO }]);
  const [valorHora, setValorHora] = useState('');
  const [copiado, setCopiado] = useState(false);

  const centavosDaHora = valorParaCentavos(valorHora);
  const valorInvalido = valorHora.trim() !== '' && centavosDaHora === null;

  const cobranca = useMemo(
    () => calcularCobranca(lancamentos, centavosDaHora),
    [lancamentos, centavosDaHora],
  );

  const alterar = (indice: number, campo: keyof Lancamento, valor: string) => {
    setLancamentos((atual) =>
      atual.map((linha, i) => (i === indice ? { ...linha, [campo]: valor } : linha)),
    );
    setCopiado(false);
  };

  const acrescentar = () => setLancamentos((atual) => [...atual, { ...VAZIO }]);

  const remover = (indice: number) =>
    setLancamentos((atual) =>
      atual.length === 1 ? [{ ...VAZIO }] : atual.filter((_, i) => i !== indice),
    );

  const copiarResumo = async () => {
    const linhas = lancamentos
      .map((lancamento, indice) => {
        const minutos = cobranca.linhas[indice]?.minutos;

        if (minutos == null) return null;

        const nome = lancamento.descricao.trim() || `Item ${indice + 1}`;

        return `${nome}: ${minutosParaDuracao(minutos)}`;
      })
      .filter((linha): linha is string => linha !== null);

    const total = [
      `Total: ${minutosParaDuracao(cobranca.totalMinutos)} (${DECIMAL.format(cobranca.horasDecimais)} h)`,
      cobranca.totalCentavos !== null && centavosDaHora !== null
        ? `Valor-hora: ${REAIS.format(centavosDaHora / 100)}\nA cobrar: ${REAIS.format(cobranca.totalCentavos / 100)}`
        : null,
    ].filter(Boolean);

    await navigator.clipboard.writeText([...linhas, '', ...total].join('\n'));
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 2000);
  };

  return (
    <div className="cobranca-ferramenta">
      <div className="acoes">
        <button type="button" className="botao botao-discreto" onClick={acrescentar}>
          Adicionar linha
        </button>
        <button
          type="button"
          className="botao botao-discreto"
          onClick={() => {
            setLancamentos(EXEMPLO.map((item) => ({ ...item })));
            setValorHora('120,00');
          }}
        >
          Usar exemplo
        </button>
        <button
          type="button"
          className="botao botao-discreto"
          onClick={() => {
            setLancamentos([{ ...VAZIO }, { ...VAZIO }]);
            setValorHora('');
          }}
        >
          Limpar
        </button>
      </div>

      <table className="cobranca-tabela">
        <thead>
          <tr>
            <th scope="col">Descrição</th>
            <th scope="col" className="cobranca-coluna-duracao">
              Duração
            </th>
            <th scope="col" className="cobranca-coluna-lida">
              Lido como
            </th>
            <th scope="col">
              <span className="cobranca-oculto">Remover</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {lancamentos.map((lancamento, indice) => {
            const linha = cobranca.linhas[indice];
            const ruim = linha && !linha.vazia && linha.minutos === null;
            // A posição é a identidade da linha: ela não tem id próprio e a
            // lista é reordenada ao remover.
            const chave = `linha-${indice}`;

            return (
              <tr key={chave}>
                <td>
                  <input
                    type="text"
                    className="campo"
                    value={lancamento.descricao}
                    placeholder="O que foi feito"
                    aria-label={`Descrição da linha ${indice + 1}`}
                    onChange={(evento) => alterar(indice, 'descricao', evento.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    inputMode="text"
                    className={`campo cobranca-duracao${ruim ? ' cobranca-ruim' : ''}`}
                    value={lancamento.duracao}
                    placeholder="2h30"
                    aria-label={`Duração da linha ${indice + 1}`}
                    aria-invalid={ruim || undefined}
                    onChange={(evento) => alterar(indice, 'duracao', evento.target.value)}
                  />
                </td>
                <td className="cobranca-lida">
                  {linha?.minutos != null ? (
                    minutosParaDuracao(linha.minutos)
                  ) : ruim ? (
                    <span className="cobranca-aviso">não entendi</span>
                  ) : (
                    <span className="cobranca-vazia">—</span>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    className="botao botao-discreto cobranca-remover"
                    onClick={() => remover(indice)}
                    aria-label={`Remover a linha ${indice + 1}`}
                  >
                    ×
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="cobranca-valor">
        <label className="rotulo" htmlFor="cobranca-valor-hora">
          Valor da hora
        </label>
        <input
          id="cobranca-valor-hora"
          type="text"
          inputMode="decimal"
          className={`campo cobranca-campo-valor${valorInvalido ? ' cobranca-ruim' : ''}`}
          value={valorHora}
          placeholder="120,00"
          aria-invalid={valorInvalido || undefined}
          onChange={(evento) => {
            setValorHora(evento.target.value);
            setCopiado(false);
          }}
        />
        {valorInvalido && <p className="cobranca-aviso">Não entendi esse valor.</p>}
      </div>

      <dl className="cobranca-totais">
        <div>
          <dt>Total de horas</dt>
          <dd className="assenta">{minutosParaDuracao(cobranca.totalMinutos)}</dd>
        </div>
        <div>
          <dt>Em decimal</dt>
          <dd className="assenta">{DECIMAL.format(cobranca.horasDecimais)} h</dd>
        </div>
        <div>
          <dt>A cobrar</dt>
          <dd className="assenta cobranca-total">
            {cobranca.totalCentavos === null ? '—' : REAIS.format(cobranca.totalCentavos / 100)}
          </dd>
        </div>
      </dl>

      {cobranca.invalidas.length > 0 && (
        <p className="aviso">
          {cobranca.invalidas.length === 1
            ? 'Uma linha não foi somada porque não deu para ler a duração.'
            : `${cobranca.invalidas.length} linhas não foram somadas porque não deu para ler a duração.`}
        </p>
      )}

      <div className="acoes">
        <button
          type="button"
          className="botao botao-primario"
          onClick={copiarResumo}
          disabled={cobranca.totalMinutos === 0}
        >
          {copiado ? 'Copiado' : 'Copiar resumo'}
        </button>
      </div>
    </div>
  );
}
