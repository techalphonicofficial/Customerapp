/**
 * One car ride of a booking (a round trip has two): status, chauffeur, car,
 * times, after-trip charges and the live map (see /docs/customer, 11h).
 */
import React, { useState } from 'react';
import {
  Image,
  Linking,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import {
  formatDateTime,
  formatMoney,
  formatTime,
  resolveMediaUrl,
  toLocalTime,
} from '../api';
import type { PayChauffeur, Trip, TripStatus } from '../store';
import { CarPhoto, FacilityChips, PhotoViewer } from './carPhotos';
import LiveTripMap from './LiveTripMap';
import { BUTTON_MAX_FONT_SCALE, Button, COLORS } from './ui';

export const TRIP_STATUS_TEXT: Record<TripStatus, string> = {
  scheduled: 'We are choosing your chauffeur',
  assigned: 'We are choosing your chauffeur',
  accepted: 'Your chauffeur is confirmed',
  on_the_way: 'Your chauffeur is on the way',
  arrived: 'Your chauffeur has arrived',
  on_board: 'Enjoy your ride',
  completed: 'Trip finished',
  cancelled: 'Cancelled',
  no_show: 'Marked as no-show',
};

/** A leg that is over: no refresh, no map, no code. */
export const isLegFinished = (status: TripStatus) =>
  status === 'completed' || status === 'cancelled' || status === 'no_show';

/** The leg being driven, or the next one; the last one when all are over. */
export const currentLeg = (trips: Trip[]): Trip | null =>
  trips.find(leg => leg.live) ??
  trips.find(leg => !isLegFinished(leg.status)) ??
  trips[trips.length - 1] ??
  null;

/** How the passenger paid the chauffeur (trips[].paidInCar.methods). */
const PAID_METHOD_TEXT: Record<'cash' | 'card_machine' | 'in_car', string> = {
  cash: 'cash',
  card_machine: 'card machine',
  in_car: 'in the car',
};

const clock = (iso: string, timezone: string) => {
  const t = toLocalTime(new Date(iso), timezone);
  return formatTime(t.hour, t.minute);
};

/** "Black Cadillac Escalade · ABC 123" */
export const carText = (car: NonNullable<Trip['car']>) =>
  `${[car.colour, car.make, car.model].filter(Boolean).join(' ')} · ${
    car.plate
  }`;

const callPhone = (phone: string) =>
  Linking.openURL(`tel:${phone.replace(/[^+\d]/g, '')}`).catch(() => {});

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('');

/** The chauffeur's face (tap → larger); the first letters without a photo. */
const ChauffeurPhoto = ({
  name,
  photoUrl,
}: {
  name: string;
  photoUrl: string | null;
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const photo = resolveMediaUrl(photoUrl);
  if (!photo || photo === failedUrl) {
    return (
      <View style={[styles.avatar, styles.avatarEmpty]}>
        <Text style={styles.avatarText}>{initials(name)}</Text>
      </View>
    );
  }
  return (
    <>
      <TouchableOpacity
        onPress={() => setIsOpen(true)}
        activeOpacity={0.85}
        accessibilityRole="imagebutton"
        accessibilityLabel={`Photo of ${name}`}
      >
        <Image
          source={{ uri: photo }}
          style={styles.avatar}
          onError={() => setFailedUrl(photo)}
        />
      </TouchableOpacity>
      <PhotoViewer
        photos={[{ url: photo, label: name }]}
        startIndex={isOpen ? 0 : null}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
};

/**
 * Message and Call side by side. Message: chat.open → write; closed with
 * messages → "View messages" (read only). No call once this leg is over.
 */
const ContactRow = ({
  trip,
  onOpenChat,
  style,
}: {
  trip: Trip;
  onOpenChat?: (trip: Trip) => void;
  style?: StyleProp<ViewStyle>;
}) => {
  const chat = trip.chat;
  const canChat = Boolean(
    onOpenChat && chat && (chat.open || chat.messages > 0),
  );
  const phone = isLegFinished(trip.status) ? null : trip.chauffeur?.phone;
  if (!canChat && !phone) {
    return null;
  }
  const unread = chat?.unread ?? 0;
  const label = chat?.open ? 'Message' : 'View messages';
  return (
    <View style={[styles.contactRow, style]}>
      {canChat ? (
        <View style={styles.flex}>
          <Button
            variant="secondary"
            fullWidth
            label={label}
            onPress={() => onOpenChat?.(trip)}
            accessibilityLabel={
              unread > 0 ? `${label}, ${unread} unread` : label
            }
            icon={
              unread > 0 ? (
                <View style={styles.chatBadge}>
                  <Text
                    style={styles.chatBadgeText}
                    maxFontSizeMultiplier={BUTTON_MAX_FONT_SCALE}
                  >
                    {unread > 99 ? '99+' : unread}
                  </Text>
                </View>
              ) : undefined
            }
          />
        </View>
      ) : null}
      {phone ? (
        <View style={styles.flex}>
          <Button
            variant="dark"
            fullWidth
            label="Call"
            accessibilityLabel={`Call ${
              trip.chauffeur?.name ?? 'your chauffeur'
            }`}
            onPress={() => callPhone(phone)}
          />
        </View>
      ) : null}
    </View>
  );
};

/** Who and what is coming: face, car with its type and photo, message and call. */
const ChauffeurCard = ({
  trip,
  vehicleName,
  onOpenChat,
  onReload,
}: {
  trip: Trip;
  /** The booked type of car, e.g. "Luxury SUV". */
  vehicleName: string;
  onOpenChat?: (trip: Trip) => void;
  onReload: () => Promise<void> | void;
}) => {
  const chauffeur = trip.chauffeur;
  if (!chauffeur) {
    return null;
  }
  return (
    <View style={styles.chauffeur}>
      <View style={styles.chauffeurRow}>
        <ChauffeurPhoto name={chauffeur.name} photoUrl={chauffeur.photoUrl} />
        <View style={styles.flex}>
          <Text style={styles.label}>YOUR CHAUFFEUR</Text>
          <Text style={styles.name} numberOfLines={1}>
            {chauffeur.name}
            {chauffeur.rating !== null ? (
              <Text style={styles.rating}>
                {'  '}★ {chauffeur.rating.toFixed(1)}
              </Text>
            ) : null}
          </Text>
        </View>
      </View>
      <ContactRow trip={trip} onOpenChat={onOpenChat} />
      {trip.car ? (
        <View style={styles.carBlock}>
          <CarPhoto car={trip.car} onReload={onReload} />
          <View style={styles.carRow}>
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={2}>
                {[trip.car.colour, trip.car.make, trip.car.model]
                  .filter(Boolean)
                  .join(' ')}
              </Text>
              <Text style={styles.car}>{vehicleName}</Text>
            </View>
            <Text style={styles.plate}>{trip.car.plate}</Text>
          </View>
        </View>
      ) : null}
      <FacilityChips items={trip.car?.facilities} />
    </View>
  );
};

const ChargeRow = ({ label, amount }: { label: string; amount: number }) =>
  amount > 0 ? (
    <View style={styles.row}>
      <Text style={styles.rowText}>{label}</Text>
      <Text style={styles.rowText}>{formatMoney(amount)}</Text>
    </View>
  ) : null;

const Charges = ({ trip }: { trip: Trip }) => {
  const c = trip.charges;
  if (!c) {
    return null;
  }
  if (trip.status === 'no_show') {
    return c.noShowFee > 0 ? (
      <View style={styles.charges}>
        <ChargeRow label="No-show fee" amount={c.noShowFee} />
      </View>
    ) : null;
  }
  if (c.total <= 0) {
    return null;
  }
  return (
    <View style={styles.charges}>
      <Text style={styles.label}>AFTER THE TRIP</Text>
      <ChargeRow
        label={`Waiting${c.waitingMinutes ? ` (${c.waitingMinutes} min)` : ''}`}
        amount={c.waitingFee}
      />
      <ChargeRow
        label={`Extra time${
          c.overtimeMinutes ? ` (${c.overtimeMinutes} min)` : ''
        }`}
        amount={c.overtimeFee}
      />
      <ChargeRow label="Tolls" amount={c.tolls} />
      <ChargeRow label="Parking" amount={c.parking} />
      <ChargeRow label="No-show fee" amount={c.noShowFee} />
      <View style={[styles.row, styles.totalRow]}>
        <Text style={styles.total}>Extra charges</Text>
        <Text style={styles.total}>{formatMoney(c.total)}</Text>
      </View>
    </View>
  );
};

type TripLegCardProps = {
  bookingId: string;
  trip: Trip;
  /** The booked type of car, shown next to the car that comes. */
  vehicleName: string;
  /** More than one leg: show the date of each. */
  showDate: boolean;
  /** The booking is cancelled or declined: no ride status. */
  bookingClosed: boolean;
  timezone: string;
  /** Reload the booking (the trip stopped being live). */
  onReload: () => Promise<void> | void;
  /** Open the chat with the chauffeur of this leg. */
  onOpenChat?: (trip: Trip) => void;
};

const TripLegCard = ({
  bookingId,
  trip,
  vehicleName,
  showDate,
  bookingClosed,
  timezone,
  onReload,
  onOpenChat,
}: TripLegCardProps) => {
  const status = trip.status;
  const showStatus = !bookingClosed && Boolean(TRIP_STATUS_TEXT[status]);
  const times = trip.times;
  const timeText =
    status === 'on_the_way' && times?.onTheWayAt
      ? `On the way since ${clock(times.onTheWayAt, timezone)}`
      : status === 'arrived' && times?.arrivedAt
      ? `Arrived ${clock(times.arrivedAt, timezone)}`
      : status === 'on_board' && times?.onBoardAt
      ? `Picked up ${clock(times.onBoardAt, timezone)}`
      : (status === 'completed' || status === 'no_show') && times?.finishedAt
      ? `Finished ${clock(times.finishedAt, timezone)}`
      : null;
  // Cash and pay in car: what to give the chauffeur on this leg, as the API
  // sends it (a round trip may pay each leg, or all on the first one).
  const paid = status !== 'cancelled' ? trip.paidInCar ?? null : null;
  const payInCar =
    !paid &&
    !bookingClosed &&
    status !== 'cancelled' &&
    typeof trip.payInCar === 'number'
      ? trip.payInCar
      : null;

  return (
    <View style={styles.card}>
      {showDate ? (
        <Text style={styles.label}>
          {trip.leg === 2 ? 'RETURN · ' : ''}
          {formatDateTime(trip.pickupAt, timezone).toUpperCase()}
        </Text>
      ) : null}

      {showStatus ? (
        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusDot,
              trip.live && styles.statusDotLive,
              isLegFinished(status) && styles.statusDotDone,
            ]}
          />
          <View style={styles.flex}>
            <Text style={styles.status}>{TRIP_STATUS_TEXT[status]}</Text>
            {timeText ? <Text style={styles.meta}>{timeText}</Text> : null}
          </View>
        </View>
      ) : null}

      {trip.live && !bookingClosed ? (
        <View style={styles.mapSpace}>
          <LiveTripMap
            bookingId={bookingId}
            status={status}
            pickup={trip.pickup}
            dropoff={trip.dropoff}
            pickupAt={trip.pickupAt}
            onNotLive={onReload}
            renderFullInfo={close => (
              <View style={styles.fullInfo}>
                {trip.chauffeur ? (
                  <View style={styles.carRow}>
                    <View style={styles.flex}>
                      <Text style={styles.name} numberOfLines={1}>
                        {trip.chauffeur.name}
                      </Text>
                      {trip.car ? (
                        <Text style={styles.car} numberOfLines={1}>
                          {[trip.car.colour, trip.car.make, trip.car.model]
                            .filter(Boolean)
                            .join(' ')}
                        </Text>
                      ) : null}
                    </View>
                    {trip.car ? (
                      <Text style={styles.plate}>{trip.car.plate}</Text>
                    ) : null}
                  </View>
                ) : null}
                <Text style={styles.car} numberOfLines={2}>
                  {status === 'on_board' && trip.dropoff
                    ? `Drop-off: ${trip.dropoff.address}`
                    : `Pickup: ${trip.pickup.address}`}
                </Text>
                <ContactRow
                  trip={trip}
                  onOpenChat={
                    onOpenChat
                      ? chosen => {
                          close();
                          onOpenChat(chosen);
                        }
                      : undefined
                  }
                />
              </View>
            )}
          />
        </View>
      ) : null}

      {!bookingClosed && trip.chauffeur ? (
        <ChauffeurCard
          trip={trip}
          vehicleName={vehicleName}
          onOpenChat={onOpenChat}
          onReload={onReload}
        />
      ) : (
        <ContactRow
          trip={trip}
          onOpenChat={onOpenChat}
          style={styles.contact}
        />
      )}

      <Text style={styles.label}>FROM</Text>
      <Text style={styles.value}>{trip.pickup.address}</Text>
      {trip.dropoff ? (
        <>
          <Text style={styles.label}>TO</Text>
          <Text style={styles.value}>{trip.dropoff.address}</Text>
        </>
      ) : null}
      {trip.flight ? (
        <Text style={styles.value}>Flight {trip.flight.number}</Text>
      ) : null}

      {paid ? (
        <View style={[styles.payInCar, styles.paidInCar]}>
          <Text style={[styles.payInCarText, styles.paidInCarText]}>
            Paid ✓ {formatMoney(paid.amount)}
            {paid.methods.length
              ? ` · ${paid.methods.map(m => PAID_METHOD_TEXT[m]).join(' + ')}`
              : ''}
          </Text>
        </View>
      ) : null}

      {payInCar !== null ? (
        <View style={styles.payInCar}>
          <Text style={styles.payInCarText}>
            {payInCar > 0
              ? `Pay your chauffeur ${formatMoney(payInCar)} on this trip`
              : 'Nothing to pay on this trip'}
          </Text>
        </View>
      ) : null}

      <Charges trip={trip} />
    </View>
  );
};

const PAY_CHAUFFEUR_TEXT: Partial<Record<PayChauffeur['state'], string>> = {
  paid_online: 'Paid ✓  Nothing to pay the chauffeur',
  card_pending: 'Paying by card. Nothing to pay the chauffeur',
  company_account: 'Billed to your company. Nothing to pay the chauffeur',
};

/** Card and company trips: nothing to pay in the car (booking.payChauffeur). */
export const PayChauffeurCard = ({
  payChauffeur,
}: {
  payChauffeur?: PayChauffeur | null;
}) => {
  const text = payChauffeur ? PAY_CHAUFFEUR_TEXT[payChauffeur.state] : null;
  if (!payChauffeur || !text) {
    return null;
  }
  return (
    <View style={styles.nothingToPay} accessible>
      <Text style={styles.nothingToPayText}>{text}</Text>
      {payChauffeur.extrasInCar ? (
        <Text style={styles.nothingToPayHint}>
          Waiting time, tolls and parking are paid to the chauffeur in cash.
        </Text>
      ) : null}
    </View>
  );
};

/** "Your pickup code" — the chauffeur needs it to start the ride. */
export const PickupCodeCard = ({ code }: { code: string }) => (
  <View
    style={styles.code}
    accessible
    accessibilityLabel={`Your pickup code ${code.split('').join(' ')}`}
  >
    <Text style={styles.codeTitle}>Your pickup code</Text>
    <Text style={styles.codeDigits} selectable>
      {code.split('').join(' ')}
    </Text>
    <Text style={styles.codeText}>
      Tell this code to your chauffeur when you get in the car.
    </Text>
  </View>
);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 16,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
    marginBottom: 3,
  },
  value: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 10,
  },
  meta: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  payInCar: {
    backgroundColor: COLORS.brandTint,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  payInCarText: { fontSize: 14.5, fontWeight: '700', color: COLORS.ink },
  paidInCar: { backgroundColor: COLORS.card, borderColor: COLORS.success },
  paidInCarText: { color: COLORS.success },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
    marginBottom: 14,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.gold,
  },
  statusDotLive: { backgroundColor: COLORS.success },
  statusDotDone: { backgroundColor: COLORS.placeholder },
  status: { fontSize: 16, fontWeight: '700', color: COLORS.ink },
  mapSpace: { marginBottom: 14 },
  nothingToPay: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.success,
    backgroundColor: '#E7F6EC',
    padding: 16,
    gap: 4,
  },
  nothingToPayText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: COLORS.success,
  },
  nothingToPayHint: { fontSize: 13.5, lineHeight: 19, color: COLORS.text },
  chauffeurRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chauffeur: {
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: COLORS.fill,
    marginBottom: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.line,
  },
  avatarEmpty: {
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '700', color: COLORS.goldLight },
  name: { fontSize: 16, fontWeight: '700', color: COLORS.ink },
  rating: { fontSize: 13.5, fontWeight: '600', color: COLORS.brandDark },
  car: { fontSize: 13, color: COLORS.text, marginTop: 2 },
  contact: { marginBottom: 14 },
  contactRow: { flexDirection: 'row', gap: 10 },
  fullInfo: { padding: 14, gap: 10 },
  carBlock: { gap: 10 },
  carRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  plate: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.line,
    overflow: 'hidden',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: COLORS.ink,
    backgroundColor: COLORS.card,
  },
  chatBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBadgeText: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  charges: {
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    paddingTop: 12,
    marginTop: 2,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 3,
  },
  rowText: { flexShrink: 1, fontSize: 14, color: COLORS.text },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    marginTop: 6,
    paddingTop: 10,
  },
  total: { fontSize: 15, fontWeight: '700', color: COLORS.ink },
  code: {
    backgroundColor: COLORS.brand,
    borderRadius: 22,
    paddingVertical: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  codeTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.gold,
    textTransform: 'uppercase',
  },
  codeDigits: {
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: 6,
    color: '#FFFFFF',
    marginVertical: 8,
    fontVariant: ['tabular-nums'],
  },
  codeText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: '#D9D4CA',
    textAlign: 'center',
  },
});

export default TripLegCard;
