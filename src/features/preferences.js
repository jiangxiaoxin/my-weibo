import { reactive, watch } from 'vue'
export function usePreferences() {
  const prefs = reactive({
    theme: 'system',
    fontSize: 'default',
    tray: true,
    interval: 5,
    sound: true,
    volume: 55,
    ...JSON.parse(localStorage.getItem('preferences') || '{}'),
  })
  if (!['default', 'large', 'extra-large'].includes(prefs.fontSize)) prefs.fontSize = 'default'
  const bell = new Audio('./sounds/inbox-98.wav')
  function ring() {
    bell.volume = prefs.volume / 100
    bell.currentTime = 0
    bell.play().catch(() => {})
  }
  const system = matchMedia('(prefers-color-scheme: dark)')
  function theme() {
    document.documentElement.dataset.theme =
      prefs.theme === 'system' ? (system.matches ? 'dark' : 'light') : prefs.theme
  }
  system.addEventListener('change', theme)
  watch(
    prefs,
    () => {
      theme()
      document.documentElement.dataset.fontSize = prefs.fontSize
      localStorage.setItem('preferences', JSON.stringify(prefs))
      window.desktop?.request('preferences', { tray: prefs.tray, theme: prefs.theme })
    },
    { immediate: true },
  )
  return { prefs, ring }
}
