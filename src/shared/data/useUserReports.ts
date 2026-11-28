import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { createUserReport, listUserReports, type ReportRow } from '@/backend/services/portal.service';
import { supabase } from '@/backend/supabase';
import { useAuthSession } from '@/features/auth/AuthSession';

export type { ReportRow };

export function useUserReports() {
  const { profile } = useAuthSession();
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (!supabase || !profile) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setReports(await listUserReports(supabase, profile.id));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function submitReport(category: string, description: string, imageUrl?: string) {
    if (busy.current) return;
    if (!supabase || !profile) throw new Error('Sign in again to submit a report.');

    busy.current = true;
    setSubmitting(true);
    try {
      const created = await createUserReport(supabase, {
        userId: profile.id,
        category,
        description,
        imageUrl,
      });
      setReports(previous => [created, ...previous]);
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  return { reports, loading, failed, submitting, submitReport, reload: load };
}
