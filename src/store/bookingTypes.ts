import type { Vehicle } from './useVehiclesStore';

export type TripType = 'one_way' | 'round_trip' | 'hourly';

export const TRIP_TYPE_LABELS: Record<TripType, string> = {
  one_way: 'One way',
  round_trip: 'Round trip',
  hourly: 'By the hour',
};

export type Place = {
  address: string;
  lat: number;
  lng: number;
  country?: 'CA' | 'US';
};

export type Airport = {
  code: string;
  name: string;
  country: 'CA' | 'US';
  lat: number;
  lng: number;
};

/** A saved place: Home and Work once each, any number of others. */
export type SavedAddress = Place & {
  id: string;
  label: string;
  kind?: 'home' | 'work' | 'other';
};

export type QuoteRequest = {
  type: TripType;
  pickup: Place;
  dropoff?: Place;
  /** Places on the way, in order (max 5). Not for hourly trips. */
  stops?: Place[];
  pickupAt: string;
  returnAt?: string;
  hours?: number;
  passengers: number;
  suitcases: number;
  carryOns: number;
  childSeats: number;
  meetGreet: boolean;
  /** { bps: 1500 } = 15%, { amount: 2000 } = $20; leave out for no tip. */
  gratuity?: { bps: number } | { amount: number };
  /** What the customer typed; capitals and spaces do not matter. */
  promoCode?: string;
};

export type Price = {
  /** All amounts are integer cents. */
  lines: { code: string; label: string; quantity: number; amount: number }[];
  baseFare: number;
  subtotal: number;
  tax: number;
  gratuity: number;
  total: number;
};

export type QuoteOption = {
  vehicle: Vehicle;
  fit: 'ok' | 'luggage_warning' | 'too_small';
  booking: 'instant' | 'office_approval' | 'office_quote' | 'not_available';
  reasons: string[];
  price: Price | null;
  /**
   * Only when a code was sent. reason: promo_wrong_vehicle / promo_min_fare.
   * For "price on request", applied = the office price will get it.
   */
  promo?: { applied: boolean; reason: string | null } | null;
};

/** The quote's answer about the code (only when `promoCode` was sent). */
export type QuotePromo = {
  code: string;
  applied: boolean;
  /** e.g. "10% off (up to $25.00)". */
  description: string | null;
  error: { code: string; message: string } | null;
};

/** Code used on a booking and how much it took off (cents). */
export type BookingPromo = { code: string; discount: number };

export type Quote = {
  quoteId: string;
  expiresAt: string;
  distanceKm: number;
  durationMinutes: number;
  isEstimate: boolean;
  promo?: QuotePromo | null;
  crossBorder: boolean;
  /** Airport pickups found from the places: the Flight step is shown. */
  airport?: { pickup: boolean; returnPickup: boolean } | null;
  options: QuoteOption[];
};

/** How a booking is paid. Unknown values from a newer API are shown as is. */
export type BookingPaymentMethod = 'cash' | 'card' | 'in_car' | 'invoice';

/** Company invoice trips: the company that pays and its reference. */
export type BookingCompany = { name: string; reference: string | null };

export type FlightInfo = { airline: string | null; number: string };

export type BookingContact = { name: string; phone: string; email: string };

export type BookingStatus =
  | 'pending_approval'
  | 'awaiting_customer'
  | 'awaiting_payment'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'declined';

export type PaymentStatus =
  | 'none'
  | 'card_needed'
  | 'card_saved'
  | 'authorized'
  | 'paid'
  | 'partly_refunded'
  | 'refunded'
  | 'failed';

/** The office decides every payment rule; the app only follows `action`. */
export type BookingPayment = {
  method: BookingPaymentMethod;
  status: PaymentStatus;
  /** Cents, after refunds. */
  paid: number;
  refunded: number;
  card: string | null;
  action: 'pay' | 'add_card' | null;
  amountDue: number;
  payBy: string | null;
  error: string | null;
  /** Money given back to the card, newest first (empty for cash). */
  refunds?: BookingRefund[];
  /** A refund owed but not sent yet; null = none. */
  refundWaiting?: RefundWaiting | null;
  /** How long a refund takes to reach the card, e.g. "5–10 business days". */
  refundTime?: string | null;
};

export type BookingRefund = {
  /** Cents. */
  amount: number;
  status: 'pending' | 'succeeded' | 'failed';
  reason: string | null;
  at: string;
};

export type RefundWaiting = {
  /** Cents owed back, not sent yet. */
  amount: number;
  /** The refund starts by itself then. */
  startsAt: string | null;
  /** true: the office checks it first. */
  needsApproval: boolean;
};

/** Card trips: what cancelling now does to the card. null for cash trips. */
export type CancelMoney = {
  paid: number;
  held: number;
  keep: number;
  /** Cents given back to the card. */
  refund: number;
  /** Held cents let go (never taken). */
  release: number;
  /** Cents still taken from the saved card for the fee. */
  charge: number;
  card: string | null;
  /** false: the office checks each refund first. */
  automatic: boolean;
  refundStartsAt: string | null;
  refundDelayDays: number;
  refundTime: string;
};

/** What POST …/payment returns: everything the Stripe sheet needs. */
export type PaymentSheetData = {
  mode: 'payment' | 'setup';
  hold: boolean;
  clientSecret: string;
  paymentId: string;
  customerId: string;
  ephemeralKey: string;
  publishableKey: string;
  testMode: boolean;
  amount: number;
  currency: string;
  merchantName: string;
};

export type TimelineEvent = {
  type: string;
  by: 'customer' | 'office' | 'system';
  at: string;
  data?: { amount?: number; card?: string | null; at?: string } | null;
};

export type SavedCard = {
  id: string;
  label: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
};

/** Status of one car ride (a round trip has two). */
export type TripStatus =
  | 'scheduled'
  | 'assigned'
  | 'accepted'
  | 'on_the_way'
  | 'arrived'
  | 'on_board'
  | 'completed'
  | 'cancelled'
  | 'no_show';

/** Shown once the chauffeur has accepted (status accepted and later). */
export type TripChauffeur = {
  name: string;
  phone: string | null;
  photoUrl: string | null;
  rating: number | null;
};

/** One picture of the car. The links stop working after one to two days. */
export type TripCarPhoto = {
  kind: 'exterior' | 'interior' | 'sample';
  url: string;
  thumbUrl: string;
};

/** The real car that comes. */
export type TripCar = {
  make: string;
  model: string;
  colour: string;
  plate: string;
  year: number;
  /** What this car has inside, as the office wrote it. Can be empty. */
  facilities?: string[];
  /** sample = pictures of this kind of vehicle · none = no row. */
  photosOf?: 'this_car' | 'sample' | 'none';
  /** Outside first, then inside. Never save these links. */
  photos?: TripCarPhoto[];
};

/**
 * Card and company invoice trips: nothing to pay the chauffeur. null = show
 * nothing here (cash and pay in car use trips[].payInCar).
 */
export type PayChauffeur = {
  state: 'paid_online' | 'card_pending' | 'company_account' | 'pay_in_car';
  /** true: waiting time, tolls and parking are paid in cash. */
  extrasInCar: boolean;
};

/** Added after the trip (cents). */
export type TripCharges = {
  waitingMinutes: number;
  waitingFee: number;
  overtimeMinutes: number;
  overtimeFee: number;
  tolls: number;
  parking: number;
  noShowFee: number;
  total: number;
};

export type Trip = {
  id: string;
  /** 1 = there, 2 = the return. */
  leg: number;
  status: TripStatus;
  pickupAt: string;
  pickup: Place;
  stops?: Place[];
  dropoff: Place | null;
  flight: FlightInfo | null;
  chauffeur?: TripChauffeur | null;
  car?: TripCar | null;
  /** true while on_the_way, arrived or on_board: show the live map. */
  live?: boolean;
  /**
   * The office's pickup code ("4821"): show it big. null = no code is asked
   * or the passenger is already on board. Never decide it in the app.
   */
  pickupCode?: string | null;
  times?: {
    onTheWayAt: string | null;
    arrivedAt: string | null;
    onBoardAt: string | null;
    finishedAt: string | null;
  };
  charges?: TripCharges | null;
  /** Chat with the chauffeur (…/trips/{tripId}/chat). */
  chat?: TripChat | null;
  /** Show "How was your ride?"; stays true after rating, to change it. */
  canRate?: boolean;
  /** The customer's rating of this trip. */
  rating?: TripRating | null;
  /**
   * Cash and pay-in-car trips: cents to give the chauffeur on THIS leg
   * (0 = nothing on this leg). null for card and company invoice trips.
   * The office decides how a round trip is split: never split it here.
   */
  payInCar?: number | null;
  /**
   * The chauffeur marked the money received on this leg: "Paid ✓ $amount".
   * null = not paid yet (keep showing payInCar).
   */
  paidInCar?: {
    amount: number;
    methods: ('cash' | 'card_machine' | 'in_car')[];
    at: string;
  } | null;
};

/** open = messages can be sent; open false with messages > 0 = read only. */
export type TripChat = { open: boolean; unread: number; messages: number };

export type TripRating = {
  stars: number;
  comment: string | null;
  at: string;
};

export type TripChatMessage = {
  id: string;
  /** Order of the messages: the last one is sent as `after` and as read `seq`. */
  seq: number;
  sender: 'customer' | 'chauffeur';
  /** true = sent by this customer (right side). */
  mine: boolean;
  body: string;
  at: string;
};

export type TripChatThread = {
  /** false = read only: show the messages, hide the input. */
  open: boolean;
  closesAt: string | null;
  maxLength: number;
  unread: number;
  /** The chauffeur has read up to this seq: "Seen" under ours. */
  otherSeenSeq: number | null;
  messages: TripChatMessage[];
};

/** Firebase access to follow the car (POST …/bookings/{id}/live). */
export type LiveAccess = {
  token: string;
  databaseUrl: string;
  projectId: string;
  path: string;
  expiresAt: string;
};

/** The road of the live ride (GET …/bookings/{id}/route). Paths are encoded polylines. */
export type TripRoute = {
  path: string | null;
  stops?: { address: string; lat: number; lng: number }[];
  /** How many of the stops are finished. */
  stopsDone?: number;
  live: {
    /** stop = the next one: stops[stopsDone]. */
    to: 'pickup' | 'stop' | 'dropoff';
    path: string;
    km: number;
    minutes: number;
  } | null;
};

/** What the chauffeur app writes to Firebase. `at` is milliseconds. */
export type LivePosition = {
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
  at: number;
};

export type Booking = {
  id: string;
  number: string;
  status: BookingStatus;
  type: TripType;
  pickupAt: string;
  vehicle: Vehicle;
  hours: number | null;
  passengers: number;
  suitcases: number;
  carryOns: number;
  nameSign: string | null;
  notes: string | null;
  paymentMethod: BookingPaymentMethod;
  /** Company invoice trips only (null for other trips). */
  company?: BookingCompany | null;
  /** Older API answers may not have it yet. */
  payment?: BookingPayment | null;
  payChauffeur?: PayChauffeur | null;
  /** Only in trip details. */
  timeline?: TimelineEvent[];
  price: Price | null;
  /** Promo code used on this booking, or null. */
  promo?: BookingPromo | null;
  trips: Trip[];
  cancellation: {
    allowed: boolean;
    fee: number;
    freeUntil: string | null;
    /** Card trips: refund / release / charge if cancelled now. */
    money?: CancelMoney | null;
  };
  cancelled: { at: string; reason: string | null; fee: number } | null;
  /**
   * Cents the customer pays for the booking: price.total, less a cancelled
   * return, plus its fee. null until priced.
   */
  due?: number | null;
  returnTrip?: ReturnTripCancel | null;
  returnCancelled?: ReturnCancelled | null;
  /** true: show "Receipt" (GET …/{id}/receipt is the PDF). */
  receiptAvailable?: boolean;
};

/** Card trips: what cancelling only the return does to the card. */
export type ReturnCancelMoney = {
  paid: number;
  keep: number;
  /** Cents that go back to the card. */
  refund: number;
  card: string | null;
  /** false: the office checks the refund first. */
  automatic: boolean;
  refundStartsAt: string | null;
  refundDelayDays: number;
  refundTime: string;
};

/**
 * Round trips whose first leg has started or is done, while the return has
 * not started (section 11d-2). null otherwise.
 */
export type ReturnTripCancel = {
  /** true: "Cancel return trip". false: "call the office". */
  allowed: boolean;
  /** Cents of the price that the return trip is. */
  part: number;
  /** Fee if cancelled now (cents, 0 = free). Send it back on confirm. */
  fee: number;
  freeUntil: string | null;
  money?: ReturnCancelMoney | null;
};

/** The return trip was cancelled on its own. */
export type ReturnCancelled = {
  at: string;
  reason: string | null;
  part: number;
  fee: number;
  by: 'customer' | 'office';
};

export type TripTab = 'upcoming' | 'completed' | 'cancelled';
