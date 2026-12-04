import type { ClassificacaoTime, Partida } from './types'

// Só o que o desempate precisa de cada partida.
export type PartidaConfronto = Pick<
  Partida,
  'time_a_id' | 'time_b_id' | 'vencedor_id' | 'status' | 'placar_a' | 'placar_b'
>

// Vôlei: placar_a/placar_b da partida são SETS ganhos. O desempate da FIVB usa os
// pontos corridos (soma dos pontos de todos os sets), que ficam na tabela `sets`.
export type PartidaVolei = Pick<Partida, 'time_a_id' | 'time_b_id' | 'vencedor_id' | 'status'> & {
  pontosA: number
  pontosB: number
}

// Monta PartidaVolei somando os pontos corridos dos sets de cada partida.
export function partidasVoleiComPontos(
  partidas: Pick<Partida, 'id' | 'time_a_id' | 'time_b_id' | 'vencedor_id' | 'status'>[],
  sets: { partida_id: string; placar_a: number; placar_b: number }[],
): (PartidaVolei & { id: string })[] {
  const soma = new Map<string, { a: number; b: number }>()
  for (const s of sets) {
    const atual = soma.get(s.partida_id) ?? { a: 0, b: 0 }
    atual.a += s.placar_a
    atual.b += s.placar_b
    soma.set(s.partida_id, atual)
  }
  return partidas.map((p) => ({
    id: p.id,
    time_a_id: p.time_a_id,
    time_b_id: p.time_b_id,
    vencedor_id: p.vencedor_id,
    status: p.status,
    pontosA: soma.get(p.id)?.a ?? 0,
    pontosB: soma.get(p.id)?.b ?? 0,
  }))
}

// Agrupa linhas consecutivas que a chave considera empatadas (lista já ordenada).
function agruparEmpatados<T>(ordenada: T[], mesmoGrupo: (a: T, b: T) => boolean): T[][] {
  const grupos: T[][] = []
  for (const item of ordenada) {
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && mesmoGrupo(ultimo[0], item)) ultimo.push(item)
    else grupos.push([item])
  }
  return grupos
}

// ---------- Futebol ----------
// Ordem: pontos > saldo de gols > confronto direto (mini-tabela entre os empatados:
// pontos, depois saldo nesses jogos) > nome do time (só pra ordem ficar estável).
export function ordenarClassificacao<T extends ClassificacaoTime>(
  linhas: T[],
  partidas: PartidaConfronto[],
): T[] {
  const base = [...linhas].sort((a, b) => b.pontos - a.pontos || b.saldo - a.saldo)
  const grupos = agruparEmpatados(base, (a, b) => a.pontos === b.pontos && a.saldo === b.saldo)
  return grupos.flatMap((g) => (g.length > 1 ? desempatarFutebol(g, partidas) : g))
}

function desempatarFutebol<T extends ClassificacaoTime>(empatados: T[], partidas: PartidaConfronto[]): T[] {
  const ids = new Set(empatados.map((t) => t.time_id))
  const mini = new Map<string, { pontos: number; saldo: number }>()
  for (const id of ids) mini.set(id, { pontos: 0, saldo: 0 })

  for (const p of partidas) {
    if (p.status !== 'finalizada') continue
    if (!ids.has(p.time_a_id) || !ids.has(p.time_b_id)) continue
    const a = mini.get(p.time_a_id)!
    const b = mini.get(p.time_b_id)!
    a.saldo += p.placar_a - p.placar_b
    b.saldo += p.placar_b - p.placar_a
    if (p.vencedor_id === p.time_a_id) a.pontos += 3
    else if (p.vencedor_id === p.time_b_id) b.pontos += 3
    else {
      a.pontos += 1
      b.pontos += 1
    }
  }

  return [...empatados].sort((x, y) => {
    const mx = mini.get(x.time_id)!
    const my = mini.get(y.time_id)!
    return my.pontos - mx.pontos || my.saldo - mx.saldo || x.time_nome.localeCompare(y.time_nome)
  })
}

// ---------- Vôlei (regra FIVB do vôlei de praia, fase de grupos) ----------
// Pontos de partida primeiro (aqui 3 por vitória; num round-robin com o mesmo nº de
// jogos ordena igual aos 2/1 da FIVB). Em caso de empate:
//  - 2 times: quociente de pontos corridos (feitos ÷ sofridos) em todos os jogos do
//    grupo; se persistir, vence quem ganhou o confronto direto.
//  - 3+ times: pontos de partida nos jogos entre os empatados; depois quociente de
//    pontos corridos nesses jogos; depois quociente de pontos em todos os jogos do
//    grupo. A FIVB termina em sorteio/seeding; aqui, nome do time.
// Fonte: regulamento FIVB Beach Pro Tour Finals 2022, seção 2.3 (Pool Standing).
type Totais = { feitos: number; sofridos: number }

// compara quocientes feitos/sofridos sem dividir (evita divisão por zero)
function compararQuociente(a: Totais, b: Totais): number {
  return b.feitos * a.sofridos - a.feitos * b.sofridos
}

export function ordenarClassificacaoVolei<T extends ClassificacaoTime>(
  linhas: T[],
  partidas: PartidaVolei[],
): T[] {
  const finalizadas = partidas.filter((p) => p.status === 'finalizada')

  const geral = new Map<string, Totais>()
  for (const l of linhas) geral.set(l.time_id, { feitos: 0, sofridos: 0 })
  for (const p of finalizadas) {
    const a = geral.get(p.time_a_id)
    const b = geral.get(p.time_b_id)
    if (a) {
      a.feitos += p.pontosA
      a.sofridos += p.pontosB
    }
    if (b) {
      b.feitos += p.pontosB
      b.sofridos += p.pontosA
    }
  }

  const base = [...linhas].sort((a, b) => b.pontos - a.pontos)
  const grupos = agruparEmpatados(base, (a, b) => a.pontos === b.pontos)
  return grupos.flatMap((g) =>
    g.length === 1 ? g : g.length === 2 ? desempatarDupla(g, geral, finalizadas) : desempatarGrupo(g, geral, finalizadas),
  )
}

function desempatarDupla<T extends ClassificacaoTime>(
  [x, y]: T[],
  geral: Map<string, Totais>,
  finalizadas: PartidaVolei[],
): T[] {
  const porQuociente = compararQuociente(geral.get(x.time_id)!, geral.get(y.time_id)!)
  if (porQuociente !== 0) return porQuociente < 0 ? [x, y] : [y, x]

  const confronto = finalizadas.find(
    (p) =>
      (p.time_a_id === x.time_id && p.time_b_id === y.time_id) ||
      (p.time_a_id === y.time_id && p.time_b_id === x.time_id),
  )
  if (confronto?.vencedor_id === x.time_id) return [x, y]
  if (confronto?.vencedor_id === y.time_id) return [y, x]
  return x.time_nome.localeCompare(y.time_nome) <= 0 ? [x, y] : [y, x]
}

function desempatarGrupo<T extends ClassificacaoTime>(
  empatados: T[],
  geral: Map<string, Totais>,
  finalizadas: PartidaVolei[],
): T[] {
  const ids = new Set(empatados.map((t) => t.time_id))
  const mini = new Map<string, Totais & { pontos: number }>()
  for (const id of ids) mini.set(id, { pontos: 0, feitos: 0, sofridos: 0 })

  for (const p of finalizadas) {
    if (!ids.has(p.time_a_id) || !ids.has(p.time_b_id)) continue
    const a = mini.get(p.time_a_id)!
    const b = mini.get(p.time_b_id)!
    a.feitos += p.pontosA
    a.sofridos += p.pontosB
    b.feitos += p.pontosB
    b.sofridos += p.pontosA
    if (p.vencedor_id === p.time_a_id) a.pontos += 3
    else if (p.vencedor_id === p.time_b_id) b.pontos += 3
  }

  return [...empatados].sort((x, y) => {
    const mx = mini.get(x.time_id)!
    const my = mini.get(y.time_id)!
    return (
      my.pontos - mx.pontos ||
      compararQuociente(mx, my) ||
      compararQuociente(geral.get(x.time_id)!, geral.get(y.time_id)!) ||
      x.time_nome.localeCompare(y.time_nome)
    )
  })
}
