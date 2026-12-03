# Requirements and codebase audit

**Audit date:** 2026-12-02

This audit checks the five project objectives against the Expo screens, service/data layer, Supabase schema and migrations, Edge Functions, and Android/EAS configuration. “Implemented in code” means a code path is present; it does not mean it has been verified on the connected Supabase project or a released Android build.

**Status tags:** `[COMPLETED IN CODE]` means the feature path exists in this repository. `[PENDING]` means deployment or live verification is still needed. `[BLOCKED]` means a reported issue currently prevents a reliable demo.

## Objective status

| # | Specific objective | Current status | Evidence in the codebase | Remaining work to meet the objective |
|---|---|---|---|---|
| **1** | Develop an admin module to create waste-collection schedules and assign routes to garbage collectors. | **[COMPLETED IN CODE] Connected flow unverified** | Admin schedule and assignment forms are in `src/admin/screens/SchedulesScreen.tsx` and `src/admin/screens/AssignmentsScreen.tsx`; create/update operations are in `src/backend/services/admin.service.ts`; roles and database write policies are in `supabase/schema.sql`. | Verify in the connected system that an admin can create a route schedule, assign a collector and truck, and see that assignment in the collector account. Fix the fresh-install schema setup described below so a new installation has the columns and policies these screens use. |
| **2** | Develop a mobile application for garbage collectors with GPS integration that displays assigned routes and collection locations on a map. | **[COMPLETED IN CODE] [BLOCKED] Android demo blocked by reported launch crash** | Collector assignment and stop UI are in `src/collector/screens/AssignmentsScreen.tsx` and `src/collector/screens/ActiveCollectionScreen.tsx`; native map components are in `src/shared/components/TrackingPreview.native.tsx`; background tracking is in `src/collector/data/backgroundTracking.ts`. | The installed Android APK closes on launch. Expo Observe reporting is now integrated in `src/app/_layout.tsx`, but no APK built with that change has been reported. Build and install a new Preview APK, inspect **Expo Dashboard > Observe > Errors**, fix the crash, then verify the assigned route and pickup stops on a device. |
| **3** | Implement GPS tracking that updates the collector's location in the system during waste-collection operations. | **[PENDING] Migrations applied; live tracking unverified** | GPS publishing is in `src/backend/services/collector.service.ts`; background task and permission flow are in `src/collector/data/backgroundTracking.ts`; database validation and location policies are in `supabase/schema.sql`. The user confirmed migrations `20261130000200` and `20261130000300` were applied to the existing Supabase project. | After the Android launch issue is fixed, start a collector trip and verify repeated fresh coordinates reach Supabase and appear in admin/resident tracking; verify updates stop when the trip ends. Confirm the reported `Inactive trip or invalid sample timestamp` error is gone. The fresh-install `schema.sql` still needs the truck-location replacement policy from migration `002` (see database alignment below). |
| **4** | Notify residents about the distance of the garbage truck and provide its approximate arrival time. | **[PENDING] Code and migration present; delivery unverified** | Resident distance and ETA calculations/display are in `src/backend/services/resident.service.ts`, `src/resident/screens/HomeScreen.tsx`, and `src/resident/screens/TrackingScreen.tsx`. Migration `20261130000600` queues one proximity notice per resident/trip within 2 km; `src/features/notifications/ResidentPushRegistration.tsx` registers native tokens; `supabase/functions/deliver-proximity-notices/index.ts` sends Expo pushes. The user confirmed migration `006` was applied. | Deploy the `deliver-proximity-notices` Edge Function, configure Expo push credentials and EAS Preview/Production Supabase variables, then verify with a new Android build and an active trip. Confirm residents receive an in-app notice and, with a registered token and device permission, a push notification. ETA is an estimate based on straight-line distance and reported speed (or a fallback speed), not a road-navigation ETA. |
| **5** | Generate administrator reports showing completed collection trips, missed collections, and collector activity. | **[PENDING] Report screen implemented; data coverage and connected behavior unverified** | `src/admin/screens/ReportsScreen.tsx` displays completed trip summaries and submitted stop outcomes. `src/backend/services/admin.service.ts` counts collected, missed, and skipped logs for completed trips, including trips with no stop logs. | The current query returns up to 30 recent trips, 50 stop logs, and 30 resident reports; there are no date filters, pagination, or report export. Verify the counts and collector/route details against connected data. Add history navigation or export if admins must report on records outside those recent limits. Preserve operational history when assignments are removed: `public.admin_delete_assignment` in `supabase/phase3_alignment.sql` deletes the assignment's trips and collection logs. |

## Cross-cutting deployment status

### Existing Supabase project

The user confirmed these migrations have been applied to the existing project:

- `supabase/migrations/20261130000200_allow_truck_location_replacement.sql`
- `supabase/migrations/20261130000300_use_database_clock_for_gps_samples.sql`
- `supabase/migrations/20261130000600_proximity_notifications.sql`

The proximity Edge Function deployment, Expo push delivery, live GPS verification, and report data verification are not confirmed complete. `supabase/schema.sql` is a fresh-install script; do not run it on the initialized project or delete its tables to work around a duplicate-type error.

### Fresh-install database scripts are not fully aligned

The app and follow-up SQL use columns that are absent from the current base `supabase/schema.sql`:

- `areas.city`, `areas.province`, and `areas.locality` are added by `supabase/service_area_details.sql`.
- `residences.region`, `residences.city`, `residences.barangay`, and `routes.barangays` are added by `supabase/residence_recommendations_and_routes.sql`.
- The base schema's `location_update` policy only permits updating a truck-location row whose old trip is still active. Migration `20261130000200` replaces it so a new active trip can replace the previous completed trip's row.

Therefore, `schema.sql` alone is not a complete fresh setup for the current app. Define and document one ordered fresh-install sequence that includes the required follow-up SQL and migrations, then validate it on an empty Supabase project. Keep fresh-install setup separate from migrations already applied to the existing project.

### Android/EAS release and crash reporting

`eas.json` defines internal Preview APK and Production AAB profiles. `expo-observe` is integrated in `src/app/_layout.tsx`, and the Preview/Production profiles enable source-map uploads. The APK shown as “Succeeded” in EAS was a build result; it does not prove the installed app launches. A new APK containing the crash reporter is required. Native crash reports are sent on a later app launch and then appear under the Expo project **Observe > Errors**.

The local `.env` is ignored by Git. EAS cloud builds need `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` configured in the matching Preview/Production environments. Missing values would leave the app disconnected from Supabase; they do not, by themselves, identify the launch crash. Never put a Supabase service-role key in the mobile app.

## Demo guide

### What can be demonstrated now

| Feature | Demo location | Expected result | Demo readiness |
|---|---|---|---|
| Create a collection schedule | Admin > Schedules | Choose a route, date, and time window; save the schedule. | **[COMPLETED IN CODE]** Verify the connected admin account can save it. |
| Assign collector and truck | Admin > Assignments | Select the schedule, an active collector, and an available truck. The assignment should appear in the collector account. | **[COMPLETED IN CODE]** Verify the connected accounts and RLS. |
| View assigned route and pickup stops | Collector > Assignments / Active Collection | Collector sees assigned route details, pinned pickup locations, and the map. | **[BLOCKED]** Requires a working Android build. The currently reported APK closes at launch; rebuild with Expo Observe and fix that crash first. |
| Track the truck | Collector > Active Collection; Admin or Resident > Live Tracking | Start an assigned trip, grant location permissions, enable background GPS, and see fresh truck coordinates while the trip is active. | **[PENDING]** Requires a working Android build and live GPS verification. |
| Show resident distance and ETA | Resident > Home / Live Tracking | With an active truck in the resident's service area, show distance and approximate arrival time. | **[COMPLETED IN CODE] [PENDING LIVE GPS]** ETA is approximate and based on straight-line distance and speed/fallback speed. |
| Show approaching-truck notification | Resident > Alerts / device notification tray | Put a registered resident within 2 km of an active truck. A proximity notice is queued once per resident per trip; push delivery uses the Edge Function and a registered Expo token. | **[PENDING]** Requires the Edge Function deployment, push setup, resident permission, and a new native build. Do not claim push delivery until verified. |
| Review completed collection report | Admin > Reports | Complete a trip after logging outcomes. The report should show route, collector, truck, and collected/missed/skipped totals. A completed trip with no stop logs should still appear with zero outcomes. | **[COMPLETED IN CODE] [PENDING DATA VERIFICATION]** Current report lists recent trips/logs only. |

### Suggested end-to-end demonstration

1. **Prepare the accounts and route.** Use an active admin, collector, and resident account. Ensure the resident has a pinned home location in an active service area, the area has a route, and a truck is available. Use test accounts and records.
2. **Schedule the route.** Sign in as admin, open **Schedules**, create a date/time slot for the route, then open **Assignments** and assign the collector and truck.
3. **Start the collection.** Sign in on an Android device as the assigned collector. Open the assignment, start the trip, allow foreground/background location access, and enable background GPS. Keep an admin or resident tracking screen open on another device to show the truck marker updating.
4. **Show resident arrival information.** Sign in as the resident assigned to that service area. Open **Home** or **Live Tracking** to show the active truck's distance and approximate ETA. For the proximity alert demo, make sure the truck is within 2 km and the Edge Function and Expo push token are already configured.
5. **Record stop outcomes.** On the collector device, record at least one stop as **Collected**, one as **Missed**, and/or one as **Skipped**, then complete the trip.
6. **Review the report.** Sign in as admin, open **Reports**, and show the completed trip and submitted outcome counts. Also demonstrate that a completed trip with no stop logs appears with zero counts if one is available.

### Demo safeguards and limitations

- The existing Supabase migrations are reported as applied, but live GPS and notification delivery have not been verified here.
- Build a new Android Preview APK after the Expo Observe integration. The prior successful EAS build log only confirms that the APK compiled; it does not show that it starts successfully.
- Keep the assignment and trip records used for the demo. The current admin assignment deletion function removes linked trips and collection logs, which can erase the demo report history.
- Admin reports currently cap results at 30 recent trips, 50 stop logs, and 30 resident reports. Choose recent demo data; older data may not appear in those lists.
- The fresh-install `schema.sql` caveats above apply to new test databases. Do not rerun it on the initialized project used for the demo.

## Repository checks

- `npx tsc --noEmit` - passed during this audit.
- `npx eslint src --fix=false --cache=false` - passed with no warnings during this audit.
- `npx expo lint` started ESLint but its wrapper remained open after the lint output; it was stopped, and the equivalent direct ESLint command above completed successfully.
- No connected-project or physical-device acceptance test is claimed by these repository checks.
