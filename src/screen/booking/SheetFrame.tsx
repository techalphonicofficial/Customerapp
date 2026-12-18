/**
 * The inside of a picker bottom sheet: title, the picker, Cancel + Done.
 * Its height comes from the content; when the screen is short (landscape,
 * large text) the picker scrolls and the buttons stay in view. A swipe down
 * on the title closes it, like tapping outside or the Android back button.
 */
import React, { ReactNode, useMemo } from 'react';
import {
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ButtonRow, CenteredColumn, COLORS } from '../ui';

/** Handle, title, buttons and the sheet's own padding, roughly. */
const CHROME_HEIGHT = 200;

const SheetFrame = ({
  title,
  subtitle,
  message,
  children,
  doneDisabled,
  onDone,
  onCancel,
}: {
  title: string;
  subtitle?: string;
  /** In red under the title (e.g. pickup_in_past from the API). */
  message?: string;
  children: ReactNode;
  doneDisabled: boolean;
  onDone: () => void;
  onCancel: () => void;
}) => {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_, g) => {
          if (g.dy > 50 || g.vy > 0.6) {
            onCancel();
          }
        },
      }),
    [onCancel],
  );

  return (
    <CenteredColumn>
      <View {...swipe.panHandlers} style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        {message ? (
          <Text style={styles.message} accessibilityLiveRegion="polite">
            {message}
          </Text>
        ) : null}
      </View>
      <ScrollView
        style={{
          maxHeight: Math.max(
            140,
            height - insets.top - insets.bottom - CHROME_HEIGHT,
          ),
        }}
        bounces={false}
        showsVerticalScrollIndicator
        nestedScrollEnabled
      >
        {children}
      </ScrollView>
      <ButtonRow style={styles.buttons}>
        <Button label="Cancel" variant="text" onPress={onCancel} fullWidth />
        <Button
          label="Done"
          onPress={onDone}
          disabled={doneDisabled}
          fullWidth
        />
      </ButtonRow>
    </CenteredColumn>
  );
};

const styles = StyleSheet.create({
  header: { paddingBottom: 8, backgroundColor: COLORS.card },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.ink },
  subtitle: { fontSize: 13.5, color: COLORS.muted, marginTop: 2 },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.error,
    marginTop: 8,
  },
  buttons: { marginTop: 16 },
});

export default SheetFrame;
