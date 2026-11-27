import LottieView from 'lottie-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';

import animation from '@/assets/lottie/Recycle.json';
import { animationSize, styles } from './startup.styles';

const durationMs = ((animation.op - animation.ip) / animation.fr) * 1000;

export function StartupScreen({ onFinish }: { onFinish: () => void }) {
  useEffect(() => {
    // Continue if the platform player never reports completion.
    const timeout = setTimeout(onFinish, durationMs + 1500);
    return () => clearTimeout(timeout);
  }, [onFinish]);

  return (
    <View accessible accessibilityLabel="Loading Waste Collection" style={styles.screen}>
      <LottieView
        source={animation}
        autoPlay
        loop={false}
        style={animationSize}
        webStyle={animationSize}
        onAnimationFinish={onFinish}
        onAnimationFailure={onFinish}
      />
    </View>
  );
}
