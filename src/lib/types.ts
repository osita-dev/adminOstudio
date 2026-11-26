// ============================================================
// DATA TYPES (stage 08 — data model)
//
// Two shapes per table:
//   *Row      = the database's snake_case columns (exact DDL
//               in supabase/setup.sql)
//   *         = camelCase app shape the screens render
//   map*()    = the one place the two shapes meet — screens
//               never see snake_case, SQL never sees camelCase.
// ============================================================

export type ApplicationStatus =
  | "new"
  | "reviewing"
  | "shortlisted"
  | "contacted"
  | "closed";

export type InquiryStatus = "new" | "contacted" | "booked" | "closed";

export type BookingStatus =
  | "pending"
  | "confirmed"
  | "declined"
  | "completed";

export type FeedbackStatus = "new" | "reviewed" | "closed";

// How the guest will use the studio — the fork on the Studio
// Rental booking form. "space" = they bring their own crew and
// gear · "crew" = O Studio shoots it. Null for requests that
// arrived before supabase/studio_bookings_migration.sql ran.
export type StudioMode = "space" | "crew";

export type TableName =
  | "creator_applications"
  | "project_inquiries"
  | "studio_bookings"
  | "feedback_responses"
  | "job_applications";

// --- Database rows (snake_case) -----------------------------

export interface CreatorApplicationRow {
  id: string;
  created_at: string;
  status: ApplicationStatus;
  full_name: string;
  phone: string;
  email: string;
  location: string;
  interests: string[] | null;
  experience: string;
  equipment: string[] | null;
  created_before: string;
  work_samples: string | null;
  video_idea: string;
  audience_interest: string;
  resourcefulness: string;
  collaboration: string;
  local_availability: string;
  schedule: string;
  motivation: string;
  creative_challenge: string;
  practical_task: string;
  confirmed_accuracy: boolean | null;
  confirmed_ownership: boolean | null;
  final_notes: string | null;
}

export interface ProjectInquiryRow {
  id: string;
  created_at: string;
  status: InquiryStatus;
  service: string;
  project_type: string;
  event_date: string | null;
  location: string | null;
  expected_guests: string | null;
  budget_range: string;
  description: string;
  additional_requirements: string | null;
  name: string;
  phone: string;
  email: string;
}

export interface StudioBookingRow {
  id: string;
  created_at: string;
  status: BookingStatus;
  studio: string;
  booking_date: string;
  booking_time: string;
  purpose: string;
  name: string;
  phone: string;
  email: string;
  notes: string | null;
  // Studio Rental upgrade — every one of these is optional because
  // the columns do not exist until studio_bookings_migration.sql
  // has been run. The site writes the same information into
  // `purpose` / `notes` until then, so nothing is ever lost.
  mode?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  duration_minutes?: number | null;
  party_size?: number | null;
  guest_gear?: string | null;
  studio_gear?: string | null;
  needs_technician?: string | null;
  load_in?: string | null;
  deliverables?: string[] | null;
  usage?: string | null;
  turnaround?: string | null;
}

// Launch feedback — one row per guest from /feedback.
export interface FeedbackRow {
  id: string;
  created_at: string;
  status: FeedbackStatus;
  guest_id: string | null;
  name: string | null;
  phone: string | null;
  how_heard: string | null;
  how_heard_other: string | null;
  rating: number;
  what_we_do: string | null;
  top_service: string | null;
  stood_out: string | null;
  do_better: string | null;
  expected_missing: string | null;
  add_one_thing: string | null;
  would_use: string | null;
  what_would_change: string | null;
  anything_else: string | null;
  questions: string | null;
  photo_consent: string;
  contact_consent: string | null;
}

// Short CV application for an open position — the short form on
// /careers/customer-relations (one row per applicant).
export interface JobApplicationRow {
  id: string;
  created_at: string;
  status: ApplicationStatus;
  position: string;
  full_name: string;
  phone: string;
  email: string;
  cv_link: string | null;
  cv_file: string | null;
}

// --- App shapes (camelCase) --------------------------------

export interface CreatorApplication {
  id: string;
  createdAt: string;
  status: ApplicationStatus;
  fullName: string;
  phone: string;
  email: string;
  location: string;
  interests: string[];
  experience: string;
  equipment: string[];
  createdBefore: string;
  workSamples: string | null;
  videoIdea: string;
  audienceInterest: string;
  resourcefulness: string;
  collaboration: string;
  localAvailability: string;
  schedule: string;
  motivation: string;
  creativeChallenge: string;
  practicalTask: string;
  confirmedAccuracy: boolean;
  confirmedOwnership: boolean;
  finalNotes: string | null;
}

export interface ProjectInquiry {
  id: string;
  createdAt: string;
  status: InquiryStatus;
  service: string;
  projectType: string;
  eventDate: string | null;
  location: string | null;
  expectedGuests: string | null;
  budgetRange: string;
  description: string;
  additionalRequirements: string | null;
  name: string;
  phone: string;
  email: string;
}

export interface StudioBooking {
  id: string;
  createdAt: string;
  status: BookingStatus;
  studio: string;
  bookingDate: string;
  bookingTime: string;
  mode: StudioMode | null;
  durationMinutes: number | null;
  partySize: number | null;
  purpose: string;
  guestGear: string | null;
  studioGear: string | null;
  needsTechnician: string | null;
  loadIn: string | null;
  deliverables: string[];
  usage: string | null;
  turnaround: string | null;
  name: string;
  phone: string;
  email: string;
  notes: string | null;
}

export interface Feedback {
  id: string;
  createdAt: string;
  status: FeedbackStatus;
  guestId: string | null;
  name: string | null;
  phone: string | null;
  howHeard: string | null;
  howHeardOther: string | null;
  rating: number;
  whatWeDo: string | null;
  topService: string | null;
  stoodOut: string | null;
  doBetter: string | null;
  expectedMissing: string | null;
  addOneThing: string | null;
  wouldUse: string | null;
  whatWouldChange: string | null;
  anythingElse: string | null;
  questions: string | null;
  photoConsent: string;
  contactConsent: string | null;
}

// --- Mappers ------------------------------------------------

export const mapApplication = (row: CreatorApplicationRow): CreatorApplication => ({
  id: row.id,
  createdAt: row.created_at,
  status: row.status,
  fullName: row.full_name,
  phone: row.phone,
  email: row.email,
  location: row.location,
  interests: row.interests ?? [],
  experience: row.experience,
  equipment: row.equipment ?? [],
  createdBefore: row.created_before,
  workSamples: row.work_samples,
  videoIdea: row.video_idea,
  audienceInterest: row.audience_interest,
  resourcefulness: row.resourcefulness,
  collaboration: row.collaboration,
  localAvailability: row.local_availability,
  schedule: row.schedule,
  motivation: row.motivation,
  creativeChallenge: row.creative_challenge,
  practicalTask: row.practical_task,
  confirmedAccuracy: row.confirmed_accuracy ?? false,
  confirmedOwnership: row.confirmed_ownership ?? false,
  finalNotes: row.final_notes,
});

export const mapInquiry = (row: ProjectInquiryRow): ProjectInquiry => ({
  id: row.id,
  createdAt: row.created_at,
  status: row.status,
  service: row.service,
  projectType: row.project_type,
  eventDate: row.event_date,
  location: row.location,
  expectedGuests: row.expected_guests,
  budgetRange: row.budget_range,
  description: row.description,
  additionalRequirements: row.additional_requirements,
  name: row.name,
  phone: row.phone,
  email: row.email,
});

// Requests that arrived before the migration carry the mode as a
// prefix on `purpose` (the site's bookings.ts fallback), so the
// admin reads it from there and strips it from the visible text.
// Once the columns exist the prefix is never written again.
const MODE_PREFIX = /^\[(Space only|With O Studio)\]\s*/;

const modeFrom = (row: StudioBookingRow): StudioMode | null => {
  if (row.mode === "space" || row.mode === "crew") return row.mode;
  const match = (row.purpose ?? "").match(MODE_PREFIX);
  if (!match) return null;
  return match[1] === "Space only" ? "space" : "crew";
};

export const mapBooking = (row: StudioBookingRow): StudioBooking => ({
  id: row.id,
  createdAt: row.created_at,
  status: row.status,
  studio: row.studio,
  bookingDate: row.booking_date,
  bookingTime: row.booking_time,
  mode: modeFrom(row),
  durationMinutes: row.duration_minutes ?? null,
  partySize: row.party_size ?? null,
  purpose: (row.purpose ?? "").replace(MODE_PREFIX, ""),
  guestGear: row.guest_gear ?? null,
  studioGear: row.studio_gear ?? null,
  needsTechnician: row.needs_technician ?? null,
  loadIn: row.load_in ?? null,
  deliverables: row.deliverables ?? [],
  usage: row.usage ?? null,
  turnaround: row.turnaround ?? null,
  name: row.name,
  phone: row.phone,
  email: row.email,
  notes: row.notes,
});

export const mapFeedback = (row: FeedbackRow): Feedback => ({
  id: row.id,
  createdAt: row.created_at,
  status: row.status,
  guestId: row.guest_id,
  name: row.name,
  phone: row.phone,
  howHeard: row.how_heard,
  howHeardOther: row.how_heard_other,
  rating: row.rating,
  whatWeDo: row.what_we_do,
  topService: row.top_service,
  stoodOut: row.stood_out,
  doBetter: row.do_better,
  expectedMissing: row.expected_missing,
  addOneThing: row.add_one_thing,
  wouldUse: row.would_use,
  whatWouldChange: row.what_would_change,
  anythingElse: row.anything_else,
  questions: row.questions,
  photoConsent: row.photo_consent,
  contactConsent: row.contact_consent,
});

export interface JobApplication {
  id: string;
  createdAt: string;
  status: ApplicationStatus;
  position: string;
  fullName: string;
  phone: string;
  email: string;
  cvLink: string | null;
  // Storage path of the uploaded PDF in the private `job-cvs`
  // bucket — null when the applicant sent a link only.
  cvFile: string | null;
}

export const mapJobApplication = (row: JobApplicationRow): JobApplication => ({
  id: row.id,
  createdAt: row.created_at,
  status: row.status,
  position: row.position,
  fullName: row.full_name,
  phone: row.phone,
  email: row.email,
  cvLink: row.cv_link,
  cvFile: row.cv_file ?? null,
});
