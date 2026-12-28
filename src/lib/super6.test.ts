import { describe, expect, it } from 'vitest'
import {
  TABELA_SUPER6,
  calcularEstadoSuper6,
  classificarSuper6,
  configSuper6,
  duplasDaRodada,
  letrasDaDupla,
  mesmaDupla,
  podeOferecerSuper6,
  primeiroJogo,
  sortearLetras,
  type ConfrontoSuper6,
  type Dupla,
  type PartidaSuper6,
} from './super6'
import type { ConfigSuper6, Racha } from './types'

// jogador_id = a própria letra, pra ler os testes direto na tabela da regra
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F']
const CONFIG: ConfigSuper6 = { letras: LETRAS, depois_de: null }

const txt = (d: readonly string[]) => [...d].sort().join('')
const txtConfronto = (c: ConfrontoSuper6 | null) =>
  c ? `${[txt(c.duplaA), txt(c.duplaB)].sort().join(' x ')} / fora ${txt(c.fora)}` : null

let relogio = 0
function partida(
  duplaA: readonly string[],
  duplaB: readonly string[],
  vencedor: 'A' | 'B' | null,
  extra: Partial<PartidaSuper6> = {},
): PartidaSuper6 {
  relogio++
  return {
    id: `p${relogio}`,
    created_at: new Date(Date.UTC(2026, 11, 28, 9, 0, relogio)).toISOString(),
    status: vencedor ? 'finalizada' : 'em_andamento',
    duplaA: [...duplaA],
    duplaB: [...duplaB],
    vencedor,
    pontosA: vencedor === 'A' ? 15 : vencedor === 'B' ? 10 : 0,
    pontosB: vencedor === 'B' ? 15 : vencedor === 'A' ? 10 : 0,
    ...extra,
  }
}

// Joga o próximo confronto sugerido. `ganha` = 'A' (duplaA do confronto) ou 'B'.
function jogarProximo(partidas: PartidaSuper6[], ganha: 'A' | 'B' = 'A', config = CONFIG): PartidaSuper6 {
  const { proximo } = calcularEstadoSuper6(config, partidas)
  if (!proximo) throw new Error('sem próximo jogo')
  const p = partida(proximo.duplaA, proximo.duplaB, ganha)
  partidas.push(p)
  return p
}

function jogarRodadas(n: number, escolha: (i: number) => 'A' | 'B' = () => 'A'): PartidaSuper6[] {
  const partidas: PartidaSuper6[] = []
  for (let i = 0; i < n * 3; i++) jogarProximo(partidas, escolha(i))
  return partidas
}

describe('tabela de duplas', () => {
  it('tem as 5 rodadas da regra', () => {
    const rodadas = [1, 2, 3, 4, 5].map((r) => duplasDaRodada(LETRAS, r).map((d) => d.join('')))
    expect(rodadas).toEqual([
      ['AB', 'CD', 'EF'],
      ['AC', 'BE', 'DF'],
      ['AD', 'BF', 'CE'],
      ['AE', 'BD', 'CF'],
      ['AF', 'BC', 'DE'],
    ])
  })

  it('em 5 rodadas cada um joga com todos os outros exatamente uma vez', () => {
    const parcerias = TABELA_SUPER6.flat().map(([i, j]) => `${i}${j}`)
    expect(parcerias).toHaveLength(15)
    expect(new Set(parcerias).size).toBe(15)
    for (const linha of TABELA_SUPER6) expect(new Set(linha.flat()).size).toBe(6)
  })

  it('usa o jogador sorteado pra cada letra', () => {
    const letras = ['ana', 'bia', 'caio', 'duda', 'edu', 'fe']
    expect(duplasDaRodada(letras, 2)).toEqual([
      ['ana', 'caio'],
      ['bia', 'edu'],
      ['duda', 'fe'],
    ])
    expect(letrasDaDupla(letras, ['edu', 'bia'])).toBe('EB')
  })
})

describe('ordem dos jogos dentro da rodada', () => {
  it('rodada 1 começa com AB x CD e EF de fora', () => {
    expect(txtConfronto(calcularEstadoSuper6(CONFIG, []).proximo)).toBe('AB x CD / fora EF')
  })

  it('quem ganha o 1º fica e pega a de fora; o 3º é entre as duas que não se enfrentaram', () => {
    const partidas: PartidaSuper6[] = []
    jogarProximo(partidas, 'B') // CD ganha de AB
    expect(txtConfronto(calcularEstadoSuper6(CONFIG, partidas).proximo)).toBe('CD x EF / fora AB')

    jogarProximo(partidas, 'A') // CD ganha de EF
    expect(txtConfronto(calcularEstadoSuper6(CONFIG, partidas).proximo)).toBe('AB x EF / fora CD')

    jogarProximo(partidas, 'A')
    const estado = calcularEstadoSuper6(CONFIG, partidas)
    expect(estado.rodadasCompletas).toBe(1)
    expect(estado.rodada).toBe(2)
  })

  it('cada dupla joga 2 e descansa 1, e todas se enfrentam uma vez', () => {
    for (const escolhas of [['A', 'A', 'A'], ['B', 'B', 'B'], ['A', 'B', 'A'], ['B', 'A', 'B']] as const) {
      const partidas: PartidaSuper6[] = []
      escolhas.forEach((e) => jogarProximo(partidas, e))
      const jogos = partidas.map((p) => [txt(p.duplaA), txt(p.duplaB)].sort().join('x'))
      expect(new Set(jogos)).toEqual(new Set(['ABxCD', 'ABxEF', 'CDxEF']))
    }
  })

  it('não sugere o próximo enquanto tem jogo em andamento', () => {
    const partidas = [partida(['A', 'B'], ['C', 'D'], null)]
    const estado = calcularEstadoSuper6(CONFIG, partidas)
    expect(estado.proximo).toBeNull()
    expect(estado.emAndamento?.numero).toBe(1)
    expect(estado.jogos).toHaveLength(1)
  })

  it('aceita a partida com os lados invertidos', () => {
    const partidas = [partida(['D', 'C'], ['B', 'A'], 'A')] // CD ganhou
    const estado = calcularEstadoSuper6(CONFIG, partidas)
    expect(estado.finalizados).toHaveLength(1)
    expect(txtConfronto(estado.proximo)).toBe('CD x EF / fora AB')
  })
})

describe('quem descansou entra jogando', () => {
  it('quem descansou no 3º jogo joga o 1º da rodada seguinte, em duplas diferentes', () => {
    for (let combo = 0; combo < 8; combo++) {
      const partidas = jogarRodadas(5, (i) => ((combo >> i % 3) & 1 ? 'A' : 'B'))
      // checa a passagem de cada rodada pra próxima (inclusive da 5ª pra 6ª)
      for (let r = 1; r <= 5; r++) {
        const terceiro = partidas[r * 3 - 1]
        const descansaram = [...'ABCDEF'].filter((l) => ![...terceiro.duplaA, ...terceiro.duplaB].includes(l))
        const parcial = partidas.slice(0, r * 3)
        const { proximo } = calcularEstadoSuper6(CONFIG, parcial)
        const emQuadra = [...proximo!.duplaA, ...proximo!.duplaB]
        expect(emQuadra).toEqual(expect.arrayContaining(descansaram))
        expect(mesmaDupla(proximo!.duplaA, descansaram)).toBe(false)
      }
    }
  })

  it('ninguém fica dois jogos seguidos de fora em 10 rodadas', () => {
    const partidas = jogarRodadas(10, (i) => (i % 4 === 1 ? 'B' : 'A'))
    let foraAntes: string[] = []
    for (const p of partidas) {
      const fora = [...'ABCDEF'].filter((l) => ![...p.duplaA, ...p.duplaB].includes(l))
      expect(fora.some((l) => foraAntes.includes(l))).toBe(false)
      foraAntes = fora
    }
  })

  it('primeiroJogo põe cada um que descansou numa dupla', () => {
    const descansaram: Dupla = ['A', 'B'] // AB descansou no fim da R1
    expect(txtConfronto(primeiroJogo(LETRAS, 2, descansaram))).toBe('AC x BE / fora DF')
  })
})

describe('rodadas e partidas que não contam', () => {
  it('ignora partida com outras duplas e segue esperando o jogo certo', () => {
    const partidas = [partida(['A', 'C'], ['B', 'D'], 'A')]
    const estado = calcularEstadoSuper6(CONFIG, partidas)
    expect(estado.ignoradas).toEqual([partidas[0].id])
    expect(estado.finalizados).toHaveLength(0)
    expect(txtConfronto(estado.proximo)).toBe('AB x CD / fora EF')
  })

  it('ignora partidas de antes de começar o Super 6', () => {
    const antiga = partida(['A', 'B'], ['C', 'D'], 'A')
    const config = { ...CONFIG, depois_de: antiga.created_at }
    const nova = partida(['A', 'B'], ['C', 'D'], 'B')
    const estado = calcularEstadoSuper6(config, [antiga, nova])
    expect(estado.finalizados.map((j) => j.partida.id)).toEqual([nova.id])
  })

  it('ordena pelas datas de criação, não pela ordem recebida', () => {
    const partidas = jogarRodadas(1)
    const estado = calcularEstadoSuper6(CONFIG, [...partidas].reverse())
    expect(estado.rodadasCompletas).toBe(1)
  })

  it('partida finalizada sem vencedor não conta', () => {
    const p = partida(['A', 'B'], ['C', 'D'], null, { status: 'finalizada' })
    const estado = calcularEstadoSuper6(CONFIG, [p])
    expect(estado.finalizados).toHaveLength(0)
    expect(estado.ignoradas).toEqual([p.id])
  })

  it('depois de encerrado não sugere mais jogo e ignora partidas novas', () => {
    const partidas = jogarRodadas(1)
    jogarProximo(partidas) // 1º jogo da rodada 2
    const config = { ...CONFIG, encerrado: true, ate: partidas[partidas.length - 1].created_at }
    partidas.push(partida(['A', 'C'], ['D', 'F'], 'A')) // seria o jogo 2 da rodada 2
    const estado = calcularEstadoSuper6(config, partidas)
    expect(estado.proximo).toBeNull()
    expect(estado.finalizados).toHaveLength(4)
    expect(estado.rodada).toBe(2)
    expect(estado.jogos).toHaveLength(1)
  })
})

describe('a partir da 6ª rodada', () => {
  it('a tabela recomeça: rodada 6 = 1, 7 = 2 … 10 = 5, 11 = 1', () => {
    for (let r = 6; r <= 11; r++) expect(duplasDaRodada(LETRAS, r)).toEqual(duplasDaRodada(LETRAS, ((r - 1) % 5) + 1))
  })

  it('o estado chega na rodada 6 com as duplas da rodada 1 e segue as mesmas regras', () => {
    const partidas = jogarRodadas(5, (i) => (i % 2 ? 'B' : 'A'))
    const estado = calcularEstadoSuper6(CONFIG, partidas)
    expect(estado.rodadasCompletas).toBe(5)
    expect(estado.rodada).toBe(6)
    expect(estado.duplas.map((d) => d.join(''))).toEqual(['AB', 'CD', 'EF'])
    // o 1º jogo da 6ª NÃO é AB x CD fixo: depende de quem descansou no fim da 5ª
    const emQuadra = [...estado.proximo!.duplaA, ...estado.proximo!.duplaB]
    expect(emQuadra).toEqual(expect.arrayContaining([...estado.descansaramNoUltimo!]))
  })

  it('em 10 rodadas cada parceria se repete exatamente 2 vezes', () => {
    const partidas = jogarRodadas(10)
    const contagem = new Map<string, number>()
    for (let r = 0; r < 10; r++) {
      const rodada = partidas.slice(r * 3, r * 3 + 3)
      const duplas = new Set(rodada.flatMap((p) => [txt(p.duplaA), txt(p.duplaB)]))
      expect(duplas.size).toBe(3)
      for (const d of duplas) contagem.set(d, (contagem.get(d) ?? 0) + 1)
    }
    expect(contagem.size).toBe(15)
    expect([...contagem.values()].every((n) => n === 2)).toBe(true)
  })
})

describe('classificação individual', () => {
  it('vitória vale 1 ponto pra cada jogador da dupla', () => {
    const partidas = [partida(['A', 'B'], ['C', 'D'], 'A')]
    const tabela = classificarSuper6(LETRAS, calcularEstadoSuper6(CONFIG, partidas).finalizados)
    const v = Object.fromEntries(tabela.map((l) => [l.letra, l.vitorias]))
    expect(v).toEqual({ A: 1, B: 1, C: 0, D: 0, E: 0, F: 0 })
    expect(tabela.find((l) => l.letra === 'E')!.jogos).toBe(0)
  })

  it('conta jogo a jogo, inclusive no meio da rodada', () => {
    const partidas: PartidaSuper6[] = []
    jogarProximo(partidas, 'A')
    jogarProximo(partidas, 'A')
    const tabela = classificarSuper6(LETRAS, calcularEstadoSuper6(CONFIG, partidas).finalizados)
    expect(tabela[0]).toMatchObject({ letra: 'A', vitorias: 2, jogos: 2, posicao: 1 })
    expect(tabela[1]).toMatchObject({ letra: 'B', vitorias: 2, posicao: 1 })
  })

  it('desempata por saldo e depois por pontos feitos', () => {
    // R1: AB 15x13 CD · AB 15x5 EF · CD 21x19 EF (placar inventado pra separar)
    const partidas = [
      partida(['A', 'B'], ['C', 'D'], 'A', { pontosA: 15, pontosB: 13 }),
      partida(['A', 'B'], ['E', 'F'], 'A', { pontosA: 15, pontosB: 5 }),
      partida(['C', 'D'], ['E', 'F'], 'A', { pontosA: 21, pontosB: 19 }),
    ]
    const estado = calcularEstadoSuper6(CONFIG, partidas)
    expect(estado.rodadasCompletas).toBe(1)
    const tabela = classificarSuper6(LETRAS, estado.finalizados)
    const resumo = tabela.map((l) => `${l.posicao}${l.letra} v${l.vitorias} s${l.saldo} f${l.feitos}`)
    expect(resumo).toEqual([
      '1A v2 s12 f30',
      '1B v2 s12 f30',
      '3C v1 s0 f34',
      '3D v1 s0 f34',
      '5E v0 s-12 f24',
      '5F v0 s-12 f24',
    ])
  })

  it('com vitórias e saldo iguais, quem fez mais pontos fica na frente', () => {
    const partidas = [
      partida(['A', 'B'], ['C', 'D'], 'A', { pontosA: 25, pontosB: 20 }),
      partida(['A', 'B'], ['E', 'F'], 'B', { pontosA: 10, pontosB: 15 }),
      partida(['C', 'D'], ['E', 'F'], 'A', { pontosA: 15, pontosB: 10 }),
    ]
    const tabela = classificarSuper6(LETRAS, calcularEstadoSuper6(CONFIG, partidas).finalizados)
    // todos: 1 vitória, saldo 0. Feitos: AB 35, CD 35, EF 25
    expect(tabela.map((l) => `${l.posicao}${l.letra} v${l.vitorias} s${l.saldo} f${l.feitos}`)).toEqual([
      '1A v1 s0 f35',
      '1B v1 s0 f35',
      '1C v1 s0 f35',
      '1D v1 s0 f35',
      '5E v1 s0 f25',
      '5F v1 s0 f25',
    ])
  })

  it('saldo pesa mais que pontos feitos', () => {
    const partidas = [
      partida(['A', 'B'], ['C', 'D'], 'B', { pontosA: 20, pontosB: 25 }), // CD
      partida(['C', 'D'], ['E', 'F'], 'B', { pontosA: 14, pontosB: 16 }), // EF
      partida(['A', 'B'], ['E', 'F'], 'A', { pontosA: 15, pontosB: 3 }), // AB
    ]
    const tabela = classificarSuper6(LETRAS, calcularEstadoSuper6(CONFIG, partidas).finalizados)
    // AB: v1 saldo +7 feitos 35 · CD: v1 saldo +3 feitos 39 · EF: v1 saldo -10 feitos 19
    expect(tabela.map((l) => l.letra)).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
    expect(tabela.map((l) => l.posicao)).toEqual([1, 1, 3, 3, 5, 5])
  })

  it('ponto vai com a pessoa quando a dupla muda', () => {
    const partidas = jogarRodadas(2, () => 'A')
    const tabela = classificarSuper6(LETRAS, calcularEstadoSuper6(CONFIG, partidas).finalizados)
    const total = tabela.reduce((s, l) => s + l.vitorias, 0)
    expect(total).toBe(6 * 2) // 6 jogos, 2 vencedores cada
    expect(tabela.every((l) => l.jogos === 4)).toBe(true) // 2 jogos por rodada pra todo mundo
  })
})

describe('quando oferecer e onde guardar', () => {
  const base: Pick<Racha, 'modalidade' | 'modo' | 'tamanho_equipe' | 'config'> = {
    modalidade: 'volei',
    modo: 'rapido',
    tamanho_equipe: 2,
    config: { num_sets: 1, pontos_set: 15 },
  }

  it('só no vôlei, Jogo rápido, duplas e exatamente 6 confirmados', () => {
    expect(podeOferecerSuper6(base, 6)).toBe(true)
    expect(podeOferecerSuper6(base, 5)).toBe(false)
    expect(podeOferecerSuper6(base, 7)).toBe(false)
    expect(podeOferecerSuper6({ ...base, modo: 'torneio' }, 6)).toBe(false)
    expect(podeOferecerSuper6({ ...base, tamanho_equipe: 3 }, 6)).toBe(false)
    expect(podeOferecerSuper6({ ...base, modalidade: 'futebol', config: { minutos: 10 } }, 6)).toBe(false)
  })

  it('não oferece de novo quando já começou', () => {
    const comSuper6 = { ...base, config: { num_sets: 1, pontos_set: 15, super6: CONFIG } }
    expect(podeOferecerSuper6(comSuper6, 6)).toBe(false)
    expect(configSuper6(comSuper6)).toEqual(CONFIG)
    expect(configSuper6(base)).toBeNull()
  })

  it('sorteio usa os 6 jogadores, cada um com uma letra', () => {
    const ids = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6']
    const letras = sortearLetras(ids)
    expect([...letras].sort()).toEqual(ids)
    expect(sortearLetras(ids, () => 0.999)).toEqual(ids) // sem troca = ordem original
    expect(() => sortearLetras(ids.slice(0, 5))).toThrow()
  })
})
