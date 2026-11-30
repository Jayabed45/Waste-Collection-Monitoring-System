import { Platform } from 'react-native';
import { Easing, FadeIn, Keyframe, ReduceMotion } from 'react-native-reanimated';

const easeOut = Easing.out(Easing.cubic);

function settle(distance: number, duration: number, delay = 0) {
  if (Platform.OS === 'web') return fade(duration, delay);
  return new Keyframe({
    0: { opacity: 0, transform: [{ translateY: distance }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: easeOut },
  }).duration(duration).delay(delay).reduceMotion(ReduceMotion.System);
}

function fade(duration: number, delay = 0) {
  return FadeIn.duration(duration).delay(delay).reduceMotion(ReduceMotion.System);
}

const driveIn = new Keyframe({
  0: { opacity: 0, transform: [{ translateX: -64 }, { translateY: 0 }, { rotate: '0deg' }] },
  68: { opacity: 1, transform: [{ translateX: 3 }, { translateY: 0 }, { rotate: '0deg' }], easing: easeOut },
  80: { transform: [{ translateX: 4 }, { translateY: 1 }, { rotate: '2deg' }] },
  100: { transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '0deg' }], easing: easeOut },
}).duration(560).reduceMotion(ReduceMotion.System);

export const entrance = {
  corner: settle(-10, 450),
  waves: settle(18, 600),
  logo: Platform.OS === 'web' ? fade(560) : driveIn,
  name: settle(6, 300, 170),
  subtitle: fade(260, 235),
  heading: settle(8, 300, 285),
  intro: fade(280, 315),
  email: settle(10, 320, 350),
  password: settle(10, 320, 395),
  options: fade(250, 425),
  submit: settle(7, 300, 460),
  footer: fade(240, 505),
  feedback: fade(150),
};
