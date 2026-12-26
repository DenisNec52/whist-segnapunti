import { useEffect } from 'react'

/** Tiene acceso lo schermo durante la partita, dove il browser lo permette. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    let lock: WakeLockSentinel | undefined
    let stopped = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        lock = await navigator.wakeLock?.request('screen')
        if (stopped) await lock?.release()
      } catch {
        // Non disponibile (es. risparmio energetico): si gioca lo stesso.
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}
