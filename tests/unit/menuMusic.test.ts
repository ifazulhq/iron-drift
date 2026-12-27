import { describe, expect, it } from "vitest";
import {
  JAZZ_LOOP_CONFIG,
  JAZZ_MELODY,
  JAZZ_PROGRESSION,
  midiToHz,
  swungBeatToSec
} from "../../apps/web/src/audio/MenuMusic.js";

describe("Main Menu Noir-Garage Jazz Soundtrack", () => {
  it("defines a seamless 16-bar swung D-Dorian jazz progression", () => {
    expect(JAZZ_PROGRESSION.length).toBe(JAZZ_LOOP_CONFIG.bars);
    expect(JAZZ_LOOP_CONFIG.bars * JAZZ_LOOP_CONFIG.beatsPerBar).toBe(JAZZ_LOOP_CONFIG.totalBeats);
    for (const bar of JAZZ_PROGRESSION) {
      expect(bar.bassMidi.length).toBe(4);
      expect(bar.chordMidi.length).toBeGreaterThanOrEqual(4);
      expect(bar.compBeats.length).toBeGreaterThanOrEqual(2);
      for (const beat of bar.compBeats) {
        expect(beat).toBeGreaterThanOrEqual(0);
        expect(beat).toBeLessThan(4);
      }
    }
  });

  it("keeps every melody note inside the 64-beat loop with musical range and velocity", () => {
    expect(JAZZ_MELODY.length).toBeGreaterThan(20);
    for (const note of JAZZ_MELODY) {
      expect(note.beat).toBeGreaterThanOrEqual(0);
      expect(note.beat + note.durBeats).toBeLessThanOrEqual(JAZZ_LOOP_CONFIG.totalBeats);
      expect(note.midi).toBeGreaterThanOrEqual(55);
      expect(note.midi).toBeLessThanOrEqual(84);
      expect(note.vel).toBeGreaterThan(0);
      expect(note.vel).toBeLessThanOrEqual(1);
    }
  });

  it("converts MIDI pitches accurately and applies jazz swing to off-beats", () => {
    expect(midiToHz(69)).toBeCloseTo(440, 4);
    expect(midiToHz(57)).toBeCloseTo(220, 4);

    const beatDur = 60 / JAZZ_LOOP_CONFIG.bpm;
    expect(swungBeatToSec(2)).toBeCloseTo(2 * beatDur, 6);
    const straightHalf = 0.5 * beatDur;
    expect(swungBeatToSec(0.5)).toBeGreaterThan(straightHalf);
    expect(swungBeatToSec(0.5)).toBeCloseTo(JAZZ_LOOP_CONFIG.swingRatio * beatDur, 6);
  });
});
