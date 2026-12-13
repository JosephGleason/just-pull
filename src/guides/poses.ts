import type { GuideKey } from "./catalog";

// Drawing coordinates in cm, relative to the lifter. X is lateral, Y faces
// forward, Z is height. Mirror a limb across X unless a pose is one-sided.
export type Point = readonly [number, number, number];
export type Side = readonly [number, number];
export type Pose = {
  view: [azimuth: number, elevation: number];
  hip: Side;
  shoulder: Side;
  knee: Point;
  ankle: Point;
  hand: Point;
  elbow?: Point;
  farAnkle?: Point;
  farKnee?: Point;
  farHand?: Point;
  farElbow?: Point;
  heel?: number;
  face?: number;
};

const stand = { hip: [0, 94], shoulder: [0, 146], knee: [11, 3, 51], ankle: [12, 0, 8] } as const;
const seat = { hip: [0, 51], shoulder: [0, 103], knee: [12, 43, 51], ankle: [12, 46, 8] } as const;
const low = { hip: [-30, 58], shoulder: [9, 93], knee: [14, 12, 50], ankle: [14, 0, 8], face: 31 } as const;
const bottom = { hip: [-27, 51], shoulder: [2, 94], knee: [18, 15, 48], ankle: [16, 0, 8], face: 12 } as const;

// The camera stays fixed throughout each pair so hand, foot and implement
// displacement can be compared directly.
export function pose(key: GuideKey, second: boolean): Pose {
  const b = second;
  switch (key) {
    case "deadlift":
      return b ? { ...stand, view: [59, 7], hand: [25, 12, 84] } : {
        hip: [-32, 53], shoulder: [10, 85], knee: [13, 10, 50], ankle: [13, 0, 8],
        face: 34, hand: [25, 9, 23], view: [59, 7],
      };
    case "swap_db_deadlift":
      return { ...(b ? low : stand), view: [50, 9], hand: b ? [26, 9, 31] : [24, 6, 84] };
    case "swap_kb_deadlift":
      return { ...(b ? stand : low), ankle: [22, 0, 8], knee: b ? [20, 4, 51] : [23, 10, 50],
        view: [34, 9], hand: b ? [6, 17, 87] : [6, 8, 32] };
    case "chinups": {
      const z = b ? 210 : 158;
      return { hip: [0, z - 52], shoulder: [0, z], ankle: [7, -19, z - 130], knee: [9, 5, z - 95],
        view: [30, 6], hand: [24, 15, 218], elbow: b ? [27, 6, 182] : [24, 9, 188] };
    }
    case "bb_rows":
      return { ...stand, hip: [-17, 84], shoulder: [23, 117], knee: [13, 10, 50],
        view: [57, 10], face: 39, hand: b ? [29, 22, 94] : [29, 26, 55],
        elbow: b ? [32, -4, 116] : [24, 24, 86] };
    case "swap_seated_row":
      return { hip: [0, 29], shoulder: [0, 81], ankle: [12, 72, 11], knee: [12, 40, 44],
        view: [67, 11], hand: b ? [8, 18, 66] : [8, 60, 68], elbow: b ? [20, -12, 53] : [14, 31, 75] };
    case "swap_machine_row":
      return { ...seat, view: [61, 12], hand: b ? [24, 19, 90] : [24, 61, 97],
        elbow: b ? [29, -13, 79] : [24, 31, 101] };
    case "swap_pulldown":
    case "swap_machine_pulldown":
      return { ...seat, view: [38, 9], shoulder: [-7, 103], hand: b ? [39, 16, 108] : [39, 14, 156],
        elbow: b ? [36, -1, 81] : [37, 4, 128] };
    case "curls":
    case "swap_hammer_curl":
    case "swap_cable_curl":
      return { ...stand, view: [48, 6], hand: b ? [24, 25, 140] : [24, key === "swap_cable_curl" ? 20 : 9, 86],
        elbow: [23, 5, 116] };
    case "bench":
    case "incline_press":
    case "swap_db_bench":
    case "swap_incline_db": {
      const incline = key === "incline_press" || key === "swap_incline_db";
      const press = key.startsWith("swap_") ? b : !b;
      const y = incline ? -45 : -52;
      const z = incline ? 84 : 60;
      const offset = incline ? 6 : 13;
      const grip = key.startsWith("swap_") ? 21 : 34;
      return { ...seat, view: [116, 14], hip: [0, incline ? 58 : 60], shoulder: [y, z],
        ankle: [18, 39, 8], knee: [17, 42, 52],
        hand: press ? [grip, y, z + 60] : [34, y + offset, z + 15],
        elbow: press ? [(grip + 18) / 2, y, z + 30] : [40, y + offset, z - 16] };
    }
    case "swap_machine_press":
    case "swap_incline_machine": {
      const incline = key === "swap_incline_machine";
      return { ...seat, shoulder: incline ? [-14, 101] : [0, 103], view: [56, 10],
        hand: incline ? (b ? [26, 35, 137] : [28, 6, 103]) : b ? [26, 61, 100] : [28, 19, 98],
        elbow: incline ? (b ? [24, 10, 117] : [36, -19, 76]) : b ? [24, 30, 99] : [37, -8, 81] };
    }
    case "flies":
      return { ...seat, hip: [0, 60], shoulder: [-52, 60], view: [21, 39],
        hand: b ? [78, -43, 69] : [10, -48, 120],
        elbow: b ? [48, -47, 59] : [25, -49, 90] };
    case "swap_pec_deck":
      return { ...seat, view: [33, 18], hand: b ? [12, 30, 132] : [49, 12, 132],
        elbow: b ? [12, 30, 103] : [49, 9, 103] };
    case "swap_cable_fly":
      return { ...stand, view: [21, 13], hip: [0, 91], shoulder: [11, 142],
        knee: [12, 16, 50], ankle: [13, 22, 8], farAnkle: [12, -20, 8], farKnee: [12, -5, 49],
        hand: b ? [5, 69, 129] : [79, 18, 144], elbow: b ? [26, 40, 135] : [49, 10, 142] };
    case "tricep_ext":
      return { ...stand, view: [65, 3], elbow: [18, 0, 177],
        hand: b ? [16, -23, 155] : [18, 1, 208], farHand: [20, 10, 84] };
    case "swap_pushdown":
      return { ...stand, view: [63, 7], elbow: [21, 6, 115], hand: b ? [19, 17, 85] : [10, 35, 122] };
    case "swap_tricep_machine":
      return { ...seat, view: [57, 7], elbow: [21, -2, 134],
        hand: b ? [19, 3, 165] : [22, -25, 113] };
    case "squat":
      return { ...(b ? bottom : stand), view: [48, 5],
        hand: b ? [39, -3, 101] : [39, -9, 150],
        elbow: b ? [30, -19, 75] : [30, -18, 124] };
    case "swap_goblet":
      return { ...(b ? bottom : stand), view: [43, 7],
        hand: b ? [9, 20, 88] : [9, 22, 145], elbow: b ? [23, 10, 64] : [23, 12, 118] };
    case "swap_leg_press":
      return { hip: [0, 40], shoulder: [-40, 74], view: [69, 11],
        hand: [21, -6, 25], elbow: [22, -34, 44], ankle: b ? [13, 37, 72] : [13, 64, 99],
        knee: b ? [15, -2, 83] : [15, 27, 74] };
    case "ohp":
    case "swap_db_ohp":
    case "swap_machine_ohp": {
      const seated = key === "swap_machine_ohp";
      const z = seated ? 103 : 146;
      const grip = key === "ohp" ? 26 : 41;
      return { ...(seated ? seat : stand), view: [39, 6],
        hand: b ? [key === "ohp" ? 26 : 23, 3, z + 61] : [grip, 17, z + 6],
        elbow: b ? [24, 4, z + 31] : [grip, 19, z - 21] };
    }
    case "calf_raise":
    case "swap_db_calf": {
      const machine = key === "calf_raise";
      const change = (machine ? 9 : 0) + (b ? 10 : 0);
      return { hip: [0, 94 + change], shoulder: [0, 146 + change], view: [67, 6],
        knee: [12, 3, 51 + change], ankle: [12, 0, 8 + change], heel: b ? 10 : 0,
        hand: machine ? [23, 26, 138 + change] : [22, 4, 84 + change],
        elbow: machine ? [28, 7, 117 + change] : undefined };
    }
    case "swap_seated_calf":
      return { ...seat, view: [64, 10], hip: [0, 60], shoulder: [0, 112],
        knee: [12, 41, b ? 69 : 59], ankle: [12, 44, b ? 26 : 16], heel: b ? 10 : 0,
        hand: [16, 40, b ? 89 : 79], elbow: [21, 10, 83] };
    case "rear_delt_fly":
      return { ...stand, view: [18, 20], hip: [-16, 86], shoulder: [28, 114], knee: [12, 10, 50],
        face: 44, hand: b ? [79, 32, 111] : [9, 28, 54],
        elbow: b ? [49, 28, 114] : [20, 28, 83] };
    case "swap_reverse_deck":
    case "swap_rear_cable":
      return { ...(key === "swap_reverse_deck" ? seat : stand), view: [150, 21],
        hand: b ? [79, 6, key === "swap_reverse_deck" ? 103 : 143]
          : [key === "swap_reverse_deck" ? 15 : -7, 58, key === "swap_reverse_deck" ? 103 : 146],
        elbow: b ? [49, 1, key === "swap_reverse_deck" ? 103 : 146]
          : [20, 30, key === "swap_reverse_deck" ? 103 : 146] };
    case "lat_raise":
    case "swap_machine_lateral":
    case "swap_cable_lateral": {
      const machine = key === "swap_machine_lateral";
      const cable = key === "swap_cable_lateral";
      const z = machine ? 103 : 146;
      return { ...(machine ? seat : stand), view: [18, 7],
        elbow: b ? [49, 4, z - 1] : [24, 4, z - 30],
        hand: machine ? b ? [55, 33, 99] : [26, 33, 64] :
          b ? [78, 11, z - 11] : [cable ? 6 : 27, cable ? 15 : 9, z - 61],
        farHand: cable ? [24, 5, 84] : undefined };
    }
  }
}
