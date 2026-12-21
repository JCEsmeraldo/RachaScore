import { formatarDuracao } from '../lib/tempo'

// Resumo do tempo das partidas encerradas que tiveram cronômetro (segundos > 0).

export function TempoDeJogo({ duracoes }: { duracoes: number[] }) {
  if (duracoes.length === 0) return null

  const total = duracoes.reduce((s, d) => s + d, 0)
  const itens = [
    ['Tempo médio', formatarDuracao(total / duracoes.length)],
    ['Mais longa', formatarDuracao(Math.max(...duracoes))],
    ['Mais curta', formatarDuracao(Math.min(...duracoes))],
    ['Tempo total', formatarDuracao(total)],
  ]

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-medium text-neutral-400">
        Tempo de jogo · {duracoes.length} partida{duracoes.length === 1 ? '' : 's'}
      </h2>
      <div className="grid grid-cols-2 gap-2">
        {itens.map(([rotulo, valor]) => (
          <div key={rotulo} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-3">
            <p className="text-sm text-neutral-500">{rotulo}</p>
            <p className="text-2xl font-semibold tabular-nums">{valor}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
