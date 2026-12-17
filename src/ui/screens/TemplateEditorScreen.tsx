import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import type { CaptionTemplate } from '@/services/appServices.types';
import { useAppServices, useDataRefresh } from '@/ui/AppServicesContext';
import { GroupedSection } from '@/ui/components/GroupedSection';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { ErrorView, LoadingView } from '@/ui/components/StateView';
import { ThemedText } from '@/ui/components/ThemedText';
import { colors, hairline, spacing, touchTarget, typography } from '@/ui/theme';
import { extractErrorMessage, parseHashtagsInput } from '@/ui/utils/format';

const inputStyle = [
  typography.body,
  {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    color: colors.label,
  },
];

function Divider() {
  return <View style={{ height: hairline, backgroundColor: colors.separator, marginLeft: spacing.base }} />;
}

export function TemplateEditorScreen() {
  const services = useAppServices();
  const { notifyDataChanged } = useDataRefresh();
  const { templateId } = useLocalSearchParams<{ templateId?: string }>();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<CaptionTemplate[]>([]);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    services.settings
      .get()
      .then((settings) => {
        if (cancelled) return;
        setTemplates(settings.templates);
        const existing = settings.templates.find((t) => t.id === templateId);
        if (existing) {
          setName(existing.name);
          setTitle(existing.title);
          setDescription(existing.description);
          setHashtagsText(existing.hashtags.map((h) => `#${h}`).join(' '));
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoadError(extractErrorMessage(e, 'Could not load templates.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [services, templateId]);

  if (loading) return <LoadingView />;
  if (loadError) return <ErrorView message={loadError} />;

  const existing = templates.find((t) => t.id === templateId) ?? null;

  const save = async (next: CaptionTemplate[]) => {
    setSaving(true);
    setError(null);
    try {
      await services.settings.update({ templates: next });
      notifyDataChanged();
      router.back();
    } catch (e) {
      setError(extractErrorMessage(e, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError('Give it a name.');
      return;
    }
    const template: CaptionTemplate = {
      id: existing?.id ?? randomUUID(),
      name: name.trim(),
      title: title.trim(),
      description: description.trim(),
      hashtags: parseHashtagsInput(hashtagsText),
    };
    void save(
      existing ? templates.map((t) => (t.id === existing.id ? template : t)) : [...templates, template],
    );
  };

  const handleDelete = () => {
    if (!existing) return;
    Alert.alert(`Delete ${existing.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void save(templates.filter((t) => t.id !== existing.id)),
      },
    ]);
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}
      contentContainerStyle={{ padding: spacing.base, gap: spacing.lg, paddingBottom: spacing.xxl }}
    >
      <GroupedSection>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name (like Speedpaint)"
          placeholderTextColor={colors.placeholderText}
          accessibilityLabel="Template name"
          testID="template-name-input"
          style={inputStyle}
        />
      </GroupedSection>

      <GroupedSection>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Title"
          placeholderTextColor={colors.placeholderText}
          accessibilityLabel="Title"
          testID="template-title-input"
          style={inputStyle}
        />
        <Divider />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Description"
          placeholderTextColor={colors.placeholderText}
          multiline
          textAlignVertical="top"
          accessibilityLabel="Description"
          testID="template-description-input"
          style={[inputStyle, { minHeight: 120 }]}
        />
        <Divider />
        <TextInput
          value={hashtagsText}
          onChangeText={setHashtagsText}
          placeholder="#hashtags"
          placeholderTextColor={colors.placeholderText}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Hashtags"
          testID="template-hashtags-input"
          style={inputStyle}
        />
      </GroupedSection>

      {error ? (
        <ThemedText variant="subhead" color={colors.destructive} selectable>
          {error}
        </ThemedText>
      ) : null}

      <PrimaryButton title="Save" onPress={handleSave} loading={saving} disabled={saving} size="lg" />
      {existing ? (
        <PrimaryButton title="Delete" variant="plain" onPress={handleDelete} disabled={saving} />
      ) : null}
    </ScrollView>
  );
}
