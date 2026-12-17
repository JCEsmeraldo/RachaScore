// "Primeiro Nome S." — primeiro nome + inicial do segundo. Nome único fica como está.
export function abreviarNome(nome: string): string {
  const partes = nome.trim().split(/\s+/)
  return partes.length > 1 ? `${partes[0]} ${partes[1][0]}.` : partes[0]
}

// Nome de um time a partir de quem joga nele: "Ana S. e Bia C." (dupla). Com 3 ou
// mais (sobra de jogador no sorteio do torneio): "Ana S., Bia C. e Caio D.".
export function nomeDoTime(nomesJogadores: string[]): string {
  const nomes = nomesJogadores.filter((n) => n.trim()).map(abreviarNome)
  if (nomes.length <= 1) return nomes[0] ?? ''
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`
}
