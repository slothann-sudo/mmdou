import { n0MotParams } from './n0Trial.ts'

export type MainTaskDemand = 'low' | 'high'
export type SecondaryTimeSensitivity = 'low' | 'high'
export type InterventionStrategy = 'crossmodal_guidance' | 'direct_intervention'

export type ExperimentTwoPlanBSelection = {
  mainTaskDemand: MainTaskDemand
  secondaryTimeSensitivity: SecondaryTimeSensitivity
  interventionStrategy: InterventionStrategy
}

export type ExperimentTwoPlanBConfig = ExperimentTwoPlanBSelection & {
  experiment: 'Experiment2'
  plan: 'PlanB'
  conditionId: string
}

export type ExperimentTwoPlanBTrial = ExperimentTwoPlanBConfig & {
  participantId: string
  trialId: string
  trialStartTimestamp: string
  status: 'framework_started' | 'trial_started' | 'completed'
}

export const defaultExperimentTwoPlanBSelection: ExperimentTwoPlanBSelection = {
  mainTaskDemand: 'low',
  secondaryTimeSensitivity: 'low',
  interventionStrategy: 'crossmodal_guidance',
}

// A1 pilot values; keep the original moving-ball speed available for calibration.
export const EXPERIMENT_TWO_PLAN_B_LOW_MOT = {
  baseSpeed: 30,
  speedMultiplier: 0.5,
  stationaryBallCount: 4,
  movingBallCount: 6,
  stationaryTargetCount: 2,
  movingTargetCount: 2,
} as const
export const EXPERIMENT_TWO_PLAN_B_LOW_MOT_SPEED = EXPERIMENT_TWO_PLAN_B_LOW_MOT.baseSpeed * EXPERIMENT_TWO_PLAN_B_LOW_MOT.speedMultiplier

export function experimentTwoPlanBLowMotParams(seed: number) {
  return {
    ...n0MotParams(seed),
    speed: EXPERIMENT_TWO_PLAN_B_LOW_MOT_SPEED,
    stationaryTargetCount: EXPERIMENT_TWO_PLAN_B_LOW_MOT.stationaryTargetCount,
    stationaryDistractorCount: EXPERIMENT_TWO_PLAN_B_LOW_MOT.stationaryBallCount - EXPERIMENT_TWO_PLAN_B_LOW_MOT.stationaryTargetCount,
  }
}

export function configureExperimentTwoPlanB(selection: ExperimentTwoPlanBSelection): ExperimentTwoPlanBConfig {
  const a = selection.mainTaskDemand === 'low' ? 'A1' : 'A2'
  const b = selection.secondaryTimeSensitivity === 'low' ? 'B1' : 'B2'
  const c = selection.interventionStrategy === 'crossmodal_guidance' ? 'C1' : 'C2'
  return { experiment: 'Experiment2', plan: 'PlanB', ...selection, conditionId: `PB-${a}-${b}-${c}` }
}

export function initializeExperimentTwoPlanBTrial(selection: ExperimentTwoPlanBSelection, participantId: string, trialOrder: number, timestamp: string): ExperimentTwoPlanBTrial {
  return {
    ...configureExperimentTwoPlanB(selection),
    participantId,
    trialId: String(trialOrder).padStart(3, '0'),
    trialStartTimestamp: timestamp,
    status: 'framework_started',
  }
}

export function matchedA1B1StimulusSeed(
  conditionId: 'PB-A1-B1-C1' | 'PB-A1-B1-C2',
  conditionRunOrder: number,
  completed: readonly { conditionId?: string; seed: number }[],
  fallbackSeed: number,
) {
  const partnerId = conditionId === 'PB-A1-B1-C1' ? 'PB-A1-B1-C2' : 'PB-A1-B1-C1'
  return completed.filter(item => item.conditionId === partnerId)[conditionRunOrder - 1]?.seed ?? fallbackSeed
}
