import scene from './practiceMotScene.json' with { type: 'json' }
import { decodePath } from '../formal/dualAnchorRunConfig.ts'
import { isInGuardZone, removeConfirmedGuardTargets } from '../formal/attentionLoadGuardZones.ts'
import { classifyGuardClick, createGuardClassification, type GuardClassification } from '../formal/guardClassification.ts'
import type { FixedGuardEvent } from '../formal/dualAnchorRunConfig.ts'
import type { MotEngine } from '../pretests/main/motEngine.ts'
import { N0_TIMING } from '../formal/n0Trial.ts'

export const PRACTICE_MOT_HIT_RADIUS_SCALE = 1.18

export const practiceMot = {
  motBalls: scene.initial.map((ball, index) => ({ ...ball, ballType: ball.isTarget ? 'target' as const : 'distractor' as const, path: decodePath(scene.trajectories[index]) })),
  motFramesPerSecond: scene.fps,
  base: { motFinalSelectionSeconds: scene.durationSeconds },
  field: { width: scene.width, height: scene.height },
  diameter: scene.diameter,
  highlightSeconds: N0_TIMING.highlightSeconds,
  events: scene.events as FixedGuardEvent[],
}

export function createPracticeClassification() {
  return createGuardClassification(practiceMot.events, practiceMot.highlightSeconds, practiceMot.base.motFinalSelectionSeconds, practiceMot.motFramesPerSecond)
}

export function isPracticeBallInGuardZone(ball: { x: number; y: number }) {
  return isInGuardZone(ball, practiceMot.field.width, practiceMot.field.height)
}

export function handlePracticeBallClick(engine: MotEngine, classification: GuardClassification, id: number, button: 'left' | 'right', elapsedMs: number, displayedPosition?: { x: number; y: number }) {
  if (elapsedMs < practiceMot.highlightSeconds * 1000 || elapsedMs >= (practiceMot.highlightSeconds + practiceMot.base.motFinalSelectionSeconds) * 1000) return 'ignored'
  const target = engine.targets.find(ball => ball.id === id)
  if (!target) return 'ignored'
  if (!isPracticeBallInGuardZone(displayedPosition ?? target)) return isPracticeBallInGuardZone(target) ? 'ignored' : 'outside'
  const correct = classifyGuardClick(classification, id + 1, button, elapsedMs)
  if (correct === null) return 'ignored'
  if (!correct) return 'wrong'
  removeConfirmedGuardTargets(engine, [id])
  return 'correct'
}

export function createPracticeMotEngine() {
  return {
    step: 0,
    targets: practiceMot.motBalls.map(({ id, x, y, vx, vy, isTarget }) => ({ id, x, y, vx, vy, isTarget })),
    random: () => { throw new Error('Practice MOT uses fixed paths') },
  }
}
