// Profile → Notifications: how the customer hears from the office.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Channel, useProfileStore } from '../../store';
import { Button, COLORS, ErrorCard, Skeleton } from '../ui';
import {
  Divider,
  Group,
  Message,
  Note,
  ProfilePage,
  SectionLabel,
} from './parts';

type GroupKey = 'important' | 'other';
type Draft = Record<GroupKey, Channel[]>;

const CHANNEL_LABELS: Record<Channel, string> = {
  push: 'App',
  email: 'Email',
  sms: 'Text message',
};

const GROUPS: { key: GroupKey; title: string; subtitle?: string }[] = [
  {
    key: 'important',
    title: 'IMPORTANT',
    subtitle:
      'Trip confirmed, chauffeur on the way, arrived, cancelled, card problems, time changed',
  },
  { key: 'other', title: 'EVERYTHING ELSE' },
];

const NEEDS_ONE = 'Keep at least one way on for important messages.';

const sameChannels = (a: Channel[], b: Channel[]) =>
  a.length === b.length && a.every(channel => b.includes(channel));

const NotificationPrefsPage = ({ onBack }: { onBack: () => void }) => {
  const preferences = useProfileStore(state => state.preferences);
  const fetchPreferences = useProfileStore(state => state.fetchPreferences);
  const savePreferences = useProfileStore(state => state.savePreferences);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const saved = preferences.data?.notifications;

  useEffect(() => {
    fetchPreferences();
  }, [fetchPreferences]);

  // Start again from what the server has whenever it changes.
  useEffect(() => {
    if (saved) {
      setDraft({ important: saved.important, other: saved.other });
    }
  }, [saved]);

  const changed =
    saved !== undefined &&
    draft !== null &&
    (!sameChannels(draft.important, saved.important) ||
      !sameChannels(draft.other, saved.other));

  const toggle = (group: GroupKey, channel: Channel, on: boolean) => {
    setError('');
    setDone('');
    setDraft(current =>
      current
        ? {
            ...current,
            [group]: on
              ? [...current[group].filter(c => c !== channel), channel]
              : current[group].filter(c => c !== channel),
          }
        : current,
    );
  };

  const handleSave = async () => {
    if (!draft) {
      return;
    }
    if (draft.important.length === 0) {
      setError(NEEDS_ONE);
      return;
    }
    setError('');
    setDone('');
    setSaving(true);
    const result = await savePreferences({
      notifications: { important: draft.important, other: draft.other },
    });
    setSaving(false);
    if (result.ok) {
      setDone('Saved');
    } else {
      setError(
        result.code === 'important_needs_channel' ? NEEDS_ONE : result.message,
      );
    }
  };

  const channels = preferences.data?.choices.channels ?? [];

  return (
    <ProfilePage title="Notifications" eyebrow="Profile" onBack={onBack}>
      {!preferences.data ? (
        preferences.error ? (
          <ErrorCard message={preferences.error} onAction={fetchPreferences} />
        ) : (
          <>
            <Skeleton style={styles.skeleton} />
            <Skeleton style={styles.skeleton} />
          </>
        )
      ) : draft ? (
        <>
          {GROUPS.map(group => (
            <React.Fragment key={group.key}>
              <SectionLabel>{group.title}</SectionLabel>
              {group.subtitle ? (
                <Text style={styles.subtitle}>{group.subtitle}</Text>
              ) : null}
              <Group>
                {channels.map((channel, index) => (
                  <React.Fragment key={channel}>
                    {index > 0 ? <Divider /> : null}
                    <View style={styles.row}>
                      <Text style={styles.rowTitle}>
                        {CHANNEL_LABELS[channel]}
                      </Text>
                      <Switch
                        value={draft[group.key].includes(channel)}
                        onValueChange={on => toggle(group.key, channel, on)}
                        trackColor={{
                          false: '#D5D9E2',
                          true: COLORS.brandDark,
                        }}
                        thumbColor="#FFFFFF"
                        accessibilityLabel={`${group.title.toLowerCase()}: ${
                          CHANNEL_LABELS[channel]
                        }`}
                      />
                    </View>
                  </React.Fragment>
                ))}
              </Group>
            </React.Fragment>
          ))}

          <Note>Everything also shows in the bell in the app.</Note>
          {!preferences.data.notifications.chosen ? (
            <Text style={styles.small}>
              Using the office's default settings until you save.
            </Text>
          ) : null}

          <Button
            fullWidth
            label="Save"
            loading={saving}
            disabled={!changed}
            onPress={handleSave}
          />
          <Message text={error} tone="error" />
          {!error ? <Message text={done} tone="success" /> : null}
        </>
      ) : null}
    </ProfilePage>
  );
};

const styles = StyleSheet.create({
  skeleton: { height: 120, borderRadius: 20 },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
    marginLeft: 4,
  },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowTitle: { flex: 1, fontSize: 15.5, fontWeight: '600', color: COLORS.ink },
  small: {
    fontSize: 12.5,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: -16,
  },
});

export default NotificationPrefsPage;
