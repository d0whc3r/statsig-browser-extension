import { fetchData } from '@/src/lib/api'

import type { Experiment } from '../types/statsig'

import { useEntityQuery } from './use-entity-query'

export const useExperiment = (experimentId?: string) =>
  useEntityQuery('experiment', experimentId, (id) => fetchData<Experiment>(`/experiments/${id}`))
