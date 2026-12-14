import { guideKey, guideKeys } from "../guides/catalog";
import { formVideos, videoTime, videoURL } from "../guides/formVideos";
import { PROGRAM } from "../program";

const examples = [
  ["squat", "vmNPOjaGrVE", 424, "7:04", "18:18"],
  ["bench", "BYKScL2sgCs", 374, "6:14", "10:59"],
  ["ohp", "sqKhLR1zRaU", 220, "3:40", "4:25"],
  ["bb_rows", "ZlRrIsoDpKg", 80, "1:20", "3:42"],
  ["deadlift", "-4qRntuXBSc", 41, "0:41", "3:05"],
] as const;

test.each(examples)("%s opens the selected clip with and without the jump point", (key, id, seconds, cue, length) => {
  const clip = formVideos[key]!;
  const full = `https://www.youtube.com/watch?v=${id}`;
  expect(videoURL(clip)).toBe(`${full}&t=${seconds}s`);
  expect(videoURL(clip, true)).toBe(full);
  expect(videoTime(clip.start)).toBe(cue);
  expect(videoTime(clip.length)).toBe(length);
  expect(videoURL({ ...clip, start: 0 })).toBe(full);
  const scheduled = PROGRAM.flatMap(day => day.exercises).filter(ex => ex.key.startsWith(key + "_"));
  expect(scheduled.length).toBeGreaterThan(0);
  for (const ex of scheduled) expect(guideKey(ex.key)).toBe(key);
});

test("only the five selected movements get links, with an explanation for the different row variation", () => {
  expect(guideKeys.filter(key => formVideos[key]).sort()).toEqual(examples.map(row => row[0]).sort());
  expect(formVideos.bb_rows?.note).toMatch(/floor.*hanging/);
  for (const [key, clip] of Object.entries(formVideos)) {
    expect(guideKeys).toContain(key);
    expect(clip.id).toMatch(/^[A-Za-z0-9_-]{11}$/);
    expect(clip.start).toBeGreaterThanOrEqual(0);
    expect(clip.start).toBeLessThan(clip.length);
    expect(clip.variation.trim()).toBeTruthy();
    expect(clip.creator.trim()).toBeTruthy();
  }
});
