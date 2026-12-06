import { refusePreview } from '@/lib/landing/refuse-preview'

// A preview's sample link (/o/preview): it opens no offer. Refused, nothing recorded (lib/landing/preview.ts).
//
// /o/preview/* is the console's preview mirror, not a duplicate of /o/[code]: it renders the real landing pages
// with the same renderer so the two cannot drift, but records no event, creates no consumer and sends no OTP.
// Do not remove these routes; the console's Preview button posts to them.
export const GET = refusePreview
export const POST = refusePreview
