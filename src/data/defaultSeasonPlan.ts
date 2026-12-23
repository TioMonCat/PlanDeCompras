import { SeasonPlan } from '../types/iracing';

export const DEFAULT_SEASON_PLAN: SeasonPlan = {
  schemaVersion: 1,
  seasonName: 'Nueva Temporada',
  teamName: 'Mi Equipo',
  updatedAt: new Date().toISOString(),
  updatedBy: '',
  githubRepoUrl: '',
  currency: 'USD',
  customRates: {},
  drivers: [],
  catalog: [],
  series: [],
  ownership: {},
};
