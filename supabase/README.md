# Waste collection database

For a complete app-schema reset that preserves Supabase Auth accounts and their profile roles, follow [DATABASE_RESET.md](DATABASE_RESET.md). This is destructive to operational data; do not run it if trips, submitted reports, or collection history must be retained.

## Phase 1

The foundation stores identity, service areas, operations, latest GPS samples, and communications in Supabase PostgreSQL. The app uses its existing publishable key. Database constraints and row policies enforce authorization independently of mobile navigation.

### Relationships

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : identifies
    PROFILES ||--o| RESIDENCES : registers
    AREAS ||--o{ RESIDENCES : contains
    AREAS ||--o{ ROUTES : serves
    ROUTES ||--o{ SCHEDULES : follows
    SCHEDULES ||--o{ ASSIGNMENTS : allocates
    PROFILES ||--o{ ASSIGNMENTS : collects
    TRUCKS ||--o{ ASSIGNMENTS : uses
    ASSIGNMENTS ||--o| COLLECTION_TRIPS : starts
    TRUCKS ||--o| TRUCK_LOCATIONS : reports
    COLLECTION_TRIPS ||--o| TRUCK_LOCATIONS : tracks
    COLLECTION_TRIPS ||--o{ COLLECTION_LOGS : records
    RESIDENCES ||--o{ COLLECTION_LOGS : receives
    PROFILES ||--o{ PUSH_TOKENS : registers
    PROFILES ||--o{ NOTIFICATIONS : receives
    COLLECTION_TRIPS o|--o{ NOTIFICATIONS : triggers
    PROFILES ||--o{ REPORTS : submits
    PROFILES ||--o{ ANNOUNCEMENTS : publishes
```

### Set up using the Supabase Dashboard

1. Open a fresh development project, then open **SQL Editor**.
2. Paste the full contents of [schema.sql](schema.sql) into one query and run it once.
3. Open **Table Editor** to inspect the 14 application tables. Admins, residents and collectors use the role column of the profiles table. The admin_users view supports the existing login.
4. To verify permissions, run [tests/foundation.sql](tests/foundation.sql) in another SQL Editor query on the development project. Its test records roll back.

For an existing database whose `residences` table predates location labels, apply [migrations/20261203000300_add_residence_location_labels.sql](migrations/20261203000300_add_residence_location_labels.sql). It adds missing `city`, `province`, and `locality` columns to `areas`, adds `region`, `city`, and `barangay` to `residences`, grants authenticated residents the registration columns (while RLS still limits rows), backfills residence labels from each area where possible, and reloads the PostgREST schema cache. Fresh databases get these columns and grants from `schema.sql`.

Apply [migrations/20261203000400_allow_residence_registration_without_area_boundary.sql](migrations/20261203000400_allow_residence_registration_without_area_boundary.sql) to existing projects where residents must be able to save pickup pins before a service-area polygon exists or when its boundary is inaccurate. The database still requires a valid resident profile and valid coordinate ranges; area boundary coverage is not required for registration.

For development databases where registered areas are not synchronized, route columns or computed functions are missing, or admin truck/assignment screens cannot load their tables, apply [migrations/20261203000500_repair_admin_area_truck_assignment_access.sql](migrations/20261203000500_repair_admin_area_truck_assignment_access.sql). It restores area and route fields/functions plus admin-only RLS grants/policies for areas, routes, trucks, and assignments.

To allow residents to remove registered locations while preserving submitted collection reports, apply [migrations/20261203000600_allow_resident_location_delete.sql](migrations/20261203000600_allow_resident_location_delete.sql) to an existing project. It grants the resident delete operation, saves each stop's address in its collection log, and clears only the log's link to the removed current residence, retaining submitted outcomes and timestamps. The equivalent delete grant and row policy are included in `schema.sql` for new projects. Auto-populated areas follow edited registrations; areas without current pinned residences are hidden from the current area list while their historical rows remain for existing schedules and collection records. Admins can review the latest submitted stop reports in **Collections**.

On an existing database, run [dashboard_active_routes.sql](dashboard_active_routes.sql) to make the dashboard count only active routes in active areas with a current registered pickup point.

The schema is a fresh-install script. If earlier setup scripts already succeeded in a project, leave that database in place. Removing SQL files from the repository does not undo changes already applied there.## Collector route maps and live tracking

Apply `collector_tracking.sql` after `phase3_alignment.sql` on the target database. It enables Realtime for truck locations and installs the itinerary query under existing row-level security.

For existing databases, also run migrations `20261130000200_allow_truck_location_replacement.sql` and `20261130000300_use_database_clock_for_gps_samples.sql` in timestamp order. They let a new trip replace the truck's previous location row and make the database assign monotonic GPS timestamps, preventing stale device clocks from rejecting updates.

Stops are the registered residences in the assigned service area. A saved route path orders them by position along the line. Routes without geometry connect stops in address order.

Install a fresh Android or iOS development build. Start a trip, choose **Enable background GPS**, and grant background location access. Lock the device and verify that the truck update time advances on a second signed-in device while the collector moves. Pause or complete the trip and verify updates stop. After resuming, enable background GPS again if needed.

## Resident proximity notifications

For an existing database, apply `migrations/20261130000600_proximity_notifications.sql` after the GPS migrations. It allows residents to register Expo push tokens, queues one approaching-truck notice per resident and active trip within 2 km, and enables notification Realtime updates. Fresh databases get the same trigger and token policies from `schema.sql`.

## Admin-created collector accounts

Deploy the updated `manage-users` Edge Function with `supabase functions deploy manage-users`. From **Manage Collectors > Add**, an active admin enters the collector's name and email, and may set a password; leaving it blank makes the server generate a random temporary password. The function validates the admin session, creates an email-confirmed Auth account, sets its profile to `collector` and `active`, and writes an `account` notification greeting the collector by name with their email and temporary password. The notification appears in the collector's in-app Notifications list after sign-in. The admin also sees the sign-in details once after creation and can share them so the collector can sign in. This flow does not send an email or a push notification.

For an existing database, apply `migrations/20261203000100_grant_service_role_collector_provisioning.sql` before using this function. Fresh databases receive the grants from `schema.sql`.

## Resident collection notices

Apply `migrations/20261203000200_resident_schedule_trip_notifications.sql` to an existing database, then deploy `supabase/functions/deliver-resident-notifications` with `supabase functions deploy deliver-resident-notifications`. Residents with an active account and a registered residence on the route receive one in-app notice and a push notification when an admin creates the schedule. They receive one more of each when the assigned collector starts the trip. Push delivery requires the resident to have granted notification permission and registered an Expo push token, and the Android/iOS app build must have valid FCM/APNs credentials configured. The in-app notification remains available even if push delivery fails.

Deploy the Edge Function from the repository root with `supabase functions deploy deliver-proximity-notices`. Supabase supplies the project URL and keys to the function. Configure the Expo push access token as the `EXPO_ACCESS_TOKEN` function secret when the Expo project requires authenticated push requests. Install a new iOS or Android development build, sign in as a resident, grant notification permission, then start an assigned collector trip and verify an approaching notice appears in the resident notification list and push notification tray. Push delivery requires valid Expo/APNs/FCM credentials; web clients receive in-app Realtime notices but do not register an Expo native push token.

## Service area boundaries

Run `service_area_details.sql` in the project's Supabase SQL Editor before deploying the updated admin form. Existing areas retain their boundaries. In **Barangays & Service Areas**, open an area, enter its city or municipality, and review the saved outline. For an old placeholder boundary, find the barangay on the map and choose **Redraw boundary** before saving.
