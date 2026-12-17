import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../lib/AuthContext'
import { rachaFinalizado } from '../lib/racha'
import type { Grupo, MembroComJogador, Racha } from '../lib/types'

const POR_PAGINA = 10

type FiltroModo = 'todos' | 'torneio' | 'rapido'

const FILTROS: { valor: FiltroModo; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'torneio', rotulo: 'Torneio' },
  { valor: 'rapido', rotulo: 'Rápido' },
]

export function RachasPage() {
  const { grupoId } = useParams<{ grupoId: string }>()
  const { session } = useAuth()

  const [grupo, setGrupo] = useState<Grupo | null>(null)
  const [rachas, setRachas] = useState<Racha[]>([])
  const [souOrganizador, setSouOrganizador] = useState(false)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [mostrarFinalizados, setMostrarFinalizados] = useState(false)
  const [filtroModo, setFiltroModo] = useState<FiltroModo>('todos')
  const [pagina, setPagina] = useState(0)

  useEffect(() => {
    async function carregar() {
      if (!grupoId) return
      setLoading(true)

      const [
        { data: grupoData, error: erroGrupo },
        { data: membrosData, error: erroMembros },
        { data: rachasData, error: erroRachas },
      ] = await Promise.all([
        supabase.from('grupos').select('*').eq('id', grupoId).single(),
        supabase
          .from('membros_grupo')
          .select('is_admin, jogadores(user_id)')
          .eq('grupo_id', grupoId),
        supabase
          .from('rachas')
          .select('*')
          .eq('grupo_id', grupoId)
          .order('data_hora', { ascending: false }),
      ])

      if (erroGrupo) setErro(erroGrupo.message)
      else setGrupo(grupoData)

      if (erroRachas) setErro(erroRachas.message)
      else setRachas(rachasData ?? [])

      if (!erroMembros && grupoData && session) {
        const membros = (membrosData ?? []) as unknown as MembroComJogador[]
        const propria = membros.find((m) => m.jogadores?.user_id === session.user.id)
        setSouOrganizador(grupoData.dono_id === session.user.id || propria?.is_admin === true)
      }

      setLoading(false)
    }

    carregar()
  }, [grupoId, session])

  return (
    <div className="min-h-svh bg-neutral-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-md space-y-6">
        <header className="space-y-1">
          <Link to={`/grupos/${grupoId}`} className="text-sm text-neutral-400 hover:text-neutral-200">
            ← {grupo?.nome ?? 'Voltar'}
          </Link>
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-semibold">Rachas</h1>
            {souOrganizador && (
              <Link
                to={`/grupos/${grupoId}/rachas/novo`}
                className="text-sm text-emerald-400 hover:text-emerald-300"
              >
                + Criar racha
              </Link>
            )}
          </div>
        </header>

        {erro && <p className="text-sm text-red-400">{erro}</p>}

        {(() => {
          const ativos = rachas.filter((r) => !rachaFinalizado(r))
          const finalizados = rachas.filter((r) => rachaFinalizado(r))
          const base = mostrarFinalizados ? rachas : ativos
          const filtrados = filtroModo === 'todos' ? base : base.filter((r) => r.modo === filtroModo)

          const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))
          const paginaAtual = Math.min(pagina, totalPaginas - 1)
          const visiveis = filtrados.slice(paginaAtual * POR_PAGINA, (paginaAtual + 1) * POR_PAGINA)

          return (
            <>
              {finalizados.length > 0 && (
                <button
                  onClick={() => {
                    setMostrarFinalizados((v) => !v)
                    setPagina(0)
                  }}
                  className="text-sm text-neutral-400 hover:text-neutral-200"
                >
                  {mostrarFinalizados
                    ? 'Ocultar finalizados'
                    : `Mostrar finalizados (${finalizados.length})`}
                </button>
              )}

              {rachas.length > 0 && (
                <div className="flex gap-2">
                  {FILTROS.map((f) => (
                    <button
                      key={f.valor}
                      type="button"
                      onClick={() => {
                        setFiltroModo(f.valor)
                        setPagina(0)
                      }}
                      className={`flex-1 rounded-lg border px-3 py-2 text-sm ${
                        filtroModo === f.valor
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400'
                          : 'border-neutral-700 bg-neutral-900 text-neutral-300'
                      }`}
                    >
                      {f.rotulo}
                    </button>
                  ))}
                </div>
              )}

              {loading ? (
                <p className="text-neutral-400">Carregando...</p>
              ) : rachas.length === 0 ? (
                <p className="text-sm text-neutral-500">Nenhum racha ainda.</p>
              ) : filtrados.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  {filtroModo === 'todos' ? 'Nenhum racha em aberto.' : 'Nenhum racha com esse filtro.'}
                </p>
              ) : (
                <>
                  <ul className="space-y-2">
                    {visiveis.map((racha) => (
                      <li key={racha.id}>
                        <Link
                          to={`/grupos/${grupoId}/rachas/${racha.id}`}
                          className="block rounded-lg border border-neutral-800 bg-neutral-900 px-4 py-3 hover:border-neutral-700"
                        >
                          <span className="capitalize">{racha.modalidade}</span>
                          <span className="text-neutral-500"> · {racha.modo === 'torneio' ? 'Torneio' : 'Rápido'} · </span>
                          <span className="text-neutral-400">
                            {new Date(racha.data_hora).toLocaleDateString('pt-BR')}
                          </span>
                          {rachaFinalizado(racha) && (
                            <span className="ml-2 rounded-full bg-neutral-800 px-2 py-0.5 text-xs text-neutral-500">
                              Finalizado
                            </span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>

                  {totalPaginas > 1 && (
                    <nav className="flex items-center justify-between text-sm" aria-label="Paginação">
                      <button
                        type="button"
                        onClick={() => setPagina(paginaAtual - 1)}
                        disabled={paginaAtual === 0}
                        className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-neutral-300 disabled:opacity-40"
                      >
                        ← Anterior
                      </button>
                      <span className="text-neutral-400">
                        Página {paginaAtual + 1} de {totalPaginas}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPagina(paginaAtual + 1)}
                        disabled={paginaAtual >= totalPaginas - 1}
                        className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-neutral-300 disabled:opacity-40"
                      >
                        Próxima →
                      </button>
                    </nav>
                  )}
                </>
              )}
            </>
          )
        })()}
      </div>
    </div>
  )
}
