import React, {
  ComponentRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  AppState,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AppNotification,
  JourneyType,
  openNotificationTarget,
  TripType,
  useAuthStore,
  useNotificationsStore,
  usePushStore,
  useSignInRequestStore,
  Vehicle,
} from '../store';
import type { TripBooking } from '../store/useTripsStore';
import BookingScreen from './BookingScreen';
import ChatScreen from './ChatScreen';
import CorporateFlow from './corporate/CorporateFlow';
import FleetScreen from './FleetScreen';
import HomeScreen, { BookingLaunchParams } from './HomeScreen';
import JourneyDetailScreen from './JourneyDetailScreen';
import JourneyPage from './JourneyPage';
import JourneysScreen from './JourneysScreen';
import LoginScreen from './LoginScreen';
import MenuScreen from './MenuScreen';
import ProfileScreen from './ProfileScreen';
import NotificationsScreen from './NotificationsScreen';
import PaymentMethodsScreen from './PaymentMethodsScreen';
import { Pop, Recede } from './motion';
import { EnterView, PageTransition, useBackHandler } from './ui';
import VehicleDetailScreen from './VehicleDetailScreen';

type TabKey = 'Home' | 'Journeys' | 'Account';

type BottomTabScreenProps = {
  onLogoutSuccess?: () => void;
};

const ACTIVE_COLOR = '#87632C';
const INACTIVE_COLOR = '#8E95A2';

const HomeTabIcon = ({ color }: { color: string }) => (
  <View style={styles.iconBox}>
    <View
      style={[
        styles.homeRoof,
        { borderTopColor: color, borderLeftColor: color },
      ]}
    />
    <View style={[styles.homeBase, { borderColor: color }]}>
      <View style={[styles.homeDoor, { backgroundColor: color }]} />
    </View>
  </View>
);

const JourneysTabIcon = ({ color }: { color: string }) => (
  <View style={styles.iconBox}>
    <View style={styles.journeyRow}>
      <View style={[styles.journeyDot, { backgroundColor: color }]} />
      <View style={[styles.journeyLine, { backgroundColor: color }]} />
    </View>
    <View style={styles.journeyRow}>
      <View style={[styles.journeyDot, { backgroundColor: color }]} />
      <View style={[styles.journeyLineShort, { backgroundColor: color }]} />
    </View>
    <View style={styles.journeyRow}>
      <View style={[styles.journeyDot, { backgroundColor: color }]} />
      <View style={[styles.journeyLine, { backgroundColor: color }]} />
    </View>
  </View>
);

const AccountTabIcon = ({ color }: { color: string }) => (
  <View style={styles.iconBox}>
    <View style={[styles.personHead, { borderColor: color }]} />
    <View style={[styles.personBody, { borderColor: color }]} />
  </View>
);

const CarIcon = () => (
  <View style={styles.carIconContainer}>
    <View style={styles.carCabin} />
    <View style={styles.carBody}>
      <View style={styles.carHeadlight} />
      <View style={styles.carGrille} />
      <View style={styles.carHeadlight} />
    </View>
    <View style={styles.carWheelsRow}>
      <View style={styles.carWheel} />
      <View style={styles.carWheel} />
    </View>
  </View>
);

const TAB_ORDER: TabKey[] = ['Home', 'Journeys', 'Account'];
const CAR_BUTTON_SIZE = 60;
const TAB_GAP = 10;

const BottomTabScreen = ({ onLogoutSuccess }: BottomTabScreenProps) => {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState<TabKey>('Home');
  const [slideFrom, setSlideFrom] = useState(0);
  const tabAnim = useRef(new Animated.Value(0)).current;
  const [isHomeScrolled, setIsHomeScrolled] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [bookingParams, setBookingParams] =
    useState<BookingLaunchParams | null>(null);
  const [showChat, setShowChat] = useState(false);
  const [showFleet, setShowFleet] = useState(false);
  const [showCards, setShowCards] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  /** A page of the Account tab is open on top: hide the tab bar. */
  const [isAccountCovered, setIsAccountCovered] = useState(false);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [tripId, setTripId] = useState<string | null>(null);
  /** A journey card's page (see /docs/customer, section 9b). */
  const [journey, setJourney] = useState<JourneyType | null>(null);
  /** The corporate enquiry (section 15), opened from a journey card. */
  const [showCorporate, setShowCorporate] = useState(false);
  /** The enquiry waits for the sign-in screen to finish. */
  const [corporateAfterSignIn, setCorporateAfterSignIn] = useState(false);
  const homeScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const carAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => {
      setIsKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setIsKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const showCarButton = activeTab === 'Home' && isHomeScrolled;

  useEffect(() => {
    Animated.spring(carAnim, {
      toValue: showCarButton ? 1 : 0,
      tension: 65,
      friction: 10,
      useNativeDriver: true,
    }).start();
  }, [carAnim, showCarButton]);

  const handleHomeScrollChange = useCallback((isScrolled: boolean) => {
    setIsHomeScrolled(isScrolled);
  }, []);

  const handleTabPress = useCallback(
    (tab: TabKey) => {
      setActiveTab(current => {
        // Screens come in from the side the tab is on.
        setSlideFrom(
          Math.sign(TAB_ORDER.indexOf(tab) - TAB_ORDER.indexOf(current)) * 56,
        );
        return tab;
      });
      Animated.spring(tabAnim, {
        toValue: TAB_ORDER.indexOf(tab),
        damping: 18,
        stiffness: 220,
        mass: 0.8,
        useNativeDriver: true,
      }).start();
      if (tab !== 'Home') {
        setIsHomeScrolled(false);
      }
    },
    [tabAnim],
  );

  const handleCarPress = useCallback(() => {
    homeScrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  const handleOpenMenu = useCallback(() => {
    setShowMenu(true);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setShowMenu(false);
  }, []);

  const handleOpenLogin = useCallback(() => {
    setShowMenu(false);
    setShowLogin(true);
  }, []);

  const handleCloseLogin = useCallback(() => {
    setShowLogin(false);
  }, []);

  const handleStartBooking = useCallback((params?: BookingLaunchParams) => {
    setBookingParams(params ?? {});
  }, []);

  const handleCloseBooking = useCallback(() => {
    setBookingParams(null);
  }, []);

  // "Change trip": the booking steps open over the trip screen, which gets
  // the changed booking back when they close.
  const handleChangeTrip = useCallback(
    (booking: TripBooking, onChanged: (updated: TripBooking) => void) => {
      setBookingParams({ changeOf: booking, onChanged });
    },
    [],
  );

  const handleTripChanged = useCallback(
    (booking: TripBooking) => {
      bookingParams?.onChanged?.(booking);
      setBookingParams(null);
    },
    [bookingParams],
  );

  // "Book again": a new booking filled from the old trip, date left empty.
  const handleBookAgain = useCallback((booking: TripBooking) => {
    setBookingParams({ bookAgainOf: booking });
  }, []);

  const handleViewJourneys = useCallback(() => {
    setBookingParams(null);
    // After "Book again" from a trip screen: show the list, not the old trip.
    setTripId(null);
    setShowChat(false);
    setShowFleet(false);
    setVehicle(null);
    handleTabPress('Journeys');
  }, [handleTabPress]);

  // After a card booking: close the booking flow and show the trip itself.
  const handleOpenBookedTrip = useCallback(
    (id: string) => {
      setBookingParams(null);
      setShowChat(false);
      setShowFleet(false);
      setVehicle(null);
      handleTabPress('Journeys');
      setTripId(id);
    },
    [handleTabPress],
  );

  // A tapped push about a booking opens that trip screen.
  const pushTripId = usePushStore(state => state.openTripId);
  useEffect(() => {
    if (pushTripId) {
      usePushStore.getState().clearOpenTrip();
      handleOpenBookedTrip(pushTripId);
    }
  }, [pushTripId, handleOpenBookedTrip]);

  // The red dot on the bell: after sign-in and whenever the app comes back.
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  useEffect(() => {
    if (isAuthenticated) {
      useNotificationsStore.getState().fetchUnread();
    }
  }, [isAuthenticated]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        useNotificationsStore.getState().fetchUnread();
      }
    });
    return () => sub.remove();
  }, []);

  // A bell row opens what it points to; the list stays underneath.
  const handleOpenNotification = useCallback(
    (item: AppNotification) => {
      if (!openNotificationTarget({ ...item.data, event: item.event })) {
        setShowNotifications(false);
        handleTabPress('Home');
      }
    },
    [handleTabPress],
  );

  const handleOpenFleet = useCallback(() => {
    setShowFleet(true);
  }, []);

  // The journey page's button: decided by `action` only, never the title.
  const handleJourneyAction = useCallback(
    (card: JourneyType) => {
      if (card.action === 'enquiry') {
        if (useAuthStore.getState().isAuthenticated) {
          setShowCorporate(true);
        } else {
          // Sign in first, then come back to the enquiry.
          setCorporateAfterSignIn(true);
          setShowLogin(true);
        }
        return;
      }
      setJourney(null);
      handleStartBooking({
        tripTypes: card.bookingTypes.length > 0 ? card.bookingTypes : undefined,
        startAtAirport: card.startAtAirport,
        journeyType: card.title,
      });
    },
    [handleStartBooking],
  );

  useEffect(() => {
    if (!corporateAfterSignIn) {
      return;
    }
    if (isAuthenticated) {
      setCorporateAfterSignIn(false);
      setShowCorporate(true);
    } else if (!showLogin) {
      // The sign-in screen was closed without signing in.
      setCorporateAfterSignIn(false);
    }
  }, [corporateAfterSignIn, isAuthenticated, showLogin]);

  // Signed out meanwhile: the enquiry needs an account.
  useEffect(() => {
    if (!isAuthenticated) {
      setShowCorporate(false);
    }
  }, [isAuthenticated]);

  // "Sign out and continue with this phone number" (409 phone_in_use).
  const signInRequested = useSignInRequestStore(state => state.requested);
  useEffect(() => {
    if (signInRequested) {
      useSignInRequestStore.getState().clear();
      setShowMenu(false);
      setShowLogin(true);
    }
  }, [signInRequested]);

  useBackHandler(activeTab !== 'Home', () => handleTabPress('Home'));

  const renderScreen = () => {
    if (activeTab === 'Journeys') {
      return (
        <JourneysScreen
          onOpenLogin={handleOpenLogin}
          onOpenTrip={setTripId}
          onStartBooking={handleStartBooking}
        />
      );
    }
    if (activeTab === 'Account') {
      return (
        <ProfileScreen
          onOpenChat={() => setShowChat(true)}
          onOpenLogin={handleOpenLogin}
          onCoveredChange={setIsAccountCovered}
          onOpenTrip={setTripId}
          onUsePromo={code => handleStartBooking({ promoCode: code })}
          onSignedOut={() => onLogoutSuccess?.()}
        />
      );
    }
    return (
      <HomeScreen
        onScrollChange={handleHomeScrollChange}
        onOpenMenu={handleOpenMenu}
        onOpenNotifications={() => setShowNotifications(true)}
        onStartBooking={handleStartBooking}
        onOpenTrip={setTripId}
        onOpenFleet={handleOpenFleet}
        onOpenVehicle={setVehicle}
        onOpenJourney={setJourney}
        scrollViewRef={homeScrollRef}
      />
    );
  };

  const groupWidth = Math.min(windowWidth - 36, 340);
  const pillWidth = groupWidth - CAR_BUTTON_SIZE - TAB_GAP;
  const shiftLeft = (CAR_BUTTON_SIZE + TAB_GAP) / 2;

  const pillAnimatedStyle = {
    width: pillWidth,
    transform: [
      {
        translateX: carAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -shiftLeft],
        }),
      },
    ],
  };

  const carAnimatedStyle = {
    opacity: carAnim,
    transform: [
      {
        translateX: carAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [20, 0],
        }),
      },
      {
        scale: carAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.6, 1],
        }),
      },
    ],
  };

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'Home', label: 'Home' },
    { key: 'Journeys', label: 'Journeys' },
    { key: 'Account', label: 'Account' },
  ];

  // A journey card gives its trip types (the first is chosen); never guess
  // them from the card's title.
  const tripTypeFor = (params: BookingLaunchParams | null): TripType =>
    params?.tripTypes?.[0] ?? 'one_way';

  const indicatorWidth = (pillWidth - 22) / TAB_ORDER.length;
  // Pages in the order they stack; each one steps back for those above it.
  const isLoginOpen = showLogin;
  const isBookingOpen = bookingParams !== null || isLoginOpen;
  const isCorporateOpen = showCorporate || isBookingOpen;
  const isJourneyOpen = journey !== null || isCorporateOpen;
  const isTripOpen = tripId !== null || isJourneyOpen;
  const isVehicleOpen = vehicle !== null || isTripOpen;
  const isFleetOpen = showFleet || isVehicleOpen;

  return (
    <View style={styles.container}>
      <Recede
        active={
          showMenu || showNotifications || showChat || showCards || isFleetOpen
        }
        style={styles.base}
      >
        <EnterView
          key={activeTab}
          style={styles.screenContainer}
          fromX={slideFrom}
        >
          {renderScreen()}
        </EnterView>

        {!isKeyboardVisible &&
        !(activeTab === 'Account' && isAccountCovered) ? (
          <View
            style={[
              styles.tabBarWrapper,
              { bottom: Math.max(insets.bottom, 12) + 8 },
            ]}
            pointerEvents="box-none"
          >
            <View
              style={[styles.tabBarGroup, { width: groupWidth }]}
              pointerEvents="box-none"
            >
              <Animated.View style={[styles.tabBarPill, pillAnimatedStyle]}>
                <Animated.View
                  style={[
                    styles.tabIndicator,
                    {
                      width: indicatorWidth,
                      transform: [
                        {
                          translateX: Animated.multiply(
                            tabAnim,
                            indicatorWidth,
                          ),
                        },
                      ],
                    },
                  ]}
                />
                {tabs.map(tab => {
                  const isActive = activeTab === tab.key;
                  const color = isActive ? ACTIVE_COLOR : INACTIVE_COLOR;

                  return (
                    <TouchableOpacity
                      key={tab.key}
                      style={styles.tabItem}
                      onPress={() => handleTabPress(tab.key)}
                      activeOpacity={0.75}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: isActive }}
                      accessibilityLabel={tab.label}
                    >
                      <Pop active={isActive}>
                        {tab.key === 'Home' ? (
                          <HomeTabIcon color={color} />
                        ) : null}
                        {tab.key === 'Journeys' ? (
                          <JourneysTabIcon color={color} />
                        ) : null}
                        {tab.key === 'Account' ? (
                          <AccountTabIcon color={color} />
                        ) : null}
                      </Pop>
                      <Text
                        style={[
                          styles.tabLabel,
                          { color },
                          isActive && styles.tabLabelActive,
                        ]}
                        maxFontSizeMultiplier={1.3}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </Animated.View>

              <Animated.View
                style={[styles.carButtonWrapper, carAnimatedStyle]}
                pointerEvents={showCarButton ? 'auto' : 'none'}
              >
                <TouchableOpacity
                  style={styles.carButton}
                  onPress={handleCarPress}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Book a ride"
                >
                  <CarIcon />
                </TouchableOpacity>
              </Animated.View>
            </View>
          </View>
        ) : null}
      </Recede>

      <PageTransition
        visible={showMenu}
        onBack={handleCloseMenu}
        covered={isFleetOpen}
      >
        <MenuScreen
          onClose={handleCloseMenu}
          onSelectTab={handleTabPress}
          onOpenFleet={() => {
            handleCloseMenu();
            handleOpenFleet();
          }}
          onOpenLogin={handleOpenLogin}
          onOpenPaymentMethods={() => {
            handleCloseMenu();
            setShowCards(true);
          }}
          onOpenProfile={() => {
            handleCloseMenu();
            handleTabPress('Account');
          }}
          onLogoutSuccess={onLogoutSuccess}
        />
      </PageTransition>

      <PageTransition
        visible={showNotifications}
        onBack={() => setShowNotifications(false)}
        covered={isFleetOpen}
      >
        <NotificationsScreen
          visible={showNotifications}
          onBack={() => setShowNotifications(false)}
          onOpen={handleOpenNotification}
        />
      </PageTransition>

      <PageTransition visible={showCards} onBack={() => setShowCards(false)}>
        <PaymentMethodsScreen onBack={() => setShowCards(false)} />
      </PageTransition>

      <PageTransition
        visible={showChat}
        onBack={() => setShowChat(false)}
        covered={isFleetOpen}
      >
        <ChatScreen
          onBack={() => setShowChat(false)}
          onStartBooking={() => handleStartBooking()}
          onViewJourneys={handleViewJourneys}
          onOpenTrip={setTripId}
          onOpenLogin={handleOpenLogin}
        />
      </PageTransition>

      <PageTransition
        visible={showFleet}
        onBack={() => setShowFleet(false)}
        covered={isVehicleOpen}
      >
        <FleetScreen
          onBack={() => setShowFleet(false)}
          onOpenVehicle={setVehicle}
        />
      </PageTransition>

      <PageTransition
        visible={vehicle !== null}
        onBack={() => setVehicle(null)}
        covered={isTripOpen}
      >
        {vehicle ? (
          <VehicleDetailScreen
            vehicle={vehicle}
            actionLabel="Book this vehicle"
            onAction={() => handleStartBooking({ vehicleId: vehicle.id })}
            onBack={() => setVehicle(null)}
          />
        ) : null}
      </PageTransition>

      <PageTransition
        visible={tripId !== null}
        onBack={() => setTripId(null)}
        covered={isBookingOpen}
      >
        {tripId ? (
          <JourneyDetailScreen
            tripId={tripId}
            onBack={() => setTripId(null)}
            onChangeTrip={handleChangeTrip}
            onBookAgain={handleBookAgain}
          />
        ) : null}
      </PageTransition>

      <PageTransition
        visible={journey !== null}
        onBack={() => setJourney(null)}
        covered={isCorporateOpen}
      >
        {journey ? (
          <JourneyPage
            journey={journey}
            onClose={() => setJourney(null)}
            onAction={handleJourneyAction}
          />
        ) : null}
      </PageTransition>

      {/* Handles the Android back button itself, one step at a time. */}
      <PageTransition visible={showCorporate} covered={isBookingOpen}>
        <CorporateFlow
          active={showCorporate && !isBookingOpen}
          onClose={() => setShowCorporate(false)}
          onDone={() => {
            setShowCorporate(false);
            setJourney(null);
          }}
        />
      </PageTransition>

      {/* Handles the Android back button itself, one step at a time. */}
      <PageTransition visible={bookingParams !== null} covered={isLoginOpen}>
        <BookingScreen
          initialDestination={bookingParams?.destination}
          initialTripType={tripTypeFor(bookingParams)}
          allowedTripTypes={bookingParams?.tripTypes}
          startAtAirport={bookingParams?.startAtAirport}
          preferredVehicleId={bookingParams?.vehicleId}
          initialPromoCode={bookingParams?.promoCode}
          onBack={handleCloseBooking}
          onOpenLogin={handleOpenLogin}
          onViewJourneys={handleViewJourneys}
          onOpenTrip={handleOpenBookedTrip}
          changeOf={bookingParams?.changeOf}
          onChanged={handleTripChanged}
          bookAgainOf={bookingParams?.bookAgainOf}
        />
      </PageTransition>

      <PageTransition
        visible={showLogin}
        from="bottom"
        onBack={handleCloseLogin}
      >
        <LoginScreen
          onBack={handleCloseLogin}
          onLoginSuccess={handleCloseLogin}
        />
      </PageTransition>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ECE7DD',
  },
  base: { backgroundColor: '#FBFAF7', overflow: 'hidden' },
  tabIndicator: {
    position: 'absolute',
    left: 10,
    top: 6,
    bottom: 6,
    borderRadius: 25,
    backgroundColor: '#F3E9D3',
  },
  screenContainer: {
    flex: 1,
  },
  tabBarWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBarGroup: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBarPill: {
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(201, 164, 106, 0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 10,
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox: {
    width: 24,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  homeRoof: {
    width: 11,
    height: 11,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    transform: [{ rotate: '45deg' }],
    marginBottom: -5,
  },
  homeBase: {
    width: 14,
    height: 10,
    borderWidth: 1.8,
    borderTopWidth: 0,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  homeDoor: {
    width: 4,
    height: 5,
    borderTopLeftRadius: 1,
    borderTopRightRadius: 1,
  },
  journeyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 18,
    marginVertical: 1.5,
  },
  journeyDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    marginRight: 4,
  },
  journeyLine: {
    flex: 1,
    height: 2,
    borderRadius: 1,
  },
  journeyLineShort: {
    width: 8,
    height: 2,
    borderRadius: 1,
  },
  personHead: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.8,
    marginBottom: 1.5,
  },
  personBody: {
    width: 16,
    height: 8,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderWidth: 1.8,
    borderBottomWidth: 0,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  tabLabelActive: {
    fontWeight: '700',
  },
  carButtonWrapper: {
    position: 'absolute',
    right: 0,
    width: CAR_BUTTON_SIZE,
    height: CAR_BUTTON_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  carButton: {
    width: CAR_BUTTON_SIZE,
    height: CAR_BUTTON_SIZE,
    borderRadius: CAR_BUTTON_SIZE / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(201, 164, 106, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 10,
  },
  carIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  carCabin: {
    width: 18,
    height: 8,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: '#1C1C21',
    marginBottom: -1,
  },
  carBody: {
    width: 26,
    height: 11,
    borderRadius: 4,
    backgroundColor: '#1C1C21',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 3,
  },
  carHeadlight: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#C9A46A',
  },
  carGrille: {
    width: 8,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },
  carWheelsRow: {
    width: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  carWheel: {
    width: 5,
    height: 4,
    backgroundColor: '#1C1C21',
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
});

export default BottomTabScreen;
