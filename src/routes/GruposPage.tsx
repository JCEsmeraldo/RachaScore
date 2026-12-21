import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../lib/AuthContext'
import { useUnseenChanges } from '../lib/changelog'
import type { Grupo } from '../lib/types'
import { NavCard } from '../components/NavCard'
import { AjudaButton, Tour, type PassoTour } from '../components/Tour'

const PASSOS_TOUR: PassoTour[] = [
  {
    titulo: 'Bem-vindo ao RachaScore 👋',
    texto: 'Aqui você organiza o racha da sua turma: presença, times, placar ao vivo e estatísticas. Bora num tour rápido?',
  },
  {
    alvo: 'criar-grupo',
    titulo: 'Crie o seu grupo',
    texto: 'O grupo é a turma fixa do racha (ex.: "Vôlei de Quinta"). Dá um nome e toca em Criar.',
  },
  {
    alvo: 'lista-grupos',
    titulo: 'Seus grupos ficam aqui',
    texto: 'Toque num grupo pra criar rachas, chamar a galera e ver as estatísticas.',
  },
  {
    alvo: 'novidades',
    titulo: 'Novidades do app',
    texto: 'A bolinha verde avisa quando tem coisa nova.',
  },
  {
    alvo: 'ajuda',
    titulo: 'Ficou com dúvida?',
    texto: 'Toque no ? em qualquer tela pra rever o tutorial dela.',
  },
]

export function GruposPage() {
  const { session, signOut } = useAuth()
  const unseen = useUnseenChanges()
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [nomeNovoGrupo, setNomeNovoGrupo] = useState('')
  const [criando, setCriando] = useState(false)

  async function carregarGrupos() {
    setLoading(true)
    const { data, error } = await supabase
      .from('grupos')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      setErro(error.message)
    } else {
      setGrupos(data ?? [])
    }
    setLoading(false)
  }

  useEffect(() => {
    carregarGrupos()
  }, [])

  async function handleCriarGrupo(e: FormEvent) {
    e.preventDefault()
    if (!session || !nomeNovoGrupo.trim()) return

    setCriando(true)
    setErro(null)

    const { error } = await supabase.rpc('criar_grupo', { p_nome: nomeNovoGrupo.trim() })

    setCriando(false)

    if (error) {
      setErro(error.message)
      return
    }

    setNomeNovoGrupo('')
    carregarGrupos()
  }

  return (
    <div className="min-h-svh bg-neutral-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-md space-y-6">
        <Tour id="inicio" passos={PASSOS_TOUR} pronto={!loading} />

        <header className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-2xl font-semibold">Meus grupos</h1>
            <AjudaButton tour="inicio" />
          </div>
          <nav className="-ml-3 flex flex-wrap gap-1">
            <Link to="/novidades" data-tour="novidades" className="btn btn-ghost btn-sm">
              ✨ Novidades
              {unseen && (
                <span className="inline-block size-2 rounded-full bg-emerald-400" aria-label="novidade" />
              )}
            </Link>
            <Link to="/instalar" className="btn btn-ghost btn-sm">
              📲 Instalar
            </Link>
            <button onClick={signOut} className="btn btn-ghost btn-sm text-neutral-400">
              Sair
            </button>
          </nav>
        </header>

        <form onSubmit={handleCriarGrupo} data-tour="criar-grupo" className="flex gap-2">
          <input
            type="text"
            placeholder="Nome do grupo"
            value={nomeNovoGrupo}
            onChange={(e) => setNomeNovoGrupo(e.target.value)}
            className="field flex-1"
          />
          <button
            type="submit"
            disabled={criando}
            className="btn btn-primary"
          >
            Criar
          </button>
        </form>

        {erro && <p className="text-sm text-red-400">{erro}</p>}

        {loading ? (
          <p className="text-neutral-400">Carregando...</p>
        ) : grupos.length === 0 ? (
          <p className="text-neutral-400">Nenhum grupo ainda. Crie o primeiro acima.</p>
        ) : (
          <ul className="space-y-2" data-tour="lista-grupos">
            {grupos.map((grupo) => (
              <li key={grupo.id}>
                <NavCard to={`/grupos/${grupo.id}`} icone="👥" titulo={grupo.nome} dica="Rachas, membros e estatísticas" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
