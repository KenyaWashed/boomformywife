// Original procedural songs for Blastopia (composed for this game; no borrowed melodies).
//
// Notation:
//  - chords: one chord per bar, as the scale degree of its root (0 = tonic). Triads are diatonic.
//  - mel: one string per bar with 8 tokens (eighth notes) or 16 tokens (sixteenths).
//    A number is a scale degree relative to `root` (7 = octave up, negative = below),
//    '-' ties the previous note, '.' is a rest.
//  - bass pattern (16 sixteenths): r root, f fifth, t third, o octave, '-' hold, '.' rest.
//  - drum patterns (16 sixteenths): x = hit, o = soft hit, '.' = nothing.
import type { DrumKind, Inst } from './instruments';

export interface Section {
  chords: number[];
  mel: string[];
  /** 0 none, 1 light (kick on beats + perc), 2 full */
  drums?: 0 | 1 | 2;
  arp?: boolean;
  pad?: boolean;
  /** double the melody with the counter instrument an octave up */
  dbl?: boolean;
  /** play bass (default true) */
  bass?: boolean;
}

export interface Kit {
  k: string;
  s: string;
  h: string;
  p?: string;
  sKind?: DrumKind;
  hKind?: DrumKind;
  pKind?: DrumKind;
  vol?: number;
}

export interface Song {
  bpm: number;
  root: number;          // midi of degree 0 for the lead
  scale: number[];
  swing?: number;        // 0..0.5 of a sixteenth, delays odd sixteenths
  lead: Inst;
  leadVel: number;
  counter?: Inst;
  counterVel?: number;
  arpInst: Inst;
  arpVel: number;
  arpPat: number[];      // 16 entries: index into chord tones [r, 3rd, 5th, oct, 10th], -1 rest
  arpOct: number;        // semitone offset from root
  bass: 'soft' | 'pluck';
  bassVel: number;
  bassPat: string;
  bassOct: number;       // semitone offset from root
  padVel: number;
  padSeventh?: boolean;
  padBright?: number;
  kit: Kit;
  sections: Record<string, Section>;
  order: string[];
  loop: boolean;
  /** extra seconds of ring-out after a non-looping song */
  tail?: number;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const HARM_MINOR = [0, 2, 3, 5, 7, 8, 11];

// ---------------------------------------------------------------- menu: bright, catchy, bouncy
const menuA: Section = {
  chords: [0, 2, 3, 4],
  mel: ['0 2 4 - 4 5 4 2', '4 - 2 - 6 - 4 -', '5 5 3 5 7 - 5 3', '4 - 6 - 8 - . .'],
  drums: 2, arp: false, pad: true,
};
const menu: Song = {
  bpm: 128, root: 72, scale: MAJOR, swing: 0.08,
  lead: 'chip', leadVel: 0.2, counter: 'bell', counterVel: 0.09,
  arpInst: 'pluck', arpVel: 0.07, arpPat: [0, 2, 1, 2, 3, 2, 1, 2, 0, 2, 1, 2, 3, 2, 4, 2], arpOct: -12,
  bass: 'pluck', bassVel: 0.3, bassPat: 'r..r..f.r..r..o.', bassOct: -36,
  padVel: 0.035, padSeventh: false,
  kit: { k: 'x.....x.x.......', s: '....x.......x...', h: '..x...x...x...x.', p: 'o.o.o.o.o.o.o.o.', sKind: 'clap', pKind: 'shaker' },
  sections: {
    A: menuA,
    B: {
      chords: [5, 3, 0, 4],
      mel: ['9 - 7 - 5 - 7 9', '10 - 9 7 5 - 3 -', '4 7 9 7 4 2 0 2', '4 - - . 6 - 8 -'],
      drums: 2, arp: true, pad: true, dbl: true,
    },
    A2: { ...menuA, arp: true, dbl: true },
    C: {
      chords: [1, 4, 0, 0],
      mel: ['3 - 5 - 8 - 5 3', '6 - 4 - 1 - 6 -', '7 - 4 2 0 2 4 -', '0 - - - . . . .'],
      drums: 1, arp: true, pad: true,
    },
  },
  order: ['A', 'B', 'A2', 'C'],
  loop: true,
};

// ---------------------------------------------------------------- lobby: relaxed
const lobbyA: Section = {
  chords: [0, 5, 1, 4],
  mel: ['4 - - 2 4 - 5 -', '4 - - - 2 - 0 -', '1 - 3 - 5 - 3 1', '2 - - - . . . .'],
  drums: 1, pad: true, arp: true,
};
const lobby: Song = {
  bpm: 92, root: 65, scale: MAJOR, swing: 0.22,
  lead: 'flute', leadVel: 0.2, counter: 'bell', counterVel: 0.07,
  arpInst: 'bell', arpVel: 0.045, arpPat: [0, -1, 2, -1, 3, -1, 2, -1, 1, -1, 2, -1, 4, -1, 2, -1], arpOct: 0,
  bass: 'soft', bassVel: 0.32, bassPat: 'r-----f-o---f---', bassOct: -24,
  padVel: 0.032, padSeventh: true, padBright: 1100,
  kit: { k: 'x.......x.....o.', s: '....o.......o...', h: 'o.o.o.o.o.o.o.o.', sKind: 'rim', hKind: 'shaker', vol: 0.8 },
  sections: {
    A: lobbyA,
    A2: {
      ...lobbyA,
      mel: ['4 - - 2 4 - 5 -', '4 - - - 2 - 0 -', '1 - 3 - 5 - 6 -', '4 - - - . . . .'],
      drums: 2,
    },
    B: {
      chords: [3, 2, 1, 4],
      mel: ['5 - 7 - 9 - 7 -', '6 - 4 - 2 - 4 -', '3 - 5 - 1 - 3 -', '4 - - - - - . .'],
      drums: 2, pad: true, arp: true, dbl: true,
    },
  },
  order: ['A', 'A2', 'B', 'A2'],
  loop: true,
};

// ---------------------------------------------------------------- meadow: sunny pop
const meadowA: Section = {
  chords: [0, 3, 0, 4],
  mel: ['2 - 4 2 0 - 4 -', '5 - 3 - 7 - 5 -', '4 4 2 4 7 - 6 -', '4 - - - 1 2 3 -'],
  drums: 2, pad: true, arp: false,
};
const meadow: Song = {
  bpm: 120, root: 67, scale: MAJOR, swing: 0.1,
  lead: 'pluck', leadVel: 0.24, counter: 'chip', counterVel: 0.07,
  arpInst: 'bell', arpVel: 0.05, arpPat: [3, -1, 2, -1, 1, -1, 2, -1, 3, -1, 4, -1, 2, -1, 1, -1], arpOct: 0,
  bass: 'soft', bassVel: 0.34, bassPat: 'r..rf.r.r..ro.f.', bassOct: -24,
  padVel: 0.035,
  kit: { k: 'x.....x.x.....x.', s: '....x.......x...', h: 'o.x.o.x.o.x.o.x.', sKind: 'snare' },
  sections: {
    A: meadowA,
    B: {
      chords: [5, 4, 3, 4],
      mel: ['5 - 7 5 4 - 2 -', '4 - 6 4 1 - 4 -', '3 - 5 3 7 - 5 -', '6 - 7 8 6 - . .'],
      drums: 2, pad: true, arp: true, dbl: true,
    },
    A2: { ...meadowA, arp: true },
    C: {
      chords: [3, 4, 2, 5],
      mel: ['7 - 5 3 5 - 7 -', '8 - 6 4 6 - 8 -', '9 - 7 - 4 - 2 -', '5 - - - 4 - 2 -'],
      drums: 1, pad: true, arp: true, dbl: true,
    },
  },
  order: ['A', 'B', 'A2', 'C'],
  loop: true,
};

// ---------------------------------------------------------------- candy: bubbly toy box
const candyA: Section = {
  chords: [0, 3, 4, 0],
  mel: ['0 2 4 7 4 2 0 -', '3 5 7 - 5 - 3 -', '4 6 8 6 4 - 6 -', '7 - 4 - 0 - . .'],
  drums: 2, pad: false, arp: true,
};
const candy: Song = {
  bpm: 132, root: 75, scale: MAJOR, swing: 0.12,
  lead: 'toy', leadVel: 0.26, counter: 'chip', counterVel: 0.06,
  arpInst: 'pluck', arpVel: 0.06, arpPat: [0, 1, 2, 3, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 3], arpOct: -12,
  bass: 'pluck', bassVel: 0.28, bassPat: 'r.o.r.o.f.o.r.o.', bassOct: -36,
  padVel: 0.028, padBright: 1700,
  kit: { k: 'x.....x.x.....x.', s: '....x.......x...', h: 'o.x.o.x.o.x.o.x.', p: '...x......x..x..', sKind: 'clap', pKind: 'wood' },
  sections: {
    A: candyA,
    B: {
      chords: [1, 4, 2, 5],
      mel: ['8 - 7 5 3 - 5 -', '6 - 4 - 8 - 6 -', '9 - 8 6 4 - 6 -', '7 - 5 - 2 - 4 -'],
      drums: 2, pad: true, arp: true, dbl: true,
    },
    A2: { ...candyA, pad: true, dbl: true },
    C: {
      chords: [3, 4, 5, 4],
      mel: ['5 . 5 . 7 . 5 3', '4 . 4 . 6 . 8 -', '9 . 9 . 7 . 5 4', '4 - - - . . 6 -'],
      drums: 1, pad: true, arp: true,
    },
  },
  order: ['A', 'B', 'A2', 'C'],
  loop: true,
};

// ---------------------------------------------------------------- frost: sparkly bells
const frostA: Section = {
  chords: [0, 5, 2, 6],
  mel: ['4 - 2 - 0 - 2 4', '5 - - - 4 - 2 -', '4 - 6 - 9 - 7 -', '6 - - - 3 - 1 -'],
  drums: 1, pad: true, arp: true,
};
const frost: Song = {
  bpm: 100, root: 69, scale: MINOR, swing: 0,
  lead: 'glock', leadVel: 0.22, counter: 'flute', counterVel: 0.06,
  arpInst: 'bell', arpVel: 0.04, arpPat: [0, 2, 3, 4, 3, 2, 0, 2, 1, 2, 3, 4, 3, 2, 1, 2], arpOct: 0,
  bass: 'soft', bassVel: 0.3, bassPat: 'r-------f-------', bassOct: -24,
  padVel: 0.035, padSeventh: true, padBright: 1000,
  kit: { k: 'x.......x.......', s: '........x.......', h: '..o...o...o...o.', sKind: 'rim', hKind: 'shaker', vol: 0.75 },
  sections: {
    A: frostA,
    B: {
      chords: [3, 0, 5, 4],
      mel: ['7 - 8 - 10 - 8 7', '9 - 7 - 4 - - -', '7 - 9 - 12 - 11 9', '8 - - - 6 - 4 -'],
      drums: 2, pad: true, arp: true, dbl: true,
    },
    A2: { ...frostA, drums: 2, dbl: true },
    C: {
      chords: [5, 6, 0, 0],
      mel: ['5 - 7 - 9 - 7 5', '6 - 8 - 10 - 8 6', '7 - 4 - 2 - 0 -', '0 - - - - - . .'],
      drums: 1, pad: true, arp: true,
    },
  },
  order: ['A', 'B', 'A2', 'C'],
  loop: true,
};

// ---------------------------------------------------------------- temple: marimba adventure
const templeA: Section = {
  chords: [0, 3, 0, 6],
  mel: ['0 2 3 4 - 2 0 -', '3 - 5 - 6 5 3 -', '4 - 2 0 2 3 4 -', '6 - 5 - 4 - 1 -'],
  drums: 2, pad: false, arp: false,
};
const temple: Song = {
  bpm: 112, root: 62, scale: DORIAN, swing: 0.14,
  lead: 'marimba', leadVel: 0.32, counter: 'flute', counterVel: 0.07,
  arpInst: 'marimba', arpVel: 0.08, arpPat: [0, -1, 2, 3, -1, 2, 0, -1, 1, -1, 2, 3, -1, 4, 2, -1], arpOct: -12,
  bass: 'pluck', bassVel: 0.3, bassPat: 'r..r..f.r.r.f..t', bassOct: -24,
  padVel: 0.03, padBright: 900,
  kit: { k: 'x..x....x..x....', s: '....o.......x...', h: 'o.oxo.oxo.oxo.ox', p: 'x..x..x...x.x...', sKind: 'rim', hKind: 'shaker', pKind: 'tom' },
  sections: {
    A: templeA,
    B: {
      chords: [2, 3, 4, 0],
      mel: ['7 - 6 4 2 - 4 -', '5 - 7 - 8 - 7 5', '4 - 6 - 8 7 6 4', '7 - - - . . . .'],
      drums: 2, pad: true, arp: true, dbl: true,
    },
    A2: { ...templeA, arp: true, pad: true },
    C: {
      chords: [6, 3, 0, 4],
      mel: ['8 - 6 - 3 - 6 -', '7 - 5 - 3 - 5 -', '4 2 4 7 4 2 0 -', '1 - 2 - 4 - . .'],
      drums: 1, pad: true, arp: true, dbl: true,
    },
  },
  order: ['A', 'B', 'A2', 'C'],
  loop: true,
};

// ---------------------------------------------------------------- hurry: tense, faster
const hurryA: Section = {
  chords: [0, 5, 3, 4],
  mel: ['0 0 2 0 4 - 2 0', '5 5 4 2 0 - 2 -', '3 3 5 3 7 - 5 3', '4 - 6 - 4 - 1 -'],
  drums: 2, pad: true, arp: true,
};
const hurry: Song = {
  bpm: 156, root: 69, scale: HARM_MINOR, swing: 0,
  lead: 'chip', leadVel: 0.19, counter: 'bell', counterVel: 0.06,
  arpInst: 'pluck', arpVel: 0.06, arpPat: [0, 2, 3, 2, 0, 2, 3, 2, 1, 2, 3, 2, 1, 2, 4, 2], arpOct: -12,
  bass: 'pluck', bassVel: 0.3, bassPat: 'r.r.r.r.r.r.f.o.', bassOct: -36,
  padVel: 0.03, padBright: 1300,
  kit: { k: 'x...x...x...x...', s: '....x.......x.x.', h: 'xoxoxoxoxoxoxoxo', sKind: 'snare' },
  sections: {
    A: hurryA,
    B: {
      chords: [0, 3, 5, 4],
      mel: ['7 6 7 4 7 6 7 4', '8 7 8 5 8 7 8 5', '9 8 9 5 9 8 9 5', '8 - 6 - 4 - 6 -'],
      drums: 2, pad: true, arp: true, dbl: true,
    },
  },
  order: ['A', 'B', 'A', 'B'],
  loop: true,
};

// ---------------------------------------------------------------- stingers
const victory: Song = {
  bpm: 132, root: 72, scale: MAJOR,
  lead: 'chip', leadVel: 0.22, counter: 'bell', counterVel: 0.1,
  arpInst: 'bell', arpVel: 0.05, arpPat: [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3], arpOct: 0,
  bass: 'pluck', bassVel: 0.3, bassPat: 'r...f...r...o...', bassOct: -36,
  padVel: 0.04,
  kit: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', sKind: 'clap' },
  sections: {
    A: {
      chords: [0, 3, 4],
      mel: ['0 2 4 7 - 4 7 9', '10 - 9 - 7 - 5 7', '8 - 6 - 8 - 11 -'],
      drums: 2, pad: true, arp: true, dbl: true,
    },
    E: { chords: [0], mel: ['7 - - - - - - -'], drums: 0, pad: true, dbl: true, arp: false },
  },
  order: ['A', 'E'],
  loop: false,
  tail: 1.6,
};

const defeat: Song = {
  bpm: 84, root: 72, scale: MINOR,
  lead: 'flute', leadVel: 0.2, counter: 'bell', counterVel: 0.06,
  arpInst: 'bell', arpVel: 0.04, arpPat: [0, -1, -1, -1, 2, -1, -1, -1, 3, -1, -1, -1, -1, -1, -1, -1], arpOct: 0,
  bass: 'soft', bassVel: 0.3, bassPat: 'r-------r-------', bassOct: -24,
  padVel: 0.035, padBright: 900,
  kit: { k: 'x...............', s: '................', h: '................' },
  sections: {
    A: {
      chords: [3, 6, 0],
      mel: ['7 - 5 - 3 - 2 -', '6 - 4 - 3 - 1 -', '0 - - - - - - -'],
      drums: 1, pad: true, arp: true,
    },
  },
  order: ['A'],
  loop: false,
  tail: 1.6,
};

export const SONGS = { menu, lobby, meadow, candy, frost, temple, hurry, victory, defeat } satisfies Record<string, Song>;
export type SongName = keyof typeof SONGS;
