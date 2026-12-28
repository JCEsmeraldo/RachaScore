import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useSouOrganizador } from '../lib/useSouOrganizador'
import { abreviarNome } from '../lib/nomeTime'
import {
  calcularEstadoSuper6,
  classificarSuper6,
  configSuper6,
  letraDe,
  letrasDaDupla,
  linhaDaTabela,
  mesmaDupla,
  podeOferecerSuper6,
  type Dupla,
  type JogoSuper6,
} from '../lib/super6'
import { carregarSuper6, criarJogoSuper6, encerrarSuper6, iniciarSuper6, type DadosSuper6 } from '../lib/super6Dados'
import type { ConfigVolei } from '../lib/types'
import { AjudaButton, Tour, type PassoTour } from '../components/Tour'

const PASSOS_TOUR: PassoTour[] = [
  {
    alvo: 'super6-regras',
    titulo: 'Super 6',
    texto: 'Racha de vôlei com 6 pessoas: o app sorteia uma letra pra cada um, monta as duplas de cada rodada e cria os jogos na ordem certa.',
  },
  {
    alvo: 'super6-duplas',
    titulo: 'Duplas da rodada',
    texto: 'Três duplas, três jogos. Cada dupla joga 2 e descansa 1. A cada rodada todo mundo troca de parceiro.',
  },
  {
    alvo: 'super6-jogos',
    titulo: 'Ordem dos jogos',
    texto: 'Quem ganha o 1º jogo fica e pega a dupla de fora. O 3º é entre as duas que ainda não se enfrentaram. Toque em Começar jogo e marque o placar como sempre.',
  },
  {
    alvo: 'super6-classificacao',
    titulo: 'Classificação',
    texto: 'Cada vitória vale 1 ponto pra cada um da dupla. Desempate por saldo de pontos, depois por pontos feitos.',
  },
  {
    alvo: 'super6-encerrar',
    titulo: 'Encerrar',
    texto: 'Dá pra parar no fim de qualquer rodada. Se alguém precisar sair, encerre aqui: os jogos feitos continuam valendo.',
  },
]

export function Super6Page() {
  const { grupoId, rachaId } = useParams<{ grupoId: string; rachaId: string }>()
  const navigate = useNavigate()
  const souOrganizador = useSouOrganizador(grupoId)

  const [dados, setDados] = useState<DadosSuper6 | null>(null)
  const [loading, setLoading] = useState(true)
  const [versao, setVersao] = useState(0)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  // confirmação em 2 toques (window.confirm não é confiável em PWA no iOS)
  const [confirmandoEncerrar, setConfirmandoEncerrar] = useState(false)

  useEffect(() => {
    if (!rachaId) return
    let ativo = true
    carregarSuper6(rachaId).then(({ dados: novos, erro: erroCarregar }) => {
      if (!ativo) return
      setDados(novos)
      setErro(erroCarregar)
      setLoading(false)
    })
    return () => {
      ativo = false
    }
  }, [rachaId, versao])

  const recarregar = () => setVersao((v) => v + 1)
  const urlRacha = `/grupos/${grupoId}/rachas/${rachaId}`
  const urlPartida = (id: string) => `${urlRacha}/partidas/${id}`

  async function executar(acao: () => Promise<string | null>) {
    setSalvando(true)
    setErro(null)
    const erroAcao = await acao()
    setSalvando(false)
    setConfirmandoEncerrar(false)
    if (erroAcao) setErro(erroAcao)
    recarregar()
  }

  async function handleComecarJogo() {
    if (!rachaId || salvando) return
    setSalvando(true)
    setErro(null)

    // relê antes de criar: evita jogo duplicado se outra pessoa já começou
    const { dados: atuais, erro: erroCarregar } = await carregarSuper6(rachaId)
    const config = atuais && configSuper6(atuais.racha)
    const proximo = atuais && config ? calcularEstadoSuper6(config, atuais.partidasSuper6).proximo : null
    if (erroCarregar || !atuais || !proximo) {
      setSalvando(false)
      setErro(erroCarregar ?? 'O próximo jogo já foi criado. Atualizei a tela.')
      if (atuais) setDados(atuais)
      return
    }

    const { partidaId, erro: erroCriar } = await criarJogoSuper6(rachaId, proximo.duplaA, proximo.duplaB, atuais.nomes)
    setSalvando(false)
    if (erroCriar || !partidaId) {
      setErro(erroCriar ?? 'Erro ao criar partida')
      recarregar()
      return
    }
    navigate(urlPartida(partidaId))
  }

  const nomeJogador = (id: string) => abreviarNome(dados?.nomes.get(id) ?? '?')
  const nomeDupla = (d: readonly string[]) => d.map(nomeJogador).join(' e ')

  function placar(jogo: JogoSuper6) {
    const umSet = (dados?.racha.config as ConfigVolei | undefined)?.num_sets === 1
    const p = dados?.partidas.find((x) => x.id === jogo.partida.id)
    if (umSet || !p) return `${jogo.partida.pontosA} - ${jogo.partida.pontosB}`
    return `${p.placar_a} - ${p.placar_b}`
  }

  const config = dados ? configSuper6(dados.racha) : null
  const estado = config && dados ? calcularEstadoSuper6(config, dados.partidasSuper6) : null
  const classificacao = config && estado ? classificarSuper6(config.letras, estado.finalizados) : []

  function cabecalho() {
    return (
      <header className="flex items-center justify-between gap-2">
        <div>
          <Link to={urlRacha} className="back-link">
            ← Voltar
          </Link>
          <h1 className="text-xl font-semibold">Super 6</h1>
        </div>
        <div className="flex items-center gap-1">
          {souOrganizador && config && !config.encerrado && estado?.finalizados.length === 0 && !estado.emAndamento && (
            <button
              type="button"
              onClick={() => executar(() => iniciarSuper6(dados!))}
              disabled={salvando}
              className="btn btn-secondary btn-sm"
            >
              Sortear de novo
            </button>
          )}
          <AjudaButton tour="super6" />
        </div>
      </header>
    )
  }

  if (loading) {
    return (
      <Tela>
        {cabecalho()}
        <p className="text-neutral-400">Carregando...</p>
      </Tela>
    )
  }

  if (!dados) {
    return (
      <Tela>
        {cabecalho()}
        <p className="text-red-400">{erro ?? 'Racha não encontrado'}</p>
      </Tela>
    )
  }

  // ainda não começou
  if (!config || !estado) {
    const pode = podeOferecerSuper6(dados.racha, dados.confirmados.length)
    return (
      <Tela>
        <Tour id="super6" passos={PASSOS_TOUR} />
        {cabecalho()}
        <div className="space-y-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-4" data-tour="super6-regras">
          <ul className="list-disc space-y-1 pl-5 text-sm text-neutral-300">
            <li>3 duplas, 3 jogos por rodada. Cada dupla joga 2 e descansa 1.</li>
            <li>Quem ganha o 1º jogo fica e pega a dupla de fora. O 3º é entre as que não se enfrentaram.</li>
            <li>Na rodada seguinte todo mundo troca de parceiro, e quem descansou entra jogando.</li>
            <li>Cada vitória vale 1 ponto pra cada um da dupla.</li>
          </ul>
        </div>

        {pode ? (
          <>
            <div>
              <h2 className="mb-2 text-sm font-medium text-neutral-400">Confirmados ({dados.confirmados.length})</h2>
              <ul className="grid grid-cols-2 gap-2">
                {dados.confirmados.map((p) => (
                  <li key={p.jogador_id} className="truncate rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm">
                    {p.jogadores?.nome}
                  </li>
                ))}
              </ul>
            </div>
            {erro && <p className="text-sm text-red-400">{erro}</p>}
            {souOrganizador ? (
              <button
                type="button"
                onClick={() => executar(() => iniciarSuper6(dados))}
                disabled={salvando}
                className="btn btn-primary w-full"
              >
                {salvando ? 'Sorteando...' : 'Sortear letras e começar'}
              </button>
            ) : (
              <p className="text-sm text-neutral-500">O organizador começa o Super 6.</p>
            )}
          </>
        ) : (
          <p className="text-sm text-neutral-400">
            Super 6 é pra vôlei em Jogo rápido, com duplas e exatamente 6 confirmados (agora:{' '}
            {dados.confirmados.length}).
          </p>
        )}
      </Tela>
    )
  }

  const { letras } = config
  const foraAgora: Dupla | null = estado.emAndamento?.fora ?? estado.proximo?.fora ?? null
  const inicioDeRodada = estado.jogos.length === 0 && estado.rodadasCompletas > 0
  const tabelaRecomecou = estado.rodada > 5

  return (
    <Tela>
      <Tour id="super6" passos={PASSOS_TOUR} />
      {cabecalho()}

      {config.encerrado && (
        <div className="space-y-1 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <p className="font-medium">Super 6 encerrado</p>
          <p className="text-sm text-neutral-300">
            {estado.finalizados.length} jogo{estado.finalizados.length === 1 ? '' : 's'} em {estado.rodadasCompletas} rodada
            {estado.rodadasCompletas === 1 ? '' : 's'} completa{estado.rodadasCompletas === 1 ? '' : 's'}
            {estado.jogos.length > 0 && ' e uma rodada pela metade'}. As partidas continuam nas estatísticas, e o racha
            segue no fluxo normal.
          </p>
        </div>
      )}

      {!config.encerrado && inicioDeRodada && estado.descansaramNoUltimo && (
        <div className="space-y-1 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4" data-testid="super6-sugestao">
          <p className="font-medium">Rodada {estado.rodadasCompletas} encerrada</p>
          <p className="text-sm text-neutral-300">
            Sugestão pra rodada {estado.rodada}:{' '}
            {tabelaRecomecou
              ? 'todo mundo já jogou com todos, então a tabela recomeçou e cada um troca de parceiro de novo.'
              : 'todo mundo com parceiro novo.'}{' '}
            {nomeDupla(estado.descansaramNoUltimo)} descansaram no último jogo e entram jogando no jogo 1.
          </p>
        </div>
      )}

      {!config.encerrado && (
        <>
          <section className="space-y-2" data-tour="super6-duplas">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-medium">Rodada {estado.rodada}</h2>
              <span className="text-sm text-neutral-500">linha {linhaDaTabela(estado.rodada) + 1} da tabela</span>
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {estado.duplas.map((d) => {
                const descansa = foraAgora && mesmaDupla(d, foraAgora)
                return (
                  <li
                    key={d.join('-')}
                    className={`rounded-xl border border-neutral-800 bg-neutral-900 p-2 text-sm leading-tight ${descansa ? 'opacity-50' : ''}`}
                  >
                    <span className="block text-xs font-bold text-emerald-400">{letrasDaDupla(letras, d)}</span>
                    {nomeDupla(d)}
                    {descansa && <span className="mt-1 block text-xs text-neutral-500">de fora</span>}
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="space-y-2" data-tour="super6-jogos">
            {[0, 1, 2].map((i) => {
              const jogo = estado.jogos[i]
              const numero = i + 1

              if (jogo) {
                const aoVivo = jogo.partida.status !== 'finalizada'
                const venceuA = jogo.partida.vencedor === 'A'
                const venceuB = jogo.partida.vencedor === 'B'
                return (
                  <Link
                    key={i}
                    to={urlPartida(jogo.partida.id)}
                    className={`block rounded-2xl border bg-neutral-900 p-3 ${aoVivo ? 'border-emerald-500' : 'border-neutral-800'}`}
                  >
                    <p className="text-xs text-neutral-500">
                      Jogo {numero}
                      {aoVivo && <span className="ml-1 text-emerald-400">· ao vivo</span>}
                    </p>
                    <div className="mt-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm">
                      <span className={venceuA ? 'font-semibold text-emerald-400' : ''}>{nomeDupla(jogo.duplaA)}</span>
                      <span className="text-neutral-400 tabular-nums">{aoVivo ? 'x' : placar(jogo)}</span>
                      <span className={`text-right ${venceuB ? 'font-semibold text-emerald-400' : ''}`}>{nomeDupla(jogo.duplaB)}</span>
                    </div>
                    {aoVivo && <span className="btn btn-secondary btn-sm mt-2 w-full">Abrir placar</span>}
                  </Link>
                )
              }

              if (i === estado.jogos.length && estado.proximo) {
                return (
                  <div key={i} className="rounded-2xl border border-emerald-500 bg-neutral-900 p-3" data-testid="super6-proximo">
                    <p className="text-xs text-neutral-500">Jogo {numero} · próximo</p>
                    <div className="mt-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm">
                      <span>{nomeDupla(estado.proximo.duplaA)}</span>
                      <span className="text-neutral-500">x</span>
                      <span className="text-right">{nomeDupla(estado.proximo.duplaB)}</span>
                    </div>
                    <p className="mt-1 text-sm text-neutral-500">De fora: {nomeDupla(estado.proximo.fora)}</p>
                    {souOrganizador && (
                      <button
                        type="button"
                        onClick={handleComecarJogo}
                        disabled={salvando}
                        className="btn btn-primary mt-2 w-full"
                      >
                        {salvando ? 'Criando...' : `Começar jogo ${numero}`}
                      </button>
                    )}
                  </div>
                )
              }

              return (
                <div key={i} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-3">
                  <p className="text-xs text-neutral-500">Jogo {numero}</p>
                  <p className="mt-1 text-sm text-neutral-400">
                    {numero === 2 ? 'Vencedor do jogo 1 x dupla de fora' : 'As duas que ainda não se enfrentaram'}
                  </p>
                </div>
              )
            })}
          </section>
        </>
      )}

      {erro && <p className="text-sm text-red-400">{erro}</p>}

      <section className="space-y-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-4" data-tour="super6-classificacao">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-medium">Classificação</h2>
          <span className="text-sm text-neutral-500">
            {estado.finalizados.length} jogo{estado.finalizados.length === 1 ? '' : 's'}
          </span>
        </div>
        <table className="w-full text-sm tabular-nums" data-testid="super6-classificacao">
          <thead>
            <tr className="text-xs text-neutral-500">
              <th className="py-2 text-left font-medium">#</th>
              <th className="py-2 text-left font-medium">Jogador</th>
              <th className="py-2 text-right font-medium">J</th>
              <th className="py-2 text-right font-medium">V</th>
              <th className="py-2 text-right font-medium">Saldo</th>
              <th className="py-2 text-right font-medium">Feitos</th>
            </tr>
          </thead>
          <tbody>
            {classificacao.map((l) => (
              <tr key={l.jogador_id} className="border-t border-neutral-800">
                <td className="py-2 text-neutral-400">{l.posicao}º</td>
                <td className="py-2">
                  <span className="mr-2 inline-flex size-6 items-center justify-center rounded-md bg-neutral-800 text-xs font-bold text-emerald-400">
                    {letraDe(letras, l.jogador_id)}
                  </span>
                  {nomeJogador(l.jogador_id)}
                </td>
                <td className="py-2 text-right text-neutral-400">{l.jogos}</td>
                <td className="py-2 text-right font-semibold">{l.vitorias}</td>
                <td className="py-2 text-right">{l.saldo > 0 ? `+${l.saldo}` : l.saldo}</td>
                <td className="py-2 text-right text-neutral-400">{l.feitos}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-neutral-500">Vitória vale 1 ponto. Desempate: saldo de pontos, depois pontos feitos.</p>
      </section>

      {souOrganizador && !config.encerrado && (
        <div className="space-y-1" data-tour="super6-encerrar">
          <button
            type="button"
            onClick={() => (confirmandoEncerrar ? executar(() => encerrarSuper6(dados)) : setConfirmandoEncerrar(true))}
            disabled={salvando}
            className={`btn w-full ${confirmandoEncerrar ? 'btn-danger' : 'btn-secondary'}`}
          >
            {!confirmandoEncerrar
              ? 'Encerrar Super 6'
              : estado.finalizados.length === 0 && !estado.emAndamento
                ? 'Confirmar? Volta pro sorteio normal'
                : estado.jogos.length > 0
                  ? `Confirmar? A rodada ${estado.rodada} não termina`
                  : 'Confirmar encerramento?'}
          </button>
          <p className="text-xs text-neutral-500">
            Dá pra parar no fim de qualquer rodada. Se alguém precisar sair, encerre aqui.
          </p>
        </div>
      )}
    </Tela>
  )
}

function Tela({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh bg-neutral-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-md space-y-6">{children}</div>
    </div>
  )
}
