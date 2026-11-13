export const CROSS_MODAL_CUE_SECONDS = 0.8
export const EXPERIMENT_ONE_BORDER_CUE_MS = 1500

export function playCrossModalArrivalCue(context: AudioContext | null) {
  if (!context) return
  const sound = () => {
    if (context.state !== 'running') return
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'; oscillator.frequency.value = 660
    gain.gain.setValueAtTime(.0001, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(.045, context.currentTime + .018)
    gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + .16)
    oscillator.connect(gain); gain.connect(context.destination)
    oscillator.start(); oscillator.stop(context.currentTime + .17)
  }
  if (context.state === 'running') sound()
  else void context.resume().then(sound).catch(() => {})
}

export function usesCrossModalGuidance(stage: 'one' | 'plan-b' | 'two' | 'two-plan-b' | 'attention-load', intervention: string) {
  return stage === 'one' || stage === 'plan-b' || intervention === 'S1'
}
