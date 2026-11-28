# Waste collection database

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

The schema is a fresh-install script. If earlier setup scripts already succeeded in a project, leave that database in place. Removing SQL files from the repository does not undo changes already applied there.## Collector route maps and live tracking

Apply `collector_tracking.sql` after `phase3_alignment.sql` on the target database. It enables Realtime for truck locations and installs the itinerary query under existing row-level security.

Stops are the registered residences in the assigned service area. A saved route path orders them by position along the line. Routes without geometry connect stops in address order.

Install a fresh Android or iOS development build. Start a trip, choose **Enable background GPS**, and grant background location access. Lock the device and verify that the truck update time advances on a second signed-in device while the collector moves. Pause or complete the trip and verify updates stop. After resuming, enable background GPS again if needed.

## Service area boundaries

Run `service_area_details.sql` in the project's Supabase SQL Editor before deploying the updated admin form. Existing areas retain their boundaries. In **Barangays & Service Areas**, open an area, enter its city or municipality, and review the saved outline. For an old placeholder boundary, find the barangay on the map and choose **Redraw boundary** before saving.
