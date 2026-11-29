/**
 * Minimal Reanimated mock for Jest. The official `react-native-reanimated/mock` (4.7) initialises
 * the native worklets runtime and crashes under jest-expo, so the APIs the app uses are stubbed
 * here. Extend this file when a component starts using another Reanimated API.
 */
import { Image, ScrollView, Text, View } from 'react-native';

type Chainable = {
  duration: (ms: number) => Chainable;
  delay: (ms: number) => Chainable;
  reduceMotion: (mode: string) => Chainable;
};
const chainable = (): Chainable => {
  const self: Chainable = { duration: () => self, delay: () => self, reduceMotion: () => self };
  return self;
};

const Animated = { View, Text, Image, ScrollView, createAnimatedComponent: <T>(c: T) => c };

export default Animated;
export const { View: AnimatedView } = Animated;
export const createAnimatedComponent = Animated.createAnimatedComponent;
export const mocked = {
  FadeIn: chainable(),
  FadeOut: chainable(),
  FadeInDown: chainable(),
  FadeOutDown: chainable(),
  ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
  useSharedValue: <T>(initial: T) => {
    const shared = {
      value: initial,
      get: () => shared.value,
      set: (next: T) => {
        shared.value = next;
      },
    };
    return shared;
  },
  useAnimatedStyle: (factory: () => object) => factory(),
  withTiming: <T>(value: T) => value,
  withSpring: <T>(value: T) => value,
  withRepeat: <T>(value: T) => value,
  // Used by Gesture Handler's GestureDetector when Reanimated is present.
  useEvent: () => () => {},
  useHandler: () => ({ context: {}, doDependenciesDiffer: false }),
  runOnJS:
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A) =>
      fn(...args),
  Easing: { out: (f: unknown) => f, ease: () => 0, linear: () => 0 },
};
export const {
  FadeIn,
  FadeOut,
  FadeInDown,
  FadeOutDown,
  ReduceMotion,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withRepeat,
  useEvent,
  useHandler,
  runOnJS,
  Easing,
} = mocked;
