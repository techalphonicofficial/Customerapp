/**
 * The page of a journey card (see /docs/customer, section 9b): the big
 * picture with the headline, the intro, the features and one button.
 * What the button does is decided by `action` only, never by the title.
 */
import React, { ReactNode, useEffect, useState } from 'react';
import {
  Image,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { JourneyType } from '../store';
import {
  Button,
  CenteredColumn,
  COLORS,
  EnterView,
  MAX_CONTENT_WIDTH,
} from './ui';

const BUILT_IN_PHOTO = require('../assest/images/homecar.jpg');

export const SERIF = Platform.select({ ios: 'Georgia', default: 'serif' });

const INK = COLORS.brandDark;

/* ------------------------------------------------------------------------ */
/* Feature icons: drawn with plain Views (the app has no icon package).     */
/* ------------------------------------------------------------------------ */

const Check = () => <View style={icon.check} />;

const Clock = () => (
  <View style={icon.ring}>
    <View style={icon.clockHour} />
    <View style={icon.clockMinute} />
  </View>
);

const Wallet = () => (
  <View style={icon.wallet}>
    <View style={icon.walletTab} />
  </View>
);

const Shield = () => (
  <View style={icon.shield}>
    <View style={icon.shieldInner} />
  </View>
);

const Route = () => (
  <View style={icon.route}>
    <View style={icon.routeDot} />
    <View style={icon.routeLine} />
    <View style={[icon.routeDot, icon.routeDotFilled]} />
  </View>
);

const Car = () => (
  <View style={icon.center}>
    <View style={icon.carCabin} />
    <View style={icon.carBody} />
    <View style={icon.carWheels}>
      <View style={icon.carWheel} />
      <View style={icon.carWheel} />
    </View>
  </View>
);

const Luggage = () => (
  <View style={icon.center}>
    <View style={icon.luggageHandle} />
    <View style={icon.luggageBody}>
      <View style={icon.luggageStripe} />
    </View>
  </View>
);

const Building = () => (
  <View style={icon.building}>
    {[0, 1, 2].map(row => (
      <View key={row} style={icon.windowRow}>
        <View style={icon.window} />
        <View style={icon.window} />
      </View>
    ))}
  </View>
);

const Briefcase = () => (
  <View style={icon.center}>
    <View style={icon.briefHandle} />
    <View style={icon.briefBody}>
      <View style={icon.briefBelt} />
    </View>
  </View>
);

const Person = ({ small = false }: { small?: boolean }) => (
  <View style={icon.center}>
    <View style={[icon.head, small && icon.headSmall]} />
    <View style={[icon.body, small && icon.bodySmall]} />
  </View>
);

const Users = () => (
  <View style={icon.users}>
    <Person small />
    <Person />
  </View>
);

const Gift = () => (
  <View style={icon.gift}>
    <View style={icon.giftVertical} />
    <View style={icon.giftHorizontal} />
  </View>
);

const MapPin = () => (
  <View style={icon.pin}>
    <View style={icon.pinDot} />
  </View>
);

const Calendar = () => (
  <View style={icon.calendar}>
    <View style={icon.calendarTop} />
    <View style={icon.calendarRings}>
      <View style={icon.calendarRing} />
      <View style={icon.calendarRing} />
    </View>
  </View>
);

const Globe = () => (
  <View style={icon.ring}>
    <View style={icon.globeMeridian} />
    <View style={icon.globeEquator} />
  </View>
);

const Wifi = () => (
  <View style={icon.wifi}>
    <View style={[icon.arc, icon.arcBig]} />
    <View style={[icon.arc, icon.arcMid]} />
    <View style={icon.wifiDot} />
  </View>
);

/** Shapes that are plain text glyphs (text style, never the emoji). */
const Glyph = ({ char, size = 18 }: { char: string; size?: number }) => (
  <Text style={[icon.glyph, { fontSize: size }]}>{`${char}︎`}</Text>
);

const ICONS: Record<string, () => ReactNode> = {
  plane: () => <Glyph char={'✈'} size={19} />,
  clock: () => <Clock />,
  wallet: () => <Wallet />,
  shield: () => <Shield />,
  route: () => <Route />,
  car: () => <Car />,
  luggage: () => <Luggage />,
  building: () => <Building />,
  briefcase: () => <Briefcase />,
  users: () => <Users />,
  gift: () => <Gift />,
  star: () => <Glyph char={'★'} />,
  map: () => <MapPin />,
  calendar: () => <Calendar />,
  phone: () => <Glyph char={'☎'} />,
  sparkles: () => <Glyph char={'✦'} />,
  check: () => <Check />,
  heart: () => <Glyph char={'♥'} />,
  globe: () => <Globe />,
  wifi: () => <Wifi />,
};

/** The icon for a feature name; an unknown name → a check mark. */
export const FeatureIcon = ({ name }: { name: string }) => (
  <View style={styles.iconCircle}>{(ICONS[name] ?? ICONS.check)()}</View>
);

/* ------------------------------------------------------------------------ */

type JourneyPageProps = {
  journey: JourneyType;
  onClose: () => void;
  /** The button: the parent decides by `journey.action`. */
  onAction: (journey: JourneyType) => void;
};

const JourneyPage = ({ journey, onClose, onAction }: JourneyPageProps) => {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // heroImageUrl null → the card picture → the picture built into the app.
  const remote = journey.heroImageUrl ?? journey.cardImageUrl;
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [remote]);
  const heroHeight = Math.round(height * 0.45);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={[styles.hero, { height: heroHeight }]}>
          <Image
            source={remote && !failed ? { uri: remote } : BUILT_IN_PHOTO}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            onError={() => setFailed(true)}
          />
          <View style={styles.heroShade} />
          <View
            style={[styles.heroTop, { paddingTop: Math.max(insets.top, 16) }]}
          >
            <Text style={styles.cardTitle} numberOfLines={1}>
              {journey.title.toUpperCase()}
            </Text>
            <TouchableOpacity
              style={styles.close}
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <View style={[styles.closeBar, styles.closeBarA]} />
              <View style={[styles.closeBar, styles.closeBarB]} />
            </TouchableOpacity>
          </View>
          <EnterView fromY={24} delay={120} style={styles.heroBottom}>
            <Text style={styles.headline}>
              {journey.headline || journey.title}
            </Text>
          </EnterView>
        </View>

        <View style={styles.body}>
          {journey.intro ? (
            <EnterView fromY={16} delay={200}>
              <Text style={styles.intro}>{journey.intro}</Text>
            </EnterView>
          ) : null}

          {journey.features.map((feature, index) => (
            <EnterView
              key={`${feature.icon}-${index}`}
              fromY={16}
              delay={260 + Math.min(index, 5) * 60}
            >
              {index > 0 ? <View style={styles.line} /> : null}
              <View style={styles.feature}>
                <FeatureIcon name={feature.icon} />
                <View style={styles.featureText}>
                  <Text style={styles.featureTitle}>{feature.title}</Text>
                  {feature.text ? (
                    <Text style={styles.featureBody}>{feature.text}</Text>
                  ) : null}
                </View>
              </View>
            </EnterView>
          ))}
        </View>
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}
      >
        <CenteredColumn>
          <Button
            fullWidth
            label={journey.buttonLabel}
            onPress={() => onAction(journey)}
          />
        </CenteredColumn>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.page },
  hero: { width: '100%', backgroundColor: COLORS.brand, overflow: 'hidden' },
  heroShade: {
    ...StyleSheet.absoluteFill,
    backgroundImage:
      'linear-gradient(180deg, rgba(10, 10, 11, 0.55) 0%, rgba(10, 10, 11, 0.05) 35%, rgba(10, 10, 11, 0.8) 100%)',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  cardTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: 'rgba(255, 255, 255, 0.92)',
    marginRight: 12,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBar: {
    position: 'absolute',
    width: 16,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },
  closeBarA: { transform: [{ rotate: '45deg' }] },
  closeBarB: { transform: [{ rotate: '-45deg' }] },
  heroBottom: {
    position: 'absolute',
    left: 22,
    right: 22,
    bottom: 22,
  },
  headline: {
    fontFamily: SERIF,
    fontSize: 32,
    lineHeight: 38,
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  // Wide screens: a centred 480 column (+ the side padding).
  body: {
    paddingHorizontal: 22,
    paddingTop: 22,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 44,
    alignSelf: 'center',
  },
  intro: {
    fontSize: 15.5,
    lineHeight: 23,
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 18,
  },
  line: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.line },
  feature: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 16,
  },
  featureText: { flex: 1 },
  featureTitle: { fontSize: 15.5, fontWeight: '700', color: COLORS.ink },
  featureBody: {
    fontSize: 13.5,
    lineHeight: 19,
    color: COLORS.muted,
    marginTop: 3,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: COLORS.page,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.line,
  },
});

const icon = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  glyph: { color: INK, fontWeight: '700', textAlign: 'center' },
  check: {
    width: 8,
    height: 14,
    borderRightWidth: 2.2,
    borderBottomWidth: 2.2,
    borderColor: INK,
    transform: [{ rotate: '45deg' }],
    marginTop: -3,
  },
  ring: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: INK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockHour: {
    position: 'absolute',
    top: 3.5,
    width: 2,
    height: 6,
    borderRadius: 1,
    backgroundColor: INK,
  },
  clockMinute: {
    position: 'absolute',
    top: 7.5,
    left: 8,
    width: 5,
    height: 2,
    borderRadius: 1,
    backgroundColor: INK,
  },
  wallet: {
    width: 20,
    height: 15,
    borderRadius: 3,
    borderWidth: 2,
    borderColor: INK,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  walletTab: {
    width: 7,
    height: 6,
    marginRight: -2,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
    borderWidth: 2,
    borderColor: INK,
  },
  shield: {
    width: 16,
    height: 19,
    borderWidth: 2,
    borderColor: INK,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    borderBottomLeftRadius: 9,
    borderBottomRightRadius: 9,
    alignItems: 'center',
    paddingTop: 3,
  },
  shieldInner: { width: 2, height: 8, borderRadius: 1, backgroundColor: INK },
  route: { alignItems: 'center' },
  routeDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 2,
    borderColor: INK,
  },
  routeDotFilled: { backgroundColor: INK },
  routeLine: {
    width: 0,
    height: 7,
    borderLeftWidth: 2,
    borderColor: INK,
    borderStyle: 'dashed',
  },
  carCabin: {
    width: 13,
    height: 6,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: INK,
  },
  carBody: { width: 21, height: 7, borderRadius: 3, backgroundColor: INK },
  carWheels: {
    width: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  carWheel: {
    width: 4,
    height: 3,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: INK,
  },
  luggageHandle: {
    width: 7,
    height: 4,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    borderColor: INK,
  },
  luggageBody: {
    width: 13,
    height: 15,
    borderRadius: 3,
    borderWidth: 2,
    borderColor: INK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  luggageStripe: { width: 2, height: 7, borderRadius: 1, backgroundColor: INK },
  building: {
    width: 15,
    height: 20,
    borderWidth: 2,
    borderColor: INK,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    justifyContent: 'space-evenly',
  },
  windowRow: { flexDirection: 'row', justifyContent: 'space-evenly' },
  window: { width: 3, height: 3, backgroundColor: INK },
  briefHandle: {
    width: 8,
    height: 4,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    borderColor: INK,
  },
  briefBody: {
    width: 21,
    height: 14,
    borderRadius: 3,
    borderWidth: 2,
    borderColor: INK,
    justifyContent: 'center',
  },
  briefBelt: { height: 2, backgroundColor: INK },
  head: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: INK,
    marginBottom: 1,
  },
  headSmall: { width: 6, height: 6, borderRadius: 3, borderWidth: 1.6 },
  body: {
    width: 14,
    height: 7,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: INK,
  },
  bodySmall: {
    width: 10,
    height: 5,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderWidth: 1.6,
    borderBottomWidth: 0,
  },
  users: { flexDirection: 'row', alignItems: 'flex-end', gap: 1 },
  gift: {
    width: 18,
    height: 16,
    borderRadius: 2,
    borderWidth: 2,
    borderColor: INK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftVertical: {
    position: 'absolute',
    width: 2,
    height: '100%',
    backgroundColor: INK,
  },
  giftHorizontal: {
    position: 'absolute',
    top: 3,
    width: '100%',
    height: 2,
    backgroundColor: INK,
  },
  pin: {
    width: 15,
    height: 15,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    borderBottomLeftRadius: 0,
    borderWidth: 2,
    borderColor: INK,
    transform: [{ rotate: '-45deg' }],
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -3,
  },
  pinDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: INK },
  calendar: {
    width: 19,
    height: 18,
    borderRadius: 3,
    borderWidth: 2,
    borderColor: INK,
    overflow: 'visible',
  },
  calendarTop: { height: 4, backgroundColor: INK },
  calendarRings: {
    position: 'absolute',
    top: -5,
    left: 2,
    right: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  calendarRing: { width: 2, height: 5, borderRadius: 1, backgroundColor: INK },
  globeMeridian: {
    position: 'absolute',
    width: 8,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.6,
    borderColor: INK,
  },
  globeEquator: {
    position: 'absolute',
    width: 16,
    height: 1.6,
    backgroundColor: INK,
  },
  wifi: {
    width: 22,
    height: 18,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  arc: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: INK,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    transform: [{ rotate: '-45deg' }],
  },
  arcBig: { width: 22, height: 22, borderRadius: 11, top: 2 },
  arcMid: { width: 13, height: 13, borderRadius: 6.5, top: 7 },
  wifiDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: INK },
});

export default JourneyPage;
