# RachaScore — Regras de Negócio

## 1. Modalidades

O app suporta duas modalidades, com possibilidade de extensão futura:

- **Futebol**
- **Vôlei**

## 2. Configuração do Racha

Cada racha (evento) é criado dentro de um grupo e define:

- **Modalidade**: futebol ou vôlei
- **Tamanho da equipe**: número configurável (padrão: 5 no futebol, 2 no vôlei)
- **Modo**:
  - `Torneio` — vários times fixos disputam várias partidas no mesmo racha, com tabela de classificação
  - `Rápido` — os times são montados partida a partida (ver seção 5), sem tabela de classificação
- **Critério de fim de partida** (configurável na criação do racha):
  - Futebol: por tempo cronometrado e/ou por gols-alvo. Pode combinar os dois (ex.: 10min **ou** 2 gols) — a partida termina no critério que for atingido primeiro
  - Vôlei: número de sets (1, melhor-de-3, melhor-de-5) + pontos por set (configurável)
- **Limite de jogadores** (opcional): acima do limite, quem confirma presença entra numa lista de espera, em ordem de chegada

## 3. Grupo e Jogadores

- Um **grupo** representa um conjunto fixo de amigos que jogam recorrentemente.
- Jogadores podem ser:
  - **Fixos**: vinculados permanentemente ao grupo (`membros_grupo`). Continuam no grupo mesmo que faltem em vários rachas.
  - **Avulsos**: adicionados diretamente à lista de presença de um racha específico, sem vínculo permanente com o grupo.
- **Convite por link**: cada grupo tem um `convite_token` único; o link `/convite/:token` deixa qualquer pessoa entrar no grupo como membro fixo. Regenerar o token invalida links antigos.
- Um link de convite pode carregar também o id de um racha (`?racha=...`) — quem entra pelo link já cai direto na tela de presença daquele racha.
- Membros podem ter `is_admin`: mesmos poderes do dono do grupo, exceto apagar o grupo.
- **Convite pessoal (assumir jogador)**: jogador fixo sem conta vinculada (`user_id is null`) pode receber um convite individual (`jogadores.convite_token`, link `/assumir/:token`) pra pessoa de verdade logar e assumir aquele jogador específico, preservando todo o histórico/estatísticas já registrado — em vez de entrar como jogador novo do zero. Só o dono/admin do grupo gera esse convite. Uma conta pode assumir jogadores de grupos diferentes sem problema; só é bloqueada se já for membro DESSE MESMO grupo com outro jogador (evita duplicar identidade dentro do grupo).

## 4. Presença por Racha

- Cada racha tem sua própria lista de presença (`presencas_racha`), com status `confirmado`, `espera` ou `ausente`.
- Jogadores fixos do grupo aparecem automaticamente na lista; cada um confirma a própria presença (organizador pode confirmar por qualquer um).
- Jogadores avulsos são adicionados diretamente à lista de presença do racha em que vão jogar.
- Se o racha tem `limite_jogadores` e já bateu o limite, novas confirmações entram como `espera`, ordenadas por `pediu_vaga_em` (fila).
- Ao confirmar a própria presença, a pessoa pode compartilhar a lista atualizada (confirmados + fila + link do racha) direto pro WhatsApp — usa o share nativo do navegador quando disponível, senão copia o texto pra área de transferência.
- Somente jogadores confirmados entram no sorteio/formação de times daquele racha.

## 5. Times

Times (`times`) pertencem a um racha e nunca são fixos entre rachas diferentes. Como são formados depende do modo:

- **Torneio**: os times do racha são sorteados de uma vez (tela Times → "Sortear times"), distribuindo os confirmados em grupos de `tamanho_equipe`. O sorteio grava `time_id` em cada presença (`presencas_racha.time_id`) — esse vínculo é o que fica valendo durante todo o racha, pra classificação fazer sentido entre partidas.
- **Rápido**: ao criar uma partida, o organizador escolhe pra cada lado um time já sorteado (reaproveitando a composição atual) ou monta um **time personalizado** na hora (nome + jogadores escolhidos avulsamente). O mesmo jogador não pode estar nos dois lados da mesma partida. A composição de cada partida fica registrada em `escalacoes_partida`, sem prender ninguém a um time fixo pro racha inteiro — o objetivo é permitir que times mudem a cada jogo (ex.: vôlei de 6 revezando parceiros).
- **Re-sortear** (torneio) não apaga times que já têm partida registrada (histórico); só limpa e recria os times "livres" (sem nenhuma partida associada). Se não houver nenhum time sorteado ainda quando o organizador for criar a primeira partida, o sorteio roda automaticamente antes de abrir a tela de nova partida.
- Times marcados como `sorteio = true` (gerados pelo botão Sortear) não podem ser apagados manualmente — só os personalizados (criados na hora de montar uma partida) podem, contanto que não tenham partida registrada.
- **Super 6** (opcional): racha de vôlei em Jogo rápido, em duplas, com **exatamente 6 confirmados** mostra o card "Super 6" na tela do racha e um aviso na tela Times. Fora disso nada aparece e o fluxo normal não muda.
  - Ao começar, o app sorteia uma letra (A–F) pra cada confirmado e grava em `rachas.config.super6` (`letras`, `depois_de`; ao encerrar, `encerrado` e `ate`). Dá pra sortear de novo até o 1º jogo. Rodadas, jogos e classificação **não são armazenados**: são derivados das partidas e escalações (`src/lib/super6.ts`).
  - Rodada = 3 duplas, 3 jogos; cada dupla joga 2 e descansa 1. Duplas por rodada: R1 AB·CD·EF, R2 AC·BE·DF, R3 AD·BF·CE, R4 AE·BD·CF, R5 AF·BC·DE (cada parceria uma vez). Da 6ª rodada em diante a tabela recomeça.
  - Ordem: jogo 1 da R1 = AB x CD; nas outras, as duas duplas que têm os dois jogadores que descansaram no 3º jogo anterior (quem descansou entra jogando). Jogo 2 = vencedor do 1 x dupla de fora. Jogo 3 = as duas que não se enfrentaram.
  - "Começar jogo" cria a partida como no Jogo rápido (reaproveita o time da dupla, escalação, set 1). Só conta pro Super 6 a partida cujas duplas batem com o jogo esperado; partida criada no "+ Nova partida" com outras duplas é ignorada por ele e segue como partida comum. Partida finalizada em racha com Super 6 mostra "Voltar ao Super 6".
  - Classificação individual, jogo a jogo: vitória vale 1 ponto pra cada jogador da dupla; desempate por saldo de pontos (soma dos pontos de todos os sets), depois pontos feitos; empate em tudo divide a posição.
  - **Encerrar Super 6** (organizador, confirmação em 2 toques): sem nenhum jogo, desfaz (volta a oferecer a opção); com jogos, congela — partidas criadas depois não contam, e um jogo em andamento conta quando terminar. As partidas continuam nas estatísticas. É o caminho quando alguém precisa sair no meio (não há substituição).
- Um time personalizado não pode ter a mesma composição de jogadores de outro time que já existe no racha (validado no client, comparando por `jogador_id`, independente da ordem) — evita duas entidades diferentes representando a mesma dupla/trio nas estatísticas.

## 6. Partida e Placar

- Cada partida pertence a um racha e envolve dois times.
- O placar é registrado de forma granular: cada ponto/gol é um evento próprio (`eventos_ponto`), não apenas um número final.
- **Autoria do ponto/gol é opcional**:
  - Futebol: o gol normalmente tem um autor. Em caso de gol contra, o evento pode ficar sem autor. Marcar o gol pode opcionalmente registrar uma **assistência** (um companheiro de time, ou "sem assistência").
  - Vôlei: pontos podem não ter autor ("Sem autor" — quando não dá pra saber ou não quer parar o jogo pra apontar). Cada evento pode registrar um **motivo**: `pinga`, `lob`, `corte`, `bloqueio`, `saque` ou `outro`. Existe também `erro_adversario`: quando um jogador do time que **perdeu** o ponto errou (ex.: saque pra fora) — o `jogador_id` do evento é de quem errou, mas o `time_id` é do time que **ganhou** o ponto. Erro não conta como ponto marcado por quem errou: fica numa coluna "Erros" separada do Total, e entra no Saldo (Total − Erros), que define o MVP.
  - **Marcar erro abre um painel embaixo do jogador** (igual ao do ponto) pra escolher o **tipo do erro** (`eventos_ponto.tipo_erro`): `saque` (na rede ou fora), `ataque_fora`, `ataque_rede`, `passe` (recepção ou levantamento que sai ou morre sem o adversário atacar), `toque_rede` (inclui invasão), `conducao` (dois toques, carregada) e `outro`. `tipo_erro` é nulo em erros sem tipo informado.
  - **Regra pra decidir o que é erro: só marque erro quando o adversário não fez nada pra ganhar o ponto.** Se ele atacou, bloqueou ou sacou ace, o ponto é dele, com o motivo próprio (`corte`/`pinga`/`lob`, `bloqueio`, `saque`) — por isso defesa que falha contra ataque, e recepção que falha contra saque forte, não são erro.
- Vôlei possui a camada extra de **sets**: cada set tem seu próprio placar, e a partida é decidida pelo número de sets vencidos por cada time.
- Futebol e vôlei têm **cronômetro** persistido no banco (não é só um timer local): pode ser iniciado/pausado/zerado, sincroniza entre dispositivos vendo a mesma partida ao vivo, e não encerra sozinho ao bater o tempo configurado (no futebol só sinaliza "acréscimos"; o vôlei não tem limite de tempo) — quem encerra é o organizador.
- O cronômetro **começa sozinho no primeiro ponto** se ninguém tocou em Iniciar antes (só quando está parado e zerado — pausa manual não é desfeita por ponto novo).
- Ao encerrar a partida (futebol) ou fechar o set que decide (vôlei), o cronômetro para e o tempo corrido fica em `cronometro_segundos`: é a **duração da partida**. A lista de partidas mostra essa duração e as estatísticas do racha mostram tempo médio, mais longa, mais curta e total (só partidas finalizadas com tempo > 0).
- Futebol permite registrar **cartões** (amarelo/vermelho) por jogador — é um registro avulso, não afeta placar nem escalação, só estatística.
- Placar e cronômetro sincronizam em tempo real entre dispositivos (Supabase Realtime) — útil quando mais de uma pessoa acompanha a mesma partida ao vivo.

## 7. Pontuação do Torneio

No modo torneio, cada partida finalizada gera pontos para a tabela de classificação:

| Resultado | Futebol | Vôlei |
|---|---|---|
| Vitória | 3 pontos | 3 pontos |
| Empate | 1 ponto | não existe (sets sempre decidem um vencedor) |
| Derrota | 0 pontos | 0 pontos |

## 8. Critério de Desempate na Tabela

Quando times empatam em pontos na classificação, o desempate segue esta ordem:

1. **Pontos** (vitórias/empates/derrotas)
2. **Saldo** (gols ou pontos feitos − sofridos)
3. **Confronto direto** (resultado entre os times empatados)

## 9. Estatísticas

- Por racha e por grupo (acumulado entre rachas da mesma modalidade), e por jogador individual.
- Tabela de pontos por motivo (vôlei): quantos pontos cada jogador fez de pinga/lob/corte/bloqueio/saque/outro, mais quantos jogos disputou e quantos erros cometeu (coluna própria, fora do Total). Pontos sem autor ficam agrupados numa linha "Sem autor" fixada por último.
  - Ordem das colunas (visão Total): Jogador, Jogos, Vitórias, motivos, Total, Erros, **Saldo**. O Saldo (Total − Erros) é sempre a última coluna e é o que ordena a tabela por padrão (desempate por Total, depois por nome). Clicar noutro cabeçalho muda a ordenação.
  - Na visão Total os erros aparecem agregados num só valor (coluna Erros), qualquer que seja o tipo; na visão Média por jogo eles saem por tipo (ver abaixo). O detalhamento por tipo (quantidade e % de cada um, mais "Sem tipo" pra erros sem tipo informado) aparece no resumo do jogador, ao tocar no nome dele nas estatísticas do racha e do grupo.
  - Tela **Novidades** (`/novidades`, link ✨ na tela de grupos): changelog em linguagem de usuário por versão. A versão vem do `package.json`; ver `CLAUDE.md` pro fluxo de publicar.
  - **Aviso de versão nova**: o app checa se saiu versão nova ao abrir, ao voltar do segundo plano, ao reconectar, ao trocar de tela (no máximo 1 vez por minuto) e de hora em hora. Achou, mostra "Nova versão disponível" com **Atualizar** (recarrega já na versão nova) ou **Depois** (some até a próxima abertura). Nunca recarrega sozinho, pra não atrapalhar quem está marcando uma partida.
  - Seletor **Total | Média por jogo** (só onde a tabela mostra Jogos): na média, motivos, Total e Saldo viram valor ÷ jogos (1 casa decimal) e Vitórias vira Aproveitamento (vitórias ÷ jogos, em %). **Jogos continua sendo o total de partidas (inteiro), nunca média.** A coluna Erros agregada dá lugar a uma coluna por tipo de erro (Saque, Ataque fora, Ataque na rede, Passe, Toque na rede, Condução, Outro), cada uma também ÷ jogos, sob um cabeçalho de grupo "Erros por jogo, por tipo" (os pontos ficam sob "Pontos por jogo", porque Saque e Outro existem nos dois). "Sem tipo" vira coluna só se houver erro sem tipo. Ordem na média: Jogador, Jogos, Aproveitamento, motivos, Total, tipos de erro, **Saldo**. "Sem autor" e jogador sem jogo mostram "-". Jogador com menos de 3 jogos aparece esmaecido na média, porque a média engana com amostra pequena. A exportação de imagem segue a visão da tela.

## 10. Resumo das Entidades

- **Grupo**: conjunto fixo de amigos, com link de convite próprio
- **Jogador**: pessoa que joga, fixa (vinculada a um grupo) ou avulsa
- **Racha**: evento com modalidade, modo, regras de fim de partida e limite de jogadores (opcional)
- **Presença**: status do jogador num racha (confirmado / espera / ausente)
- **Time**: formado a cada racha — fixo pro racha inteiro (torneio) ou por partida (rápido)
- **Partida**: confronto entre dois times dentro de um racha, com placar granular e cronômetro (duração da partida)
- **Set**: subdivisão da partida (somente vôlei)
- **Evento de Ponto/Gol**: registro individual de cada ponto, com time, autor opcional e motivo opcional (vôlei)
- **Escalação de Partida**: quem jogou em qual time numa partida específica (modo rápido)
- **Classificação**: calculada a partir das partidas finalizadas do racha (não é um dado armazenado, é derivado)
