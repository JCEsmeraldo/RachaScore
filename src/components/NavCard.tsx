import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

// Atalho de navegação em card: ícone + título + dica curta do que tem lá dentro.
export function NavCard({
  to,
  icone,
  titulo,
  dica,
  contagem,
  tour,
}: {
  to: string
  icone: string
  titulo: string
  dica: string
  contagem?: ReactNode
  tour?: string
}) {
  return (
    <Link
      to={to}
      data-tour={tour}
      className="flex min-h-16 items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-900 px-4 py-3 transition hover:border-neutral-700 active:scale-[0.99]"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-neutral-800 text-xl" aria-hidden>
        {icone}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{titulo}</span>
        <span className="block truncate text-sm text-neutral-500">{dica}</span>
      </span>
      {contagem !== undefined && <span className="shrink-0 text-sm text-neutral-400">{contagem}</span>}
      <span className="shrink-0 text-xl text-neutral-600" aria-hidden>
        ›
      </span>
    </Link>
  )
}
