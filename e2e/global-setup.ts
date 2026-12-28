import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { E2E, IDS, USUARIO } from './dados'

// Recria o banco do Supabase LOCAL (Docker) do zero a cada execução:
// schema.sql + policies.sql do repo, um usuário organizador e os rachas de teste.
// Nunca aponta pra produção: a URL tem que ser localhost.

const CONTAINER_DB = 'supabase_db_rachascore-e2e'

function psql(sql: string) {
  execFileSync('docker', ['exec', '-i', CONTAINER_DB, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], {
    input: sql,
    stdio: ['pipe', 'ignore', 'inherit'],
  })
}

export default async function globalSetup() {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(E2E.url)) {
    throw new Error(`e2e só roda contra Supabase local, não ${E2E.url}`)
  }

  psql(`
    drop schema if exists public cascade;
    delete from auth.users;
    create schema public;
    grant usage on schema public to postgres, anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to postgres, service_role;
    alter default privileges in schema public grant all on functions to postgres, service_role;
  `)
  psql(readFileSync('supabase/schema.sql', 'utf8'))
  psql(readFileSync('supabase/policies.sql', 'utf8'))
  psql(`notify pgrst, 'reload schema';`)

  // usuário pela API admin (senha com hash do GoTrue); o trigger cria o profile
  const resp = await fetch(`${E2E.url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: E2E.serviceKey, Authorization: `Bearer ${E2E.serviceKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: USUARIO.email, password: USUARIO.senha, email_confirm: true, user_metadata: { nome: 'Ana Souza' } }),
  })
  if (!resp.ok) throw new Error(`Falha ao criar usuário de teste: ${resp.status} ${await resp.text()}`)
  const { id: userId } = (await resp.json()) as { id: string }

  const jogadores = IDS.jogadores
    .map((j, i) => `('${j.id}', '${j.nome}', ${i === 0 ? `'${userId}'` : 'null'})`)
    .join(',\n')

  const presencas = (rachaId: string, n: number) =>
    IDS.jogadores
      .slice(0, n)
      .map((j) => `('${rachaId}', '${j.id}', 'confirmado')`)
      .join(',\n')

  const racha = (id: string, modo: string) =>
    `('${id}', '${IDS.grupo}', 'volei', '${modo}', 2, '{"num_sets": 1, "pontos_set": 3}', now(), 'Praia')`

  psql(`
    insert into grupos (id, nome, dono_id) values ('${IDS.grupo}', 'Vôlei de sábado', '${userId}');
    insert into jogadores (id, nome, user_id) values
    ${jogadores};
    insert into membros_grupo (grupo_id, jogador_id) select '${IDS.grupo}', id from jogadores;
    insert into rachas (id, grupo_id, modalidade, modo, tamanho_equipe, config, data_hora, local) values
      ${racha(IDS.rachaSuper6, 'rapido')},
      ${racha(IDS.rachaNormal, 'rapido')},
      ${racha(IDS.rachaCinco, 'rapido')},
      ${racha(IDS.rachaTorneio, 'torneio')};
    insert into presencas_racha (racha_id, jogador_id, status) values
      ${presencas(IDS.rachaSuper6, 6)},
      ${presencas(IDS.rachaNormal, 6)},
      ${presencas(IDS.rachaCinco, 5)},
      ${presencas(IDS.rachaTorneio, 6)};
  `)
}
