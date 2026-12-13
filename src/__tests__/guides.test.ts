import { guideKey, guideKeys, guides } from "../guides/catalog";
import { guideArtwork } from "../guides/illustration";
import { movementKey, PROGRAM } from "../program";
import { alternatives } from "../swaps";

test("each scheduled movement and its alternatives lead to one offline guide, across rep ranges", () => {
  const movements = new Set<string>();
  for (const day of PROGRAM) {
    for (const lift of day.exercises) {
      for (const { key } of [lift, ...alternatives({ ...lift, sets: [] })]) {
        const movement = movementKey(key);
        expect(guideKey(key)).toBe(movement);
        movements.add(movement);
      }
    }
  }
  expect(guideKeys).toHaveLength(39);
  expect(guideKeys.filter(key => key.startsWith("swap_"))).toHaveLength(26);
  expect(new Set(guideKeys)).toEqual(movements);
  expect(new Set(guideKeys.map(k => guides[k].name)).size).toBe(guideKeys.length);
  for (const key of ["", "future_lift_8", "constructor", "__proto__"]) expect(guideKey(key)).toBeUndefined();
});

test.each(guideKeys)("%s has instructions, equipment, a reference and two distinct illustrations at the same scale", key => {
  const item = guides[key];
  for (const text of Object.values(item)) expect(text.trim().length).toBeGreaterThan(0);
  expect(item.from).not.toBe(item.to);
  expect(item.reference).toMatch(/^https:\/\/[a-z0-9.-]+\//);
  const panels = guideArtwork(key);
  expect(panels).toHaveLength(2);
  expect(panels[0] !== panels[1]).toBe(true);
  const bounds = panels.map(panel => {
    expect(panel).not.toMatch(/NaN|Infinity|undefined|<image|<script|href=|url\(/i);
    expect(panel).toContain("<path");
    const values = panel.match(/viewBox="([^"]+)"/)?.[1].split(" ").map(Number);
    expect(values).toHaveLength(4);
    expect(values?.every(Number.isFinite)).toBe(true);
    expect(values?.[2]).toBeGreaterThan(0);
    expect(values?.[3]).toBeGreaterThan(0);
    return values;
  });
  expect(bounds[0]).toEqual(bounds[1]);
});
