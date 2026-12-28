import { execFileSync } from 'node:child_process'

// Conexão com o Supabase local do e2e (npx supabase start --workdir e2e).
// Lê as chaves do próprio CLI, em vez de fixar no código.
function statusSupabase(): { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string } {
  const saida = execFileSync('npx', ['--yes', 'supabase@3.8.0', 'status', '--workdir', 'e2e', '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  return JSON.parse(saida.slice(saida.indexOf('{')))
}

const status = statusSupabase()

export const E2E = { url: status.API_URL, anonKey: status.ANON_KEY, serviceKey: status.SERVICE_ROLE_KEY }

export const USUARIO = { email: 'organizador@e2e.local', senha: 'senha-e2e-123' }

export const IDS = {
  grupo: '00000000-0000-4000-8000-000000000001',
  rachaSuper6: '00000000-0000-4000-8000-0000000000a1', // vôlei, rápido, 6 confirmados: fluxo do Super 6
  rachaNormal: '00000000-0000-4000-8000-0000000000a2', // vôlei, rápido, 6 confirmados: modo normal
  rachaCinco: '00000000-0000-4000-8000-0000000000a3', // vôlei, rápido, 5 confirmados
  rachaTorneio: '00000000-0000-4000-8000-0000000000a4', // vôlei, torneio, 6 confirmados
  jogadores: [
    { id: '00000000-0000-4000-8000-000000000101', nome: 'Ana Souza' },
    { id: '00000000-0000-4000-8000-000000000102', nome: 'Bia Costa' },
    { id: '00000000-0000-4000-8000-000000000103', nome: 'Caio Dias' },
    { id: '00000000-0000-4000-8000-000000000104', nome: 'Duda Lima' },
    { id: '00000000-0000-4000-8000-000000000105', nome: 'Edu Reis' },
    { id: '00000000-0000-4000-8000-000000000106', nome: 'Fê Melo' },
  ],
}

export const urlRacha = (rachaId: string) => `/grupos/${IDS.grupo}/rachas/${rachaId}`
