/** Passengers and luggage, on the same page as the date and time. */
import React from 'react';
import { View } from 'react-native';
import { Stepper } from '../ui';
import { Draft, SectionTitle, styles as shared, UpdateDraft } from './shared';

const WhoFields = ({
  draft,
  update,
}: {
  draft: Draft;
  update: UpdateDraft;
}) => (
  <>
    <SectionTitle>Passengers and luggage</SectionTitle>
    <View style={shared.card}>
      <Stepper
        label="Passengers"
        value={draft.passengers}
        min={1}
        max={60}
        onChange={passengers => update({ passengers })}
      />
      <View style={shared.divider} />
      <Stepper
        label="Suitcases"
        hint="Checked-size bags"
        value={draft.suitcases}
        min={0}
        max={60}
        onChange={suitcases => update({ suitcases })}
      />
      <View style={shared.divider} />
      <Stepper
        label="Carry-ons"
        hint="Cabin bags and backpacks"
        value={draft.carryOns}
        min={0}
        max={60}
        onChange={carryOns => update({ carryOns })}
      />
    </View>
  </>
);

export default WhoFields;
