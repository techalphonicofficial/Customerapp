// Profile → Saved places: Home, Work and any other place the customer uses.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Place, SavedAddress, useProfileStore } from '../../store';
import PlaceSearchScreen, { PickedPlace } from '../PlaceSearchScreen';
import {
  BottomSheet,
  Button,
  ButtonRow,
  Chip,
  COLORS,
  ErrorCard,
  PageTransition,
  Skeleton,
  useKeyboardSpace,
} from '../ui';
import {
  Divider,
  Group,
  Message,
  Note,
  ProfilePage,
  profileStyles,
  Row,
} from './parts';

type Kind = 'home' | 'work' | 'other';

const KIND_LABELS: Record<Kind, string> = {
  home: 'Home',
  work: 'Work',
  other: 'Other',
};

/** The place being added (id null) or edited. */
type Draft = {
  id: string | null;
  original: SavedAddress | null;
  place: Place;
  kind: Kind;
  /** The typed label; Home and Work use their own name. */
  otherLabel: string;
};

const kindOf = (place: SavedAddress): Kind => place.kind ?? 'other';

const labelOf = (draft: Draft) =>
  draft.kind === 'other' ? draft.otherLabel.trim() : KIND_LABELS[draft.kind];

const toPlace = (place: Place): Place => ({
  address: place.address,
  lat: place.lat,
  lng: place.lng,
  country: place.country ?? 'CA',
});

const SavedPlacesPage = ({ onBack }: { onBack: () => void }) => {
  const places = useProfileStore(state => state.places);
  const fetchPlaces = useProfileStore(state => state.fetchPlaces);
  const addPlace = useProfileStore(state => state.addPlace);
  const updatePlace = useProfileStore(state => state.updatePlace);
  const removePlace = useProfileStore(state => state.removePlace);
  const keyboardSpace = useKeyboardSpace();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [sheetError, setSheetError] = useState('');

  useEffect(() => {
    fetchPlaces();
  }, [fetchPlaces]);

  /** Home and Work can be saved once each. */
  const isTaken = (kind: Kind, exceptId: string | null) =>
    kind !== 'other' &&
    places.data.some(place => place.kind === kind && place.id !== exceptId);

  const openAdd = () => {
    setDraft(null);
    setSheetError('');
    setSearching(true);
  };

  const openEdit = (place: SavedAddress) => {
    const kind = kindOf(place);
    setSheetError('');
    setDraft({
      id: place.id,
      original: place,
      place: toPlace(place),
      kind,
      otherLabel: kind === 'other' ? place.label : '',
    });
  };

  const handlePicked = (picked: PickedPlace) => {
    setSearching(false);
    setSheetError('');
    const place = toPlace(picked);
    setDraft(current => {
      if (current) {
        return { ...current, place };
      }
      const kind: Kind = !isTaken('home', null)
        ? 'home'
        : !isTaken('work', null)
        ? 'work'
        : 'other';
      return { id: null, original: null, place, kind, otherLabel: '' };
    });
  };

  const closeSheet = () => {
    if (!saving && !removing) {
      setDraft(null);
    }
  };

  const showFailure = (result: { code: string | null; message: string }) => {
    if (result.code === 'kind_taken' && draft && draft.kind !== 'other') {
      setSheetError(
        `You already saved a ${
          KIND_LABELS[draft.kind]
        }. Edit that one instead.`,
      );
    } else {
      setSheetError(result.message);
    }
  };

  const handleSave = async () => {
    if (!draft) {
      return;
    }
    const label = labelOf(draft);
    if (!label) {
      setSheetError('Please give this place a name.');
      return;
    }
    setSheetError('');

    const { original } = draft;
    let patch: Parameters<typeof updatePlace>[1] = {};
    if (original) {
      if (draft.kind !== kindOf(original)) {
        patch.kind = draft.kind;
      }
      if (label !== original.label) {
        patch.label = label;
      }
      const before = toPlace(original);
      const moved =
        draft.place.address !== before.address ||
        draft.place.lat !== before.lat ||
        draft.place.lng !== before.lng ||
        draft.place.country !== before.country;
      if (moved) {
        // A new address needs all four place fields.
        patch = { ...patch, ...draft.place };
      }
      if (Object.keys(patch).length === 0) {
        setDraft(null);
        return;
      }
    }

    setSaving(true);
    const result = original
      ? await updatePlace(original.id, patch)
      : await addPlace({
          ...draft.place,
          country: draft.place.country ?? 'CA',
          kind: draft.kind,
          label,
        });
    setSaving(false);
    if (result.ok) {
      setDraft(null);
    } else {
      showFailure(result);
    }
  };

  const handleRemove = async () => {
    if (!draft?.id) {
      return;
    }
    setSheetError('');
    setRemoving(true);
    const result = await removePlace(draft.id);
    setRemoving(false);
    if (result.ok) {
      setDraft(null);
    } else {
      showFailure(result);
    }
  };

  const showSkeleton = places.isLoading && places.data.length === 0;

  return (
    <View style={styles.root}>
      <ProfilePage
        title="Saved places"
        eyebrow="Profile"
        onBack={onBack}
        refreshing={places.isLoading && places.data.length > 0}
        onRefresh={fetchPlaces}
      >
        {places.error ? (
          <ErrorCard message={places.error} onAction={fetchPlaces} />
        ) : null}
        {showSkeleton ? (
          <>
            <Skeleton style={styles.skeleton} />
            <Skeleton style={styles.skeleton} />
          </>
        ) : places.data.length > 0 ? (
          <Group>
            {places.data.map((place, index) => (
              <React.Fragment key={place.id}>
                {index > 0 ? <Divider /> : null}
                <Row
                  title={
                    place.kind === 'home' || place.kind === 'work'
                      ? KIND_LABELS[place.kind]
                      : place.label
                  }
                  subtitle={place.address}
                  onPress={() => openEdit(place)}
                />
              </React.Fragment>
            ))}
          </Group>
        ) : !places.error ? (
          <Note>
            No saved places yet. Save Home, Work or any place you go often.
          </Note>
        ) : null}
        <Button
          fullWidth
          label="Add place"
          onPress={openAdd}
          style={styles.addButton}
        />
      </ProfilePage>

      <BottomSheet
        scroll
        visible={draft !== null && !searching}
        onBack={closeSheet}
      >
        {draft ? (
          <View style={[styles.sheetBody, { marginBottom: keyboardSpace }]}>
            <Text style={styles.sheetTitle}>
              {draft.id ? 'Edit place' : 'Save place'}
            </Text>
            <View style={styles.addressRow}>
              <Text style={styles.address} numberOfLines={2}>
                {draft.place.address}
              </Text>
              <Button
                variant="text"
                size="sm"
                style={styles.changeAddress}
                label="Change address"
                onPress={() => setSearching(true)}
              />
            </View>

            <View style={profileStyles.chips}>
              {(['home', 'work', 'other'] as Kind[]).map(kind => {
                const taken = isTaken(kind, draft.id);
                return (
                  <View
                    key={kind}
                    style={taken && styles.chipDisabled}
                    pointerEvents={taken ? 'none' : 'auto'}
                    accessibilityState={{ disabled: taken }}
                  >
                    <Chip
                      label={KIND_LABELS[kind]}
                      selected={draft.kind === kind}
                      onPress={() => {
                        setSheetError('');
                        setDraft({ ...draft, kind });
                      }}
                    />
                  </View>
                );
              })}
            </View>

            {draft.kind === 'other' ? (
              <View>
                <Text style={profileStyles.label}>NAME</Text>
                <TextInput
                  style={profileStyles.input}
                  value={draft.otherLabel}
                  onChangeText={otherLabel =>
                    setDraft({ ...draft, otherLabel })
                  }
                  placeholder="e.g. Gym, Mom's place"
                  placeholderTextColor={COLORS.placeholder}
                  accessibilityLabel="Name"
                  maxLength={60}
                />
              </View>
            ) : null}

            <Message text={sheetError} tone="error" />
            <ButtonRow style={styles.sheetActions}>
              {draft.id ? (
                <Button
                  variant="text"
                  tone="danger"
                  fullWidth
                  label="Remove"
                  loading={removing}
                  disabled={saving}
                  onPress={handleRemove}
                />
              ) : null}
              <Button
                fullWidth
                label="Save"
                loading={saving}
                disabled={removing}
                onPress={handleSave}
              />
            </ButtonRow>
          </View>
        ) : null}
      </BottomSheet>

      <PageTransition visible={searching} onBack={() => setSearching(false)}>
        <PlaceSearchScreen
          title={draft ? 'Change address' : 'Add place'}
          onSelect={handlePicked}
          onBack={() => setSearching(false)}
        />
      </PageTransition>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  skeleton: { height: 64, borderRadius: 20 },
  addButton: { marginTop: 8 },
  sheetBody: { gap: 14 },
  sheetTitle: { fontSize: 19, fontWeight: '700', color: COLORS.ink },
  addressRow: { gap: 6 },
  address: { fontSize: 15, lineHeight: 21, color: COLORS.text },
  chipDisabled: { opacity: 0.4 },
  // Text button: its padding lines up with the address above.
  changeAddress: { marginLeft: -12 },
  sheetActions: { marginTop: 10 },
});

export default SavedPlacesPage;
