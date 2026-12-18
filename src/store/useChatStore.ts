import { create } from 'zustand';
import { formatDateTime, formatMoney } from '../api';
import { AppConfig, useAppConfigStore } from './useAppConfigStore';
import { useAuthStore } from './useAuthStore';
import { useTripsStore } from './useTripsStore';

export type ChatAction =
  | { type: 'book' | 'trips' | 'sign_in' | 'call' | 'email' }
  | { type: 'open_trip'; tripId: string };

export type ChatMessage = {
  id: number;
  from: 'customer' | 'helper';
  text: string;
  actions: ChatAction[];
};

type Answer = { text: string; actions: ChatAction[] };
type Topic = {
  words: RegExp;
  answer: 'next_trip' | ((c: AppConfig) => Answer);
};

const reply = (
  text: string,
  ...types: ('book' | 'trips' | 'call' | 'email')[]
) => ({
  text,
  actions: types.map(type => ({ type })),
});

export const CHAT_SUGGESTIONS = [
  'When is my next trip?',
  'How do I book a ride?',
  'What does a ride cost?',
  'Can I cancel my trip?',
  'How does airport pickup work?',
  'Talk to the office',
];

// The first topic that matches wins, so the urgent ones come first.
const TOPICS: Topic[] = [
  {
    words: /emergency|accident|unsafe|police|ambulance/,
    answer: () =>
      reply(
        'If anyone is in danger, call 911 first. Then call our office so we can help.',
        'call',
      ),
  },
  {
    words:
      /(where|when|find|contact|call|late|waiting).*(driver|chauffeur)|(driver|chauffeur|car).*(late|where|not (here|come)|missing)|running late|flight.*(delay|late|cancel)/,
    answer: () =>
      reply(
        'For a trip that is about to start, please call the office. They can reach your chauffeur right away.',
        'call',
      ),
  },
  {
    words: /\b(lost|forgot|left)\b/,
    answer: () =>
      reply(
        'Left something in the car? Call the office with your trip number and they will check with your chauffeur.',
        'call',
        'email',
      ),
  },
  {
    words:
      /\b(human|person|agent|office|someone|support|complain\w*|complaint|refund\w*)\b|talk to|speak to|call me/,
    answer: () =>
      reply(
        'Our office can help you. Call them, or send an email and your question will already be written in it.',
        'call',
        'email',
      ),
  },
  {
    words: /\b(receipt|invoice|bill)\b/,
    answer: () =>
      reply(
        'Please ask the office for a receipt and give them your trip number.',
        'email',
        'trips',
      ),
  },
  {
    words:
      /\b(change|modify|edit|reschedule|move)\b.*\b(trip|booking|ride|time|date|address|pickup|vehicle)\b/,
    answer: () =>
      reply(
        'The office can change your trip. Call them with your trip number.',
        'call',
        'trips',
      ),
  },
  {
    words: /cancel/,
    answer: c =>
      reply(
        `${
          c.booking.termsText ||
          'Please ask the office for our cancellation policy.'
        }\n\nTo cancel, open the trip in My Journeys. You see the fee before you agree.`,
        'trips',
      ),
  },
  {
    words:
      /\b(my|next|upcoming)\b.*\b(trips?|rides?|bookings?|journeys?|reservations?)\b|booking status/,
    answer: 'next_trip',
  },
  {
    words: /\b(code|otp|log ?in|sign ?in|password|verify)\b/,
    answer: () =>
      reply(
        'We send a code to your phone or email when you sign in. If it does not arrive, check the number or address and send it again. Still stuck? Call us.',
        'call',
      ),
  },
  {
    words: /child|baby|infant|toddler|booster|kids?\b/,
    answer: c =>
      reply(
        `You can add infant, toddler and booster seats when you review your trip. Each seat is ${formatMoney(
          c.booking.childSeatFee,
        )}, with up to ${c.booking.maxChildSeats} seats per trip.`,
        'book',
      ),
  },
  {
    words: /meet (and|&) greet|airport|flight|terminal|pearson|yyz/,
    answer: c =>
      reply(
        `Choose an airport as your pickup and add your flight number when you review your trip. For ${formatMoney(
          c.booking.meetGreetFee,
        )} you can add Meet & Greet: your chauffeur waits at arrivals with your name.`,
        'book',
      ),
  },
  {
    words: /\b(tip|tips|gratuity)\b/,
    answer: c =>
      reply(
        `You can add a tip of ${c.booking.gratuityOptions.join(
          '%, ',
        )}% or no tip. You choose when you review your trip.`,
      ),
  },
  {
    words: /\b(pay|paying|payment|cash|credit|debit|card)\b/,
    answer: c =>
      reply(`You can pay by ${c.booking.paymentMethods.join(' or ')}.`),
  },
  {
    words: /hourly|by the hour|per hour|full day/,
    answer: c =>
      reply(
        `Yes, you can keep a chauffeur by the hour. The minimum is ${c.booking.hourlyMinimumHours} hours.`,
        'book',
      ),
  },
  {
    words: /price|cost|fare|how much|rate|quote|hst|tax|expensive|charge|kitna/,
    answer: c =>
      reply(
        `Enter your trip and you see the price of each vehicle in ${c.currency}, with tax and every fee, before you book.`,
        'book',
      ),
  },
  {
    words: /advance|notice|last minute|how (soon|early)|right now|today/,
    answer: c =>
      reply(
        `Please book at least ${
          Math.round(c.booking.minNoticeMinutes / 6) / 10
        } hours before pickup, and up to ${
          c.booking.maxAdvanceDays
        } days ahead. Need a car sooner, or going to the United States? Call us.`,
        'book',
        'call',
      ),
  },
  {
    words:
      /niagara|ottawa|montreal|buffalo|city.to.city|area|where do you|cover/,
    answer: () =>
      reply(
        'We drive across the Greater Toronto Area, Niagara-on-the-Lake, Ottawa and between cities. Not sure about a place? Ask the office.',
        'book',
        'call',
      ),
  },
  {
    words:
      /luggage|bags?\b|suitcase|vehicle|suv|sedan|\bvan\b|passenger|\bcars?\b|seats?\b/,
    answer: () =>
      reply(
        'We have sedans, SUVs, vans and luxury cars. Tell us how many people and bags you have, and we show which vehicles fit.',
        'book',
      ),
  },
  {
    words: /\bbook|ride|reserve|\btrip\b/,
    answer: () =>
      reply(
        'Choose your pickup, drop-off and time. Pick a vehicle, check the price, then slide to book.',
        'book',
      ),
  },
  {
    words: /thank|thanks|shukriya|dhanyavad/,
    answer: () => reply('You are welcome! Anything else?'),
  },
  {
    words: /^(hi+|hello|hey|namaste|good (morning|afternoon|evening))\b/,
    answer: () => reply('Hello! What can I help you with?'),
  },
];

/** A ready answer, or `next_trip` when the trips must be loaded first. */
export const findAnswer = (
  question: string,
  config: AppConfig,
): Answer | 'next_trip' => {
  const text = question.trim().toLowerCase();
  const topic = TOPICS.find(item => item.words.test(text));
  if (!topic) {
    return reply(
      'Sorry, I do not have an answer to that. Our office can help you.',
      'call',
      'email',
    );
  }
  return topic.answer === 'next_trip' ? 'next_trip' : topic.answer(config);
};

const nextTripAnswer = async (config: AppConfig): Promise<Answer> => {
  await useTripsStore.getState().fetchTrips('upcoming');
  const { items, error, isLoaded } = useTripsStore.getState().lists.upcoming;
  if (error || !isLoaded) {
    return reply('I could not load your trips. Please try again.', 'trips');
  }
  const next = [...items]
    .filter(trip => new Date(trip.pickupAt).getTime() > Date.now())
    .sort((a, b) => Date.parse(a.pickupAt) - Date.parse(b.pickupAt))[0];
  if (next) {
    return {
      text: `Your next trip is ${next.number}, ${formatDateTime(
        next.pickupAt,
        config.timezone,
      )}.\nPickup: ${next.trips[0]?.pickup.address ?? 'see the trip'}`,
      actions: [{ type: 'open_trip', tripId: next.id }, { type: 'trips' }],
    };
  }
  return useAuthStore.getState().isAuthenticated
    ? reply('You have no upcoming trips.', 'book')
    : { text: 'Sign in to see your trips.', actions: [{ type: 'sign_in' }] };
};

type ChatStoreState = {
  messages: ChatMessage[];
  isReplying: boolean;
  ask: (question: string) => Promise<void>;
  clear: () => void;
};

const THINKING_MS = 700;
let nextId = 1;
// Bumped by clear so an answer already on its way is dropped.
let generation = 0;

export const useChatStore = create<ChatStoreState>((set, get) => {
  const add = (from: ChatMessage['from'], answer: Answer) =>
    set(state => ({
      messages: [...state.messages, { id: nextId++, from, ...answer }],
    }));

  return {
    messages: [],
    isReplying: false,

    ask: async question => {
      const text = question.trim();
      if (!text || get().isReplying) {
        return;
      }
      const startedIn = generation;
      add('customer', { text, actions: [] });
      set({ isReplying: true });
      const { config } = useAppConfigStore.getState();
      const found = findAnswer(text, config);
      const [answer] = await Promise.all([
        found === 'next_trip' ? nextTripAnswer(config) : found,
        new Promise<void>(resolve => setTimeout(() => resolve(), THINKING_MS)),
      ]);
      if (startedIn === generation) {
        add('helper', answer);
        set({ isReplying: false });
      }
    },

    clear: () => {
      generation += 1;
      set({ messages: [], isReplying: false });
    },
  };
});

// Never show one account's chat to another account.
useAuthStore.subscribe((state, previous) => {
  if (state.account?.id !== previous.account?.id) {
    useChatStore.getState().clear();
  }
});
