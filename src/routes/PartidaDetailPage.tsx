import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../lib/AuthContext'
import { TIPOS_ERRO, montarTabelaMotivos } from '../lib/estatisticas'
import { TabelaMotivos } from '../components/TabelaMotivos'
import { AjudaButton, Tour, type PassoTour } from '../components/Tour'
import { abreviarNome } from '../lib/nomeTime'
import { configSuper6 } from '../lib/super6'
import type {
  Cartao,
  ConfigFutebol,
  ConfigVolei,
  EscalacaoComJogador,
  MotivoPonto,
  Partida,
  Racha,
  SetPartida,
  TipoCartao,
  TipoErro,
  Time,
} from '../lib/types'

type JogadorTime = { jogador_id: string; nome: string }

type EventoSumula = {
  partida_id: string
  time_id: string
  jogador_id: string | null
  motivo: MotivoPonto | null
  jogadores: { nome: string } | null
  assistente: { nome: string } | null
}

// mesma ordem do painel de erro (TIPOS_ERRO): Saque primeiro, ataques, Outro por último
const MOTIVOS: { valor: MotivoPonto; label: string }[] = [
  { valor: 'saque', label: 'Saque' },
  { valor: 'pinga', label: 'Pinga' },
  { valor: 'lob', label: 'Lob' },
  { valor: 'corte', label: 'Corte' },
  { valor: 'bloqueio', label: 'Bloqueio' },
  { valor: 'outro', label: 'Outro' },
]

function formatarCronometro(segundos: number) {
  const m = Math.floor(segundos / 60)
    .toString()
    .padStart(2, '0')
  const s = (segundos % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

// segundos acumulados + tempo real decorrido desde a última atualização, se rodando
// para o cronômetro guardando o tempo corrido (fica salvo como duração da partida)
function camposParar(partida: Partida) {
  return {
    cronometro_segundos: segundosAoVivo(partida, Date.now()),
    cronometro_rodando: false,
    cronometro_atualizado_em: new Date().toISOString(),
  }
}

// cronômetro começa sozinho no primeiro ponto (se ninguém tocou em Iniciar)
function camposIniciarNoPrimeiroPonto(partida: Partida) {
  return !partida.cronometro_rodando && partida.cronometro_segundos === 0
    ? { cronometro_rodando: true, cronometro_atualizado_em: new Date().toISOString() }
    : {}
}

function segundosAoVivo(partida: Partida, agora: number) {
  if (!partida.cronometro_rodando || !partida.cronometro_atualizado_em) {
    return partida.cronometro_segundos
  }
  const decorrido = Math.floor((agora - new Date(partida.cronometro_atualizado_em).getTime()) / 1000)
  return partida.cronometro_segundos + Math.max(decorrido, 0)
}

const PASSO_PLACAR: PassoTour = {
  alvo: 'placar',
  titulo: 'Placar ao vivo',
  texto: 'Atualiza sozinho no celular de todo mundo. O cronômetro começa no primeiro ponto (ou no Iniciar) e o tempo fica salvo quando a partida acaba.',
}

const PASSOS_VOLEI: PassoTour[] = [
  PASSO_PLACAR,
  {
    alvo: 'jogador',
    titulo: 'Marque o ponto',
    texto: 'Toque em quem fez o ponto e escolha como foi: pinga, corte, saque…',
  },
  {
    alvo: 'erro',
    titulo: 'Alguém errou?',
    texto: 'Toque em Erro do lado de quem errou: o ponto vai pro adversário e fica registrado o tipo do erro.',
  },
  { alvo: 'desfazer', titulo: 'Tocou errado?', texto: 'Desfaz o último ponto marcado.' },
  { alvo: 'fechar', titulo: 'Fim do set', texto: 'Quando o set acabar, feche aqui. O próximo começa sozinho.' },
]

const PASSOS_FUTEBOL: PassoTour[] = [
  PASSO_PLACAR,
  {
    alvo: 'jogador',
    titulo: 'Marque o gol',
    texto: 'Toque em quem fez o gol e depois em quem deu a assistência (ou Ninguém).',
  },
  { alvo: 'cartoes', titulo: 'Cartões', texto: 'Amarelo ou vermelho pro jogador. Não mexe no placar.' },
  { alvo: 'desfazer', titulo: 'Tocou errado?', texto: 'Desfaz o último gol marcado.' },
  { alvo: 'fechar', titulo: 'Fim de jogo', texto: 'Encerra a partida com o placar atual.' },
]

export function PartidaDetailPage() {
  const { grupoId, rachaId, partidaId } = useParams<{
    grupoId: string
    rachaId: string
    partidaId: string
  }>()
  const { session } = useAuth()

  const [partida, setPartida] = useState<Partida | null>(null)
  const [racha, setRacha] = useState<Racha | null>(null)
  const [timeA, setTimeA] = useState<Time | null>(null)
  const [timeB, setTimeB] = useState<Time | null>(null)
  const [jogadoresA, setJogadoresA] = useState<JogadorTime[]>([])
  const [jogadoresB, setJogadoresB] = useState<JogadorTime[]>([])
  const [setAtual, setSetAtual] = useState<SetPartida | null>(null)
  const [setsAnteriores, setSetsAnteriores] = useState<SetPartida[]>([])
  const [souOrganizador, setSouOrganizador] = useState(false)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  // painel aberto embaixo de um jogador: motivos do ponto/assistência, ou tipos de erro
  const [expandido, setExpandido] = useState<{ jogadorId: string; modo: 'ponto' | 'erro' | 'cartao' } | null>(null)
  const [agora, setAgora] = useState(() => Date.now())
  const [cartoes, setCartoes] = useState<Cartao[]>([])
  const [eventos, setEventos] = useState<EventoSumula[]>([])
  const [salvando, setSalvando] = useState(false)
  // só visual — quem tá assistindo de fora da quadra às vezes vê o time da
  // esquerda na tela jogando do lado direito de verdade; inverter não mexe em nada no banco
  const [invertido, setInvertido] = useState(false)
  const primeiraCarga = useRef(true)
  // useState sozinho não trava a tempo: cliques em rajada (duplo clique, toque
  // fantasma) rodam todos no mesmo tick, antes do react re-renderizar com
  // salvando=true — o ref é síncrono e barra o 2º clique na hora
  const salvandoRef = useRef(false)

  function travar() {
    if (salvandoRef.current) return false
    salvandoRef.current = true
    setSalvando(true)
    return true
  }

  function destravar() {
    salvandoRef.current = false
    setSalvando(false)
  }

  async function carregar() {
    if (!partidaId || !rachaId) return
    // só mostra a tela de "Carregando..." na primeira vez — atualizações depois
    // (após marcar ponto, ou via Realtime) trocam os dados por baixo dos panos,
    // sem desmontar a tela inteira
    if (primeiraCarga.current) setLoading(true)

    const { data: partidaData, error: erroPartida } = await supabase
      .from('partidas')
      .select('*')
      .eq('id', partidaId)
      .single()

    if (erroPartida || !partidaData) {
      setErro(erroPartida?.message ?? 'Partida não encontrada')
      setLoading(false)
      return
    }

    setPartida(partidaData)

    const { data: rachaData } = await supabase.from('rachas').select('*').eq('id', rachaId).single()
    setRacha(rachaData)

    const [
      { data: grupoData },
      { data: membrosData },
      { data: timeAData },
      { data: timeBData },
      { data: presencasAData },
      { data: presencasBData },
      { data: setsData },
      { data: escalacaoData },
      { data: cartoesData },
      { data: eventosData },
    ] = await Promise.all([
      supabase.from('grupos').select('*').eq('id', rachaData.grupo_id).single(),
      supabase
        .from('membros_grupo')
        .select('is_admin, jogadores(user_id)')
        .eq('grupo_id', rachaData.grupo_id),
      supabase.from('times').select('*').eq('id', partidaData.time_a_id).single(),
      supabase.from('times').select('*').eq('id', partidaData.time_b_id).single(),
      supabase
        .from('presencas_racha')
        .select('jogador_id, jogadores(nome)')
        .eq('racha_id', rachaId)
        .eq('time_id', partidaData.time_a_id)
        .eq('status', 'confirmado'),
      supabase
        .from('presencas_racha')
        .select('jogador_id, jogadores(nome)')
        .eq('racha_id', rachaId)
        .eq('time_id', partidaData.time_b_id)
        .eq('status', 'confirmado'),
      supabase.from('sets').select('*').eq('partida_id', partidaId).order('numero', { ascending: true }),
      supabase
        .from('escalacoes_partida')
        .select('jogador_id, time_id, jogadores(nome)')
        .eq('partida_id', partidaId),
      supabase.from('cartoes').select('*, jogadores(nome)').eq('partida_id', partidaId),
      supabase
        .from('eventos_ponto')
        .select(
          'partida_id, time_id, jogador_id, motivo, jogadores!eventos_ponto_jogador_id_fkey(nome), assistente:jogadores!eventos_ponto_assistencia_jogador_id_fkey(nome)',
        )
        .eq('partida_id', partidaId)
        .order('created_at', { ascending: true }),
    ])

    setTimeA(timeAData)
    setTimeB(timeBData)
    setCartoes(cartoesData ?? [])
    setEventos((eventosData ?? []) as unknown as EventoSumula[])

    const escalacao = (escalacaoData ?? []) as unknown as EscalacaoComJogador[]

    if (escalacao.length > 0) {
      setJogadoresA(
        escalacao
          .filter((e) => e.time_id === partidaData.time_a_id)
          .map((e) => ({ jogador_id: e.jogador_id, nome: e.jogadores?.nome ?? '?' })),
      )
      setJogadoresB(
        escalacao
          .filter((e) => e.time_id === partidaData.time_b_id)
          .map((e) => ({ jogador_id: e.jogador_id, nome: e.jogadores?.nome ?? '?' })),
      )
    } else {
      setJogadoresA(
        (presencasAData ?? []).map((p: any) => ({ jogador_id: p.jogador_id, nome: p.jogadores?.nome ?? '?' })),
      )
      setJogadoresB(
        (presencasBData ?? []).map((p: any) => ({ jogador_id: p.jogador_id, nome: p.jogadores?.nome ?? '?' })),
      )
    }

    if (setsData) {
      const abertos = setsData.filter((s) => !s.vencedor_id)
      setSetAtual(abertos[abertos.length - 1] ?? null)
      setSetsAnteriores(setsData.filter((s) => s.vencedor_id))
    }

    if (grupoData && session) {
      const membros = (membrosData ?? []) as unknown as { is_admin: boolean; jogadores: { user_id: string | null } | null }[]
      const propria = membros.find((m) => m.jogadores?.user_id === session.user.id)
      setSouOrganizador(grupoData.dono_id === session.user.id || propria?.is_admin === true)
    }

    setLoading(false)
    primeiraCarga.current = false
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partidaId, rachaId])

  // sincroniza com outros dispositivos vendo a mesma partida (placar, cronômetro, sets)
  useEffect(() => {
    if (!partidaId) return

    const canal = supabase
      .channel(`partida-${partidaId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'partidas', filter: `id=eq.${partidaId}` },
        () => carregar(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sets', filter: `partida_id=eq.${partidaId}` },
        () => carregar(),
      )
      .subscribe()

    return () => {
      supabase.removeChannel(canal)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partidaId])

  // tique local só pra atualizar o mostrador — não escreve no banco a cada segundo
  useEffect(() => {
    if (!partida?.cronometro_rodando) return
    const id = window.setInterval(() => setAgora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [partida?.cronometro_rodando])

  function alternarPainel(jogadorId: string, modo: 'ponto' | 'erro' | 'cartao') {
    setExpandido((atual) => (atual?.jogadorId === jogadorId && atual.modo === modo ? null : { jogadorId, modo }))
  }

  function handleEscolherTipoErro(timeAdversarioId: string, jogadorId: string, tipoErro: TipoErro) {
    setExpandido(null)
    handlePonto(timeAdversarioId, jogadorId, 'erro_adversario', null, tipoErro)
  }

  function handleEscolherMotivo(timeId: string, jogadorId: string, motivo: MotivoPonto) {
    setExpandido(null)
    handlePonto(timeId, jogadorId, motivo)
  }

  function handleEscolherAssistencia(timeId: string, jogadorId: string, assistenciaJogadorId: string | null) {
    setExpandido(null)
    handlePonto(timeId, jogadorId, null, assistenciaJogadorId)
  }

  async function handlePonto(
    timeId: string,
    jogadorId: string | null,
    motivo: MotivoPonto | null,
    assistenciaJogadorId: string | null = null,
    tipoErro: TipoErro | null = null,
  ) {
    if (!partidaId || !partida || !racha || !travar()) return
    setErro(null)

    const ehVolei = racha.modalidade === 'volei'
    const ehTimeA = timeId === partida.time_a_id

    const { error: erroEvento } = await supabase.from('eventos_ponto').insert({
      partida_id: partidaId,
      set_id: ehVolei ? setAtual?.id ?? null : null,
      time_id: timeId,
      jogador_id: jogadorId,
      assistencia_jogador_id: assistenciaJogadorId,
      motivo,
      tipo_erro: tipoErro,
    })

    if (erroEvento) {
      setErro(erroEvento.message)
      destravar()
      return
    }

    const iniciar = camposIniciarNoPrimeiroPonto(partida)

    if (ehVolei && setAtual) {
      const campo = ehTimeA ? 'placar_a' : 'placar_b'
      await supabase
        .from('sets')
        .update({ [campo]: setAtual[campo] + 1 })
        .eq('id', setAtual.id)
      if (Object.keys(iniciar).length > 0) await supabase.from('partidas').update(iniciar).eq('id', partidaId)
    } else {
      const campo = ehTimeA ? 'placar_a' : 'placar_b'
      await supabase
        .from('partidas')
        .update({ [campo]: partida[campo] + 1, ...iniciar })
        .eq('id', partidaId)
    }

    await carregar()
    destravar()
  }

  async function handleDesfazerUltimoPonto() {
    if (!partidaId || !partida || !racha || !travar()) return
    setErro(null)

    const ehVolei = racha.modalidade === 'volei'

    let query = supabase.from('eventos_ponto').select('*').eq('partida_id', partidaId)
    query = ehVolei ? query.eq('set_id', setAtual?.id ?? '') : query.is('set_id', null)

    const { data: ultimoEvento, error: erroBusca } = await query
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (erroBusca) {
      setErro(erroBusca.message)
      destravar()
      return
    }

    if (!ultimoEvento) {
      destravar()
      return
    }

    const { error: erroDelete } = await supabase.from('eventos_ponto').delete().eq('id', ultimoEvento.id)

    if (erroDelete) {
      setErro(erroDelete.message)
      destravar()
      return
    }

    const ehTimeA = ultimoEvento.time_id === partida.time_a_id
    const campo = ehTimeA ? 'placar_a' : 'placar_b'

    if (ehVolei && setAtual) {
      await supabase
        .from('sets')
        .update({ [campo]: Math.max(setAtual[campo] - 1, 0) })
        .eq('id', setAtual.id)
    } else {
      await supabase
        .from('partidas')
        .update({ [campo]: Math.max(partida[campo] - 1, 0) })
        .eq('id', partidaId)
    }

    await carregar()
    destravar()
  }

  async function handleCartao(jogadorId: string, tipo: TipoCartao) {
    if (!partidaId || !travar()) return
    setErro(null)

    const { error } = await supabase.from('cartoes').insert({ partida_id: partidaId, jogador_id: jogadorId, tipo })

    if (error) {
      setErro(error.message)
      destravar()
      return
    }

    await carregar()
    destravar()
  }

  function cartoesDoJogador(jogadorId: string) {
    const doJogador = cartoes.filter((c) => c.jogador_id === jogadorId)
    return {
      amarelo: doJogador.filter((c) => c.tipo === 'amarelo').length,
      vermelho: doJogador.filter((c) => c.tipo === 'vermelho').length,
    }
  }

  async function handleFecharSet() {
    if (!partida || !racha || !setAtual) return
    setErro(null)

    const vencedorId =
      setAtual.placar_a > setAtual.placar_b
        ? partida.time_a_id
        : setAtual.placar_b > setAtual.placar_a
          ? partida.time_b_id
          : null

    if (!vencedorId) {
      setErro('Set empatado — ajusta o placar antes de fechar')
      return
    }

    await supabase.from('sets').update({ vencedor_id: vencedorId }).eq('id', setAtual.id)

    const ehTimeA = vencedorId === partida.time_a_id
    const campo = ehTimeA ? 'placar_a' : 'placar_b'
    const novoPlacar = partida[campo] + 1

    await supabase
      .from('partidas')
      .update({ [campo]: novoPlacar })
      .eq('id', partida.id)

    const config = racha.config as ConfigVolei
    const setsPraVencer = Math.floor(config.num_sets / 2) + 1

    if (novoPlacar >= setsPraVencer) {
      await supabase
        .from('partidas')
        .update({ status: 'finalizada', vencedor_id: vencedorId, ...camposParar(partida) })
        .eq('id', partida.id)
    } else {
      await supabase.from('sets').insert({ partida_id: partida.id, numero: setAtual.numero + 1 })
    }

    carregar()
  }

  async function handleEncerrarPartida() {
    if (!partida) return
    setErro(null)

    const vencedorId =
      partida.placar_a > partida.placar_b
        ? partida.time_a_id
        : partida.placar_b > partida.placar_a
          ? partida.time_b_id
          : null

    await supabase
      .from('partidas')
      .update({ status: 'finalizada', vencedor_id: vencedorId, ...camposParar(partida) })
      .eq('id', partida.id)

    carregar()
  }

  async function handleIniciarPausarCronometro() {
    if (!partida) return

    if (partida.cronometro_rodando) {
      // pausar: consolida o tempo decorrido em cronometro_segundos
      await supabase.from('partidas').update(camposParar(partida)).eq('id', partida.id)
    } else {
      await supabase
        .from('partidas')
        .update({ cronometro_rodando: true, cronometro_atualizado_em: new Date().toISOString() })
        .eq('id', partida.id)
    }

    carregar()
  }

  async function handleZerarCronometro() {
    if (!partida) return

    await supabase
      .from('partidas')
      .update({ cronometro_segundos: 0, cronometro_rodando: false, cronometro_atualizado_em: new Date().toISOString() })
      .eq('id', partida.id)

    carregar()
  }

  if (loading) {
    return <div className="min-h-svh bg-neutral-950 px-4 py-6 text-white">Carregando...</div>
  }

  if (erro || !partida || !racha || !timeA || !timeB) {
    return (
      <div className="min-h-svh bg-neutral-950 px-4 py-6 text-white">
        <p className="text-red-400">{erro ?? 'Partida não encontrada'}</p>
      </div>
    )
  }

  const ehVolei = racha.modalidade === 'volei'
  const finalizada = partida.status === 'finalizada'
  const umSetSo = ehVolei && (racha.config as ConfigVolei).num_sets === 1
  // jogo de um set só é o set inteiro — sem set aberto (partida finalizada),
  // o placar da partida é o do único set jogado, não zero
  const unicoSet = umSetSo ? setAtual ?? setsAnteriores[0] ?? null : null
  const placarA = ehVolei ? (umSetSo ? unicoSet?.placar_a ?? 0 : setAtual?.placar_a ?? 0) : partida.placar_a
  const placarB = ehVolei ? (umSetSo ? unicoSet?.placar_b ?? 0 : setAtual?.placar_b ?? 0) : partida.placar_b
  const cronometroSegundos = segundosAoVivo(partida, agora)

  const ladoA = { id: partida.time_a_id, time: timeA, placar: placarA, jogadores: jogadoresA }
  const ladoB = { id: partida.time_b_id, time: timeB, placar: placarB, jogadores: jogadoresB }
  const [ladoEsq, ladoDir] = invertido ? [ladoB, ladoA] : [ladoA, ladoB]

  function ColunaTime({ timeId, nome, jogadores }: { timeId: string; nome: string; jogadores: JogadorTime[] }) {
    const timeAdversarioId = timeId === ladoA.id ? ladoB.id : ladoA.id

    return (
      <div className="space-y-2">
        <h3 className="truncate text-sm font-medium text-neutral-400">{nome}</h3>
        {jogadores.map((j, indiceJogador) => {
          const cartoesJ = cartoesDoJogador(j.jogador_id)
          const primeiroJogador = indiceJogador === 0 && timeId === ladoEsq.id
          return (
            <div key={j.jogador_id}>
              <div className="flex gap-1.5">
                <button
                  onClick={() => alternarPainel(j.jogador_id, 'ponto')}
                  data-tour={primeiroJogador ? 'jogador' : undefined}
                  className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center rounded-xl border px-1 leading-tight transition select-none active:scale-[0.97] disabled:opacity-40 ${
                    expandido?.jogadorId === j.jogador_id && expandido.modo === 'ponto'
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-neutral-700 bg-neutral-900 hover:border-emerald-500'
                  }`}
                >
                  <span className="text-xs font-semibold text-emerald-400">+1</span>
                  <span className="max-w-full truncate">
                    {abreviarNome(j.nome)}
                    {cartoesJ.amarelo > 0 && ` 🟨${cartoesJ.amarelo > 1 ? cartoesJ.amarelo : ''}`}
                    {cartoesJ.vermelho > 0 && ' 🟥'}
                  </span>
                </button>
                {!ehVolei && (
                  <button
                    type="button"
                    onClick={() => alternarPainel(j.jogador_id, 'cartao')}
                    title="Dar cartão"
                    aria-label={`Dar cartão pra ${j.nome}`}
                    data-tour={primeiroJogador ? 'cartoes' : undefined}
                    className={`min-h-14 w-14 shrink-0 rounded-xl border text-sm transition select-none hover:border-amber-400 active:scale-[0.97] disabled:opacity-40 ${
                      expandido?.jogadorId === j.jogador_id && expandido.modo === 'cartao'
                        ? 'border-amber-400 bg-amber-500/10'
                        : 'border-neutral-800'
                    }`}
                  >
                    🟨🟥
                  </button>
                )}
                {ehVolei && (
                  <button
                    type="button"
                    onClick={() => alternarPainel(j.jogador_id, 'erro')}
                    title="Erro — ponto pro adversário"
                    data-tour={primeiroJogador ? 'erro' : undefined}
                    className={`min-h-14 w-14 shrink-0 rounded-xl border text-sm font-medium transition select-none hover:border-red-400 hover:text-red-400 active:scale-[0.97] disabled:opacity-40 ${
                      expandido?.jogadorId === j.jogador_id && expandido.modo === 'erro'
                        ? 'border-red-400 bg-red-500/10 text-red-400'
                        : 'border-neutral-800 text-neutral-400'
                    }`}
                  >
                    Erro
                  </button>
                )}
              </div>
              {ehVolei && expandido?.jogadorId === j.jogador_id && expandido.modo === 'erro' && (
                <div className="mt-1.5 space-y-2 rounded-xl border border-red-500/40 bg-red-500/5 p-2">
                  <p className="text-sm text-neutral-300">
                    Tipo do erro · ponto pro {(timeAdversarioId === ladoA.id ? ladoA : ladoB).time?.nome}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {TIPOS_ERRO.map((t) => (
                      <button
                        key={t.valor}
                        type="button"
                        onClick={() => handleEscolherTipoErro(timeAdversarioId, j.jogador_id, t.valor)}
                        className="chip flex-1 px-3 hover:bg-red-500/20 hover:text-red-400"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {!ehVolei && expandido?.jogadorId === j.jogador_id && expandido.modo === 'cartao' && (
                <div className="mt-1.5 flex gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/5 p-2">
                  <button
                    type="button"
                    onClick={() => {
                      setExpandido(null)
                      handleCartao(j.jogador_id, 'amarelo')
                    }}
                    className="chip flex-1 px-2 hover:bg-amber-500/20"
                  >
                    🟨 Amarelo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExpandido(null)
                      handleCartao(j.jogador_id, 'vermelho')
                    }}
                    className="chip flex-1 px-2 hover:bg-red-500/20"
                  >
                    🟥 Vermelho
                  </button>
                </div>
              )}
              {expandido?.jogadorId === j.jogador_id && expandido.modo === 'ponto' && (
                <div className="mt-1.5 space-y-2 rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-2">
                  <p className="text-sm text-neutral-300">{ehVolei ? 'Como foi o ponto?' : 'Quem deu a assistência?'}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ehVolei
                      ? MOTIVOS.map((m) => (
                          <button
                            key={m.valor}
                            type="button"
                            onClick={() => handleEscolherMotivo(timeId, j.jogador_id, m.valor)}
                            className="chip flex-1 px-3 hover:bg-emerald-500/20 hover:text-emerald-400"
                          >
                            {m.label}
                          </button>
                        ))
                      : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEscolherAssistencia(timeId, j.jogador_id, null)}
                              className="chip flex-1 px-3 text-neutral-400 hover:bg-emerald-500/20 hover:text-emerald-400"
                            >
                              Ninguém
                            </button>
                            {jogadores
                              .filter((t) => t.jogador_id !== j.jogador_id)
                              .map((t) => (
                                <button
                                  key={t.jogador_id}
                                  type="button"
                                  onClick={() => handleEscolherAssistencia(timeId, j.jogador_id, t.jogador_id)}
                                  className="chip flex-1 px-3 hover:bg-emerald-500/20 hover:text-emerald-400"
                                >
                                  {abreviarNome(t.nome)}
                                </button>
                              ))}
                          </>
                        )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
        <button
          onClick={() => handlePonto(timeId, null, null)}
          className="btn btn-sm w-full border border-dashed border-neutral-700 text-neutral-400 hover:border-neutral-500"
        >
          +1 sem autor
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-svh bg-neutral-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-md space-y-6">
        <Tour id={ehVolei ? 'placar-volei' : 'placar-futebol'} passos={ehVolei ? PASSOS_VOLEI : PASSOS_FUTEBOL} />

        <header className="flex items-center justify-between gap-1">
          <Link to={`/grupos/${grupoId}/rachas/${rachaId}`} className="back-link">
            ← Racha
          </Link>
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setInvertido((v) => !v)}
              title="Inverter lado dos times na tela"
              className="btn btn-ghost btn-sm"
            >
              ⇄ Inverter lados
            </button>
            <AjudaButton tour={ehVolei ? 'placar-volei' : 'placar-futebol'} />
          </div>
        </header>

        <div data-tour="placar" className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 text-center">
          {finalizada && <p className="mb-2 text-sm font-medium text-emerald-400">Partida finalizada</p>}
          {ehVolei && !umSetSo && (
            <p className="mb-1 text-sm text-neutral-400">
              Sets: {invertido ? partida.placar_b : partida.placar_a} - {invertido ? partida.placar_a : partida.placar_b}
              {setAtual && ` · Set ${setAtual.numero}`}
            </p>
          )}

          {(() => {
            // vôlei não tem limite de tempo: o cronômetro só conta a duração
            const minutos = ehVolei ? undefined : (racha.config as ConfigFutebol).minutos
            const limiteSegundos = minutos ? minutos * 60 : null
            const emAcrescimo = limiteSegundos !== null && cronometroSegundos >= limiteSegundos

            return (
              <div className="mb-3 space-y-1">
                <p className={`text-3xl font-mono tabular-nums ${emAcrescimo ? 'text-amber-400' : 'text-neutral-200'}`}>
                  {formatarCronometro(cronometroSegundos)}
                  {limiteSegundos !== null && (
                    <span className="text-sm text-neutral-500"> / {formatarCronometro(limiteSegundos)}</span>
                  )}
                </p>
                {finalizada && cronometroSegundos > 0 && <p className="text-xs text-neutral-500">Tempo de jogo</p>}
                {emAcrescimo && !finalizada && <p className="text-xs text-amber-400">Acréscimos</p>}
                {souOrganizador && !finalizada && (
                  <div className="flex justify-center gap-2 pt-1">
                    <button
                      onClick={handleIniciarPausarCronometro}
                      className={`btn btn-sm min-w-28 ${partida.cronometro_rodando ? 'btn-secondary' : 'btn-primary'}`}
                    >
                      {partida.cronometro_rodando ? '❚❚ Pausar' : '▶ Iniciar'}
                    </button>
                    <button onClick={handleZerarCronometro} className="btn btn-ghost btn-sm text-neutral-400">
                      Zerar
                    </button>
                  </div>
                )}
              </div>
            )
          })()}
          <div className="flex items-center justify-center gap-6">
            <div className="flex-1">
              <p className="truncate text-sm text-neutral-400">{ladoEsq.time?.nome}</p>
              <p className="text-6xl font-bold tabular-nums">{ladoEsq.placar}</p>
            </div>
            <span className="text-2xl text-neutral-600">x</span>
            <div className="flex-1">
              <p className="truncate text-sm text-neutral-400">{ladoDir.time?.nome}</p>
              <p className="text-6xl font-bold tabular-nums">{ladoDir.placar}</p>
            </div>
          </div>
        </div>

        {finalizada && configSuper6(racha) && (
          <Link to={`/grupos/${grupoId}/rachas/${rachaId}/super6`} className="btn btn-primary w-full">
            Voltar ao Super 6
          </Link>
        )}

        {souOrganizador && !finalizada && placarA + placarB > 0 && (
          <button
            onClick={handleDesfazerUltimoPonto}
            disabled={salvando}
            data-tour="desfazer"
            className="btn btn-secondary btn-sm w-full"
          >
            ↩ Desfazer último ponto
          </button>
        )}

        {/* flutuante: aparecer/sumir não empurra os botões no meio do toque */}
        <p
          aria-live="polite"
          className={`pointer-events-none fixed top-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs text-neutral-300 shadow-lg transition-opacity ${
            salvando ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-700 border-t-emerald-400" />
          Salvando...
        </p>

        {erro && <p className="text-sm text-red-400">{erro}</p>}

        {souOrganizador && !finalizada && (
          <>
            <fieldset disabled={salvando} className="grid grid-cols-2 gap-3">
              {[ladoEsq, ladoDir].map((lado) => (
                <ColunaTime key={lado.id} timeId={lado.id} nome={lado.time?.nome ?? '?'} jogadores={lado.jogadores} />
              ))}
            </fieldset>

            {ehVolei ? (
              <button
                onClick={handleFecharSet}
                disabled={salvando}
                data-tour="fechar"
                className="btn btn-primary btn-lg w-full"
              >
                Fechar set
              </button>
            ) : (
              <button
                onClick={handleEncerrarPartida}
                disabled={salvando}
                data-tour="fechar"
                className="btn btn-primary btn-lg w-full"
              >
                Encerrar partida
              </button>
            )}
          </>
        )}

        {!umSetSo && setsAnteriores.length > 0 && (
          <div className="space-y-1">
            <h3 className="text-sm font-medium text-neutral-400">Sets anteriores</h3>
            {setsAnteriores.map((s) => (
              <p key={s.id} className="text-sm text-neutral-500">
                Set {s.numero}: {invertido ? s.placar_b : s.placar_a} - {invertido ? s.placar_a : s.placar_b}
              </p>
            ))}
          </div>
        )}

        {eventos.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-neutral-400">Súmula</h3>

            {ehVolei ? (
              <TabelaMotivos linhas={montarTabelaMotivos(eventos)} mostrarJogos={false} mostrarVitorias={false} />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {[ladoEsq, ladoDir].map(({ time, id }) => (
                    <div key={id} className="space-y-1 rounded-lg border border-neutral-800 bg-neutral-900 p-3">
                      <h4 className="text-xs font-medium text-neutral-500">{time?.nome}</h4>
                      {eventos.filter((e) => e.time_id === id).length === 0 ? (
                        <p className="text-xs text-neutral-600">Sem gols</p>
                      ) : (
                        eventos
                          .filter((e) => e.time_id === id)
                          .map((e, i) => (
                            <p key={i} className="text-sm text-neutral-300">
                              ⚽ {e.jogadores?.nome ?? 'Sem autor'}
                              {e.assistente && <span className="text-neutral-500"> (assist. {e.assistente.nome})</span>}
                            </p>
                          ))
                      )}
                    </div>
                  ))}
                </div>

                {cartoes.length > 0 && (
                  <div className="space-y-1 rounded-lg border border-neutral-800 bg-neutral-900 p-3">
                    <h4 className="text-xs font-medium text-neutral-500">Cartões</h4>
                    {[...new Set(cartoes.map((c) => c.jogador_id))].map((jogadorId) => {
                      const nome = (cartoes.find((c) => c.jogador_id === jogadorId) as unknown as {
                        jogadores: { nome: string } | null
                      })?.jogadores?.nome ?? '?'
                      const { amarelo, vermelho } = cartoesDoJogador(jogadorId)
                      return (
                        <p key={jogadorId} className="text-sm text-neutral-300">
                          {nome}
                          {amarelo > 0 && ` 🟨${amarelo > 1 ? amarelo : ''}`}
                          {vermelho > 0 && ' 🟥'}
                        </p>
                      )
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
