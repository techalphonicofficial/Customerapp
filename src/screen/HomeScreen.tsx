import React, {
  ComponentRef,
  memo,
  RefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Image,
  Keyboard,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  JourneyType,
  TripType,
  useAppConfigStore,
  useAuthStore,
  useJourneyTypesStore,
  useNotificationsStore,
  useVehiclesStore,
  Vehicle,
} from '../store';
import type { TripBooking } from '../store/useTripsStore';
import { Float, KenBurns, Reveal } from './motion';
import {
  Button,
  COLORS,
  EnterView,
  ErrorCard,
  MAX_CONTENT_WIDTH,
  PressScale,
  Skeleton,
  StatusBarCover,
} from './ui';
import BookAgainCard from './BookAgainCard';
import LiveTripCard from './LiveTripCard';
import UnpaidTripCard from './UnpaidTripCard';
import VehicleCard, { VehicleCardSkeleton } from './VehicleCard';

const SCROLL_THRESHOLD = 50;

export type BookingLaunchParams = {
  destination?: string;
  journeyType?: string;
  /** From a journey card (bookingTypes): only these tabs, the first chosen. */
  tripTypes?: TripType[];
  /** From a journey card: step 1 starts with "Which airport?". */
  startAtAirport?: boolean;
  vehicleId?: string;
  /** From "Use" on a promotion in the Profile. */
  promoCode?: string;
  /** "Change trip" on the trip screen (guide 11e). */
  changeOf?: TripBooking;
  /** Called with the booking after the change. */
  onChanged?: (booking: TripBooking) => void;
  /** "Book again" on a finished trip (guide 11f). */
  bookAgainOf?: TripBooking;
};

type HomeScreenProps = {
  onScrollChange?: (isScrolled: boolean) => void;
  onOpenMenu?: () => void;
  /** The bell: notifications of a signed-in customer. */
  onOpenNotifications?: () => void;
  onStartBooking?: (params?: BookingLaunchParams) => void;
  /** The ride that is on now: its live map. */
  onOpenTrip: (bookingId: string) => void;
  onOpenFleet: () => void;
  onOpenVehicle: (vehicle: Vehicle) => void;
  /** A journey card: its page (picture, features, button). */
  onOpenJourney: (journey: JourneyType) => void;
  scrollViewRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
};

/** app-config branding.app_home_image is null or does not load. */
const BUILT_IN_HOME_PHOTO = require('../assest/images/homecar.jpg');

/**
 * A journey card (see /docs/customer, section 9b): the small copy shows
 * first, the big picture fades over it once loaded. No picture → a plain
 * dark tile with the title.
 */
const JourneyCard = ({
  journey,
  onPress,
}: {
  journey: JourneyType;
  onPress: () => void;
}) => {
  const big = journey.cardImageUrl;
  const thumb = journey.cardThumbUrl;
  const [bigLoaded, setBigLoaded] = useState(false);
  const [bigFailed, setBigFailed] = useState(false);
  useEffect(() => {
    setBigLoaded(false);
    setBigFailed(false);
  }, [big]);
  const hasPicture = Boolean(big) && !bigFailed;

  return (
    <PressScale
      style={styles.journeyCardTouchable}
      onPress={onPress}
      accessibilityLabel={journey.title}
    >
      <View style={[styles.journeyCardImage, styles.journeyCardTile]}>
        {hasPicture && thumb && !bigLoaded ? (
          <Image
            source={{ uri: thumb }}
            style={[StyleSheet.absoluteFill, styles.journeyCardImageRadius]}
            resizeMode="cover"
          />
        ) : null}
        {hasPicture && big ? (
          <Image
            source={{ uri: big }}
            style={[
              StyleSheet.absoluteFill,
              styles.journeyCardImageRadius,
              !bigLoaded && styles.hidden,
            ]}
            resizeMode="cover"
            onLoad={() => setBigLoaded(true)}
            onError={() => setBigFailed(true)}
          />
        ) : null}
        <View style={styles.journeyCardOverlay}>
          <View style={styles.journeyCardTopRow}>
            <CardArrowIcon />
          </View>
          <View
            style={
              hasPicture
                ? styles.journeyCardBottomScrim
                : styles.journeyCardBottomPlain
            }
          >
            <Text style={styles.journeyCardTitle} numberOfLines={3}>
              {journey.title}
            </Text>
          </View>
        </View>
      </View>
    </PressScale>
  );
};

const BurgerIcon = () => (
  <View style={styles.burgerContainer}>
    <View style={styles.burgerLine} />
    <View style={styles.burgerLine} />
    <View style={styles.burgerLine} />
  </View>
);

const LocationIcon = () => (
  <View style={styles.locationIconWrapper}>
    <View style={styles.locationPin}>
      <View style={styles.locationPinDot} />
    </View>
  </View>
);

const ForwardIcon = () => (
  <View style={styles.forwardArrowContainer}>
    <View style={styles.forwardArrowShaft} />
    <View style={styles.forwardArrowHead} />
  </View>
);

const DownChevronIcon = () => <View style={styles.downChevron} />;

const CardArrowIcon = () => (
  <View style={styles.cardArrowBadge}>
    <View style={styles.cardArrowHead} />
  </View>
);

const BellIcon = () => (
  <View style={styles.bell}>
    <View style={styles.bellBody} />
    <View style={styles.bellRim} />
    <View style={styles.bellClapper} />
  </View>
);

const HomeScreen = ({
  onScrollChange,
  onOpenMenu,
  onOpenNotifications,
  onStartBooking,
  onOpenTrip,
  onOpenFleet,
  onOpenVehicle,
  onOpenJourney,
  scrollViewRef,
}: HomeScreenProps) => {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const businessName = useAppConfigStore(state => state.config.businessName);
  const vehicles = useVehiclesStore(state => state.vehicles);
  const vehiclesError = useVehiclesStore(state => state.error);
  const isLoadingVehicles = useVehiclesStore(state => state.isLoading);
  const fetchVehicles = useVehiclesStore(state => state.fetchVehicles);
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const unread = useNotificationsStore(state => state.unread);
  const homeImage = useAppConfigStore(state => state.config.homeImage);
  const journeys = useJourneyTypesStore(state => state.items);
  const journeysLoaded = useJourneyTypesStore(state => state.hasLoaded);
  const journeysError = useJourneyTypesStore(state => state.error);
  const isLoadingJourneys = useJourneyTypesStore(state => state.isLoading);
  const fetchJourneyTypes = useJourneyTypesStore(
    state => state.fetchJourneyTypes,
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [homeImageFailed, setHomeImageFailed] = useState(false);

  useEffect(() => {
    fetchVehicles();
    fetchJourneyTypes();
  }, [fetchVehicles, fetchJourneyTypes]);

  // The office can change the photo in the admin panel: try the new one.
  useEffect(() => {
    setHomeImageFailed(false);
  }, [homeImage]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchJourneyTypes(), fetchVehicles()]);
    setIsRefreshing(false);
  };

  const showHomeImage = Boolean(homeImage) && !homeImageFailed;

  const [destination, setDestination] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [baseHeight, setBaseHeight] = useState(windowHeight);
  const destinationInputRef = useRef<ComponentRef<typeof TextInput> | null>(
    null,
  );
  const scrollY = useRef(new Animated.Value(0)).current;
  const wasScrolledRef = useRef(false);
  const [isPastPhoto, setIsPastPhoto] = useState(false);

  const isKeyboardVisible = keyboardHeight > 0;

  useEffect(() => {
    if (!isKeyboardVisible && windowHeight > baseHeight) {
      setBaseHeight(windowHeight);
    }
  }, [baseHeight, isKeyboardVisible, windowHeight]);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, event => {
      setKeyboardHeight(event.endCoordinates.height);
      scrollViewRef?.current?.scrollTo({ y: 0, animated: true });
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollViewRef]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    const isScrolled = offsetY > SCROLL_THRESHOLD;
    setIsPastPhoto(offsetY > baseHeight - 60);

    if (isScrolled !== wasScrolledRef.current) {
      wasScrolledRef.current = isScrolled;
      onScrollChange?.(isScrolled);
    }
  };

  const handleExplorePress = () => {
    scrollViewRef?.current?.scrollTo({
      y: baseHeight - 40,
      animated: true,
    });
  };

  // The destination box: the booking steps with all trip types.
  const handleStartBooking = () => {
    Keyboard.dismiss();
    if (onStartBooking) {
      onStartBooking({ destination: destination.trim() });
      return;
    }
    scrollViewRef?.current?.scrollTo({ y: 0, animated: true });
    setTimeout(() => {
      destinationInputRef.current?.focus();
    }, 350);
  };

  const handleInputFocus = () => {
    scrollViewRef?.current?.scrollTo({ y: 0, animated: true });
  };

  const windowShrunkBy = Math.max(0, baseHeight - windowHeight);
  const remainingKeyboardOverlap = Math.max(0, keyboardHeight - windowShrunkBy);
  const heroPaddingBottom = isKeyboardVisible
    ? remainingKeyboardOverlap + 24
    : Math.max(insets.bottom, 16) + 96;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <Animated.ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true, listener: handleScroll },
        )}
        scrollEventThrottle={16}
        scrollEnabled
        nestedScrollEnabled
        bounces
        alwaysBounceVertical
        overScrollMode="always"
        decelerationRate="normal"
        directionalLockEnabled
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor="#FFFFFF"
            colors={[COLORS.brandDark]}
            progressViewOffset={Math.max(insets.top, 16) + 40}
          />
        }
      >
        <View style={[styles.heroBackground, { height: windowHeight }]}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                // The photo scrolls slower than the page.
                transform: [
                  {
                    translateY: scrollY.interpolate({
                      inputRange: [0, baseHeight],
                      outputRange: [0, baseHeight * 0.35],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              },
            ]}
          >
            <KenBurns
              key={showHomeImage && homeImage ? homeImage : 'built-in'}
              source={
                showHomeImage && homeImage
                  ? { uri: homeImage }
                  : BUILT_IN_HOME_PHOTO
              }
              onError={() => setHomeImageFailed(true)}
            />
          </Animated.View>
          <View style={styles.heroOverlay}>
            <View
              style={[
                styles.heroContent,
                {
                  paddingTop: Math.max(insets.top, 16) + 12,
                  paddingBottom: heroPaddingBottom,
                },
              ]}
            >
              <EnterView style={styles.header} fromY={-24} delay={120}>
                <View>
                  <Text style={styles.welcomeText}>Welcome</Text>
                  <Text style={styles.headerBrandText}>{businessName}</Text>
                </View>
                <View style={styles.headerButtons}>
                  {isAuthenticated && onOpenNotifications ? (
                    <TouchableOpacity
                      style={styles.menuButton}
                      onPress={onOpenNotifications}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={
                        unread > 0
                          ? `Notifications, ${unread} unread`
                          : 'Notifications'
                      }
                    >
                      <BellIcon />
                      {unread > 0 ? <View style={styles.bellDot} /> : null}
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    style={styles.menuButton}
                    onPress={onOpenMenu}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel="Open menu"
                  >
                    <BurgerIcon />
                  </TouchableOpacity>
                </View>
              </EnterView>

              <EnterView style={styles.heroLowerContent} fromY={60} delay={260}>
                {isKeyboardVisible ? null : (
                  <>
                    <LiveTripCard onOpen={onOpenTrip} />
                    <UnpaidTripCard onOpen={onOpenTrip} />
                    {onStartBooking ? (
                      <BookAgainCard
                        onBookAgain={booking =>
                          onStartBooking({ bookAgainOf: booking })
                        }
                        onOpen={onOpenTrip}
                      />
                    ) : null}
                  </>
                )}
                <View
                  style={[
                    styles.destinationBlock,
                    isKeyboardVisible && styles.destinationBlockFocused,
                  ]}
                >
                  <Text style={styles.journeyTitle}>
                    Let&apos;s start your journey
                  </Text>

                  <View style={styles.destinationInputBox}>
                    <LocationIcon />
                    <TextInput
                      ref={destinationInputRef}
                      style={styles.destinationInput}
                      placeholder="Tap to enter your destination"
                      placeholderTextColor="#737987"
                      value={destination}
                      onChangeText={setDestination}
                      onFocus={handleInputFocus}
                      onSubmitEditing={() => handleStartBooking()}
                      returnKeyType="go"
                    />
                    <TouchableOpacity
                      style={styles.forwardButton}
                      onPress={() => handleStartBooking()}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Continue to destination"
                    >
                      <ForwardIcon />
                    </TouchableOpacity>
                  </View>
                </View>

                {!isKeyboardVisible ? (
                  <TouchableOpacity
                    style={styles.exploreCue}
                    onPress={handleExplorePress}
                    activeOpacity={0.8}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Explore journeys and services"
                  >
                    <Text
                      style={styles.exploreText}
                      maxFontSizeMultiplier={1.3}
                    >
                      Explore journeys &amp; services
                    </Text>
                    <Float>
                      <DownChevronIcon />
                    </Float>
                  </TouchableOpacity>
                ) : null}
              </EnterView>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.lowerSections,
            { paddingBottom: Math.max(insets.bottom, 20) + 112 },
          ]}
        >
          <Reveal
            scrollY={scrollY}
            offset={windowHeight}
            viewport={windowHeight}
          >
            <View style={styles.journeyTypesHeader}>
              <Text style={styles.sectionTitle}>Journey types</Text>
            </View>

            {journeys.length === 0 &&
            !journeysLoaded &&
            journeysError &&
            !isLoadingJourneys ? (
              <View style={styles.journeyError}>
                <ErrorCard
                  message={journeysError}
                  actionLabel="Try again"
                  onAction={fetchJourneyTypes}
                />
              </View>
            ) : (
              <View style={styles.journeyGrid}>
                {journeys.length === 0 && !journeysLoaded
                  ? [0, 1, 2, 3].map(item => (
                      <Skeleton
                        key={item}
                        style={[
                          styles.journeyCardTouchable,
                          styles.journeySkeleton,
                        ]}
                      />
                    ))
                  : journeys.map(item => (
                      <JourneyCard
                        key={item.id}
                        journey={item}
                        onPress={() => {
                          Keyboard.dismiss();
                          onOpenJourney(item);
                        }}
                      />
                    ))}
              </View>
            )}
          </Reveal>

          <Reveal
            scrollY={scrollY}
            offset={windowHeight}
            viewport={windowHeight}
          >
            <View style={[styles.journeyTypesHeader, styles.fleetHeader]}>
              <Text style={styles.sectionTitle}>Our fleet</Text>
              <Button
                variant="text"
                size="sm"
                style={styles.fleetLink}
                label="See all"
                onPress={onOpenFleet}
                accessibilityLabel="See all vehicles"
              />
            </View>

            {vehicles.length === 0 && vehiclesError && !isLoadingVehicles ? (
              <ErrorCard message={vehiclesError} onAction={fetchVehicles} />
            ) : (
              <ScrollView
                horizontal
                style={styles.fleetScroll}
                contentContainerStyle={styles.fleetContent}
                showsHorizontalScrollIndicator={false}
              >
                {vehicles.length === 0
                  ? [0, 1].map(item => (
                      <VehicleCardSkeleton
                        key={item}
                        style={styles.fleetCard}
                      />
                    ))
                  : vehicles.map((vehicle, index) => (
                      <EnterView
                        key={vehicle.id}
                        fromX={30}
                        delay={Math.min(index, 3) * 70}
                      >
                        <VehicleCard
                          vehicle={vehicle}
                          style={styles.fleetCard}
                          onPress={() => onOpenVehicle(vehicle)}
                        />
                      </EnterView>
                    ))}
              </ScrollView>
            )}
          </Reveal>
        </View>
      </Animated.ScrollView>
      {isPastPhoto ? <StatusBarCover /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  fleetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // The text button's side padding lines its label up with the edge.
  fleetLink: { marginRight: -12 },
  // Cancels the section's side padding so cards scroll edge to edge.
  fleetScroll: { marginHorizontal: -18, marginBottom: 28 },
  fleetContent: { paddingHorizontal: 18, gap: 14 },
  fleetCard: { width: 270 },
  container: {
    flex: 1,
    backgroundColor: '#FBFAF7',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  heroBackground: {
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#151518',
  },
  heroOverlay: {
    flex: 1,
    backgroundImage:
      'linear-gradient(180deg, rgba(10, 10, 11, 0.55) 0%, rgba(10, 10, 11, 0) 38%, rgba(10, 10, 11, 0.7) 100%)',
  },
  heroContent: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  welcomeText: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.4,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  headerBrandText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#C9A46A',
    letterSpacing: 0.6,
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  headerButtons: { flexDirection: 'row', gap: 10 },
  bell: { width: 20, height: 20, alignItems: 'center' },
  bellBody: {
    width: 14,
    height: 13,
    marginTop: 1,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: '#FFFFFF',
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
  },
  bellRim: {
    width: 18,
    height: 2.2,
    borderRadius: 1.1,
    backgroundColor: '#FFFFFF',
  },
  bellClapper: {
    width: 5,
    height: 3,
    marginTop: 1,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#E5484D',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  menuButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  burgerContainer: {
    width: 20,
    height: 15,
    justifyContent: 'space-between',
  },
  burgerLine: {
    width: 20,
    height: 2.2,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  heroLowerContent: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
  },
  destinationBlock: {
    width: '100%',
    marginBottom: 46,
  },
  destinationBlockFocused: {
    marginBottom: 0,
  },
  journeyTitle: {
    fontSize: 30,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 16,
    letterSpacing: 0.2,
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  destinationInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 64,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingLeft: 14,
    paddingRight: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 6,
  },
  locationIconWrapper: {
    width: 26,
    height: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    paddingBottom: 2,
  },
  locationPin: {
    width: 18,
    height: 18,
    backgroundColor: '#1C1C21',
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderBottomRightRadius: 9,
    borderBottomLeftRadius: 0,
    transform: [{ rotate: '-45deg' }],
    justifyContent: 'center',
    alignItems: 'center',
  },
  locationPinDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#FFFFFF',
  },
  destinationInput: {
    flex: 1,
    height: '100%',
    fontSize: 15,
    color: '#17171A',
    paddingRight: 10,
  },
  forwardButton: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#1C1C21',
    justifyContent: 'center',
    alignItems: 'center',
  },
  forwardArrowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  forwardArrowShaft: {
    width: 13,
    height: 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 1,
  },
  forwardArrowHead: {
    width: 8,
    height: 8,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
    marginLeft: -6,
  },
  exploreCue: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  exploreText: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.92)',
    letterSpacing: 0.3,
    marginBottom: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  downChevron: {
    width: 10,
    height: 10,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    transform: [{ rotate: '45deg' }],
  },
  // Wide screens: a centred 480 column (+ the side padding).
  lowerSections: {
    backgroundColor: '#FBFAF7',
    paddingHorizontal: 18,
    paddingTop: 28,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH + 36,
    alignSelf: 'center',
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#17171A',
    letterSpacing: 0.2,
  },
  journeyTypesHeader: {
    marginBottom: 16,
  },
  journeyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  journeyCardTouchable: {
    width: '48.2%',
    height: 215,
    borderRadius: 20,
    marginBottom: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  journeyCardImage: {
    width: '100%',
    height: '100%',
  },
  journeyCardImageRadius: {
    borderRadius: 20,
  },
  journeyCardOverlay: {
    flex: 1,
    borderRadius: 20,
    overflow: 'hidden',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(10, 10, 11, 0.12)',
  },
  journeyCardTopRow: {
    padding: 12,
    alignItems: 'flex-end',
  },
  cardArrowBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardArrowHead: {
    width: 7,
    height: 7,
    borderTopWidth: 1.8,
    borderRightWidth: 1.8,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
    marginLeft: -2,
  },
  journeyCardBottomScrim: {
    paddingHorizontal: 14,
    paddingTop: 44,
    paddingBottom: 14,
    backgroundImage:
      'linear-gradient(180deg, rgba(10, 10, 11, 0) 0%, rgba(10, 10, 11, 0.88) 100%)',
  },
  journeyCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 21,
    marginBottom: 3,
  },
  journeyCardBottomPlain: {
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  journeyCardTile: {
    borderRadius: 20,
    backgroundColor: '#1C1C21',
  },
  journeySkeleton: { shadowOpacity: 0, elevation: 0 },
  journeyError: { marginBottom: 28 },
  hidden: { opacity: 0 },
});

export default memo(HomeScreen);
