import { expect, test, type Page } from '@playwright/test'
import { IDS, urlRacha } from './dados'
import { entrar, jogarSet } from './helpers'

// Fluxo completo do Super 6 no celular: começar, 2 rodadas inteiras (6 jogos),
// sugestão da rodada seguinte, classificação jogo a jogo, tutorial pelo "?",
// encerrar no meio da 3ª rodada e editar o racha sem perder o Super 6.

const URL = urlRacha(IDS.rachaSuper6)

type Confronto = { a: string; b: string; fora: string }

const mesmaDupla = (x: string, y: string) => x.split(' e ').sort().join() === y.split(' e ').sort().join()
const mesmoConfronto = (c: Confronto, a: string, b: string) =>
  (mesmaDupla(c.a, a) && mesmaDupla(c.b, b)) || (mesmaDupla(c.a, b) && mesmaDupla(c.b, a))

async function lerProximo(page: Page): Promise<Confronto> {
  const card = page.getByTestId('super6-proximo')
  await expect(card).toBeVisible()
  const spans = card.locator('div.grid > span')
  return {
    a: (await spans.nth(0).innerText()).trim(),
    b: (await spans.nth(2).innerText()).trim(),
    fora: (await card.getByText(/^De fora:/).innerText()).replace('De fora:', '').trim(),
  }
}

async function jogar(page: Page, numero: number, venceEsquerda: boolean) {
  await page.getByRole('button', { name: `Começar jogo ${numero}` }).click()
  await expect(page).toHaveURL(/\/partidas\/[0-9a-f-]{36}$/)
  await jogarSet(page, venceEsquerda ? 3 : 1, venceEsquerda ? 1 : 3)
  await page.getByRole('link', { name: 'Voltar ao Super 6' }).click()
  await expect(page).toHaveURL(new RegExp(`${URL}/super6$`))
}

// Joga uma rodada conferindo a ordem: jogo 2 = vencedor do 1 x de fora;
// jogo 3 = as duas que não se enfrentaram (perdedor do 1 x quem estava de fora).
async function jogarRodada(page: Page, vencedores: [boolean, boolean, boolean]) {
  const j1 = await lerProximo(page)
  await jogar(page, 1, vencedores[0])
  const venc1 = vencedores[0] ? j1.a : j1.b
  const perd1 = vencedores[0] ? j1.b : j1.a

  const j2 = await lerProximo(page)
  expect(mesmoConfronto(j2, venc1, j1.fora)).toBe(true)
  expect(mesmaDupla(j2.fora, perd1)).toBe(true)
  await jogar(page, 2, vencedores[1])

  const j3 = await lerProximo(page)
  expect(mesmoConfronto(j3, perd1, j1.fora)).toBe(true)
  expect(mesmaDupla(j3.fora, venc1)).toBe(true)
  await jogar(page, 3, vencedores[2])

  return { descansou: j3.fora }
}

async function duplasNaTela(page: Page): Promise<string[]> {
  const itens = page.locator('[data-tour="super6-duplas"] li')
  await expect(itens).toHaveCount(3)
  return (await itens.allInnerTexts()).map((t) => t.split('\n')[1].trim())
}

async function colunaDaClassificacao(page: Page, coluna: number): Promise<number[]> {
  const celulas = page.getByTestId('super6-classificacao').locator(`tbody tr td:nth-child(${coluna})`)
  await expect(celulas).toHaveCount(6)
  return (await celulas.allInnerTexts()).map(Number)
}

test('Super 6: duas rodadas completas, sugestão da próxima, classificação e encerrar', async ({ page }) => {
  await entrar(page)
  await page.goto(URL)

  // opção aparece no racha (vôlei, rápido, duplas, 6 confirmados)
  await page.getByRole('link', { name: /Super 6/ }).click()
  await expect(page.getByRole('heading', { name: 'Super 6' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0) // tutorial nunca abre sozinho
  await page.getByRole('button', { name: 'Sortear letras e começar' }).click()

  await expect(page.getByRole('heading', { name: 'Rodada 1' })).toBeVisible()
  const duplasR1 = await duplasNaTela(page)

  // ---- rodada 1
  const r1 = await jogarRodada(page, [true, false, true])
  await expect(page.getByTestId('super6-sugestao')).toContainText('Rodada 1 encerrada')
  await expect(page.getByTestId('super6-sugestao')).toContainText(`${r1.descansou} descansaram no último jogo`)
  await expect(page.getByRole('heading', { name: 'Rodada 2' })).toBeVisible()

  // todo mundo troca de parceiro
  const duplasR2 = await duplasNaTela(page)
  for (const d of duplasR2) expect(duplasR1.some((d1) => mesmaDupla(d1, d))).toBe(false)

  // quem descansou no último jogo entra jogando, em duplas diferentes
  const [x, y] = r1.descansou.split(' e ')
  const j1r2 = await lerProximo(page)
  expect(j1r2.a.includes(x) !== j1r2.b.includes(x)).toBe(true)
  expect(j1r2.a.includes(y) !== j1r2.b.includes(y)).toBe(true)
  expect(j1r2.a.includes(x) === j1r2.b.includes(y)).toBe(true)

  // classificação jogo a jogo: 3 jogos, cada um jogou 2, 6 vitórias no total
  expect(await colunaDaClassificacao(page, 3)).toEqual([2, 2, 2, 2, 2, 2])
  expect((await colunaDaClassificacao(page, 4)).reduce((s, v) => s + v, 0)).toBe(6)

  // ---- rodada 2 (confere no meio da rodada que a tabela já conta o jogo)
  await jogar(page, 1, true)
  expect((await colunaDaClassificacao(page, 4)).reduce((s, v) => s + v, 0)).toBe(8)
  const j2r2 = await lerProximo(page)
  await jogar(page, 2, true)
  const j3r2 = await lerProximo(page)
  expect(mesmaDupla(j3r2.fora, j2r2.a) || mesmaDupla(j3r2.fora, j2r2.b)).toBe(true)
  await jogar(page, 3, false)

  await expect(page.getByTestId('super6-sugestao')).toContainText('Rodada 2 encerrada')
  await expect(page.getByRole('heading', { name: 'Rodada 3' })).toBeVisible()
  expect(await colunaDaClassificacao(page, 3)).toEqual([4, 4, 4, 4, 4, 4])
  const vitorias = await colunaDaClassificacao(page, 4)
  expect(vitorias.reduce((s, v) => s + v, 0)).toBe(12)
  expect([...vitorias].sort((a, b) => b - a)).toEqual(vitorias) // ordenada por vitórias

  // ---- tutorial só pelo "?"
  await page.getByRole('button', { name: 'Ver o tutorial desta tela' }).click()
  await expect(page.getByRole('dialog')).toContainText('Duplas da rodada')
  await page.getByRole('button', { name: 'Pular' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // ---- 3ª rodada começa e alguém precisa sair: encerra com jogo em andamento
  await page.getByRole('button', { name: 'Começar jogo 1' }).click()
  await expect(page.getByRole('button', { name: 'Fechar set' })).toBeVisible()
  await page.goto(`${URL}/super6`)
  await expect(page.getByText('ao vivo')).toBeVisible()
  await expect(page.getByTestId('super6-proximo')).toHaveCount(0) // não sugere outro jogo com um em andamento

  await page.getByRole('button', { name: 'Encerrar Super 6' }).click()
  await page.getByRole('button', { name: 'Confirmar? A rodada 3 não termina' }).click()
  await expect(page.getByText('Super 6 encerrado')).toBeVisible()
  await expect(page.getByRole('button', { name: /Começar jogo/ })).toHaveCount(0)
  expect(await colunaDaClassificacao(page, 3)).toEqual([4, 4, 4, 4, 4, 4])

  // ---- editar o racha não apaga o Super 6
  await page.goto(`${URL}/editar`)
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page).toHaveURL(new RegExp(`${URL}$`))
  await expect(page.getByRole('link', { name: /Super 6/ })).toContainText('Encerrado')
  await page.getByRole('link', { name: /Super 6/ }).click()
  await expect(page.getByText('Super 6 encerrado')).toBeVisible()

  // as partidas do Super 6 estão na lista normal de partidas
  await page.goto(`${URL}/partidas`)
  await expect(page.locator('ul > li')).toHaveCount(7)
})
