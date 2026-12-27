import { describe, expect, it } from "vitest";
import {
  ROCK_LEAD_NOTES,
  ROCK_LOOP_CONFIG,
  ROCK_RIFF_BARS,
  beatToSec,
  midiToHz
} from "../../apps/web/src/audio/MenuMusic.js";

describe("Main Menu Original Hard-Rock Soundtrack", () => {
  it("defines a seamless 16-bar hard-rock power-chord progression", () => {
    expect(ROCK_RIFF_BARS.length).toBe(ROCK_LOOP_CONFIG.bars);
    expect(ROCK_LOOP_CONFIG.bars * ROCK_LOOP_CONFIG.beatsPerBar).toBe(ROCK_LOOP_CONFIG.totalBeats);
    for (const bar of ROCK_RIFF_BARS) {
      expect(bar.rhythm.length).toBe(8);
      expect(bar.rootMidi).toBeGreaterThanOrEqual(36);
      expect(bar.bassMidi).toBeLessThan(bar.rootMidi);
      for (const step of bar.rhythm) {
        expect(step).toBeGreaterThanOrEqual(0);
        expect(step).toBeLessThanOrEqual(2);
      }
    }
  });

  it("keeps every blues-rock lead note within the 64-beat loop and valid range", () => {
    expect(ROCK_LEAD_NOTES.length).toBeGreaterThan(20);
    for (const note of ROCK_LEAD_NOTES) {
      expect(note.beat).toBeGreaterThanOrEqual(0);
      expect(note.beat + note.durBeats).toBeLessThanOrEqual(ROCK_LOOP_CONFIG.totalBeats);
      expect(note.midi).toBeGreaterThanOrEqual(60);
      expect(note.midi).toBeLessThanOrEqual(84);
      expect(note.vel).toBeGreaterThan(0);
      expect(note.vel).toBeLessThanOrEqual(1);
    }
  });

  it("converts MIDI pitches and beat durations accurately", () => {
    expect(midiToHz(69)).toBeCloseTo(440, 4);
    expect(midiToHz(45)).toBeCloseTo(110, 4);
    expect(beatToSec(4)).toBeCloseTo((4 * 60) / ROCK_LOOP_CONFIG.bpm, 6);
  });
});
