import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { guideKeys, guides } from "../guides/catalog";
import { guidePanels } from "../guides/guideImages";
import { guideArtwork } from "../guides/illustration";

const pictures = [
  ["squat", "Stand", "Squat", "squat-stand", "squat-lower"],
  ["bench", "Over chest", "Lower", "bench-over-chest", "bench-lower"],
  ["ohp", "Rack", "Press", "overhead-press-rack", "overhead-press-top"],
  ["bb_rows", "Hang", "Row", "barbell-row-hang", "barbell-row-pull"],
  ["deadlift", "Set", "Stand", "deadlift-set", "deadlift-stand"],
] as const;

test.each(pictures)("%s shows the two bundled pictures in guide order and can fall back to drawings", (id, from, to, first, last) => {
  expect([guides[id].from, guides[id].to]).toEqual([from, to]);
  const files = [first, last].map(name => {
    const path = resolve(__dirname, "../../assets/guides", `${name}.webp`);
    const bytes = readFileSync(path);
    expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
    expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
    expect(bytes.readUInt32LE(4) + 8).toBe(bytes.length);
    // In the app, Metro resolves each static file into an image source.
    jest.doMock(path, () => ({ uri: name }));
    return bytes;
  });
  expect(files[0].equals(files[1])).toBe(false);
  expect(guidePanels(id).pictures).toEqual([{ uri: first }, { uri: last }]);
  expect(guidePanels(id, true)).toEqual({ drawings: guideArtwork(id) });
});

test("the other 34 movements and equipment swaps still get their own two drawings", () => {
  const others = guideKeys.filter(key => !pictures.some(([id]) => id === key));
  expect(others).toHaveLength(34);
  for (const id of others) expect(guidePanels(id)).toEqual({ drawings: guideArtwork(id) });
});
