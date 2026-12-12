// STUB — audio owner replaces this file.
import type { AudioAPI } from '../contracts';
let mv = 0.6, sv = 0.8;
export const audio: AudioAPI = { unlock() {}, sfx() {}, gameEvents() {}, music() {}, setMusicVolume(v) { mv = v; }, setSfxVolume(v) { sv = v; }, getMusicVolume: () => mv, getSfxVolume: () => sv };
