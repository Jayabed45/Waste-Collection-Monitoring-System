import { supabase } from '@/backend/supabase';
import type { Household } from './areaGeometry';

export type SavedHousehold = Household & { region: string; city: string };

const normalize = (value?: string | null) => value?.trim().toLowerCase().replace(/\s+/g, ' ') ?? '';

export function matchesLocation(home: SavedHousehold, region: string, city: string, barangay?: string) {
  if (normalize(home.region) !== normalize(region)) return false;
  if (city && normalize(home.city) !== normalize(city)) return false;
  if (!barangay) return true;
  const localName = (name?: string | null) => {
    const value = normalize(name);
    if (normalize(region) === 'central visayas' && normalize(city) === 'tuburan') {
      return value.replace(/^(?:barangay|brgy\.?|poblacion)\s+(viii|vii|vi|iv|v|iii|ii|i)(?:\s*\(pob\.?\))?$/, 'barangay $1');
    }
    return value;
  };
  return localName(home.barangay) === localName(barangay);
}

export async function fetchSavedHouseholds() {
  if (!supabase) throw new Error('Supabase connection unavailable.');
  const homes: SavedHousehold[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('residences')
      .select('*, area:areas(name,city,province), resident:profiles!residences_resident_id_fkey!inner(full_name,role,status,waste:reports!reports_reported_by_fkey(description,image_url,created_at))')
      .eq('resident.role', 'resident').eq('resident.status', 'active')
      .eq('resident.waste.category', 'Waste ready for pickup').in('resident.waste.status', ['open', 'reviewing'])
      .order('created_at', { referencedTable: 'resident.waste', ascending: false })
      .limit(1, { referencedTable: 'resident.waste' })
      .order('id').range(offset, offset + pageSize - 1);
    if (error) throw new Error(error.message);
    for (const row of data) {
      const report = row.resident.waste[0];
      homes.push({
        id: row.id, address: row.address, latitude: row.latitude, longitude: row.longitude,
        resident_name: row.resident.full_name, waste_description: report?.description ?? null,
        image_url: report?.image_url ?? null, reported_at: report?.created_at ?? null,
        region: row.region?.trim() || row.area?.province || '',
        city: row.city?.trim() || row.area?.city || '',
        barangay: row.barangay?.trim() || row.area?.name || null,
      });
    }
    if (data.length < pageSize) return homes;
  }
}
