import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'

const CHECK_INTERVAL_MS = 60 * 60 * 1000
const MIN_GAP_MS = 60 * 1000 // checagem por interação: no máximo 1 por minuto

type Ref<T> = { current: T }

// Pergunta ao servidor se há sw.js novo, respeitando o intervalo mínimo entre checagens.
function checkForUpdate(registration: Ref<ServiceWorkerRegistration | null>, lastCheck: Ref<number>) {
  if (!registration.current || !navigator.onLine || Date.now() - lastCheck.current < MIN_GAP_MS) return
  lastCheck.current = Date.now()
  registration.current.update().catch(() => {}) // erro de rede: tenta na próxima
}

// Aviso de versão nova do app (service worker em modo prompt).
export function UpdatePrompt() {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const lastCheckRef = useRef(0)
  const { pathname } = useLocation()

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      registrationRef.current = registration
      lastCheckRef.current = Date.now()
    },
  })

  // No iPhone o app volta do fundo sem recarregar e o intervalo fica parado em segundo plano:
  // além de checar de hora em hora, checa ao voltar pro app, ao reconectar e ao trocar de tela.
  useEffect(() => {
    const check = () => checkForUpdate(registrationRef, lastCheckRef)
    const onVisible = () => document.visibilityState === 'visible' && check()
    const timer = setInterval(check, CHECK_INTERVAL_MS)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
    }
  }, [])

  useEffect(() => checkForUpdate(registrationRef, lastCheckRef), [pathname])

  // Recarrega por conta própria quando a versão nova assume: o reload do plugin não dispara
  // se a página abriu sem service worker ativo (1ª visita, antes de qualquer recarga).
  function update() {
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
    updateServiceWorker()
  }

  if (!needRefresh) return null

  // z-40: fica atrás do tutorial guiado (z-50)
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl border border-neutral-700 bg-neutral-900 p-3 text-white shadow-2xl"
    >
      <p className="flex-1 text-sm">Nova versão disponível.</p>
      <button type="button" onClick={() => setNeedRefresh(false)} className="btn btn-ghost btn-sm">
        Depois
      </button>
      <button type="button" onClick={update} className="btn btn-primary btn-sm">
        Atualizar
      </button>
    </div>
  )
}
