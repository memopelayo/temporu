# Pro — Campana personal (bloque 1)

QA only. The bell is an inbox, not the Alert Center. The same alert ID is referenced in the inbox; marking it read does not resolve, snooze, or assign it. Read state belongs to each authenticated user. Scope and data permissions are checked by the database, including finance. Global managers entering a local agenda keep the global feed. Owners managing a location explicitly retain the local inbox. Local admins retain their location's agenda notifications.

| Event | Local admin | General manager | Owner |
|---|---|---|---|
| Individual booking, cancellation, schedule change | Assigned location | No | Only inside own local agenda |
| Occupancy, aggregate cancellations, demand indicators | — | Scoped statistics | Demand; high-priority capacity/cancellation |
| Financial performance | — | With finance and statistics | Yes |
| Assigned existing alert | — | If authorized | If authorized |
| Professional absence, unresolved affected bookings | Future: location | Future: scoped/escalated | Future: exceptional impact |
| Subscription renewal / failed payment | No | Future: explicitly authorized | Future: yes |
| Subscription expiry with operational impact | Future: affected roles | Future: affected roles | Future: yes |
| Temporu announcements / updates | Future: by audience | Future: by audience | Future: by audience |

The alert producers already present in Pro power the first block; missing absence and announcement/billing producers are **not** simulated. Later producers should emit durable events with stable identifiers, recipient scope, permissions, priority, and per-user read state. Do not conflate priority with audience. Feed read visibility is 90 days (existing alert retention); unread items require an active pending match. When an alert ceases matching, it is no longer an unread notification. Previously read items can remain visible subject to continued permissions. The global UI refreshes when opened and periodically while visible; alert calculations are throttled. No push/SMS/WhatsApp or email is added.
