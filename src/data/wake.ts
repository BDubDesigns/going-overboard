import type { GameDataInput } from './schema';

/* Getting up off the beach (Brandon, Dec 20): after the waking tap you don't spring up. The head turns
   slowly toward the camera and shakes side to side in the sand (that's what scares the birds off). On a
   brand new island the camera then closes in on your face, still lying there, and you pick your look
   (Dec 21). Then the arms push you up onto hands and knees, you cough out sand twice, stand and shake it off.
   Then the guide flies in.

   `keys` are poses on a timeline (seconds after the waking tap). Between two keys the pose eases in and out
   (smoothstep), so it never jumps. Each pose, in radians and world units:
     lean   the whole body tips forward about the feet (0 standing, about 1.4 lying facedown)
     y      how far the body is lifted off the sand (hands and knees need the hips up)
     arms   both arms swing forward (minus) or back from hanging at your sides
     legs   both legs swing from the hip (minus is back: kneeling with the thighs straight down)
     knees  the shins fold back at the knee (kneeling: shins flat on the sand)
     spread the arms swing out sideways (lying there, so your hand isn't in front of your face)
     turn   the head turns toward the camera (minus) while you lie there */
export const wake: GameDataInput['wake'] = {
  keys: [
    { t: 0, lean: 1.38, y: 0, arms: -2.9, legs: 0, knees: 0, spread: 0, turn: 0 }, // lying facedown, arms out in front
    { t: 1.0, lean: 1.38, y: 0, arms: -2.9, legs: 0, knees: 0, spread: 0.85, turn: -1.1 }, // the head turns slowly to the camera
    { t: 1.75, lean: 1.38, y: 0, arms: -2.9, legs: 0, knees: 0, spread: 0.85, turn: -1.1 }, // (shakes the sand off: headShake)
    { t: 2.2, lean: 1.36, y: 0.04, arms: -2.55, legs: 0, knees: 0.3, spread: 0, turn: -0.7 }, // hands come in, planted by the head
    { t: 2.85, lean: 1.1, y: 0.04, arms: -0.94, legs: -1.1, knees: 1.55, spread: 0, turn: 0 }, // pushed up onto hands and knees
    { t: 3.7, lean: 1.1, y: 0.04, arms: -0.94, legs: -1.1, knees: 1.55, spread: 0, turn: 0 }, // (the coughs happen here)
    { t: 4.2, lean: 0.55, y: 0.06, arms: -0.4, legs: -0.5, knees: 0.6, spread: 0, turn: 0 }, // rocking back up
    { t: 4.6, lean: 0, y: 0, arms: 0, legs: 0, knees: 0, spread: 0, turn: 0 }, // standing
  ],
  // still lying there, cheek on the sand: a shake of the head, side to side, which scares the birds off
  headShake: { at: 1.0, secs: 0.7, amp: 0.32, times: 2 },
  birdsAt: 1.1, // the birds startle and fly off as your head starts to shake
  camOutAt: 3.05, // the close-up camera starts easing back once you're on hands and knees
  coughs: [2.95, 3.35], // two coughs while on hands and knees
  cough: { secs: 0.28, lean: 0.12, head: 0.35, sand: 6 }, // each cough: a jerk forward and a little puff of sand
  shake: { at: 4.6, secs: 0.55, tilt: 0.16, times: 3 }, // shaking the sand off once you're up
  edit: { at: 1.75, lift: 0, secs: 0.55 }, // a brand new island: still lying there, you pick your look
  sayAt: 4.75, // "Huh? Where am I...?"
  doneAt: 5.2, // control comes back and the guide flies in
};
