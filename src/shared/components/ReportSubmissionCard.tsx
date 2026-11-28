import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Card } from './Card';
import { styles as s } from '../styles/portal.styles';

export function ReportSubmissionCard({
  title,
  categories,
  placeholder,
  submitting,
  onSubmit,
}: {
  title: string;
  categories: readonly string[];
  placeholder: string;
  submitting: boolean;
  onSubmit: (category: string, description: string, imageUrl?: string) => Promise<void>;
}) {
  const [category, setCategory] = useState(categories[0] ?? '');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const validImageUrl = /^https?:\/\/\S+$/i.test(imageUrl.trim());

  async function handleSubmit() {
    setFeedback(null);
    try {
      await onSubmit(category, description, validImageUrl ? imageUrl.trim() : undefined);
      setDescription('');
      setImageUrl('');
      setFeedback({ text: 'Report submitted for review.', isError: false });
    } catch (error) {
      setFeedback({
        text: error instanceof Error ? error.message : 'Could not submit report. Please try again.',
        isError: true,
      });
    }
  }

  return (
    <Card title={title}>
      <Text style={s.fieldLabel}>Category</Text>
      <View style={s.chipRow} accessibilityRole="radiogroup" accessibilityLabel="Report category">
        {categories.map(option => {
          const selected = category === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: submitting }}
              disabled={submitting}
              onPress={() => {
                setCategory(option);
                setFeedback(null);
              }}
              style={[s.chip, selected && s.chipSelected]}
            >
              <Text style={[s.chipText, selected && s.chipTextSelected]}>{option}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={s.fieldLabel}>Details</Text>
      <TextInput
        accessibilityLabel="Report details"
        multiline
        editable={!submitting}
        placeholder={placeholder}
        placeholderTextColor="#616561"
        value={description}
        onChangeText={value => {
          setDescription(value);
          if (feedback) setFeedback(null);
        }}
        style={[s.textInput, s.textArea]}
      />

      <Text style={s.fieldLabel}>Photo link (optional)</Text>
      <TextInput
        accessibilityLabel="Photo link"
        editable={!submitting}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        placeholder="https://… (attach photo URL)"
        placeholderTextColor="#616561"
        value={imageUrl}
        onChangeText={value => {
          setImageUrl(value);
          if (feedback) setFeedback(null);
        }}
        style={s.textInput}
      />
      {validImageUrl && (
        <Image
          source={{ uri: imageUrl.trim() }}
          style={{ width: '100%', height: 140, borderRadius: 10, backgroundColor: '#edf0ed' }}
          contentFit="cover"
        />
      )}

      {feedback ? (
        <Text accessibilityRole="alert" style={feedback.isError ? s.errorText : s.successText}>
          {feedback.text}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={submitting}
        onPress={handleSubmit}
        style={({ pressed }) => [s.primaryButton, (pressed || submitting) && s.buttonPressed]}
      >
        <Text style={s.primaryButtonText}>{submitting ? 'Submitting…' : 'Submit report'}</Text>
      </Pressable>
    </Card>
  );
}
