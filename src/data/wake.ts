import type { GameDataInput } from './schema';

/* Getting up off the beach (Brandon, Dec 20): after the waking tap you don't spring up. The head turns
   slowly toward the camera (the birds startle and fly off part way through), the arms come down and push
   you up onto hands and knees, you cough out sand twice, then stand and shake it off. Then the guide flies in.

   `keys` are poses on a timeline (seconds after the waking tap). Between two keys the pose eases in and out
   (smoothstep), so it never jumps. Each pose, in radians and world units:
     lean   the whole body tips forward about the feet (0 standing, about 1.4 lying facedown)
     y      how far the body is lifted off the sand (hands and knees need the hips up)
     arms   both arms swing forward (minus) or back from hanging at your sides
     legs   both legs swing from the hip (minus is back: kneeling with the thighs straight down)
     turn   the head turns toward the camera (minus) while you lie there */
export const wake: GameDataInput['wake'] = {
  keys: [
    { t: 0, lean: 1.38, y: 0, arms: -2.9, legs: 0, turn: 0 }, // lying facedown, arms out in front
    { t: 1.0, lean: 1.38, y: 0, arms: -2.9, legs: 0, turn: -1.1 }, // the head turns slowly to the camera
    { t: 1.45, lean: 1.36, y: 0.04, arms: -2.55, legs: 0, turn: -0.7 }, // hands come in, planted by the head
    { t: 2.1, lean: 1.32, y: 0.28, arms: -1.32, legs: -1.32, turn: 0 }, // pushed up onto hands and knees
    { t: 2.95, lean: 1.32, y: 0.28, arms: -1.32, legs: -1.32, turn: 0 }, // (the coughs happen here)
    { t: 3.45, lean: 0.55, y: 0.1, arms: -0.4, legs: -0.4, turn: 0 }, // rocking back up
    { t: 3.85, lean: 0, y: 0, arms: 0, legs: 0, turn: 0 }, // standing
  ],
  birdsAt: 0.55, // the birds startle and fly off this far into the head turn
  camOutAt: 2.3, // the close-up camera starts easing back once you're on hands and knees
  coughs: [2.2, 2.6], // two coughs while on hands and knees
  cough: { secs: 0.28, lean: 0.12, head: 0.35, sand: 6 }, // each cough: a jerk forward and a little puff of sand
  shake: { at: 3.85, secs: 0.55, tilt: 0.16, times: 3 }, // shaking the sand off once you're up
  edit: { at: 2.1, lift: 0.85, secs: 0.55 }, // a brand new island: lift your face and pick your look
  sayAt: 4.0, // "Huh? Where am I...?"
  doneAt: 4.45, // control comes back and the guide flies in
};
