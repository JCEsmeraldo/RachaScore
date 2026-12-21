// "40 s" / "12 min" / "1h05" — duração de partida (cronometro_segundos)
export function formatarDuracao(segundos: number) {
  if (segundos < 60) return `${Math.round(segundos)} s`
  const min = Math.round(segundos / 60)
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`
}
