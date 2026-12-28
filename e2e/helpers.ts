import { expect, type Page } from '@playwright/test'
import { USUARIO } from './dados'

export async function entrar(page: Page) {
  await page.goto('/login')
  await page.getByPlaceholder('E-mail').fill(USUARIO.email)
  await page.getByPlaceholder('Senha').fill(USUARIO.senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/$/)
}

// Marca o placar de um set na tela de partida e fecha o set. Lado esquerdo = time A.
// Os botões "+1 <nome>" vêm na ordem: 2 jogadores da esquerda, depois 2 da direita
// (cada lado tem também "+1 sem autor", que fica de fora aqui).
export async function jogarSet(page: Page, pontosEsquerda: number, pontosDireita: number) {
  const botoes = page.getByRole('button', { name: /^\+1 (?!sem autor)/ })
  await expect(botoes).toHaveCount(4)

  async function ponto(indice: number) {
    await botoes.nth(indice).click()
    await page.getByRole('button', { name: 'Corte', exact: true }).first().click()
    await expect(page.getByText('Salvando...')).toHaveCSS('opacity', '0')
  }

  for (let i = 0; i < pontosEsquerda; i++) await ponto(i % 2)
  for (let i = 0; i < pontosDireita; i++) await ponto(2 + (i % 2))

  await page.getByRole('button', { name: 'Fechar set' }).click()
  await expect(page.getByText('Partida finalizada')).toBeVisible()
}
