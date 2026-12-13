import { movementKey } from "../program";

// A guide belongs to the equipment and movement, independent of the rep
// target. All instructions and illustrations are bundled for offline use.
function guide(
  name: string, equipment: string, muscles: string, from: string, to: string,
  setup: string, motion: string, mistake: string, reference: string,
) {
  return { name, equipment, muscles, from, to, setup, motion, mistake, reference };
}

export const guides = {
  deadlift: guide(
    "Deadlift", "Barbell", "Glutes, hamstrings, thighs and back", "Set", "Stand",
    "Stand with the bar over the middle of your feet. Send your hips back, bend your knees and grip just outside your legs.",
    "Brace your middle. Press through your feet, keeping the bar close to your shins. Stand tall, then move your hips back to lower it.",
    "If the bar swings away, reset over the middle of your feet before the next pull.", "https://www.strengthlog.com/deadlift/"),
  swap_db_deadlift: guide(
    "Dumbbell deadlift", "Two dumbbells", "Glutes, hamstrings, thighs and back", "Stand", "Lower",
    "Stand with your feet under your hips and a dumbbell beside each thigh. Keep your shoulders level.",
    "Push your hips back and bend your knees. Slide the weights close to your legs, then press the floor away to stand.",
    "Reaching for the floor can round your back. End the descent while you can still hold your position.", "https://www.strengthlog.com/dumbbell-deadlift/"),
  swap_kb_deadlift: guide(
    "Kettlebell deadlift", "One kettlebell", "Glutes, back of the thighs and trunk", "Grip", "Stand",
    "Place the bell between your feet. Reach your hips back, bend your knees and wrap both hands around the handle.",
    "Keep your arms long. Stand by straightening your hips and knees together. Reverse the movement to set the bell down.",
    "If the bell swings forward, bring it back between your feet and let it settle before lifting again.", "https://www.acefitness.org/resources/pros/expert-articles/5269/how-to-get-started-with-kettlebells/"),
  chinups: guide(
    "Chin-up", "Fixed bar", "Lats, biceps and upper back", "Hang", "Pull",
    "Use a secure bar. Grip about shoulder width with palms toward you. Start with long arms and a steady body.",
    "Bring your elbows toward your sides. Pull until your chin clears the bar if comfortable, then lower slowly to long arms.",
    "Avoid reaching with your chin or kicking. Keep your head in line with your torso.", "https://www.strengthlog.com/chin-up/"),
  swap_pulldown: guide(
    "Lat pulldown", "High cable and bar", "Lats, biceps and upper back", "Reach", "Pull",
    "Set the pad snugly over your thighs. Take an overhand grip a little wider than your shoulders and sit tall.",
    "Draw your elbows toward the floor as the bar approaches your upper chest. Let the cable lift your arms smoothly.",
    "Keep the bar in front of your head. A large backward swing turns the pull into a row.", "https://www.strengthlog.com/lat-pulldown-with-pronated-grip/"),
  swap_machine_pulldown: guide(
    "Machine pulldown", "Pulldown machine", "Lats, biceps and upper back", "Reach", "Pull",
    "Set the seat and thigh pad so your feet stay planted and you can reach both handles evenly.",
    "Pull the handles down together, bringing your elbows toward your ribs. Resist the levers on the way back up.",
    "If one side races ahead, reduce the load and match the two handles throughout the pull.", "https://www.strengthlog.com/machine-lat-pulldown/"),
  bb_rows: guide(
    "Barbell row", "Barbell", "Lats, middle back, rear shoulders and biceps", "Hang", "Row",
    "Take an overhand grip and soften your knees. Tip forward from the hips with a steady back. Let your arms hang.",
    "Guide the bar toward your upper abdomen, drawing both elbows back. Lower it until your arms are long again.",
    "If your chest rises with every rep, choose a load you can row with the same torso angle.", "https://www.strengthlog.com/barbell-row/"),
  swap_seated_row: guide(
    "Seated cable row", "Low cable and close grip", "Lats, middle back and biceps", "Reach", "Row",
    "Plant your feet on the supports with a small bend in the knees. Sit tall and hold the handle with palms facing each other.",
    "Draw the handle toward your waist. Return it slowly, letting your shoulder blades move forward as your arms straighten.",
    "Avoid rocking back for momentum. Keep your ribs over your hips as you pull.", "https://www.strengthlog.com/cable-close-grip-seated-row/"),
  swap_machine_row: guide(
    "Machine row", "Chest-supported row", "Middle back, lats and rear shoulders", "Reach", "Row",
    "Adjust the seat so the handles line up with your lower chest. Rest your chest on the pad and plant both feet.",
    "Pull the handles back toward your sides, then ease them forward until your elbows straighten.",
    "Keep contact with the pad. Lifting your chest off it makes the stack easier to move by swinging.", "https://www.strengthlog.com/seated-machine-row/"),
  curls: guide(
    "Curls", "Standing dumbbell version", "Biceps and upper forearms", "Lower", "Curl",
    "Stand with a dumbbell in each hand, palms forward. Keep your elbows close to your sides and wrists straight.",
    "Bend your elbows to bring the weights toward your shoulders. Lower smoothly until your arms are long again.",
    "Avoid turning the curl into a swing. Keep your hips still and slow down the lowering phase.", "https://www.strengthlog.com/dumbbell-curl/"),
  swap_cable_curl: guide(
    "Cable curl", "Low cable and short bar", "Biceps and upper forearms", "Extend", "Curl",
    "Face a low pulley. Hold the bar palms up and take a small step back so the cable stays taut.",
    "Curl toward your shoulders while keeping your upper arms near your ribs. Lower the bar under control.",
    "Keep the wrists in line with the forearms. Rolling them back shifts effort away from the elbows.", "https://www.strengthlog.com/cable-curl-with-bar/"),
  swap_hammer_curl: guide(
    "Hammer curl", "Two dumbbells", "Biceps, upper arms and forearms", "Lower", "Curl",
    "Hold a dumbbell by each thigh with your palms facing inward and thumbs pointing forward.",
    "Bend both elbows, keeping the thumbs uppermost as the weights travel toward your shoulders. Lower on the same path.",
    "Keep the handles parallel. Turning your palms up changes the grip halfway through the rep.", "https://www.strengthlog.com/hammer-curl/"),
  bench: guide(
    "Bench press", "Barbell and flat bench", "Chest, front shoulders and triceps", "Over chest", "Lower",
    "Use safety arms or a spotter. Plant both feet, settle your shoulder blades against the bench and hold the bar above your shoulders.",
    "Lower toward your mid-chest with wrists above elbows. Press back up to the starting position, keeping your hips on the bench.",
    "Avoid bouncing the bar. Slow it down near your chest and change direction smoothly.", "https://www.strengthlog.com/bench-press/"),
  swap_machine_press: guide(
    "Machine chest press", "Seated press machine", "Chest, front shoulders and triceps", "Set", "Press",
    "Choose a seat height that brings the grips to mid-chest. Sit against the backrest with both feet flat.",
    "Press the handles forward together. Let them return slowly to a comfortable chest stretch.",
    "If your shoulders roll toward the handles, shorten the reach and keep your upper back supported.", "https://www.strengthlog.com/machine-chest-press/"),
  swap_db_bench: guide(
    "Dumbbell bench", "Two dumbbells and flat bench", "Chest, front shoulders and triceps", "Set", "Press",
    "Settle on a flat bench with feet planted. Balance a dumbbell above each elbow, just outside your chest.",
    "Press both weights up over your shoulders. Bring them down evenly until your upper arms reach a comfortable depth.",
    "Avoid knocking the weights together. Finish with each wrist balanced over its shoulder.", "https://www.strengthlog.com/dumbbell-chest-press/"),
  incline_press: guide(
    "Incline press", "Barbell and incline bench", "Upper chest, front shoulders and triceps", "Over chest", "Lower",
    "Set a low incline and use a spotter or safety arms. Set your feet firmly and hold the bar above your shoulders.",
    "Lower the bar toward your upper chest. Keep wrists over elbows as you press back up, with your back supported.",
    "Keep the bar clear of your throat. Adjust the bench position if the bar path feels cramped.", "https://www.strengthlog.com/incline-bench-press/"),
  swap_incline_machine: guide(
    "Incline machine press", "Incline chest machine", "Upper chest, front shoulders and triceps", "Set", "Press",
    "Adjust the seat so the handles begin at upper-chest height. Rest your upper back on the pad and plant your feet.",
    "Press up and forward along the machine’s track. Guide the handles back together without letting the stack crash.",
    "If the press starts near your ears, raise the seat until the handles sit nearer your upper chest.", "https://gravitus.com/guides/exercises/incline-machine-chest-press/"),
  swap_incline_db: guide(
    "Incline dumbbell press", "Two dumbbells and incline bench", "Upper chest, front shoulders and triceps", "Set", "Press",
    "Set the backrest to a gentle incline, about 30 degrees. Hold the weights outside your upper chest with forearms upright.",
    "Press straight up until the weights balance over your shoulders. Lower both along the same path.",
    "Avoid drifting toward your knees. Keep each weight stacked over its elbow as you lower.", "https://www.strengthlog.com/dumbbell-incline-press/"),
  flies: guide(
    "Chest flies", "Dumbbells on a flat bench", "Chest and front shoulders", "Together", "Open",
    "Lie face up with both feet planted. Hold a dumbbell above each side of your chest, palms facing one another.",
    "Keep a small bend in your elbows. Open your arms in an arc to a comfortable stretch, then bring them back over your chest.",
    "Avoid letting your elbows sink far below your torso. Shorten the arc if your shoulders feel strained.", "https://www.strengthlog.com/dumbbell-chest-fly/"),
  swap_pec_deck: guide(
    "Pec deck", "Elbow-pad machine", "Chest and front shoulders", "Open", "Close",
    "Adjust the seat to rest your forearms on the pads at chest level. Keep your back supported and feet flat.",
    "Sweep the pads together in front of your chest. Let your arms open slowly while keeping contact with the pads.",
    "Avoid a forced stretch. Bring the start stops forward if the pads pull your elbows too far back.", "https://www.strengthlog.com/pec-deck/"),
  swap_cable_fly: guide(
    "Cable fly", "Two high pulleys", "Chest and front shoulders", "Open", "Sweep",
    "Take one handle from each side. Step forward into a staggered stance and lean forward slightly with your ribs steady.",
    "Sweep both arms forward and slightly down until your hands meet in front of your chest. Open slowly with soft elbows.",
    "Avoid turning this into a press. Keep roughly the same elbow bend throughout the arc.", "https://www.strengthlog.com/standing-cable-chest-fly/"),
  tricep_ext: guide(
    "Triceps extension", "Single dumbbell overhead", "Triceps on the back of the upper arm", "Extend", "Lower",
    "Stand tall with one dumbbell overhead. Point the elbow forward and keep your ribs over your hips.",
    "Bend at the elbow, lowering the weight behind your head. Straighten the elbow to lift it again. Repeat on the other side.",
    "If your back arches, use less weight and keep the upper arm steady. Stay within a comfortable shoulder range.", "https://www.strengthlog.com/dumbbell-standing-triceps-extension/"),
  swap_pushdown: guide(
    "Triceps pushdown", "High cable and rope", "Triceps", "Bend", "Press down",
    "Grip both ends of the rope and step back slightly. Keep your elbows by your ribs and wrists straight.",
    "Extend your elbows to bring the rope down beside your thighs. Guide the rope back up as your elbows bend.",
    "Avoid leaning your body onto the rope. Keep your shoulders still and let your forearms do the moving.", "https://www.strengthlog.com/tricep-pushdown-with-rope/"),
  swap_tricep_machine: guide(
    "Triceps machine", "Seated overhead version", "Triceps", "Bend", "Extend",
    "Set the seat so that the grips start just above your shoulders. Support your back and point your elbows up.",
    "Straighten your elbows to move the handles overhead. Ease them down, keeping the upper arms steady.",
    "Machines vary. Check the station diagram first. If the handles follow a different path, follow that model’s setup.", "https://www.strengthlog.com/machine-overhead-triceps-extension/"),
  squat: guide(
    "Back squat", "Barbell and rack", "Thighs, glutes and trunk", "Stand", "Squat",
    "Set the safety rails. Rest the bar across your upper back, clear of your neck. Step back with both feet firmly planted.",
    "Brace, then bend your hips and knees together. Let your knees follow your toes. Stand by pushing through your whole foot.",
    "If your heels lift or your back rounds, reduce the depth to a range you can control.", "https://www.strengthlog.com/squat/"),
  swap_leg_press: guide(
    "Leg press", "Angled sled", "Thighs and glutes", "Press", "Lower",
    "Set the seat and safety stops. Keep your pelvis against the pad and place both feet around shoulder width on the platform.",
    "Lower the sled smoothly, knees following the toes. Press through both feet and finish with control before your knees lock.",
    "Stop the descent before your hips roll away from the pad. Keep both heels in contact with the platform.", "https://www.strengthlog.com/leg-press/"),
  swap_goblet: guide(
    "Goblet squat", "One dumbbell", "Thighs, glutes and trunk", "Stand", "Squat",
    "Cup one end of a dumbbell with both hands at your chest. Stand with feet comfortably apart and toes angled slightly out.",
    "Keep the weight close and sit down between your feet. Allow the knees to follow your toes, then push through the floor to stand.",
    "If the weight drifts forward, draw your elbows in and hold the dumbbell nearer your chest.", "https://www.strengthlog.com/goblet-squat/"),
  ohp: guide(
    "Overhead press", "Standing barbell press", "Shoulders, triceps and trunk", "Rack", "Press",
    "Rest the bar at the front of your shoulders. Grip just outside shoulder width, elbows slightly forward. Stand with your ribs over your hips.",
    "Move your head just enough to clear the bar. Press up and bring your head under it. Reverse the path to your shoulders.",
    "Avoid leaning far back to clear your face. Keep your legs steady and the bar close.", "https://www.strengthlog.com/overhead-press/"),
  swap_machine_ohp: guide(
    "Machine shoulder press", "Seated press machine", "Front and side shoulders, triceps", "Set", "Press",
    "Set the seat so the grips sit near shoulder height. Support your back, plant both feet and line your wrists up with your elbows.",
    "Press both handles overhead along the machine’s path. Guide them back to a comfortable starting height.",
    "Keep your back against the pad. If you slide forward to start the press, check the seat and load.", "https://www.strengthlog.com/machine-shoulder-press/"),
  swap_db_ohp: guide(
    "Dumbbell shoulder press", "Two dumbbells, standing", "Front and side shoulders, triceps", "Set", "Press",
    "With feet planted, balance a dumbbell over each elbow at shoulder height. Bring your elbows slightly in front of your body.",
    "Press both weights up until they balance over your shoulders. Lower evenly, keeping your ribs over your hips.",
    "Avoid chasing the weights inward at the top. Keep the two wrists level and leave space between the dumbbells.", "https://www.strengthlog.com/dumbbell-shoulder-press/"),
  calf_raise: guide(
    "Calf raise", "Standing calf machine", "Calves, especially the upper calf", "Lower", "Rise",
    "Fit the shoulder pads and hold the supports. Plant the balls of both feet securely on the step, heels free and knees soft.",
    "Lift your heels, pause at the top and let them descend slowly to a comfortable stretch. Keep your knees at the same angle.",
    "Avoid bouncing out of the bottom. Pause long enough to feel the weight settle.", "https://www.strengthlog.com/standing-calf-raise/"),
  swap_seated_calf: guide(
    "Seated calf raise", "Seated calf machine", "Calves, especially the deeper calf muscle", "Lower", "Rise",
    "Set the thigh pad just above your knees. Place the balls of both feet on the edge of the support with your heels free.",
    "Raise your heels to lift the pad, then lower them slowly through a comfortable range. Keep your feet facing forward.",
    "Avoid pulling up on the handles. Keep your thighs under the pad and let your ankles move the load.", "https://www.strengthlog.com/seated-calf-raise/"),
  swap_db_calf: guide(
    "Dumbbell calf raise", "Two dumbbells, level floor", "Calves and ankle stabilizers", "Stand", "Rise",
    "Stand on a flat, stable floor. Hold one dumbbell by each side with your weight spread evenly across both feet.",
    "Lift both heels, keeping pressure across the balls of your feet. Pause briefly, then let your heels touch down quietly.",
    "Avoid rolling onto the outer edges of your feet. If balance is difficult, practice without weights first.", "https://www.verywellfit.com/how-to-do-calf-raises-4801090"),
  rear_delt_fly: guide(
    "Rear delt fly", "Bent-over dumbbell version", "Back of the shoulders and upper back", "Hang", "Open",
    "Hold two light dumbbells. Soften your knees and tip forward from your hips with a steady back. Let your hands hang under your chest.",
    "Sweep both arms out to the sides, keeping a gentle bend in the elbows. Lower the weights slowly under your chest.",
    "If your torso rises to swing the weights, lighten the load and keep your hip angle steady.", "https://www.strengthlog.com/reverse-dumbbell-flyes/"),
  swap_reverse_deck: guide(
    "Reverse pec deck", "Chest-supported machine", "Back of the shoulders and middle back", "Reach", "Open",
    "Face the machine. Set the seat so your chest rests on the pad and the handles are around shoulder height.",
    "Guide the handles apart until your arms are roughly in line with your torso. Return them forward under control.",
    "Keep a small, steady bend at the elbows. Pulling your hands toward your ribs turns this into a row.", "https://www.strengthlog.com/reverse-machine-fly/"),
  swap_rear_cable: guide(
    "Rear delt cable fly", "Two high pulleys", "Back of the shoulders and upper back", "Cross", "Open",
    "Face the pulleys. Take the right handle with your left hand and the left handle with your right. Step back to tension the cables.",
    "Move your arms apart in a wide arc at about shoulder height. Slowly return your hands toward the middle.",
    "Avoid shrugging as the cables tighten. Keep your neck long and elbows slightly bent.", "https://www.strengthlog.com/reverse-cable-fly/"),
  lat_raise: guide(
    "Lateral raise", "Standing dumbbell version", "Side shoulders", "Lower", "Raise",
    "Hold a dumbbell beside each thigh, standing tall with elbows relaxed. Leave a small space between the weights and your legs.",
    "Lift your arms out to the sides to around shoulder height, or lower if more comfortable. Ease them back down.",
    "Avoid rocking at the hips for a head start. Use a lighter pair if you need momentum.", "https://www.strengthlog.com/dumbbell-lateral-raise/"),
  swap_machine_lateral: guide(
    "Machine lateral raise", "Seated lateral raise machine", "Side shoulders", "Set", "Raise",
    "Adjust the seat until the pads meet the outside of your upper arms near the elbows. Sit tall with your feet flat.",
    "Press evenly into both pads to raise your elbows toward shoulder height. Lower the pads together under control.",
    "Keep the pressure on your upper arms. Avoid squeezing and pulling on the handles to move the pads.", "https://www.strengthlog.com/machine-lateral-raise/"),
  swap_cable_lateral: guide(
    "Cable lateral raise", "Single low pulley", "Side shoulder", "Set", "Raise",
    "Stand sideways to a low pulley. Take the handle in the hand farther from the machine, cable passing in front of your thighs.",
    "With a soft elbow, lift the handle out to your side to a comfortable height. Lower it smoothly and repeat on the other side.",
    "Avoid tipping your torso away from the stack as you lift. Keep your shoulders level.", "https://www.strengthlog.com/cable-lateral-raise/"),
};

export type GuideKey = keyof typeof guides;
export const guideKeys = Object.keys(guides) as GuideKey[];

export function guideKey(lift: string): GuideKey | undefined {
  const key = movementKey(lift);
  return Object.prototype.hasOwnProperty.call(guides, key) ? key as GuideKey : undefined;
}
