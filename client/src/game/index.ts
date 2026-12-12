// Gameplay client module: mounts matches (local sim or online snapshots) into a container.
import type { StartLocalMatch, StartOnlineMatch } from '../contracts';
import { startLocalMatch as local } from './local';
import { startOnlineMatch as online } from './online';

export const startLocalMatch: StartLocalMatch = local;
export const startOnlineMatch: StartOnlineMatch = online;
export { makePracticeConfig, startDemo, botLook, PRACTICE_ME_ID } from './demo';
export { isTouchDevice } from './input';
