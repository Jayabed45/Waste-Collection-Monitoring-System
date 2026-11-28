import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { styles as s } from '../styles/portal.styles';

export function PageHeading({
  title,
  description,
  backHref,
  backLabel = 'Back',
}: {
  title: string;
  description: string;
  backHref?: Href;
  backLabel?: string;
}) {
  function handleBack() {
    if (router.canGoBack()) {
      router.back();
    } else if (backHref) {
      router.replace(backHref);
    }
  }

  return (
    <View style={{ gap: 4 }}>
      {backHref && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          hitSlop={8}
          onPress={handleBack}
          style={({ pressed }) => [
            {
              alignSelf: 'flex-start',
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 20,
              backgroundColor: '#edf8ee',
              borderWidth: 1,
              borderColor: '#d7ebd9',
              marginBottom: 2,
            },
            pressed && s.buttonPressed,
          ]}
        >
          <Text style={s.link}>‹ {backLabel}</Text>
        </Pressable>
      )}
      <Text accessibilityRole="header" style={s.title}>{title}</Text>
      <Text style={s.muted}>{description}</Text>
    </View>
  );
}
