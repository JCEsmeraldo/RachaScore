# e2e (Playwright)

Testes de ponta a ponta no tamanho de celular (iPhone 13, Chromium), rodando o app
contra um **Supabase local em Docker** — nunca o banco de produção.

```sh
npx playwright install chromium            # uma vez
npx supabase@3.8.0 start --workdir e2e \
  -x studio,imgproxy,mailpit,logflare,vector,edge-runtime,storage-api,postgres-meta,supavisor
npm run test:e2e
npx supabase@3.8.0 stop --workdir e2e      # quando terminar
```

A cada execução o `global-setup.ts` recria o schema `public` com `supabase/schema.sql` +
`supabase/policies.sql`, cria o usuário organizador e os rachas de teste (`dados.ts`).
O Vite sobe numa porta própria apontando pro banco local (as variáveis do processo têm
prioridade sobre o `.env`).

- `super6.spec.ts` — fluxo completo do Super 6: 2 rodadas, ordem dos jogos, sugestão da
  rodada seguinte, classificação, tutorial pelo "?", encerrar no meio e editar o racha.
- `modo-normal.spec.ts` — o modo normal não muda: sem Super 6 com 5 confirmados ou no
  torneio, e sortear times + criar e finalizar partida no Jogo rápido seguem iguais.
