import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react'

// Tutorial guiado: destaca um elemento da tela por vez (data-tour="<alvo>") com
// um balão explicando. Abre sozinho na primeira visita da tela e pode ser revisto
// pelo botão "?" (AjudaButton). Passo sem alvo = balão centralizado (boas-vindas).
// Passo cujo alvo não está na tela (ex.: botão só de organizador) é pulado.
//
// `passos` deve ser constante de módulo (referência estável).

export type PassoTour = { alvo?: string; titulo: string; texto: string }

const EVENTO_ABRIR = 'rachascore:abrir-tour'
const chave = (id: string) => `rachascore-tour:${id}`

// localStorage pode falhar (aba privada) — aí não abre sozinho, mas o "?" funciona
function jaViu(id: string) {
  try {
    return localStorage.getItem(chave(id)) !== null
  } catch {
    return true
  }
}

function marcarVisto(id: string) {
  try {
    localStorage.setItem(chave(id), 'visto')
  } catch {
    // ignora
  }
}

function alvoDe(passo: PassoTour) {
  return passo.alvo ? document.querySelector<HTMLElement>(`[data-tour="${passo.alvo}"]`) : null
}

export function Tour({ id, passos, pronto = true }: { id: string; passos: PassoTour[]; pronto?: boolean }) {
  const [ativos, setAtivos] = useState<PassoTour[] | null>(null)
  const [indice, setIndice] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const botaoRef = useRef<HTMLButtonElement>(null)
  const tituloId = useId()

  const abrir = useCallback(() => {
    const visiveis = passos.filter((p) => !p.alvo || alvoDe(p))
    if (visiveis.length === 0) return
    setIndice(0)
    setRect(null)
    setAtivos(visiveis)
  }, [passos])

  const fechar = useCallback(() => {
    marcarVisto(id)
    setAtivos(null)
  }, [id])

  // primeira visita: abre sozinho quando a tela terminou de carregar
  useEffect(() => {
    if (!pronto || jaViu(id)) return
    const t = setTimeout(abrir, 500)
    return () => clearTimeout(t)
  }, [pronto, id, abrir])

  // botão "?" da tela
  useEffect(() => {
    function aoPedir(e: Event) {
      if ((e as CustomEvent<string>).detail === id) abrir()
    }
    window.addEventListener(EVENTO_ABRIR, aoPedir)
    return () => window.removeEventListener(EVENTO_ABRIR, aoPedir)
  }, [id, abrir])

  const passo = ativos?.[indice]

  // acompanha a posição do alvo (scroll suave, rotação da tela, teclado)
  useEffect(() => {
    if (!passo) return
    const el = alvoDe(passo)
    let raf = 0
    const medir = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setRect(el ? el.getBoundingClientRect() : null))
    }

    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    medir()
    const t = setTimeout(medir, 400)
    window.addEventListener('resize', medir)
    window.addEventListener('scroll', medir, true)
    botaoRef.current?.focus({ preventScroll: true })

    function aoTeclar(e: KeyboardEvent) {
      if (e.key === 'Escape') fechar()
    }
    window.addEventListener('keydown', aoTeclar)

    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(t)
      window.removeEventListener('resize', medir)
      window.removeEventListener('scroll', medir, true)
      window.removeEventListener('keydown', aoTeclar)
    }
  }, [passo, fechar])

  if (!ativos || !passo) return null

  const ultimo = indice === ativos.length - 1
  const folga = 8
  const alturaTela = window.innerHeight

  // balão abaixo do alvo se couber; senão acima; alvo gigante → rodapé
  let posicaoBalao: CSSProperties = { top: '50%', transform: 'translateY(-50%)' }
  if (rect) {
    if (alturaTela - rect.bottom > 230) posicaoBalao = { top: rect.bottom + folga + 12 }
    else if (rect.top > 230) posicaoBalao = { bottom: alturaTela - rect.top + folga + 12 }
    else posicaoBalao = { bottom: 16 }
  }

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby={tituloId}>
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-2xl ring-2 ring-emerald-400 transition-all duration-300"
          style={{
            top: rect.top - folga,
            left: rect.left - folga,
            width: rect.width + folga * 2,
            height: rect.height + folga * 2,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.75)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-black/75" />
      )}

      <div
        className="fixed inset-x-4 mx-auto max-w-sm space-y-3 rounded-2xl border border-neutral-700 bg-neutral-900 p-5 text-white shadow-2xl transition-all duration-300"
        style={posicaoBalao}
      >
        <div className="flex items-center gap-1.5" aria-label={`Passo ${indice + 1} de ${ativos.length}`}>
          {ativos.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i === indice ? 'w-5 bg-emerald-400' : 'w-1.5 bg-neutral-700'}`}
            />
          ))}
          <span className="ml-auto text-xs text-neutral-500">
            {indice + 1} de {ativos.length}
          </span>
        </div>

        <h2 id={tituloId} className="text-lg font-semibold">
          {passo.titulo}
        </h2>
        <p className="text-neutral-300">{passo.texto}</p>

        <div className="flex items-center gap-2 pt-1">
          {!ultimo && (
            <button type="button" onClick={fechar} className="btn btn-ghost btn-sm text-neutral-400">
              Pular
            </button>
          )}
          <span className="flex-1" />
          {indice > 0 && (
            <button type="button" onClick={() => setIndice(indice - 1)} className="btn btn-secondary btn-sm">
              Voltar
            </button>
          )}
          <button
            ref={botaoRef}
            type="button"
            onClick={() => (ultimo ? fechar() : setIndice(indice + 1))}
            className="btn btn-primary btn-sm min-w-24"
          >
            {ultimo ? 'Entendi!' : 'Próximo'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Botão "?" que reabre o tutorial da tela.
export function AjudaButton({ tour }: { tour: string }) {
  return (
    <button
      type="button"
      data-tour="ajuda"
      onClick={() => window.dispatchEvent(new CustomEvent(EVENTO_ABRIR, { detail: tour }))}
      aria-label="Ver o tutorial desta tela"
      title="Ver o tutorial desta tela"
      className="btn btn-ghost btn-sm size-11 shrink-0 px-0"
    >
      <span className="flex size-7 items-center justify-center rounded-full border border-neutral-600 text-sm font-semibold">
        ?
      </span>
    </button>
  )
}
