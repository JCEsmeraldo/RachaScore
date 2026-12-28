import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { compartilhar, gerarTextoCompartilhar } from '../lib/compartilhar'
import { rachaFinalizado } from '../lib/racha'
import { configSuper6, podeOferecerSuper6 } from '../lib/super6'
import { useSouOrganizador } from '../lib/useSouOrganizador'
import type { ConfigFutebol, ConfigVolei, PresencaComJogador, Racha } from '../lib/types'
import { NavCard } from '../components/NavCard'
import { AjudaButton, Tour, type PassoTour } from '../components/Tour'

// segue a ordem do dia de jogo: chamar → presença → times → partidas → depois
const PASSOS_TOUR: PassoTour[] = [
  {
    alvo: 'compartilhar',
    titulo: 'Chame a galera',
    texto: 'Manda a lista pro grupo do WhatsApp, já com o link pra cada um confirmar presença.',
  },
  {
    alvo: 'presenca',
    titulo: '1. Presença',
    texto: 'Quem vai jogar. Passou do limite, a pessoa entra na lista de espera e sobe sozinha quando abrir vaga.',
  },
  {
    alvo: 'times',
    titulo: '2. Times',
    texto: 'Sorteie os times com quem confirmou ou monte na mão.',
  },
  {
    alvo: 'super6',
    titulo: 'Super 6',
    texto: 'Com 6 no vôlei, as duplas trocam a cada rodada e a vitória conta pra cada pessoa. O app monta as duplas e a ordem dos jogos.',
  },
  {
    alvo: 'partidas',
    titulo: '3. Partidas',
    texto: 'Crie a partida e marque o placar ao vivo, ponto a ponto. Todo mundo acompanha pelo celular.',
  },
  {
    alvo: 'estatisticas',
    titulo: '4. Estatísticas',
    texto: 'Quem mais pontuou, como pontuou e a classificação do torneio.',
  },
  {
    alvo: 'avaliar',
    titulo: '5. Avaliar',
    texto: 'Depois do racha, dê uma nota de 1 a 5 pra quem jogou com você.',
  },
]

function resumoConfig(racha: Racha) {
  if (racha.modalidade === 'futebol') {
    const c = racha.config as ConfigFutebol
    const partes = []
    if (c.minutos) partes.push(`${c.minutos} min`)
    if (c.gols) partes.push(`${c.gols} gols`)
    return partes.length === 2 ? `${partes.join(' ou ')} (o que vier primeiro)` : partes[0]
  }
  const c = racha.config as ConfigVolei
  return `${c.num_sets} sets até ${c.pontos_set}`
}

export function RachaDetailPage() {
  const { grupoId, rachaId } = useParams<{ grupoId: string; rachaId: string }>()
  const souOrganizador = useSouOrganizador(grupoId)

  const [racha, setRacha] = useState<Racha | null>(null)
  const [totalConfirmados, setTotalConfirmados] = useState(0)
  const [totalEspera, setTotalEspera] = useState(0)
  const [totalTimes, setTotalTimes] = useState(0)
  const [totalPartidas, setTotalPartidas] = useState(0)
  const [loading, setLoading] = useState(true)
  const [erroFatal, setErroFatal] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    async function carregar() {
      if (!rachaId) return
      setLoading(true)

      const { data: rachaData, error: erroRacha } = await supabase
        .from('rachas')
        .select('*')
        .eq('id', rachaId)
        .single()

      if (erroRacha || !rachaData) {
        setErroFatal(erroRacha?.message ?? 'Racha não encontrado')
        setLoading(false)
        return
      }

      setRacha(rachaData)

      const [
        { count: countConfirmados },
        { count: countEspera },
        { count: countTimes },
        { count: countPartidas },
      ] = await Promise.all([
        supabase
          .from('presencas_racha')
          .select('*', { count: 'exact', head: true })
          .eq('racha_id', rachaId)
          .eq('status', 'confirmado'),
        supabase
          .from('presencas_racha')
          .select('*', { count: 'exact', head: true })
          .eq('racha_id', rachaId)
          .eq('status', 'espera'),
        supabase.from('times').select('*', { count: 'exact', head: true }).eq('racha_id', rachaId),
        supabase.from('partidas').select('*', { count: 'exact', head: true }).eq('racha_id', rachaId),
      ])

      setTotalConfirmados(countConfirmados ?? 0)
      setTotalEspera(countEspera ?? 0)
      setTotalTimes(countTimes ?? 0)
      setTotalPartidas(countPartidas ?? 0)
      setLoading(false)
    }

    carregar()
  }, [rachaId])

  async function handleCompartilhar() {
    if (!rachaId || !racha) return
    setErro(null)

    const [{ data: presencasData, error: erroPresencas }, { data: grupoData, error: erroGrupo }] =
      await Promise.all([
        supabase
          .from('presencas_racha')
          .select('jogador_id, status, time_id, pediu_vaga_em, jogadores(id, nome, user_id, email, created_at)')
          .eq('racha_id', rachaId),
        supabase.from('grupos').select('convite_token').eq('id', racha.grupo_id).single(),
      ])

    if (erroPresencas || erroGrupo) {
      setErro(erroPresencas?.message ?? erroGrupo?.message ?? 'Erro ao gerar compartilhamento')
      return
    }

    const presencas = (presencasData ?? []) as unknown as PresencaComJogador[]
    const confirmados = presencas.filter((p) => p.status === 'confirmado')
    const espera = presencas
      .filter((p) => p.status === 'espera')
      .sort((a, b) => a.pediu_vaga_em.localeCompare(b.pediu_vaga_em))

    const linkConvite = grupoData
      ? `${window.location.origin}${import.meta.env.BASE_URL}convite/${grupoData.convite_token}?racha=${rachaId}`
      : null

    const texto = gerarTextoCompartilhar(racha, confirmados, espera, linkConvite)
    const resultado = await compartilhar(texto)

    if (resultado.erro) {
      setErro(resultado.erro)
      return
    }

    if (resultado.copiado) {
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    }
  }

  async function handleAlternarFinalizado() {
    if (!rachaId || !racha) return
    setErro(null)

    const { error } = await supabase
      .from('rachas')
      .update({ finalizado: !racha.finalizado })
      .eq('id', rachaId)

    if (error) {
      setErro(error.message)
      return
    }

    setRacha({ ...racha, finalizado: !racha.finalizado })
  }

  return (
    <div className="min-h-svh bg-neutral-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-md space-y-6">
        <Tour id="racha" passos={PASSOS_TOUR} />

        <header className="flex items-center justify-between gap-2">
          <Link to={`/grupos/${grupoId}/rachas`} className="back-link">
            ← Rachas
          </Link>
          <AjudaButton tour="racha" />
        </header>

        {loading ? (
          <p className="text-neutral-400">Carregando...</p>
        ) : erroFatal || !racha ? (
          <p className="text-red-400">{erroFatal ?? 'Racha não encontrado'}</p>
        ) : (
          <>
            <div className="space-y-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
              <h1 className="text-xl font-semibold capitalize">
                {racha.modalidade} — {racha.modo === 'torneio' ? 'Torneio' : 'Jogo rápido'}
              </h1>
              {rachaFinalizado(racha) && (
                <span className="inline-block rounded-full bg-neutral-800 px-2 py-0.5 text-xs text-neutral-400">
                  Finalizado
                </span>
              )}
              <p className="text-sm text-neutral-400">
                {new Date(racha.data_hora).toLocaleString('pt-BR', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
                {racha.local && ` · ${racha.local}`}
              </p>
              <p className="text-sm text-neutral-300">Times de {racha.tamanho_equipe} jogadores</p>
              <p className="text-sm text-neutral-300">{resumoConfig(racha)}</p>

              <div className="space-y-2 pt-2">
                <button onClick={handleCompartilhar} data-tour="compartilhar" className="btn btn-primary w-full">
                  {copiado ? 'Copiado!' : '📣 Compartilhar lista'}
                </button>
                {souOrganizador && (
                  <div className="flex gap-2">
                    <Link to={`/grupos/${grupoId}/rachas/${rachaId}/editar`} className="btn btn-secondary btn-sm flex-1">
                      ✏️ Editar
                    </Link>
                    <button onClick={handleAlternarFinalizado} className="btn btn-secondary btn-sm flex-1">
                      {racha.finalizado ? '↺ Reabrir racha' : '✓ Finalizar racha'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {erro && <p className="text-sm text-red-400">{erro}</p>}

            <div className="space-y-2">
              <NavCard
                to={`/grupos/${grupoId}/rachas/${rachaId}/presenca`}
                tour="presenca"
                icone="🙋"
                titulo="Presença"
                dica="Quem vai jogar"
                contagem={
                  <>
                    {totalConfirmados}
                    {racha.limite_jogadores && `/${racha.limite_jogadores}`}
                    {totalEspera > 0 && ` · ${totalEspera} na espera`}
                  </>
                }
              />
              <NavCard
                to={`/grupos/${grupoId}/rachas/${rachaId}/times`}
                tour="times"
                icone="🎲"
                titulo="Times"
                dica="Sorteio e montagem"
                contagem={totalTimes}
              />
              {(podeOferecerSuper6(racha, totalConfirmados) || configSuper6(racha)) && (
                <NavCard
                  to={`/grupos/${grupoId}/rachas/${rachaId}/super6`}
                  tour="super6"
                  icone="🔄"
                  titulo="Super 6"
                  dica={
                    !configSuper6(racha)
                      ? 'Duplas trocam a cada rodada'
                      : configSuper6(racha)!.encerrado
                        ? 'Encerrado · classificação'
                        : 'Em andamento · próximo jogo'
                  }
                />
              )}
              <NavCard
                to={`/grupos/${grupoId}/rachas/${rachaId}/partidas`}
                tour="partidas"
                icone={racha.modalidade === 'volei' ? '🏐' : '⚽'}
                titulo="Partidas"
                dica="Placar ao vivo"
                contagem={totalPartidas}
              />
              <NavCard
                to={`/grupos/${grupoId}/rachas/${rachaId}/estatisticas`}
                tour="estatisticas"
                icone="📊"
                titulo="Estatísticas"
                dica="Números deste racha"
              />
              <NavCard
                to={`/grupos/${grupoId}/rachas/${rachaId}/avaliar`}
                tour="avaliar"
                icone="⭐"
                titulo="Avaliar jogadores"
                dica="Notas de 1 a 5"
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
