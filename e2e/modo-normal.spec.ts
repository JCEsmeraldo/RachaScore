import { expect, test } from '@playwright/test'
import { IDS, urlRacha } from './dados'
import { entrar, jogarSet } from './helpers'

// O modo normal não muda: sem Super 6 onde ele não se aplica, e o fluxo de
// sortear times e criar partida no Jogo rápido segue igual.

test.beforeEach(async ({ page }) => {
  await entrar(page)
})

for (const [nome, rachaId] of [
  ['5 confirmados', IDS.rachaCinco],
  ['torneio com 6 confirmados', IDS.rachaTorneio],
] as const) {
  test(`sem opção de Super 6: ${nome}`, async ({ page }) => {
    await page.goto(urlRacha(rachaId))
    await expect(page.getByRole('link', { name: /Presença/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Super 6/ })).toHaveCount(0)

    await page.goto(`${urlRacha(rachaId)}/times`)
    await expect(page.getByRole('heading', { name: 'Times' })).toBeVisible()
    await expect(page.getByText(/Super 6/)).toHaveCount(0)
  })
}

test('Jogo rápido normal: sortear times, criar partida e finalizar, sem nada do Super 6', async ({ page }) => {
  const url = urlRacha(IDS.rachaNormal)

  // com 6 confirmados a opção aparece, mas só como atalho
  await page.goto(url)
  await expect(page.getByRole('link', { name: /Super 6/ })).toBeVisible()

  await page.goto(`${url}/times`)
  await page.getByRole('button', { name: 'Sortear times' }).click()
  await expect(page.getByRole('heading', { name: 'Sorteio' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sortear de novo' })).toBeVisible()
  const nomesTimes = page.locator('input[type="text"]')
  await expect(nomesTimes).toHaveCount(3)

  await page.goto(`${url}/partidas/nova`)
  const selects = page.locator('select')
  await selects.nth(0).selectOption({ index: 1 })
  await selects.nth(1).selectOption({ index: 2 })
  await page.getByRole('button', { name: 'Iniciar partida' }).click()
  await expect(page).toHaveURL(/\/partidas\/[0-9a-f-]{36}$/)

  await jogarSet(page, 3, 2)
  await expect(page.getByRole('link', { name: 'Voltar ao Super 6' })).toHaveCount(0)

  // o racha continua sem Super 6 começado
  await page.goto(`${url}/super6`)
  await expect(page.getByRole('button', { name: 'Sortear letras e começar' })).toBeVisible()
})
