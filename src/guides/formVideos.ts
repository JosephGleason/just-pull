import type { GuideKey } from "./catalog";

type FormVideo = {
  id: string;
  variation: string;
  creator: string;
  start: number;
  length: number;
  note?: string;
};

// Reviewed cues in seconds. The exercise key, rather than its name or rep
// target, keeps clips off equipment swaps. No workout or playlist identifiers.
export const formVideos: Partial<Record<GuideKey, FormVideo>> = {
  squat: { id: "vmNPOjaGrVE", variation: "Low-bar squat", creator: "Alan Thrall", start: 424, length: 1098 },
  bench: { id: "BYKScL2sgCs", variation: "Bar path", creator: "Alan Thrall", start: 374, length: 659 },
  ohp: { id: "sqKhLR1zRaU", variation: "Press fixes", creator: "Justin Lascek", start: 220, length: 265 },
  bb_rows: {
    id: "ZlRrIsoDpKg", variation: "Pendlay row", creator: "Glenn Pendlay", start: 80, length: 222,
    note: "The Pendlay row starts on the floor. The drawings show a hanging start.",
  },
  deadlift: { id: "-4qRntuXBSc", variation: "Deadlift setup", creator: "Buff Dudes", start: 41, length: 185 },
};

export function videoURL(video: FormVideo, fromStart = false) {
  const url = `https://www.youtube.com/watch?v=${video.id}`;
  return !fromStart && video.start ? `${url}&t=${video.start}s` : url;
}

export function videoTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
