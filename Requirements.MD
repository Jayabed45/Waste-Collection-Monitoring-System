# Requirements and codebase audit

**Audit date:** 2026-12-03

This audit checks the five project objectives against the Expo screens, service/data layer, Supabase schema and migrations, Edge Functions, and Android/EAS configuration. “Implemented in code” means a code path is present; it does not mean it has been verified on the connected Supabase project or a released Android build.

**Status tags:** `[COMPLETED IN CODE]` means the feature path exists in this repository. `[PENDING]` means deployment or live verification is still needed. `[BLOCKED]` means a reported issue currently prevents a reliable demo.

## Objective status

| # | Specific objective | Current status | Evidence in the codebase | Remaining work to meet the objective |
|---|---|---|---|---|
| **1** | Develop an admin module to create waste-collection schedules and assign routes to garbage collectors. | **[IMPLEMENTED IN CODE] [LIVE ACCEPTANCE PENDING]** | Admin schedule and assignment forms are in `src/admin/screens/SchedulesScreen.tsx` and `src/admin/screens/AssignmentsScreen.tsx`. `src/backend/services/admin.service.ts` inserts schedules and assignments, checks schedule conflicts, and invokes notification delivery. `supabase/schema.sql` defines admin RLS write policies and an assignment validation trigger; `20261203000700_role_based_push_notifications.sql` adds collector assignment notices. | Verify on the connected project that an admin can create a schedule, assign an active collector and available truck, and that the assignment appears for that collector. Confirm the RLS policies and migration `20261203000700` are applied; repository code cannot prove live database state. |
| **2** | Develop a mobile application for garbage collectors with GPS integration that displays assigned routes and collection locations on a map. | **[IMPLEMENTED IN CODE] [DEVICE ACCEPTANCE PENDING]** | `src/collector/screens/ActiveCollectionScreen.tsx` loads the route plan using `collector_itinerary`, displays assigned pickup stops, and provides stop logging. `supabase/schema.sql` and `20261203000800_collectors_read_assigned_route_stops.sql` define the route stop RPC and assigned-residence access. Native map UI is in `src/shared/components/TrackingPreview.native.tsx`. | Verify using the current Android build and a real assigned route that the map loads, route line and pinned locations appear, and the stop order is usable. Earlier Android force-close reports mean this objective must not be called device-verified until a build has been opened and exercised successfully. |
| **3** | Implement GPS tracking that updates the collector's location in the system during waste-collection operations. | **[IMPLEMENTED IN CODE] [LIVE GPS ACCEPTANCE PENDING]** | `src/collector/data/backgroundTracking.ts` requests foreground/background permission and runs Expo Location background updates. `src/backend/services/collector.service.ts` upserts telemetry by truck and trip; `supabase/schema.sql` contains GPS table policies and validation. Migrations `20261130000200` and `20261130000300` were reported applied by the user. | Verify repeated fresh samples are written to `truck_locations`, visible in admin/resident tracking, and stop after trip completion. Recheck the previously reported `Inactive trip or invalid sample timestamp` on the connected project. The base `schema.sql` does not include the replacement policy in migration `002`; fresh setup must apply the complete migration sequence. |
| **4** | Notify residents about the distance of the garbage truck and provide its approximate arrival time. | **[PARTIALLY IMPLEMENTED] [DELIVERY ACCEPTANCE PENDING]** | `src/backend/services/resident.service.ts`, `src/resident/screens/HomeScreen.tsx`, and `src/resident/screens/TrackingScreen.tsx` calculate/display straight-line distance and ETA. `RolePushRegistration.tsx` registers native push tokens for active roles; the proximity trigger queues a resident notice and `deliver-proximity-notices` sends Expo pushes. The proximity trigger in migration `20261130000600` matches residents by service-area ID or route barangay labels. | Deploy the current `deliver-proximity-notices` function and verify a device token, OS permission, active GPS trip, in-app notice, and remote push. ETA uses straight-line distance and current/fallback speed, not road routing. The migration is reported applied; this review cannot verify remote deployment or project secrets. |
| **5** | Generate administrator reports showing completed collection trips, missed collections, and garbage collector activities. | **[IMPLEMENTED IN CODE] [DATA ACCEPTANCE PENDING]** | Admin `ReportsScreen.tsx` shows completed trips with route, collector, truck, and collected/missed/skipped counts, plus missed/skipped stop entries and pending schedules. `admin.service.ts` builds these views from `collection_trips`, `collection_logs`, `assignments`, `schedules`, `routes`, and `profiles`. | Verify figures against live records. The service currently reads recent trips and up to 50 recent collection logs; there are no date filters, pagination, or export. `admin_delete_assignment` deletes related trip and log history, so do not delete demo assignments if report history must remain. |

## Cross-cutting deployment status

### Existing Supabase project

The user confirmed these migrations have been applied to the existing project:

- `supabase/migrations/20261130000200_allow_truck_location_replacement.sql`
- `supabase/migrations/20261130000300_use_database_clock_for_gps_samples.sql`
- `supabase/migrations/20261130000600_proximity_notifications.sql`

The proximity Edge Function deployment, Expo push delivery, live GPS verification, and report data verification are not confirmed complete. Incident report submission has been removed from all roles; admin Reports refers to collection outcomes. Apply `supabase/migrations/20261203001200_disable_incident_reports.sql` to the existing database to revoke access to legacy incident reports while preserving their rows. `supabase/schema.sql` is a fresh-install script; do not run it on the initialized project or delete its tables to work around a duplicate-type error.

### Fresh-install database scripts are not fully aligned

The app and follow-up SQL use columns that are absent from the current base `supabase/schema.sql`:

- `areas.city`, `areas.province`, and `areas.locality` are added by `supabase/service_area_details.sql`.
- `residences.region`, `residences.city`, `residences.barangay`, and `routes.barangays` are added by `supabase/residence_recommendations_and_routes.sql`.
- The base schema's `location_update` policy only permits updating a truck-location row whose old trip is still active. Migration `20261130000200` replaces it so a new active trip can replace the previous completed trip's row.
- Migration `20261203001200_disable_incident_reports.sql` changes the `admin_city_households` return shape to remove waste-report fields; the fresh `schema.sql` and helper scripts have been aligned to this shape.

Therefore, `schema.sql` alone is not a complete fresh setup for the current app. The ordered fresh-install sequence is documented below, but it has not been executed against an empty Supabase project. Keep fresh-install setup separate from migrations already applied to the existing project.

### Android/EAS release and crash reporting

`eas.json` defines internal Preview APK and Production AAB profiles. `expo-observe` is integrated in `src/app/_layout.tsx`, and the Preview/Production profiles enable source-map uploads. The APK shown as “Succeeded” in EAS was a build result; it does not prove the installed app launches. A new APK containing the crash reporter is required. Native crash reports are sent on a later app launch and then appear under the Expo project **Observe > Errors**.

The local `.env` is ignored by Git. EAS cloud builds need `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` configured in the matching Preview/Production environments. Missing values would leave the app disconnected from Supabase; they do not, by themselves, identify the launch crash. Never put a Supabase service-role key in the mobile app.

## Demo guide

### What can be demonstrated now

| Feature | Demo location | Expected result | Demo readiness |
|---|---|---|---|
| Create a collection schedule | Admin > Schedules | Choose a route, date, and time window; save the schedule. | **[CODE READY] [LIVE CHECK REQUIRED]** Verify save and RLS in the connected project. |
| Assign collector and truck | Admin > Assignments | Select the schedule, an active collector, and an available truck. The assignment should appear in the collector account. | **[CODE READY] [LIVE CHECK REQUIRED]** Verify assignment visibility and notification in connected accounts. |
| View assigned route and pickup stops | Collector > Assignments / Active Collection | Collector sees assigned route details, pinned pickup locations, and the map. | **[CODE READY] [DEVICE CHECK REQUIRED]** Verify with a successfully launched Android build; prior crash reports mean device use is unverified. |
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

- The existing Supabase migrations are reported as applied, but live GPS, push delivery, and report data have not been verified in this audit.
- Build a new Android Preview APK after the Expo Observe integration. The prior successful EAS build log only confirms that the APK compiled; it does not show that it starts successfully.
- Keep the assignment and trip records used for the demo. The current admin assignment deletion function removes linked trips and collection logs, which can erase the demo report history.
- Admin collection reports currently cap results at 30 recent trips and 50 stop logs. Choose recent demo data; older data may not appear in those lists. Incident-report submission has been removed from all user roles.
- The fresh-install `schema.sql` caveats above apply to new test databases. Do not rerun it on the initialized project used for the demo.

## Repository checks

- `npx tsc --noEmit` - passed during this audit.
- `npx eslint src --fix=false --cache=false` - passed with no warnings during this audit.
- `npx expo lint` started ESLint but its wrapper remained open after printing results; it was stopped. Direct ESLint on changed application source files completed successfully.
- No connected-project or physical-device acceptance test is claimed by these repository checks.
