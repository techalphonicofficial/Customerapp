/** Step 3 "Who": passengers and luggage; Next asks for prices. */
import React from 'react';
import { View } from 'react-native';
import { Stepper } from '../ui';
import {
  Draft,
  StepError,
  StepFooter,
  StepLayout,
  styles as shared,
  UpdateDraft,
} from './shared';

type StepWhoProps = {
  draft: Draft;
  update: UpdateDraft;
  error: string;
  isQuoting: boolean;
  onRetry?: () => void;
  onNext: () => void;
};

const StepWho = ({
  draft,
  update,
  error,
  isQuoting,
  onRetry,
  onNext,
}: StepWhoProps) => (
  <StepLayout
    footer={
      <StepFooter label="See prices" onPress={onNext} loading={isQuoting} />
    }
  >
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
    <StepError message={error} onRetry={onRetry} />
  </StepLayout>
);

export default StepWho;
