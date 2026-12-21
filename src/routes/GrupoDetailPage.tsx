import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import type { Grupo } from '../lib/types'
import { NavCard } from '../components/NavCard'
import { AjudaButton, Tour, type PassoTour } from '../components/Tour'

const PASSOS_TOUR: PassoTour[] = [
  {
    alvo: 'rachas',
    titulo: 'Rachas',
    texto: 'Cada dia de jogo é um racha. Crie aqui e acompanhe presença, times e placar.',
  },
  {
    alvo: 'membros',
    titulo: 'Membros',
    texto: 'Adicione a galera e mande o link de convite pelo WhatsApp.',
  },
  {
    alvo: 'estatisticas',
    titulo: 'Estatísticas',
    texto: 'Ranking e números de todos os rachas do grupo, jogador por jogador.',
  },
]

export function GrupoDetailPage() {
  const { grupoId } = useParams<{ grupoId: string }>()

  const [grupo, setGrupo] = useState<Grupo | null>(null)
  const [totalMembros, setTotalMembros] = useState(0)
  const [totalRachas, setTotalRachas] = useState(0)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    async function carregar() {
      if (!grupoId) return

      const [
        { data: grupoData, error: erroGrupo },
        { count: countMembros },
        { count: countRachas },
      ] = await Promise.all([
        supabase.from('grupos').select('*').eq('id', grupoId).single(),
        supabase
          .from('membros_grupo')
          .select('*', { count: 'exact', head: true })
          .eq('grupo_id', grupoId),
        supabase
          .from('rachas')
          .select('*', { count: 'exact', head: true })
          .eq('grupo_id', grupoId),
      ])

      if (erroGrupo) {
        setErro(erroGrupo.message)
        return
      }

      setGrupo(grupoData)
      setTotalMembros(countMembros ?? 0)
      setTotalRachas(countRachas ?? 0)
    }

    carregar()
  }, [grupoId])

  return (
    <div className="min-h-svh bg-neutral-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-md space-y-6">
        <Tour id="grupo" passos={PASSOS_TOUR} pronto={grupo !== null} />

        <header className="space-y-1">
          <Link to="/" className="back-link">
            ← Meus grupos
          </Link>
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-2xl font-semibold">{grupo?.nome ?? '...'}</h1>
            <AjudaButton tour="grupo" />
          </div>
        </header>

        {erro && <p className="text-sm text-red-400">{erro}</p>}

        <div className="space-y-2">
          <NavCard
            to={`/grupos/${grupoId}/rachas`}
            tour="rachas"
            icone="📅"
            titulo="Rachas"
            dica="Os dias de jogo do grupo"
            contagem={totalRachas}
          />
          <NavCard
            to={`/grupos/${grupoId}/membros`}
            tour="membros"
            icone="👥"
            titulo="Membros"
            dica="A galera e os convites"
            contagem={totalMembros}
          />
          <NavCard
            to={`/grupos/${grupoId}/estatisticas`}
            tour="estatisticas"
            icone="📊"
            titulo="Estatísticas"
            dica="Ranking e números do grupo"
          />
        </div>
      </div>
    </div>
  )
}
