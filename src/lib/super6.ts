import type { ConfigSuper6, ConfigVolei, Racha, StatusPartida } from './types'

// Super 6: racha de vôlei com exatamente 6 pessoas, em rodadas de 3 duplas e 3
// jogos. Cada dupla joga 2 e descansa 1; a cada rodada todo mundo troca de
// parceiro. A vitória vale 1 ponto pra cada jogador da dupla (pontuação individual).
//
// Tudo aqui é puro: o estado (rodada, jogos, próximo jogo, classificação) é
// derivado das partidas que o app já grava, nada de tabela própria. O que fica
// salvo é só o sorteio das letras em rachas.config.super6 (ver ConfigSuper6).

export const LETRAS_SUPER6 = ['A', 'B', 'C', 'D', 'E', 'F'] as const

// Duplas de cada rodada, por índice da letra (0 = A … 5 = F). As 5 linhas cobrem
// as 15 parcerias possíveis, uma vez cada. Da 6ª rodada em diante a tabela recomeça.
export const TABELA_SUPER6: readonly (readonly [number, number])[][] = [
  [[0, 1], [2, 3], [4, 5]], // R1: AB, CD, EF
  [[0, 2], [1, 4], [3, 5]], // R2: AC, BE, DF
  [[0, 3], [1, 5], [2, 4]], // R3: AD, BF, CE
  [[0, 4], [1, 3], [2, 5]], // R4: AE, BD, CF
  [[0, 5], [1, 2], [3, 4]], // R5: AF, BC, DE
]

export type Dupla = readonly [string, string]

// Um confronto: as duas duplas em quadra e a que fica de fora.
export type ConfrontoSuper6 = { duplaA: Dupla; duplaB: Dupla; fora: Dupla }

// Só o que o Super 6 precisa de cada partida do racha. duplaA/duplaB são os
// jogadores escalados em cada lado; pontos são os pontos corridos (soma dos sets).
export type PartidaSuper6 = {
  id: string
  created_at: string
  status: StatusPartida
  duplaA: string[]
  duplaB: string[]
  vencedor: 'A' | 'B' | null
  pontosA: number
  pontosB: number
}

// Partida que conta pro Super 6, já com a rodada e o número do jogo. duplaA/duplaB
// seguem os lados da partida (não necessariamente a ordem do confronto esperado).
export type JogoSuper6 = {
  partida: PartidaSuper6
  rodada: number
  numero: 1 | 2 | 3
  duplaA: Dupla
  duplaB: Dupla
  fora: Dupla
}

export type EstadoSuper6 = {
  rodada: number // rodada atual (começa em 1)
  duplas: Dupla[] // duplas da rodada atual
  jogos: JogoSuper6[] // jogos da rodada atual: finalizados e, por último, o em andamento
  emAndamento: JogoSuper6 | null
  proximo: ConfrontoSuper6 | null // null enquanto há jogo em andamento ou depois de encerrado
  rodadasCompletas: number
  finalizados: JogoSuper6[] // todos os jogos válidos já finalizados, em ordem
  descansaramNoUltimo: Dupla | null // quem ficou de fora no 3º jogo da rodada anterior
  ignoradas: string[] // partidas do período que não batem com o jogo esperado
}

export type LinhaSuper6 = {
  jogador_id: string
  letra: string
  posicao: number
  jogos: number
  vitorias: number
  saldo: number
  feitos: number
}

export function configSuper6(racha: Pick<Racha, 'modalidade' | 'config'>): ConfigSuper6 | null {
  if (racha.modalidade !== 'volei') return null
  const s = (racha.config as ConfigVolei).super6
  return s && Array.isArray(s.letras) && s.letras.length === 6 ? s : null
}

// Opção de começar: vôlei, Jogo rápido, duplas, exatamente 6 confirmados e
// nenhum Super 6 já começado nesse racha.
export function podeOferecerSuper6(
  racha: Pick<Racha, 'modalidade' | 'modo' | 'tamanho_equipe' | 'config'>,
  totalConfirmados: number,
): boolean {
  return (
    racha.modalidade === 'volei' &&
    racha.modo === 'rapido' &&
    racha.tamanho_equipe === 2 &&
    totalConfirmados === 6 &&
    !configSuper6(racha)
  )
}

// Sorteia quem fica com cada letra (A–F). `aleatorio` é injetável pra teste.
export function sortearLetras(jogadorIds: string[], aleatorio: () => number = Math.random): string[] {
  if (jogadorIds.length !== 6) throw new Error('Super 6 precisa de exatamente 6 jogadores')
  const copia = [...jogadorIds]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

// Linha da tabela usada na rodada (1 → R1 … 5 → R5, 6 → R1 de novo …).
export function linhaDaTabela(rodada: number): number {
  return (rodada - 1) % TABELA_SUPER6.length
}

export function duplasDaRodada(letras: string[], rodada: number): Dupla[] {
  return TABELA_SUPER6[linhaDaTabela(rodada)].map(([i, j]) => [letras[i], letras[j]] as const)
}

export function letraDe(letras: string[], jogadorId: string): string {
  const i = letras.indexOf(jogadorId)
  return i >= 0 ? LETRAS_SUPER6[i] : '?'
}

export function letrasDaDupla(letras: string[], dupla: readonly string[]): string {
  return dupla.map((id) => letraDe(letras, id)).join('')
}

export function mesmaDupla(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id))
}

// Jogo 1 da rodada. Na 1ª: AB x CD, EF de fora. Nas outras: as duas duplas que
// têm os dois jogadores que descansaram no 3º jogo da rodada anterior — eles
// sempre caem em duplas diferentes (cada rodada troca todos os parceiros), então
// ninguém fica dois jogos seguidos de fora.
export function primeiroJogo(letras: string[], rodada: number, descansaram: Dupla | null): ConfrontoSuper6 {
  const duplas = duplasDaRodada(letras, rodada)
  if (!descansaram) return { duplaA: duplas[0], duplaB: duplas[1], fora: duplas[2] }

  const duplaA = duplas.find((d) => d.includes(descansaram[0]))!
  const duplaB = duplas.find((d) => d.includes(descansaram[1]))!
  const fora = duplas.find((d) => d !== duplaA && d !== duplaB)!
  return { duplaA, duplaB, fora }
}

function vencedoraDe(jogo: JogoSuper6): Dupla {
  return jogo.partida.vencedor === 'A' ? jogo.duplaA : jogo.duplaB
}

function perdedoraDe(jogo: JogoSuper6): Dupla {
  return jogo.partida.vencedor === 'A' ? jogo.duplaB : jogo.duplaA
}

// Próximo confronto da rodada, dado o que já foi jogado nela.
// Jogo 2: vencedor do 1 x quem estava de fora. Jogo 3: as duas que ainda não se
// enfrentaram (perdedor do 1 x quem entrou no 2); o vencedor do 1 descansa.
export function proximoConfronto(
  letras: string[],
  rodada: number,
  jogosDaRodada: JogoSuper6[],
  descansaram: Dupla | null,
): ConfrontoSuper6 | null {
  if (jogosDaRodada.length === 0) return primeiroJogo(letras, rodada, descansaram)
  const j1 = jogosDaRodada[0]
  if (jogosDaRodada.length === 1) return { duplaA: vencedoraDe(j1), duplaB: j1.fora, fora: perdedoraDe(j1) }
  if (jogosDaRodada.length === 2) return { duplaA: perdedoraDe(j1), duplaB: j1.fora, fora: vencedoraDe(j1) }
  return null
}

function bate(p: PartidaSuper6, c: ConfrontoSuper6): boolean {
  return (
    (mesmaDupla(p.duplaA, c.duplaA) && mesmaDupla(p.duplaB, c.duplaB)) ||
    (mesmaDupla(p.duplaA, c.duplaB) && mesmaDupla(p.duplaB, c.duplaA))
  )
}

function noPeriodo(p: PartidaSuper6, config: ConfigSuper6): boolean {
  const t = Date.parse(p.created_at)
  if (config.depois_de && !(t > Date.parse(config.depois_de))) return false
  if (config.encerrado && config.ate && t > Date.parse(config.ate)) return false
  if (config.encerrado && !config.ate) return false
  return true
}

// Percorre as partidas do período em ordem de criação. Cada uma que bate com o
// jogo esperado avança o Super 6; as outras (criadas pelo "+ Nova partida" com
// outras duplas) são ignoradas e seguem como partida comum.
export function calcularEstadoSuper6(config: ConfigSuper6, partidas: PartidaSuper6[]): EstadoSuper6 {
  const { letras } = config
  const ordenadas = partidas
    .filter((p) => noPeriodo(p, config))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))

  let rodada = 1
  let jogos: JogoSuper6[] = []
  let descansaram: Dupla | null = null
  let emAndamento: JogoSuper6 | null = null
  const finalizados: JogoSuper6[] = []
  const ignoradas: string[] = []

  for (const p of ordenadas) {
    if (emAndamento) {
      ignoradas.push(p.id)
      continue
    }

    const esperado = proximoConfronto(letras, rodada, jogos, descansaram)!
    const finalizada = p.status === 'finalizada'
    if (!bate(p, esperado) || (finalizada && !p.vencedor)) {
      ignoradas.push(p.id)
      continue
    }

    const ladoAEhA = mesmaDupla(p.duplaA, esperado.duplaA)
    const jogo: JogoSuper6 = {
      partida: p,
      rodada,
      numero: (jogos.length + 1) as 1 | 2 | 3,
      duplaA: ladoAEhA ? esperado.duplaA : esperado.duplaB,
      duplaB: ladoAEhA ? esperado.duplaB : esperado.duplaA,
      fora: esperado.fora,
    }

    if (!finalizada) {
      emAndamento = jogo
      continue
    }

    jogos.push(jogo)
    finalizados.push(jogo)
    if (jogos.length === 3) {
      descansaram = jogo.fora
      rodada++
      jogos = []
    }
  }

  return {
    rodada,
    duplas: duplasDaRodada(letras, rodada),
    jogos: emAndamento ? [...jogos, emAndamento] : jogos,
    emAndamento,
    proximo: emAndamento || config.encerrado ? null : proximoConfronto(letras, rodada, jogos, descansaram),
    rodadasCompletas: rodada - 1,
    finalizados,
    descansaramNoUltimo: descansaram,
    ignoradas,
  }
}

// Classificação individual, jogo a jogo: vitórias (1 ponto por jogador da dupla
// vencedora), depois saldo de pontos, depois pontos feitos. Empate em tudo divide
// a posição; a ordem entre empatados segue a letra, só pra ficar estável.
export function classificarSuper6(letras: string[], finalizados: JogoSuper6[]): LinhaSuper6[] {
  const linhas = new Map<string, LinhaSuper6>(
    letras.map((id, i) => [
      id,
      { jogador_id: id, letra: LETRAS_SUPER6[i], posicao: 0, jogos: 0, vitorias: 0, saldo: 0, feitos: 0 },
    ]),
  )

  for (const j of finalizados) {
    const { pontosA, pontosB, vencedor } = j.partida
    const lados: [Dupla, number, number, boolean][] = [
      [j.duplaA, pontosA, pontosB, vencedor === 'A'],
      [j.duplaB, pontosB, pontosA, vencedor === 'B'],
    ]
    for (const [dupla, feitos, sofridos, venceu] of lados) {
      for (const id of dupla) {
        const l = linhas.get(id)
        if (!l) continue
        l.jogos++
        l.feitos += feitos
        l.saldo += feitos - sofridos
        if (venceu) l.vitorias++
      }
    }
  }

  const ordenadas = [...linhas.values()].sort(
    (a, b) => b.vitorias - a.vitorias || b.saldo - a.saldo || b.feitos - a.feitos || a.letra.localeCompare(b.letra),
  )
  ordenadas.forEach((l, i) => {
    const ant = ordenadas[i - 1]
    l.posicao =
      ant && ant.vitorias === l.vitorias && ant.saldo === l.saldo && ant.feitos === l.feitos ? ant.posicao : i + 1
  })
  return ordenadas
}
