import { supabase } from './supabaseClient'
import { nomeDoTime } from './nomeTime'
import { calcularEstadoSuper6, configSuper6, sortearLetras, type Dupla, type PartidaSuper6 } from './super6'
import type { ConfigSuper6, ConfigVolei, Partida, PresencaComJogador, Racha, Time } from './types'

// Leitura e escrita do Super 6 no Supabase. A regra (rodadas, jogos, classificação)
// fica em lib/super6.ts, pura; aqui só busca/grava no formato que o app já usa.

type PartidaBase = Pick<
  Partida,
  'id' | 'created_at' | 'status' | 'time_a_id' | 'time_b_id' | 'vencedor_id' | 'placar_a' | 'placar_b'
>

export type DadosSuper6 = {
  racha: Racha
  confirmados: PresencaComJogador[]
  nomes: Map<string, string>
  partidas: PartidaBase[]
  partidasSuper6: PartidaSuper6[]
  setsPorPartida: Map<string, { a: number; b: number }>
}

export async function carregarSuper6(rachaId: string): Promise<{ dados: DadosSuper6 | null; erro: string | null }> {
  const [{ data: racha, error: erroRacha }, { data: presencas, error: erroPresencas }, { data: partidas, error: erroPartidas }] =
    await Promise.all([
      supabase.from('rachas').select('*').eq('id', rachaId).single(),
      supabase
        .from('presencas_racha')
        .select('jogador_id, status, time_id, pediu_vaga_em, jogadores(id, nome, user_id, email, created_at)')
        .eq('racha_id', rachaId),
      supabase
        .from('partidas')
        .select('id, created_at, status, time_a_id, time_b_id, vencedor_id, placar_a, placar_b')
        .eq('racha_id', rachaId)
        .order('created_at', { ascending: true }),
    ])

  if (erroRacha || !racha) return { dados: null, erro: erroRacha?.message ?? 'Racha não encontrado' }
  if (erroPresencas || erroPartidas) {
    return { dados: null, erro: erroPresencas?.message ?? erroPartidas?.message ?? 'Erro ao carregar' }
  }

  const todas = (presencas ?? []) as unknown as PresencaComJogador[]
  const nomes = new Map(todas.filter((p) => p.jogadores?.nome).map((p) => [p.jogador_id, p.jogadores!.nome]))
  const listaPartidas = (partidas ?? []) as PartidaBase[]
  const ids = listaPartidas.map((p) => p.id)

  const escalacoes: { partida_id: string; jogador_id: string; time_id: string }[] = []
  const setsPorPartida = new Map<string, { a: number; b: number }>()

  if (ids.length > 0) {
    const [{ data: escData, error: erroEsc }, { data: setsData, error: erroSets }] = await Promise.all([
      supabase.from('escalacoes_partida').select('partida_id, jogador_id, time_id').in('partida_id', ids),
      supabase.from('sets').select('partida_id, placar_a, placar_b').in('partida_id', ids),
    ])
    if (erroEsc || erroSets) return { dados: null, erro: erroEsc?.message ?? erroSets?.message ?? 'Erro ao carregar' }
    escalacoes.push(...(escData ?? []))
    for (const s of setsData ?? []) {
      const soma = setsPorPartida.get(s.partida_id) ?? { a: 0, b: 0 }
      soma.a += s.placar_a
      soma.b += s.placar_b
      setsPorPartida.set(s.partida_id, soma)
    }
  }

  const partidasSuper6: PartidaSuper6[] = listaPartidas.map((p) => {
    const lado = (timeId: string) =>
      escalacoes.filter((e) => e.partida_id === p.id && e.time_id === timeId).map((e) => e.jogador_id)
    return {
      id: p.id,
      created_at: p.created_at,
      status: p.status,
      duplaA: lado(p.time_a_id),
      duplaB: lado(p.time_b_id),
      vencedor: p.vencedor_id === p.time_a_id ? 'A' : p.vencedor_id === p.time_b_id ? 'B' : null,
      pontosA: setsPorPartida.get(p.id)?.a ?? 0,
      pontosB: setsPorPartida.get(p.id)?.b ?? 0,
    }
  })

  return {
    dados: {
      racha,
      confirmados: todas.filter((p) => p.status === 'confirmado'),
      nomes,
      partidas: listaPartidas,
      partidasSuper6,
      setsPorPartida,
    },
    erro: null,
  }
}

async function salvarConfig(racha: Racha, super6: ConfigSuper6 | null): Promise<string | null> {
  const { super6: _anterior, ...resto } = racha.config as ConfigVolei
  void _anterior
  const config: ConfigVolei = super6 ? { ...resto, super6 } : resto
  const { error } = await supabase.from('rachas').update({ config }).eq('id', racha.id)
  return error?.message ?? null
}

// Começa (ou sorteia de novo, antes do 1º jogo) as letras A–F entre os 6 confirmados.
export async function iniciarSuper6(dados: DadosSuper6): Promise<string | null> {
  const ids = dados.confirmados.map((p) => p.jogador_id)
  if (ids.length !== 6) return `Super 6 precisa de exatamente 6 confirmados (agora: ${ids.length})`
  const ultima = dados.partidas[dados.partidas.length - 1]
  return salvarConfig(dados.racha, { letras: sortearLetras(ids), depois_de: ultima?.created_at ?? null })
}

// Sem nenhum jogo do Super 6 ainda: desfaz (o racha volta a oferecer a opção).
// Com jogo: encerra — nada depois da última partida atual conta.
export async function encerrarSuper6(dados: DadosSuper6): Promise<string | null> {
  const config = configSuper6(dados.racha)
  if (!config) return null
  const estado = calcularEstadoSuper6(config, dados.partidasSuper6)
  if (estado.finalizados.length === 0 && !estado.emAndamento) return salvarConfig(dados.racha, null)
  const ultima = dados.partidas[dados.partidas.length - 1]
  return salvarConfig(dados.racha, { ...config, encerrado: true, ate: ultima?.created_at ?? null })
}

// Time da dupla: reaproveita o que já existe no racha com os mesmos dois jogadores
// (pela escalação mais recente; sem partida, pela presença), senão cria um novo com
// o nome dos jogadores. Mesma regra do Jogo rápido: nada de dois times com a mesma dupla.
async function timeDaDupla(rachaId: string, dupla: Dupla, nomes: Map<string, string>): Promise<{ id: string | null; erro: string | null }> {
  const [{ data: times }, { data: partidas }, { data: presencas }] = await Promise.all([
    supabase.from('times').select('*').eq('racha_id', rachaId),
    supabase.from('partidas').select('id, created_at').eq('racha_id', rachaId).order('created_at', { ascending: false }),
    supabase.from('presencas_racha').select('jogador_id, time_id').eq('racha_id', rachaId),
  ])

  const ordemPartida = new Map((partidas ?? []).map((p, i) => [p.id, i]))
  const ids = (partidas ?? []).map((p) => p.id)
  const { data: escalacoes } = ids.length
    ? await supabase.from('escalacoes_partida').select('partida_id, jogador_id, time_id').in('partida_id', ids)
    : { data: [] as { partida_id: string; jogador_id: string; time_id: string }[] }

  function membros(time: Time): string[] {
    const doTime = (escalacoes ?? []).filter((e) => e.time_id === time.id)
    if (doTime.length > 0) {
      const maisRecente = doTime.reduce((a, b) => ((ordemPartida.get(a.partida_id) ?? 0) <= (ordemPartida.get(b.partida_id) ?? 0) ? a : b))
      return doTime.filter((e) => e.partida_id === maisRecente.partida_id).map((e) => e.jogador_id)
    }
    return (presencas ?? []).filter((p) => p.time_id === time.id).map((p) => p.jogador_id)
  }

  const existente = (times ?? []).find((t) => {
    const m = membros(t)
    return m.length === 2 && dupla.every((id) => m.includes(id))
  })
  if (existente) return { id: existente.id, erro: null }

  const nome = nomeDoTime(dupla.map((id) => nomes.get(id) ?? '')) || 'Dupla'
  const { data, error } = await supabase.from('times').insert({ racha_id: rachaId, nome }).select().single()
  if (error || !data) return { id: null, erro: error?.message ?? 'Erro ao criar time' }
  return { id: data.id, erro: null }
}

// Cria a partida do próximo jogo, igual ao Jogo rápido: times das duplas,
// presença em sincronia, partida em andamento, set 1 e escalação.
export async function criarJogoSuper6(
  rachaId: string,
  duplaA: Dupla,
  duplaB: Dupla,
  nomes: Map<string, string>,
): Promise<{ partidaId: string | null; erro: string | null }> {
  const a = await timeDaDupla(rachaId, duplaA, nomes)
  if (a.erro || !a.id) return { partidaId: null, erro: a.erro }
  const b = await timeDaDupla(rachaId, duplaB, nomes)
  if (b.erro || !b.id) return { partidaId: null, erro: b.erro }

  await supabase.from('presencas_racha').update({ time_id: a.id }).eq('racha_id', rachaId).in('jogador_id', [...duplaA])
  await supabase.from('presencas_racha').update({ time_id: b.id }).eq('racha_id', rachaId).in('jogador_id', [...duplaB])

  const { data: partida, error: erroPartida } = await supabase
    .from('partidas')
    .insert({ racha_id: rachaId, time_a_id: a.id, time_b_id: b.id, status: 'em_andamento' })
    .select()
    .single()
  if (erroPartida || !partida) return { partidaId: null, erro: erroPartida?.message ?? 'Erro ao criar partida' }

  const { error: erroSet } = await supabase.from('sets').insert({ partida_id: partida.id, numero: 1 })
  if (erroSet) return { partidaId: null, erro: erroSet.message }

  const { error: erroEscalacao } = await supabase.from('escalacoes_partida').insert([
    ...duplaA.map((jogador_id) => ({ partida_id: partida.id, jogador_id, time_id: a.id! })),
    ...duplaB.map((jogador_id) => ({ partida_id: partida.id, jogador_id, time_id: b.id! })),
  ])
  if (erroEscalacao) return { partidaId: null, erro: erroEscalacao.message }

  return { partidaId: partida.id, erro: null }
}
