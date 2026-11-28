import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { styles as s } from '@/shared/styles/portal.styles';

const categories = [
  {
    key: 'biodegradable',
    label: 'Biodegradable',
    binColor: 'Green Bin',
    examples: ['Food scraps & fruit peels', 'Garden leaves & grass clippings', 'Coffee grounds & eggshells'],
    steps: [
      'Drain excess liquids before bagging.',
      'Separate from plastics and foil wrappers.',
      'Place out before the scheduled morning pickup window.',
    ],
  },
  {
    key: 'recyclable',
    label: 'Recyclable',
    binColor: 'Blue Bin',
    examples: ['Clean plastic bottles (PET/HDPE)', 'Cardboard boxes & paper', 'Aluminum cans & glass jars'],
    steps: [
      'Rinse containers and remove food residue.',
      'Flatten cardboard boxes to save truck space.',
      'Keep paper dry and bundled.',
    ],
  },
  {
    key: 'residual',
    label: 'Residual',
    binColor: 'Black / Gray Bin',
    examples: ['Sachets & soiled food packaging', 'Sanitary items & diapers', 'Broken ceramics & worn textiles'],
    steps: [
      'Tie bags securely to prevent spills.',
      'Keep sharp broken items wrapped in thick paper.',
      'Do not mix with compostables or clean recyclables.',
    ],
  },
  {
    key: 'special',
    label: 'Special / Hazardous',
    binColor: 'Red / Drop-off',
    examples: ['Batteries & light bulbs', 'Expired medicines & paint cans', 'Small electronic waste (e-waste)'],
    steps: [
      'Never place batteries or chemicals in regular trash bags.',
      'Store in labeled, leak-proof containers.',
      'Wait for special waste collection or barangay drop-off.',
    ],
  },
] as const;

export default function WasteGuideScreen() {
  const [selectedKey, setSelectedKey] = useState<string>(categories[0].key);
  const active = categories.find(item => item.key === selectedKey) ?? categories[0];

  return (
    <>
      <PageHeading title="Waste Guide" description="Proper waste segregation and disposal guidelines" />

      <View style={s.chipRow}>
        {categories.map(item => {
          const selected = item.key === active.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              onPress={() => setSelectedKey(item.key)}
              style={[s.chip, selected && s.chipSelected]}
            >
              <Text style={[s.chipText, selected && s.chipTextSelected]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Card title={active.label}>
        <View style={s.spread}>
          <Text style={s.label}>Recommended container</Text>
          <StatusBadge status={active.binColor} />
        </View>
      </Card>

      <Card title="Accepted Items">
        {active.examples.map((item, index) => (
          <View key={item} style={[s.line, index === active.examples.length - 1 && s.lineLast]}>
            <Text style={s.label}>• {item}</Text>
          </View>
        ))}
      </Card>

      <Card title="Preparation & Disposal Steps">
        {active.steps.map((step, index) => (
          <View key={step} style={[s.line, index === active.steps.length - 1 && s.lineLast]}>
            <Text style={s.label}>{index + 1}. {step}</Text>
          </View>
        ))}
      </Card>
    </>
  );
}
