/**
 * "How was your ride?": 1–5 stars and an optional comment for one trip leg
 * (see /docs/customer, 11j). The server decides when rating is allowed
 * (trip.canRate); sending again while it is allowed replaces the rating.
 */
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { ApiError } from '../api';
import { Trip, TripRating, useTripsStore } from '../store';
import { Button, COLORS } from './ui';

const COMMENT_MAX = 1000;

/** Five stars; tappable when `onChange` is given. */
export const Stars = ({
  stars,
  size = 30,
  onChange,
}: {
  stars: number;
  size?: number;
  onChange?: (stars: number) => void;
}) => (
  <View
    style={styles.stars}
    accessible={!onChange}
    accessibilityLabel={!onChange ? `${stars} out of 5 stars` : undefined}
  >
    {[1, 2, 3, 4, 5].map(value => {
      const star = (
        <Text
          style={[
            styles.star,
            { fontSize: size, lineHeight: size * 1.2 },
            value <= stars && styles.starOn,
          ]}
        >
          ★
        </Text>
      );
      return onChange ? (
        <TouchableOpacity
          key={value}
          onPress={() => onChange(value)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${value} star${value === 1 ? '' : 's'}`}
          accessibilityState={{ selected: value === stars }}
        >
          {star}
        </TouchableOpacity>
      ) : (
        <View key={value}>{star}</View>
      );
    })}
  </View>
);

type RatingFormProps = {
  bookingId: string;
  tripId: string;
  /** The rating to change, if there is one. */
  initial?: TripRating | null;
  onRated: (rating: TripRating) => void;
  /** 409 rating_closed: too late; the trip is reloaded and the box hidden. */
  onClosed: () => void;
};

/** Stars + comment + Send. */
export const RatingForm = ({
  bookingId,
  tripId,
  initial,
  onRated,
  onClosed,
}: RatingFormProps) => {
  const rateTrip = useTripsStore(state => state.rateTrip);
  const [stars, setStars] = useState(initial?.stars ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? '');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');

  const handleSend = async () => {
    if (stars < 1) {
      return;
    }
    setIsSending(true);
    setError('');
    try {
      const rating = await rateTrip(
        bookingId,
        tripId,
        stars,
        comment.trim() || null,
      );
      onRated(rating);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === 'rating_closed') {
        onClosed();
        return;
      }
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not send your rating. Try again.',
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <View>
      <Stars stars={stars} size={36} onChange={setStars} />
      <TextInput
        style={styles.comment}
        value={comment}
        onChangeText={setComment}
        placeholder="Tell us more (optional)"
        placeholderTextColor={COLORS.placeholder}
        multiline
        maxLength={COMMENT_MAX}
        accessibilityLabel="Comment"
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label="Send rating"
        fullWidth
        loading={isSending}
        disabled={stars < 1}
        onPress={handleSend}
      />
    </View>
  );
};

type TripRatingCardProps = {
  bookingId: string;
  trip: Trip;
  /** Reload the booking (after rating, or 409 rating_closed). */
  onReload: () => void;
};

/**
 * On the trip screen, for a finished leg:
 * canRate and no rating → the form · rated and canRate → stars + "Change" ·
 * canRate false → the stars if rated, otherwise nothing.
 */
export const TripRatingCard = ({
  bookingId,
  trip,
  onReload,
}: TripRatingCardProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [thanked, setThanked] = useState(false);
  const rating = trip.rating ?? null;
  const canRate = trip.canRate === true;

  if (!canRate && !rating) {
    return null;
  }

  const handleRated = () => {
    setIsEditing(false);
    setThanked(true);
    onReload();
  };

  const handleClosed = () => {
    setIsEditing(false);
    onReload();
  };

  if (canRate && (!rating || isEditing)) {
    return (
      <View style={styles.box}>
        <Text style={styles.title}>How was your ride?</Text>
        <Text style={styles.text}>Rate your chauffeur and the car.</Text>
        <RatingForm
          bookingId={bookingId}
          tripId={trip.id}
          initial={rating}
          onRated={handleRated}
          onClosed={handleClosed}
        />
        {isEditing ? (
          <Button
            variant="text"
            style={styles.link}
            label="Never mind"
            onPress={() => setIsEditing(false)}
          />
        ) : null}
      </View>
    );
  }

  if (!rating) {
    return null;
  }

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={styles.label}>
            {thanked ? 'THANK YOU' : 'YOUR RATING'}
          </Text>
          <Stars stars={rating.stars} size={22} />
        </View>
        {canRate ? (
          <Button
            variant="text"
            size="sm"
            label="Change"
            accessibilityLabel="Change your rating"
            onPress={() => {
              setThanked(false);
              setIsEditing(true);
            }}
          />
        ) : null}
      </View>
      {rating.comment ? (
        <Text style={styles.commentText}>“{rating.comment}”</Text>
      ) : null}
    </View>
  );
};

/** Inside the sheet opened from the "trip finished" push. */
export const RatingSheetBody = ({
  bookingId,
  trip,
  onDone,
  onReload,
}: {
  bookingId: string;
  trip: Trip;
  onDone: () => void;
  onReload: () => void;
}) => {
  const [thanked, setThanked] = useState(false);
  if (thanked) {
    return (
      <View style={styles.thanks}>
        <Text style={styles.title}>Thank you</Text>
        <Text style={styles.text}>
          Your rating helps us keep every ride great.
        </Text>
        <Button label="Done" fullWidth onPress={onDone} />
      </View>
    );
  }
  return (
    <View>
      <Text style={styles.title}>How was your ride?</Text>
      <Text style={styles.text}>Rate your chauffeur and the car.</Text>
      <RatingForm
        bookingId={bookingId}
        tripId={trip.id}
        initial={trip.rating}
        onRated={() => {
          setThanked(true);
          onReload();
        }}
        onClosed={() => {
          onReload();
          onDone();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    padding: 16,
  },
  title: { fontSize: 19, fontWeight: '700', color: COLORS.ink },
  text: { fontSize: 14, color: COLORS.muted, marginTop: 4, marginBottom: 12 },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.muted,
    marginBottom: 3,
  },
  stars: { flexDirection: 'row', gap: 6 },
  star: { color: COLORS.line },
  starOn: { color: COLORS.gold },
  comment: {
    minHeight: 84,
    maxHeight: 160,
    marginTop: 12,
    marginBottom: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.page,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 15,
    color: COLORS.ink,
    textAlignVertical: 'top',
  },
  error: { fontSize: 13.5, color: COLORS.error, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  link: { alignSelf: 'center', marginTop: 12 },
  commentText: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text,
    marginTop: 10,
  },
  thanks: { gap: 12, paddingVertical: 6 },
});
