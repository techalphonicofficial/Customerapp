/** A flight: first the airline (list with search), then its number. */
import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, PageHeader, useKeyboardSpace } from '../ui';
import { airlineCode, findAirlines } from './airlines';
import { Field, styles as shared } from './shared';

const AirlineField = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (airline: string) => void;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardSpace();
  const code = airlineCode(value);
  const typed = query.trim();
  const found = isOpen ? findAirlines(query) : [];

  const close = () => {
    setIsOpen(false);
    setQuery('');
  };

  const choose = (airline: string) => {
    onChange(airline);
    close();
  };
  const row = (
    key: string,
    name: string,
    side: string,
    onPress: () => void,
  ) => (
    <TouchableOpacity
      key={key}
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={name}
    >
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.code}>{side}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={shared.field}>
      <Text style={shared.fieldLabel}>{label}</Text>
      <TouchableOpacity
        style={[shared.input, styles.box]}
        onPress={() => setIsOpen(true)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || 'not chosen'}`}
      >
        <Text
          style={[styles.value, !value && styles.placeholder]}
          numberOfLines={1}
        >
          {value ? (code ? `${value} · ${code}` : value) : 'Choose the airline'}
        </Text>
        <View style={styles.arrow} />
      </TouchableOpacity>
      {/* A page of its own: the keyboard never covers what is found. */}
      <Modal
        visible={isOpen}
        animationType="slide"
        onRequestClose={close}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <View style={[styles.page, { paddingBottom: keyboard }]}>
          <PageHeader title="Choose the airline" onBack={close} />
          <TextInput
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            placeholder="Search airline or code"
            placeholderTextColor={COLORS.placeholder}
            autoCorrect={false}
            maxLength={80}
            accessibilityLabel="Search airline"
          />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
          >
            {value && !typed
              ? row('clear', 'No airline', '✕', () => choose(''))
              : null}
            {found.map(airline =>
              row(airline.code, airline.name, airline.code, () =>
                choose(airline.name),
              ),
            )}
            {typed && !airlineCode(typed)
              ? row('other', `Use "${typed}"`, '+', () => choose(typed))
              : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const FlightFields = ({
  prefix = '',
  required = false,
  airline,
  number,
  onChange,
}: {
  /** "Return" → "Return airline", "Return flight number". */
  prefix?: string;
  required?: boolean;
  airline: string;
  number: string;
  onChange: (flight: { airline?: string; number?: string }) => void;
}) => {
  const named = (text: string) =>
    prefix ? `${prefix} ${text.toLowerCase()}` : text;
  const code = airlineCode(airline);
  return (
    <>
      <AirlineField
        label={named('Airline')}
        value={airline}
        onChange={value => onChange({ airline: value })}
      />
      <Field
        label={`${named('Flight number')}${required ? '' : ' (optional)'}`}
        value={number}
        onChangeText={value => onChange({ number: value })}
        placeholder={`${code ?? 'AC'} 123`}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
      />
    </>
  );
};

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  value: { flex: 1, fontSize: 15, color: COLORS.ink },
  placeholder: { color: COLORS.placeholder },
  arrow: {
    width: 9,
    height: 9,
    marginTop: -5,
    marginRight: 4,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: COLORS.brandDark,
    transform: [{ rotate: '45deg' }],
  },
  page: { flex: 1, backgroundColor: COLORS.page },
  search: {
    height: 52,
    margin: 18,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.brandBorder,
    backgroundColor: COLORS.card,
    fontSize: 15,
    color: COLORS.ink,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    marginHorizontal: 18,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  name: { flex: 1, fontSize: 15, color: COLORS.ink },
  code: { fontSize: 13, fontWeight: '700', color: COLORS.brandDark },
});

export default FlightFields;
