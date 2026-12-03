# Tiket dan agihan meja

Approved by user on 2026-12-03. Participants receive their existing digital ticket after attendance confirmation, now with a randomly assigned table. Secretariat enters table count and seats per table when creating or editing a session. Select randomly from tables with vacancies and persist the assignment. Repeat confirmation returns the same ticket and table. A full session rejects new confirmations with a counter referral.

## Approach
Use a database transaction and session row lock for assignment, shared by self and admin check-in. Browser-only randomness cannot protect concurrent capacity or persist retries. Existing QR, ticket export and participant numbering continue working.

## Compatibility and builder decisions
Existing sessions without seating remain usable until configured. Configuration assigns seats to existing attendees atomically, or rejects insufficient capacity. Assigned tables never change when capacity is edited; reductions below occupied table numbers or occupancy are rejected. No email delivery is added; the existing ticket page is the delivery mechanism.
