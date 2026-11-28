import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { useUserReports } from '@/shared/data/useUserReports';
import { styles as base } from '@/shared/styles/portal.styles';
import { useCollectorData } from '../data/useCollectorData';

const incidentTypes = [
  'Truck Breakdown',
  'Road Blockage',
  'Collection Issue',
  'Equipment',
  'Other',
] as const;

const severities = ['Standard', 'Urgent', 'Critical'] as const;

export default function CollectorReportsScreen() {
  const { primaryTruck, activeTrip, assignments } = useCollectorData();
  const { reports, loading, failed, submitting, submitReport } = useUserReports();

  const [incidentType, setIncidentType] = useState<string>(incidentTypes[0]);
  const [severity, setSeverity] = useState<string>(severities[1]);
  const [details, setDetails] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const validImageUrl = /^https?:\/\/\S+$/i.test(imageUrl.trim());
  const activeRouteName =
    (activeTrip ? assignments.find(a => a.id === activeTrip.assignment_id)?.route?.route_name : undefined) ??
    assignments[0]?.route?.route_name;

  async function handleSubmit() {
    setFeedback(null);
    if (!details.trim()) {
      setFeedback({ text: 'Describe the truck, road, or collection incident.', isError: true });
      return;
    }
    const contextParts = [
      `[${severity}]`,
      primaryTruck ? `Truck ${primaryTruck.truck_number} (${primaryTruck.plate_number})` : null,
      activeRouteName ? `Route: ${activeRouteName}` : null,
    ].filter(Boolean);
    const fullDescription = `${contextParts.join(' · ')}\n${details.trim()}`;

    try {
      await submitReport(incidentType, fullDescription, validImageUrl ? imageUrl.trim() : undefined);
      setDetails('');
      setImageUrl('');
      setFeedback({ text: 'Incident report dispatched to administrators.', isError: false });
    } catch (error) {
      setFeedback({
        text: error instanceof Error ? error.message : 'Could not send incident report.',
        isError: true,
      });
    }
  }

  return (
    <>
      <PageHeading title="Incident Reports" description="Log truck breakdowns, road blockages, or route hazards" />

      <Card title="Dispatch Incident Form">
        <Text style={base.fieldLabel}>Incident type</Text>
        <View style={base.chipRow}>
          {incidentTypes.map(type => {
            const selected = incidentType === type;
            return (
              <Pressable
                key={type}
                accessibilityRole="button"
                disabled={submitting}
                onPress={() => setIncidentType(type)}
                style={[base.chip, selected && base.chipSelected]}
              >
                <Text style={[base.chipText, selected && base.chipTextSelected]}>{type}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={base.fieldLabel}>Urgency level</Text>
        <View style={base.chipRow}>
          {severities.map(level => {
            const selected = severity === level;
            return (
              <Pressable
                key={level}
                accessibilityRole="button"
                disabled={submitting}
                onPress={() => setSeverity(level)}
                style={[base.chip, selected && base.chipSelected]}
              >
                <Text style={[base.chipText, selected && base.chipTextSelected]}>{level}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={base.fieldLabel}>Incident details</Text>
        <TextInput
          accessibilityLabel="Incident details"
          multiline
          editable={!submitting}
          placeholder="Describe location, blockage, mechanical issue, or delay…"
          placeholderTextColor="#616561"
          value={details}
          onChangeText={value => {
            setDetails(value);
            if (feedback) setFeedback(null);
          }}
          style={[base.textInput, base.textArea]}
        />

        <Text style={base.fieldLabel}>Photo evidence URL (optional)</Text>
        <TextInput
          accessibilityLabel="Photo evidence URL"
          editable={!submitting}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="https://…"
          placeholderTextColor="#616561"
          value={imageUrl}
          onChangeText={setImageUrl}
          style={base.textInput}
        />
        {validImageUrl && (
          <Image
            source={{ uri: imageUrl.trim() }}
            style={{ width: '100%', height: 130, borderRadius: 10, backgroundColor: '#edf0ed' }}
            contentFit="cover"
          />
        )}

        {feedback ? (
          <Text accessibilityRole="alert" style={feedback.isError ? base.errorText : base.successText}>
            {feedback.text}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={submitting}
          onPress={handleSubmit}
          style={({ pressed }) => [base.primaryButton, (pressed || submitting) && base.buttonPressed]}
        >
          <Text style={base.primaryButtonText}>{submitting ? 'Sending…' : 'Send Incident Report'}</Text>
        </Pressable>
      </Card>

      {failed && <Text style={base.muted}>Could not load submitted incident logs.</Text>}

      <Card title="Logged Field Incidents">
        {loading && reports.length === 0 ? (
          <Text style={base.muted}>Loading incident history…</Text>
        ) : reports.length === 0 ? (
          <Text style={base.muted}>No incidents reported yet.</Text>
        ) : (
          reports.map((report, index) => (
            <View key={report.id} style={[base.listItem, index === reports.length - 1 && base.lineLast]}>
              <View style={base.spread}>
                <Text style={base.itemTitle}>{report.category}</Text>
                <StatusBadge status={report.status} />
              </View>
              <Text style={base.itemBody}>{report.description}</Text>
              <Text style={base.muted}>{new Date(report.created_at).toLocaleString()}</Text>
            </View>
          ))
        )}
      </Card>
    </>
  );
}
