// How far back an admin may generate a missed paper (PA-4.9). The backend
// enforces it; the UI only uses it to bound pickers and to explain a refusal.
export const MAX_BACKFILL_DAYS = 31;

// PA-5.11: a paper is "stuck" once its sale date is more than this many days
// before today and it is still not FINALIZED.
export const STUCK_AFTER_DAYS = 1;
