import { xhrPut } from '../../features/uc03-p2/workspace/p2Uploader';
import type { ReviewerClosureFlag } from '../../features/uc03-p2/workspace/JourneyClosedBadge';
import type { ClosureItemKind, ObservationSeverity, ReviewerClosureRecord } from './reviewerClosure';
import { auditCoreRawRequest, auditCoreRequest } from './client';
import type { TmTaskStatus } from './taskManager';

/**
 * Budget for the heavier Audit Core reads (Booking & Delivery / Journey 360
 * list, Bookings summary, Task Queue, Duplicate bookings, and a Journey's
 * documents, stage, overview and Journey 360 read model). Audit Core gives
 * each SQL statement 10 seconds of its own (statement_timeout) on top of the
 * pool wait, Security permission check and serialisation. The default 10 s
 * client budget therefore gave up before Audit Core did on a slow Railway
 * database (WEB-AC-TIMEOUT with nothing shown): the browser aborted, the
 * statement kept running server-side, and every retry / page change added
 * one more running copy. Waiting a little longer than the server's own
 * budget lets a slow-but-working read succeed and, when it does fail, lets
 * Audit Core's own error (with its reference) reach the screen.
 */
const LIST_READ_TIMEOUT_MS = 20_000;

export type P2JourneyListItem = {
  journey_id: string;
  reviewerClosure?: ReviewerClosureFlag | null;
  journey_reference?: string | null;
  booking_confirm_date?: string | null;
  delivered_at?: string | null;
  planned_delivery_at?: string | null;
  created_at_utc?: string;
  /** False for an existing (Phase 1) journey Phase 2 has not processed yet. */
  phase2?: boolean;
  /** Delivered, cancelled, duplicate or closed without delivery. */
  closed?: boolean;
  cancelled?: boolean;
  /** Pages or uploads whose processing failed for good, and pages waiting for a retry. */
  failed_pages?: number;
  retrying_pages?: number;
  booking_status?: string | null;
  booking_completed_at?: string | null;
  delivery_completed_at?: string | null;
  /** The Team Lead reviewed the completed delivery. */
  delivery_reviewed_at?: string | null;
  booking_submitted_at?: string | null;
  delivery_submitted_at?: string | null;
  pc_open_tasks?: number;
  tl_open_tasks?: number;
  /** What a Phase 2 journey holds, from the stage engine's gate records; null until they are evaluated. */
  kyc_status?: 'PASS' | 'WAITING' | 'FAIL' | null;
  docs_required?: number | null;
  docs_received?: number | null;
  customer_name: string;
  mobile_last4?: string | null;
  dealer_name: string;
  outlet_name: string;
  vehicle?: string | null;
  current_stage: string;
  booking_completion_state: string;
  delivery_completion_state: string;
  booking_receipt_total: string;
  booking_minimum_amount?: string | null;
  manual_verification_pending_count: number;
  documents: number;
  total_tasks: number;
  open_tasks: number;
  overdue_tasks: number;
  open_findings: number;
  updated_at_utc: string;
  /** Actual net minus standard net across the deal; null until every
   * priced line has an actual. Absent from an older Audit Core. */
  price_variance?: string | null;
  /** False until a delivery document is on file: no variance is shown before (2026-10-28). */
  delivery_started?: boolean;
  /** Deal Type (INSCOPE / OUTSCOPE / MR / LEASE / BULK); null until the VIN is
   * read or the Team Lead sets it. Absent from an older Audit Core. */
  deal_type?: string | null;
  /** INDIVIDUAL / CORPORATE / COMPANY. */
  customer_type?: string | null;
  /** DEALERSHIP / SELF, and who decided it (PC, DOCUMENT, UNCONFIRMED, DEFAULT). */
  insurance_type?: string | null;
  insurance_decided_by?: string | null;
  /** Observation severity (2026-11-18): a person's over the system's; null for none. */
  observation_severity?: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  observation_severity_set_by_person?: boolean;
  /** Not in DMS (2026-11-22): the latest DMS report lists the booking as in Verigence but not in
   * the DMS, with the cross-check's reason; null when it does not. */
  not_in_dms_code?: string | null;
  not_in_dms_reason?: string | null;
  not_in_dms_detail?: string | null;
  not_in_dms_report_date?: string | null;
  /** The PC who started the journey, as their app named them. */
  pc_name?: string | null;
  /** The outlet's own id (code), for the TL's columns. */
  outlet_code?: string | null;
  /** When the journey opened for the PC: the first document uploaded. */
  opened_at?: string | null;
  /** The PC's last upload (first upload: opened_at). */
  last_upload_at?: string | null;
  /** A page of the journey is still being read. */
  processing_now?: boolean | null;
  /** The latest upload day's uploads: first upload, and the last page read. */
  upload_started_at?: string | null;
  upload_finished_at?: string | null;
};

export type P2JourneyListResponse = { items: P2JourneyListItem[]; view?: string; offset?: number; nextOffset?: number | null };

/** Tabs of the journey list (Audit Core uc03_p2_journey_views). */
export type P2JourneyView =
  | 'needs_action' | 'processing' | 'with_tl'
  | 'needs_tl' | 'high_risk' | 'overdue' | 'stuck'
  | 'open' | 'closed' | 'all';

export type P2JourneyFilters = {
  /** Customer name, mobile number (full or part; spaces, +91 and a leading 0 ignored), vehicle, outlet or Journey ID. */
  search?: string;
  month?: string;
  /** One Dealership of the Project (the TL / PM / Executive list, 2026-11-09). */
  dealerId?: string;
  /** Bookings only / Deliveries only (2026-11-09): a booking by its booking date, a delivery by its
   *  delivery date (started or delivered) -- the month figures' own; empty for both. */
  kind?: P2JourneyKind | '';
  /** Observation severity (2026-11-18): HIGH / MEDIUM / LOW, or NONE (no severity); empty for all. */
  severity?: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE' | '';
  /** Only bookings the latest DMS report lists as in Verigence but not in the DMS (2026-11-22). */
  notInDms?: boolean;
  outletId?: string;
  pcActorId?: string;
  /** 'business': the month is the booking date's (bookings) or the delivery date's (deliveries) --
   *  the Team Lead dashboard's calendar month (2026-11-07); otherwise the month the journey started. */
  monthBasis?: 'business';
  /** A date range (product owner 2026-11-14), YYYY-MM-DD: a journey whose booking date or delivery
   *  date is in it; takes the place of the month. */
  dateFrom?: string;
  dateTo?: string;
};

export type P2JourneyKind = 'booking' | 'delivery';

/** One search suggestion (Audit Core journeys:suggest): the list's own matching, a few at a time. */
export type P2JourneySuggestion = {
  journeyId: string;
  journeyReference: string | null;
  customerName: string | null;
  /** Masked to the last four ("******3210"); null when no number is known. */
  mobileMasked: string | null;
  dealerName: string | null;
  outletName: string | null;
  pcName: string | null;
  vehicle: string | null;
  kind: 'BOOKING' | 'DELIVERY';
  /** The booking date of a booking, the delivery date of a delivery (YYYY-MM-DD). */
  date: string | null;
};

/** How a page of journeys is ordered: the tab's own order (most urgent first), or Outlet by Outlet. */
export type P2JourneySort = 'priority' | 'outlet';

export type P2JourneyCounts = Record<
  'all' | 'open' | 'closed' | 'booking_open' | 'delivery_open' | 'needs_action' | 'processing' | 'with_tl' | 'needs_tl' | 'high_risk' | 'overdue' | 'stuck',
  number
> & {
  /** With a month on the business basis (2026-11-26): a Journey is a booking until it is a delivery.
   * Bookings are the Journeys booked in the month and not yet a delivery; deliveries the ones whose
   * delivery date is in it; the two never overlap. */
  bookings_in_month?: number;
  deliveries_in_month?: number;
  /** Booked and delivered in the month: within `deliveries_in_month` (absent from an older Audit Core). */
  converted_in_month?: number;
} & DealTypeCounts;

/** The period's deliveries by Deal Type (2026-12-12; absent from an older Audit Core). */
export type DealTypeCounts = {
  deliveries_inscope?: number;
  deliveries_outscope?: number;
  /** MR, Lease or Bulk. */
  deliveries_other_deal_type?: number;
  deliveries_deal_type_not_set?: number;
};

export type P2JourneyBreakdownRow = {
  total: number; booking_open: number; delivery_open: number;
  open: number; needs_tl: number; overdue: number; high_risk: number; stuck: number; closed: number;
} & DealTypeCounts;

export type P2JourneyCountsResponse = {
  counts: P2JourneyCounts;
  byDealer?: (P2JourneyBreakdownRow & { dealer_id: string; dealer_name: string | null })[];
  byOutlet?: (P2JourneyBreakdownRow & {
    outlet_id: string; outlet_name: string | null; outlet_code: string | null;
    /** The Outlet's Dealership (absent from an Audit Core older than 2026-11-09). */
    dealer_id?: string | null;
  })[];
  byPc?: (P2JourneyBreakdownRow & { pc_actor_id: string | null; pc_name: string | null })[];
};

type P2BookingGate = {
  passed: boolean;
  label?: string;
  kind?: string;
  action?: string;
  documentCount?: number;
  receiptTotal?: string;
  minimumAmount?: string;
  shortfall?: string;
  receiptCount?: number;
  pendingCount?: number;
  documents?: string[] | Record<string, number>;
};

type P2BookingStage = {
  stage: string;
  bookingCompletionState: string;
  minimumBookingAmount: string;
  bookingReceiptTotal: string;
  manualVerificationPending: number;
  gates: Record<string, P2BookingGate>;
};




/** One page's health (decision 2026-10-01): a classified page holds values
 * within eight hours or names the one action a person can take. */
type P2PageHealthState =
  | 'READ' | 'WAITING' | 'STUCK' | 'NOT_READ' | 'NOTHING_READ' | 'REJECTED' | 'FAILED'
  | 'UNCLASSIFIED' | 'OTHERS' | 'SUPERSEDED' | 'HIDDEN';
type P2PageHealthAction = 'READ_AGAIN' | 'UPLOAD_AGAIN' | 'READ_AS_IS' | 'RETRY' | 'SET_TYPE' | 'RESTORE';
export type P2PageHealth = {
  state: P2PageHealthState;
  action: P2PageHealthAction | null;
  since?: string | null;
  ageSeconds: number;
};
export type P2DocumentHealthSummary = Record<
  'read' | 'waiting' | 'stuck' | 'notRead' | 'nothingRead' | 'rejected' | 'failed'
  | 'unclassified' | 'others' | 'superseded' | 'defects', number>;
export type P2DocumentDefect = {
  queueId: string; batchId: string; filename: string; pageNumbers: number[];
  templateKey?: string | null; state: P2PageHealthState; since?: string | null;
};

export type P2DocumentPage = {
  queueId: string;
  health?: P2PageHealth | null;
  unitKind?: 'PAGE' | 'GROUP';
  pageNumbers?: number[];
  mergedIntoQueueId?: string | null;
  groupSource?: 'SYSTEM' | 'PC' | null;
  templateKey?: string | null;
  displayName?: string | null;
  requirement?: string | null;
  /** The PC set this page's type (or kept it as Others). */
  typeSetByPc?: boolean;
  status_reason?: string | null;
  page_number: number;
  client_upload_id: string;
  diDocumentId?: string;
  classified_document_type?: string | null;
  business_stage?: string | null;
  queue_status: string;
  attempt_count: number;
  extracted_field_count: number;
  last_error?: string | null;
  created_at_utc: string;
  updated_at_utc: string;
};

export type P2DocumentBatch = {
  batchId: string;
  original_filename: string;
  content_type?: string | null;
  size_bytes: number;
  sha256?: string | null;
  page_count: number;
  batch_status: string;
  grouping_status?: string;
  created_at_utc: string;
  updated_at_utc: string;
  /** Set when this upload was refused as the same file as an earlier one. */
  duplicateOf?: { batchId: string; filename: string; uploadedAtUtc: string } | null;
  pages: P2DocumentPage[];
  documents?: Array<P2DocumentPage & { memberPages: P2DocumentPage[] }>;
};

export type P2DocumentLineage = {
  evidenceId: string;
  documentId: string;
  document_type_key?: string | null;
  process_area?: string | null;
  association_status: 'ACTIVE' | 'SUPERSEDED' | 'VOIDED' | 'UNLINKED';
  supersedesEvidenceId?: string | null;
  processing_status_cache?: string | null;
  verification_status_cache?: string | null;
  confirmation_status_cache?: string | null;
  linked_at_utc: string;
  original_filename?: string | null;
  templateKey?: string;
  displayName?: string;
  requirement?: string;
};

export type P2ChecklistItem = {
  templateKey: string;
  displayName: string;
  stage: 'BOOKING' | 'DELIVERY';
  requirement: 'REQUIRED' | 'OPTIONAL' | 'CONDITIONAL' | 'SUPPORTING';
  /** Why a conditional document is needed, e.g. "The deal claims a corporate discount." */
  reason?: string | null;
  /** COVERED: another document of the same group met it (PAN or Aadhaar). */
  status: 'RECEIVED' | 'COVERED' | 'MISSING';
  /** A conditional document; `requirement` is REQUIRED once evidence triggered it. */
  conditional?: boolean;
  /** Documents where any one meets the requirement share a group. */
  group?: string | null;
  groupLabel?: string | null;
  readyCount: number;
  documentIds: string[];
};

/** Whose file an upload is, from the documents in it (2026-10-31). BELONGS:
 * this booking's customer; FOREIGN: another person's, so Audit Core takes it
 * out of this booking (and may move it to that customer's booking); UNKNOWN:
 * nothing in it names a person yet. */
export type P2FileIdentity = {
  status: 'BELONGS' | 'FOREIGN' | 'UNKNOWN';
  personName?: string | null;
  maskedPan?: string | null;
  reason?: string | null;
};

/** One uploaded file of a Journey, as the PC named it. */
export type P2JourneyFile = {
  batchId: string;
  fileName: string;
  uploadedAtUtc: string;
  identity: P2FileIdentity;
  /** The booking a FOREIGN file was moved to, when Audit Core found it. */
  movedTo?: { journeyId: string; reference: string } | null;
};

export type P2DocumentsResponse = {
  journeyId: string;
  batches: P2DocumentBatch[];
  documents?: P2DocumentLineage[];
  checklist?: P2ChecklistItem[];
  conditions?: string[];
  counts?: P2UploadCounts;
  documentHealth?: { summary: P2DocumentHealthSummary; defects: P2DocumentDefect[] };
  /** The Journey's files and whose each one is. Absent from an older Audit Core. */
  files?: P2JourneyFile[];
  /** The customer as named from the documents; null until identified. Absent from an older Audit Core. */
  customerName?: string | null;
};

type P2TemplateField = {
  key: string;
  label: string;
  type: string;
  required: boolean;
  isKey: boolean;
  reviewThreshold: number;
};

export type P2Template = {
  key: string;
  displayName: string;
  stage: string;
  requirement: string;
  condition?: string | null;
  pageShape: string;
  maxPages: number;
  diTypes: string[];
  reviewThreshold: number;
  keyFields: string[];
  fields: P2TemplateField[];
};

export type P2TemplatesResponse = {
  version: number;
  templates: P2Template[];
  stages: Array<{ code: string; states: string[]; gates: Array<{ key: string; kind: string; label: string; action: string }> }>;
};


export type P2DocumentReviewField = {
  canonicalFieldId: string;
  fieldKey: string;
  sourceFactVersion: number;
  extractedValue: unknown;
  modifiedValue: unknown;
  effectiveValue: unknown;
  confidenceScore: number | null;
  isModified: boolean;
  reviewedByActorId?: string | null;
  reviewedAtUtc?: string | null;
  pageNo: number | null;
  evidenceRegion: Record<string, unknown> | null;
  /** Why Audit Core wants this value looked at (LOW_CONFIDENCE,
   * DATE_BEFORE_FLOOR, DATE_UNREADABLE); empty when it stands as read.
   * Absent from an older Audit Core, in which case the confidence decides. */
  reviewReasons?: string[];
  /** A correction the PC proposed that the Team Lead has not decided yet.
   * While it is open the field is neither edited nor confirmed again. */
  pendingCorrection?: { taskId: string; proposedValue: unknown; proposedAtUtc: string | null } | null;
  /** A table field's lines (NDC charges and payments, ledger vouchers,
   * invoice lines), each corrected on its own; null for any other field.
   * Absent from an older Audit Core. */
  rows?: P2LineItem[] | null;
  /** The lines as DI read them, to show which lines were corrected or added. */
  extractedRows?: P2LineItem[] | null;
};

export type P2LineItem = Record<string, unknown>;

export type P2LineItemChange = {
  operation: 'UPDATE' | 'ADD' | 'REMOVE';
  /** The line's position as shown; for ADD, where to insert (omit: at the end). */
  rowIndex?: number;
  /** The line as shown (UPDATE / REMOVE): refused if someone changed it meanwhile. */
  expectedRow?: P2LineItem;
  /** The new line (UPDATE / ADD). */
  row?: P2LineItem;
  remarks?: string;
};

/** Correct, add or remove one line of a table field (2026-11-09). */
export function changeP2LineItem(
  tenantId: string,
  journeyId: string,
  documentId: string,
  field: { fieldKey: string; canonicalFieldId: string; sourceFactVersion: number },
  change: P2LineItemChange,
  accessToken?: string,
): Promise<{ applied: boolean; line: number; rows: P2LineItem[] }> {
  return auditCoreRequest(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/documents/${encodeURIComponent(documentId)}/fields/${encodeURIComponent(field.fieldKey)}/rows`),
    {
      method: 'POST', accessToken, cache: 'no-store',
      body: JSON.stringify({
        canonicalFieldId: field.canonicalFieldId,
        sourceFactVersion: field.sourceFactVersion,
        ...change,
      }),
    },
  );
}

export type P2DocumentReview = {
  journeyId: string;
  documentId: string;
  documentTypeKey: string | null;
  stage: 'BOOKING' | 'DELIVERY';
  originalFilename: string;
  processingStatus: string | null;
  confirmationStatus: string | null;
  contentAvailable: boolean;
  diReadError: string | null;
  /** False for a copy the Journey no longer uses (replaced, removed, another booking): read-only. */
  copyInUse?: boolean;
  notInUseReason?: 'REPLACED' | 'REMOVED' | 'OTHER_BOOKING' | null;
  notInUseDetail?: string | null;
  /** The copy in use in its place, when there is exactly one. */
  currentDocumentId?: string | null;
  fields: P2DocumentReviewField[];
  correctionHistory: Array<{
    fieldKey: string;
    canonicalFieldId?: string | null;
    sourceFactVersion: number;
    extractedValue: unknown;
    effectiveValue: unknown;
    reviewedByActorId?: string | null;
    reviewedAtUtc?: string | null;
  }>;
  relatedTasks: Array<{
    taskId: string;
    taskType: string;
    title: string;
    status: string;
    sourceType: string;
    sourceCode?: string | null;
    createdAtUtc: string;
  }>;
  relatedRules: string[];
};

export type P2FieldCorrectionResult = {
  documentId: string;
  fieldKey: string;
  applied: boolean;
  taskId: string | null;
};

export type P2Task = {
  source_system: 'P2' | 'LEGACY';
  reviewerClosure?: ReviewerClosureFlag | null;
  legacy_queue_url?: string | null;
  priority_rank?: number | null;
  task_id: string;
  journey_id: string;
  root_task_id?: string | null;
  parent_task_id?: string | null;
  round_number: number;
  task_type: string;
  category: string;
  origin_kind: 'SYSTEM' | 'HUMAN';
  source_type: string;
  source_code?: string | null;
  title: string;
  description: string;
  reference: Record<string, unknown>;
  severity: string;
  priority?: string | null;
  assigned_role_code: string;
  assigned_actor_id?: string | null;
  raised_by_actor_id?: string | null;
  raised_by_role_code?: string | null;
  allowed_actions: string[];
  completion_protocol: string;
  task_status: string;
  due_at_utc?: string | null;
  created_at_utc: string;
  updated_at_utc: string;
  customer_name?: string | null;
  dealer_name?: string | null;
  outlet_name?: string | null;
  vehicle?: string | null;
  journey_reference?: string | null;
  queue_tab?: 'DOCUMENTS' | 'MANUAL_VERIFICATION' | 'OTHER';
  /** The Documents group (2026-10-21): set on document work only. */
  document_category?: P2DocumentCategory | null;
  document?: P2TaskDocument | null;
  comment_count?: number;
  verified_at_utc?: string | null;
  completion_result?: Record<string, unknown>;
};

type P2TaskEvent = {
  task_event_id: number;
  event_type: string;
  actor_id?: string | null;
  actor_role_code?: string | null;
  comment?: string | null;
  details?: Record<string, unknown>;
  created_at_utc: string;
};

export type P2TaskDetail = P2Task & { events: P2TaskEvent[] };

export type P2TaskTab = 'ALL' | 'DOCUMENTS' | 'MANUAL_VERIFICATION';

/** The four kinds of document work (product owner 2026-10-21). */
export type P2DocumentCategory = 'MANUAL_VERIFICATION' | 'FAILED_TO_READ' | 'IMAGE_QUALITY' | 'MISSING_DOCUMENT';

/** What a document task row shows: the file, the page(s), why in plain words, the document to open. */
export type P2TaskDocument = {
  category: P2DocumentCategory;
  categoryLabel: string;
  file?: string | null;
  pages: number[];
  reason?: string | null;
  documentId?: string | null;
};

export type P2DocumentCounts = Record<'TOTAL' | P2DocumentCategory, number>;

export type P2TasksResponse = {
  items: P2Task[];
  counts?: Record<P2TaskTab, number>;
  /** The whole queue before the list's cap of 500 (2026-11-14); the list's own length is not the queue. */
  total?: { open: number; overdue: number; listed: number };
  /** Document tasks per category across the queue, and per journey. */
  documentCounts?: P2DocumentCounts;
  documentCountsByJourney?: Record<string, P2DocumentCounts>;
  sources?: { p2: number; legacy: number };
};

function path(tenantId: string, suffix: string) {
  return `/p2/v1/tenants/${encodeURIComponent(tenantId)}${suffix}`;
}

function contentTypeForFile(file: File): string {
  if (file.type) return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png')) return 'image/png';
  return 'application/octet-stream';
}

function stableClientUploadId(journeyId: string, file: File, index: number): string {
  const seed = [journeyId, file.name, file.size, file.lastModified, index].join('|');
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `web-p2-${(hash >>> 0).toString(36)}-${file.size.toString(36)}`;
}


export function getP2Templates(tenantId: string, accessToken?: string): Promise<P2TemplatesResponse> {
  return auditCoreRequest<P2TemplatesResponse>(path(tenantId, '/templates'), { accessToken });
}

export function p2UploadTransport(tenantId: string, journeyId: string, accessToken?: string) {
  const journey = `/journeys/${encodeURIComponent(journeyId)}`;
  return {
    init: async (files: Array<{ filename: string; contentType: string; sizeBytes: number; clientUploadId: string }>) =>
      (await auditCoreRequest<UploadInitResult>(path(tenantId, `${journey}/uploads:init`), {
        method: 'POST', accessToken, body: JSON.stringify({ files }),
      })).uploads,
    put: xhrPut,
    finalize: async (batchId: string) => {
      await auditCoreRequest(path(tenantId, `${journey}/uploads/${encodeURIComponent(batchId)}:finalize`), {
        method: 'POST', accessToken,
      });
    },
  };
}

export function confirmP2Field(
  tenantId: string,
  journeyId: string,
  documentId: string,
  field: { fieldKey: string; canonicalFieldId: string; sourceFactVersion: number },
  accessToken?: string,
): Promise<{ confirmed: boolean }> {
  return auditCoreRequest(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/documents/${encodeURIComponent(documentId)}/fields/${encodeURIComponent(field.fieldKey)}:confirm`),
    {
      method: 'POST', accessToken, cache: 'no-store',
      body: JSON.stringify({ canonicalFieldId: field.canonicalFieldId, sourceFactVersion: field.sourceFactVersion }),
    },
  );
}

export function retryP2Page(tenantId: string, journeyId: string, queueId: string, accessToken?: string) {
  return auditCoreRequest(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/pages/${encodeURIComponent(queueId)}:retry`),
    { method: 'POST', accessToken },
  );
}

/** Take a refused or failed page off the Journey (2026-10-21): used once
 * its re-scan is uploaded. The page's tasks close, naming the removal. */
export function removeP2Page(tenantId: string, journeyId: string, queueId: string, reason: string, accessToken?: string) {
  return auditCoreRequest<{ queueId: string; status: string; documentVoided: boolean }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/pages/${encodeURIComponent(queueId)}:remove`),
    { method: 'POST', accessToken, cache: 'no-store', body: JSON.stringify({ reason }) },
  );
}

/** Ask Document Intelligence to read a page it already holds once more
 * (never a re-upload). 409 when the page is already read. */
/** `reason` is the override for a page in a stage already marked reviewed:
 * a Team Lead, Project Manager or Reviewer gives it; Audit Core refuses anyone else. */
export function rereadP2Page(tenantId: string, journeyId: string, queueId: string, accessToken?: string, reason?: string) {
  return auditCoreRequest<{ queueId: string; status: string }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/pages/${encodeURIComponent(queueId)}:reread`),
    reason ? { method: 'POST', accessToken, body: JSON.stringify({ reason }) } : { method: 'POST', accessToken },
  );
}


/** Files that came in through the old capture screen as ONE document. */
export type P2OldScreenDocument = { documentId: string; filename?: string | null; documentType?: string | null };

export function getP2OldScreenDocuments(tenantId: string, journeyId: string, accessToken?: string) {
  return auditCoreRequest<{ documents: P2OldScreenDocument[] }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/old-screen-documents`),
    { accessToken },
  );
}

/** Split such a file into pages under the same journey; nothing is uploaded again. */
export function splitP2OldScreenDocument(tenantId: string, journeyId: string, documentId: string, accessToken?: string) {
  return auditCoreRequest<{ batchId: string; documentId: string; status: string }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/documents/${encodeURIComponent(documentId)}:split-pages`),
    { method: 'POST', accessToken },
  );
}

/** Make a superseded copy of a single-slot document the active one again. */
export function restoreP2DocumentCopy(tenantId: string, journeyId: string, evidenceId: string, accessToken?: string) {
  return auditCoreRequest<{ evidenceId: string; documentId: string; status: string; supersededEvidenceId: string | null }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/documents/${encodeURIComponent(evidenceId)}:restore`),
    { method: 'POST', accessToken },
  );
}

/** `name` is the name a page kept as Others is shown under (required for Others). */
export function setP2PageType(
  tenantId: string, journeyId: string, queueId: string, templateKey: string, accessToken?: string, name?: string,
) {
  return auditCoreRequest(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/pages/${encodeURIComponent(queueId)}:set-type`),
    { method: 'POST', accessToken, body: JSON.stringify(name ? { templateKey, name } : { templateKey }) },
  );
}

/** Delete a booking a failed document upload left stuck: it closes as
 * cancelled, documents and history kept, and the Team Lead is told. */
export function cancelP2Journey(tenantId: string, journeyId: string, reason: string | undefined, accessToken?: string) {
  return auditCoreRequest<{ journeyId: string; status: string }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}:cancel`),
    { method: 'POST', accessToken, body: JSON.stringify({ reason: reason || undefined }) },
  );
}

/** A Reviewer completes a delivery the rules have not (product owner
 * 2026-10-29), with a reason; what was still pending is recorded with it. */
export function completeP2Delivery(tenantId: string, journeyId: string, reason: string, accessToken?: string) {
  return auditCoreRequest<{ journeyId: string; status: string; pendingAtCompletion: string[] }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}:complete-delivery`),
    { method: 'POST', accessToken, body: JSON.stringify({ reason }) },
  );
}

export async function createP2Journey(
  tenantId: string,
  command: { outletId: string; customerName?: string; createdByName?: string },
  idempotencyKey: string,
  accessToken?: string,
): Promise<{ journeyId: string }> {
  return auditCoreRequest(path(tenantId, '/journeys'), {
    method: 'POST',
    accessToken,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(command),
  });
}

/** The query string of the journey list and its counts (exported for its tests). */
export function journeyFilterParams(filters: P2JourneyFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search?.trim()) params.set('q', filters.search.trim());
  if (filters.month) params.set('month', filters.month);
  if (filters.month && filters.monthBasis) params.set('month_basis', filters.monthBasis);
  if (filters.dealerId) params.set('dealer_id', filters.dealerId);
  if (filters.kind) params.set('kind', filters.kind);
  if (filters.severity) params.set('severity', filters.severity);
  if (filters.notInDms) params.set('not_in_dms', 'true');
  if (filters.outletId) params.set('outlet_id', filters.outletId);
  if (filters.pcActorId) params.set('pc_actor_id', filters.pcActorId);
  if (filters.dateFrom && filters.dateTo) { params.set('from', filters.dateFrom); params.set('to', filters.dateTo); }
  return params;
}

/** GET /p2/v1/tenants/{t}/journeys?view=…: one page (50) of one tab. */
export function getP2JourneyPage(
  tenantId: string,
  accessToken: string | undefined,
  view: P2JourneyView,
  filters: P2JourneyFilters,
  offset = 0,
  limit = 50,
  sort: P2JourneySort = 'priority',
): Promise<P2JourneyListResponse> {
  const params = journeyFilterParams(filters);
  params.set('view', view);
  if (sort === 'outlet') params.set('sort', 'outlet');
  params.set('offset', String(offset));
  params.set('limit', String(limit));
  return auditCoreRequest<P2JourneyListResponse>(
    `${path(tenantId, '/journeys')}?${params.toString()}`,
    { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}

/** GET /p2/v1/tenants/{t}/journeys:counts: every tab's count (and per Dealership / outlet / PC). */
export function getP2JourneyCounts(
  tenantId: string,
  accessToken: string | undefined,
  filters: P2JourneyFilters,
  breakdown = false,
): Promise<P2JourneyCountsResponse> {
  const params = journeyFilterParams(filters);
  if (breakdown) params.set('breakdown', 'true');
  return auditCoreRequest<P2JourneyCountsResponse>(
    `${path(tenantId, '/journeys:counts')}?${params.toString()}`,
    { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}

/** GET /p2/v1/tenants/{t}/journeys:suggest: search as you type, the list's own scope, filters and matching. */
export function getP2JourneySuggestions(
  tenantId: string,
  accessToken: string | undefined,
  filters: P2JourneyFilters,
  limit = 8,
): Promise<{ items: P2JourneySuggestion[] }> {
  const params = journeyFilterParams(filters);
  params.set('limit', String(limit));
  return auditCoreRequest<{ items: P2JourneySuggestion[] }>(
    `${path(tenantId, '/journeys:suggest')}?${params.toString()}`,
    { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}

export function getP2Journeys(
  tenantId: string,
  accessToken?: string,
  search = '',
  state: 'open' | 'closed' | 'all' = 'all',
  limit = 100,
): Promise<P2JourneyListResponse> {
  const params = new URLSearchParams();
  if (search.trim()) params.set('q', search.trim());
  params.set('limit', String(limit));
  if (state !== 'all') params.set('state', state);
  return auditCoreRequest<P2JourneyListResponse>(
    `${path(tenantId, '/journeys')}?${params.toString()}`,
    { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}



export function getP2Documents(
  tenantId: string,
  journeyId: string,
  accessToken?: string,
): Promise<P2DocumentsResponse> {
  return auditCoreRequest<P2DocumentsResponse>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/documents`),
    { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}

type UploadInitResult = {
  journeyId: string;
  uploads: Array<{
    batchId: string;
    clientUploadId?: string | null;
    filename: string;
    status: string;
    alreadyAccepted: boolean;
    uploadUrl: string | null;
    uploadHeaders: Record<string, string>;
    expiresInSeconds: number;
  }>;
};



export function getP2DocumentReview(
  tenantId: string,
  journeyId: string,
  documentId: string,
  accessToken?: string,
): Promise<P2DocumentReview> {
  return auditCoreRequest<P2DocumentReview>(
    path(
      tenantId,
      `/journeys/${encodeURIComponent(journeyId)}/documents/${encodeURIComponent(documentId)}`,
    ),
    { accessToken, cache: 'no-store' },
  );
}

export async function getP2DocumentContent(
  tenantId: string,
  journeyId: string,
  documentId: string,
  accessToken?: string,
): Promise<{ blob: Blob; contentType: string }> {
  const response = await auditCoreRawRequest(
    path(
      tenantId,
      `/journeys/${encodeURIComponent(journeyId)}/documents/${encodeURIComponent(documentId)}/content`,
    ),
    { accessToken, cache: 'no-store' },
  );
  return {
    blob: await response.blob(),
    contentType: response.headers.get('content-type') || 'application/octet-stream',
  };
}

export function correctP2DocumentField(
  tenantId: string,
  journeyId: string,
  documentId: string,
  command: {
    canonicalFieldId: string;
    fieldKey: string;
    sourceFactVersion: number;
    newValue: unknown;
    remarks?: string;
  },
  accessToken?: string,
): Promise<P2FieldCorrectionResult> {
  return auditCoreRequest<P2FieldCorrectionResult>(
    path(
      tenantId,
      `/journeys/${encodeURIComponent(journeyId)}/documents/${encodeURIComponent(documentId)}/fields/${encodeURIComponent(command.fieldKey)}`,
    ),
    {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify(command),
      cache: 'no-store',
    },
  );
}


export async function replaceP2Document(
  tenantId: string,
  journeyId: string,
  documentId: string,
  file: File,
  accessToken?: string,
): Promise<void> {
  const clientUploadId = stableClientUploadId(journeyId, file, 0) + '-replace';
  const prepared = await auditCoreRequest<{
    batchId: string;
    clientUploadId: string;
    uploadUrl: string;
    uploadHeaders: Record<string, string>;
  }>(
    path(
      tenantId,
      `/journeys/${encodeURIComponent(journeyId)}/documents/${encodeURIComponent(documentId)}/replace`,
    ),
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify({
        filename: file.name,
        contentType: contentTypeForFile(file),
        sizeBytes: file.size,
        clientUploadId,
      }),
    },
  );
  const uploadResponse = await fetch(prepared.uploadUrl, {
    method: 'PUT',
    headers: prepared.uploadHeaders,
    body: file,
  });
  if (!uploadResponse.ok) {
    throw new Error(`Replacement upload failed (HTTP ${uploadResponse.status}).`);
  }
  await auditCoreRequest(
    path(
      tenantId,
      `/journeys/${encodeURIComponent(journeyId)}/uploads/${encodeURIComponent(prepared.batchId)}:finalize`,
    ),
    { method: 'POST', accessToken },
  );
}

export async function deleteP2Document(
  tenantId: string,
  journeyId: string,
  documentId: string,
  accessToken?: string,
): Promise<void> {
  await auditCoreRequest(
    path(
      tenantId,
      `/journeys/${encodeURIComponent(journeyId)}/documents/${encodeURIComponent(documentId)}`,
    ),
    { method: 'DELETE', accessToken },
  );
}


export function getP2Tasks(
  tenantId: string,
  accessToken?: string,
  journeyId?: string,
  options: { view?: 'open' | 'done' | 'all' | 'worked'; role?: string; includeLegacy?: boolean; tab?: P2TaskTab } = {},
): Promise<P2TasksResponse> {
  const params = new URLSearchParams();
  if (journeyId) params.set('journey_id', journeyId);
  if (options.view) params.set('view', options.view);
  if (options.role) params.set('role', options.role);
  if (options.includeLegacy !== undefined) params.set('includeLegacy', String(options.includeLegacy));
  if (options.tab && options.tab !== 'ALL') params.set('tab', options.tab);
  const query = params.toString();
  return auditCoreRequest<P2TasksResponse>(
    `${path(tenantId, '/tasks')}${query ? `?${query}` : ''}`,
    { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}

export function getP2Task(tenantId: string, taskId: string, accessToken?: string): Promise<P2TaskDetail> {
  return auditCoreRequest<P2TaskDetail>(path(tenantId, `/tasks/${encodeURIComponent(taskId)}`), {
    accessToken, cache: 'no-store',
  });
}

export async function submitP2TaskAction(
  tenantId: string,
  taskId: string,
  action: string,
  accessToken?: string,
  comment?: string,
  details: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  return auditCoreRequest(
    path(tenantId, `/tasks/${encodeURIComponent(taskId)}/actions`),
    {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ action, comment: comment || null, details }),
    },
  );
}

export type P2Event = {
  event_id: number;
  event_type: string;
  subject_type?: string | null;
  subject_id?: string | null;
  details: Record<string, unknown>;
  created_at_utc: string;
  occurred_at_utc?: string;
};

export async function getP2Events(
  tenantId: string,
  journeyId: string,
  after: number,
  accessToken?: string,
  options: { latest?: boolean; limit?: number } = {},
): Promise<{ events: P2Event[]; cursor?: number }> {
  const params = new URLSearchParams({ after: String(Math.max(0, after)), limit: String(options.limit ?? 100) });
  if (options.latest) params.set('latest', 'true');
  return auditCoreRequest(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/events?${params.toString()}`),
    { accessToken, timeoutMs: 5_000 },
  );
}

// ── Journey 360 ─────────────────────────────────────────────────────────────
export type Money = string | null;

type P2DealSource = { document: string; documentType: string; amount: Money; documentId?: string | null };

/** What the customer opted for on a line: taken or not, read from the
 * invoice once the deal has one, else from the booking form. */
export type P2DealOpted = { taken: boolean; source: 'invoice' | 'billed' | 'booking' | 'insurance' | 'tl' | null };

/** Deal Type, Customer Type and the insurance decision of a journey, each with
 * what it was decided on (Audit Core uc03_p2_journey_classification). */
export type P2JourneyClassification = {
  dealType: string | null; dealTypeLabel: string | null; dealTypeDecidedBy: 'RULE' | 'TL' | null;
  dealTypeBasis: string | null; vinPending: boolean;
  bookingDate: string | null; vin: string | null; vinManufactureMonth: string | null;
  ageReferenceDate: string | null; ageReferenceKind: string | null; vehicleAgeDays: number | null;
  tlDealType: string | null; tlReason: string | null; tlSetAtUtc: string | null;
  tlDealTypeOptions: Array<{ value: string; label: string }>;
  customerType: string; customerTypeLabel: string; customerTypeBasis: string | null;
  insuranceType: string | null; insuranceTypeLabel: string | null; insuranceDecidedBy: string | null;
  insuranceConfirmed: boolean; insuranceBasis: string | null;
};

/** A Team Lead sets the journey's Deal Type (RULE hands it back to the rule). */
export function setP2DealType(
  tenantId: string, journeyId: string, command: { dealType: string; reason: string }, accessToken?: string,
) {
  return auditCoreRequest<P2JourneyClassification>(path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/deal-type`), {
    method: 'PUT', accessToken, body: JSON.stringify(command),
  });
}

/** A Team Lead or Reviewer sets one Deal Type on several journeys in one go. */
export function setP2DealTypeForMany(
  tenantId: string, command: { journeyIds: string[]; dealType: string; reason: string }, accessToken?: string,
) {
  return auditCoreRequest<{ updated: Array<{ journeyId: string; dealType: string | null; dealTypeLabel: string | null }>; refused: string[] }>(
    path(tenantId, '/journeys:deal-type'), { method: 'POST', accessToken, body: JSON.stringify(command) },
  );
}

/** The Management Referral (MR) discount as the Team Lead set it. */
export type P2ManagementReferral = {
  opted: boolean; amount: string | null; reason: string | null;
  setBy: string | null; setByRole: string | null; setAt: string | null;
  /** The open "Enable MR" task, when a Team Lead has raised one. */
  task?: { taskId: string; status: string; proposedAmount?: string | null; reason?: string | null } | null;
};

/** A Team Lead raises the MR task on a journey; completing it enables MR. */
export function raiseP2ManagementReferralTask(
  tenantId: string, journeyId: string, command: { amount: string; reason: string }, accessToken?: string,
) {
  return auditCoreRequest<{ taskId: string; status: string }>(path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/tasks`), {
    method: 'POST', accessToken,
    body: JSON.stringify({
      taskType: 'TL_MANAGEMENT_REFERRAL', category: 'PROCESS_CONFIRMATION',
      title: 'Enable Management Referral (MR)',
      description: `Enable the Management Referral discount of ₹${command.amount} on this journey. ${command.reason}`,
      severity: 'MEDIUM', priority: 'HIGH', assignedRoleCode: 'TL',
      allowedActions: ['COMPLETE_ACTION', 'ADD_COMMENT'],
      reference: { kind: 'MANAGEMENT_REFERRAL', proposedAmount: command.amount, reason: command.reason },
    }),
  });
}

/** The kinds of task a Team Lead or PMO raises by hand on a journey
 * (decision 2026-09-30). The System task enables Management Referral. */
export type P2RaisedTaskKind = 'DOCUMENT_UPLOAD' | 'MANUAL_VERIFICATION' | 'DATA_VIOLATION' | 'SYSTEM_MR';

export const P2_RAISED_TASK_KINDS: Array<{ kind: P2RaisedTaskKind; label: string; hint: string }> = [
  { kind: 'DOCUMENT_UPLOAD', label: 'Document Upload', hint: 'The PC uploads a document that is missing or wrong.' },
  { kind: 'MANUAL_VERIFICATION', label: 'Manual Verification', hint: 'The PC checks a value by hand and confirms it.' },
  { kind: 'DATA_VIOLATION', label: 'Data Violation', hint: 'The PC corrects data that breaks a rule.' },
  { kind: 'SYSTEM_MR', label: 'System Task · Enable MR', hint: 'A Team Lead enables the Management Referral discount on the journey.' },
];

const RAISED_TASK_TYPE: Record<Exclude<P2RaisedTaskKind, 'SYSTEM_MR'>, { taskType: string; title: string }> = {
  DOCUMENT_UPLOAD: { taskType: 'TL_DOCUMENT_UPLOAD', title: 'Upload a document' },
  MANUAL_VERIFICATION: { taskType: 'TL_MANUAL_VERIFICATION', title: 'Verify manually' },
  DATA_VIOLATION: { taskType: 'TL_DATA_VIOLATION', title: 'Correct a data violation' },
};

export type P2Assignee = { actorId: string; displayName?: string | null; roleCode: string; journeyPc: boolean };

/** The people a task on this journey can go to (active assignments in that role on its outlet). */
export function getP2JourneyAssignees(tenantId: string, journeyId: string, accessToken?: string, role = 'PC') {
  return auditCoreRequest<{ items: P2Assignee[] }>(
    `${path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/assignees`)}?role=${encodeURIComponent(role)}`,
    { accessToken, cache: 'no-store' },
  );
}

/** Raise a task by hand on a journey. The server takes the tab, the owner
 * and the actions from the task template; a PC cannot call this. */
export function raiseP2Task(
  tenantId: string, journeyId: string,
  command: { kind: P2RaisedTaskKind; description: string; assignedActorId?: string; priority?: 'NORMAL' | 'HIGH'; amount?: string; reason?: string },
  accessToken?: string,
) {
  if (command.kind === 'SYSTEM_MR') {
    return raiseP2ManagementReferralTask(tenantId, journeyId, { amount: command.amount ?? '', reason: command.reason ?? command.description }, accessToken);
  }
  const { taskType, title } = RAISED_TASK_TYPE[command.kind];
  return auditCoreRequest<{ taskId: string; status: string }>(path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/tasks`), {
    method: 'POST', accessToken,
    body: JSON.stringify({
      taskType, category: 'HUMAN', title, description: command.description,
      severity: command.priority === 'HIGH' ? 'HIGH' : 'MEDIUM', priority: command.priority ?? 'NORMAL',
      assignedRoleCode: 'PC', assignedActorId: command.assignedActorId ?? null,
      allowedActions: [], reference: { kind: command.kind },
    }),
  });
}

export function setP2ManagementReferral(
  tenantId: string, journeyId: string,
  command: { opted: boolean; amount?: string; reason: string }, accessToken?: string,
) {
  return auditCoreRequest<P2ManagementReferral>(path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/management-referral`), {
    method: 'PUT', accessToken, body: JSON.stringify(command),
  });
}

export type P2DealRow = {
  key: string;
  label: string;
  /** Present on the discounts, accessories and extended warranty only. */
  opted?: P2DealOpted | null;
  /** Insurance the customer arranged (Self): shown, kept out of every total. */
  excluded?: boolean;
  /** Road tax / Registration: the breakdown of "Road tax + registration",
   * which alone is compared and counted. */
  partOf?: string | null;
  standard: Money;
  booking: Money;
  billed: Money;
  /** Which document the billed figure is from: "invoice" (a Tally / DMS invoice), "document"
   * (the NDC / cost sheet, a challan, a policy), "credit_note". */
  billedFrom?: string | null;
  /** What the deal counts now; a figure shown but not counted is null. */
  current?: Money;
  ledger: Money;
  quote?: Money;
  effective: Money;
  effectiveSource?: string | null;
  variance: Money;
  bookingVsBilled?: Money;
  flags: string[];
  sources: P2DealSource[];
  /** The document a line still waits for, else null. */
  awaiting?: string | null;
  /** Under the NDC policy, for accessories, EW and RSA: what their invoices
   * bill beside the NDC's charge, and (accessories) the part not charged. */
  invoiced?: Money;
  freeByInvoice?: Money;
  /** An optional product (accessories, extended warranty, RSA, FASTag) no bill charges
   * (2026-11-11): not taken. The price master's figure is shown for reference and is in no total. */
  notTaken?: boolean;
  /** Charged on the NDC / cost sheet and on no other document (2026-11-11): a comment, never a task. */
  statementOnly?: boolean;
  /** The line's rows written FREE on the NDC (2026-11-22), as one sentence; also in the system remarks.
   * On the accessories line, also the split: bought, free and to be paid. */
  ndcNote?: string | null;
  /** Accessories only (2026-11-22): what was bought, what is free, what the customer pays, and free above it. */
  freeSplit?: { bought: Money; free: Money; toPay: Money; overFree: Money } | null;
  /** Accessories bought beyond the NDC / cost sheet (2026-11-12): what the customer ledger posts over
   * the NDC's charge. In the amount to be received, in no line, standard or variance of the deal. */
  addOn?: Money;
  /** The RTO line on a scrappage deal (2026-11-17): the price master's figure before the
   * scrappage concession, and the concession taken off it (``standard`` is after it). */
  standardMaster?: Money;
  standardBasis?: string | null;
  scrappageConcession?: P2ScrappageConcession | null;
};

export type P2ScrappageConcession = {
  key: string; label?: string | null; masterStandard: string; concession: string; standard: string;
  source: string; codOnFile: boolean; evidence?: string | null; challanTax?: string | null;
};

/** Scrappage on the deal (2026-11-17): the Certificates of Deposit on file, the rebate the
 * RTO challan prints, the concession taken off the RTO standard, the scrappage benefits given. */
export type P2DealScrappage = {
  certificates: Array<{
    documentId: string; certificateNumber?: string | null; variant?: string | null; issuedOn?: string | null;
    validUntil?: string | null; holder?: string | null; oldVehicleRegistration?: string | null;
    oldVehicle?: string | null; oldVehicleType?: string | null;
  }>;
  challanRebate?: string | null;
  challanTax?: string | null;
  concession?: P2ScrappageConcession | null;
  benefits: Array<{ key: string; label?: string | null; amount: Money }>;
  codMissing: boolean;
};

export type P2DealCategory = {
  code: string;
  label: string;
  excluded?: boolean;
  components: P2DealRow[];
  totals: Record<'standard' | 'booking' | 'billed' | 'ledger' | 'effective', Money>;
};

export type P2DiscountRow = Omit<P2DealRow, 'standard' | 'quote' | 'effectiveSource' | 'bookingVsBilled'> & {
  entitled: Money;
  scheme?: {
    code?: string | null; name?: string | null; category?: string | null; version?: number | null;
    validFrom?: string | null; validTo?: string | null; combinability?: string | null;
  } | null;
  eligibility?: string | null;
  evidenceStatus?: string | null;
  proof?: { documentType: string; document: string; onFile: boolean } | null;
  /** On the MANAGEMENT_REFERRAL line only. */
  management?: P2ManagementReferral;
  /** Credit notes that pay this benefit (its reason, else its amount, names it). */
  paidByCreditNotes?: Array<{ documentId: string; number?: unknown; date?: unknown; amount: Money }>;
  /** This document's figure is another benefit's, printed under another name
   *  (an invoice's "OEM Discount" equal to the NDC's benefit): counted there. */
  sameAs?: { key: string; label: string } | null;
  /** A discount the customer ledger posts that the NDC / cost sheet does not show (2026-11-11):
   *  not a discount of the deal, but taken off what is still to be received. */
  ledgerPosted?: Money;
  /** The one judgment of this line (2026-11-29): what the Excess discount list, the Audit Summary and
   *  the "Discount given beyond the entitlement" task say of it. "More than entitled" is OVER_ENTITLEMENT only. */
  verdict?: P2DiscountVerdict | null;
};

export type P2DiscountVerdictStatus =
  'OVER_ENTITLEMENT' | 'UNDER_ENTITLEMENT' | 'WITHIN' | 'ENTITLEMENT_UNKNOWN' | 'OVER_UNLESS_INHOUSE'
  | 'READING_IN_DOUBT' | 'NOT_GIVEN' | 'NOT_COUNTED' | 'NOT_JUDGED';

export interface P2DiscountVerdict {
  status: P2DiscountVerdictStatus | string;
  given: Money;
  /** The entitlement the line was judged against (with the scheme's accessories charged and taken off). */
  entitled: Money;
  variance: Money;
  reason?: string | null;
  ifInhouse?: Money;
  ledger?: Money;
  schemeAvailed?: { cash: Money; inKind: Array<{ key: string; label: string; amount: Money }> } | null;
}

type P2DealSummary = {
  /** "current" = what the billing documents charge (NDC, cost sheet, customer
   *  ledger, invoices, policy, challan, credit notes); "booking" = what the
   *  booking docket offered, information only, never counted (2026-11-02). */
  gross: Record<'standard' | 'booking' | 'current' | 'billed' | 'ledger', Money>;
  discounts: Record<'standard' | 'booking' | 'current' | 'billed', Money>;
  net: Record<'standard' | 'booking' | 'current', Money>;
  /** Billed against the price master only; the booking comparisons are no
   *  longer worked out (null). */
  variance: { bookingVsStandard: Money; currentVsStandard: Money; billedVsBooking: Money };
  invoicedComponents: number;
  /** True once any customer invoice is on file: every figure is the invoices'. */
  invoiceIsSourceOfTruth?: boolean;
  /** NDC copies on file of which only the printed totals were read, none of the rows
   * (2026-11-04): the Deal has no NDC figures; what it shows is the invoice's. */
  statementNotRead?: { documentId: string; title?: string | null; printed: Record<string, string> }[];
  /** Documents on file with a key figure not read (2026-11-04): listed, never silently left out. */
  figuresNotRead?: { documentId: string; documentType: string; document: string; pageNumber?: number | null; missing: string[] }[];
  /** Variance is shown only once delivery has started (product owner 2026-10-28). */
  deliveryStarted?: boolean;
  /** Where the billed column comes from: the invoices, or (Mahindra Orissa)
   *  the NDC / account statement, else the cost sheet. */
  billedSource?: 'INVOICE' | 'ACCOUNT_STATEMENT';
  components: number;
  /** oldVehicle: the old vehicle the NDC takes against the price, paid in kind (in total). */
  paid: {
    receipts: string; loan: string; oldVehicle?: string | null; total: string;
    /** The loan as the Audit Summary counts it: where from, from the bank letter (*), or not on file. */
    loanSource?: string | null; loanWithoutReceipt?: boolean; loanUnknown?: boolean; refunds?: string | null;
  };
  payable: Money;
  balanceDue: Money;
  /** Discounts posted in the customer ledger and not on the NDC / cost sheet: already off the payable. */
  ledgerDiscounts?: Money;
  /** Accessories bought beyond the NDC / cost sheet (2026-11-12): already in the payable. */
  accessoriesAddOn?: Money;
  /** Optional products not taken: not in the standard, their price master figure for reference. */
  notTaken?: Array<{ key: string; label: string; standard: Money }>;
};

export type P2Deal = {
  sku: {
    skuCode?: string | null; model?: string | null; variant?: string | null; colour?: string | null;
    category?: VehicleCategory | null;
    resolution?: string | null; method?: string | null; priceList?: string | null;
    priceListVersion?: number | null; priceListEffectiveFrom?: string | null;
  };
  categories: P2DealCategory[];
  discounts: P2DiscountRow[];
  /** Inhouse (through the dealership, premium in the deal) or Self (the
   * customer arranged it, premium out). Inhouse until the PC says otherwise. */
  insurance?: P2DealInsurance;
  /** Scrappage on the deal (2026-11-17); null with no scrappage. */
  scrappage?: P2DealScrappage | null;
  /** FASTag an invoice charges and the NDC does not (2026-11-18): taken into the Deal from it. */
  fastagNotOnNdc?: { amount: string; source: string } | null;
  /** The invoices consolidated into the sheet: retail, tax, accessory, warranty... */
  invoices?: Array<{ documentId: string; documentType: string; label: string; number?: unknown; date?: unknown; total: Money;
    counted?: boolean; sameInvoiceAs?: string[] }>;
  /** Credit notes on file, each with the benefit it pays: counted once, as that benefit (2026-11-02). */
  creditNotes?: P2CreditNote[];
  declared: Array<{ key: string; label: string; booking: Money; billed: Money; ledger: Money; quote: Money; sources: P2DealSource[] }>;
  summary: P2DealSummary;
  flagged: number;
};

export type P2DealInsurance = {
  source: 'INHOUSE' | 'SELF';
  /** DOCUMENT: the documents decide (the dealer's Agent / MISP code on the
   * policy, the premium on the NDC, "own" on the NDC; basis says which). They
   * decide before the PC (product owner 2026-11-29). PC: the documents do not
   * decide and the PC confirmed. UNCONFIRMED: a policy is on file, neither
   * shows it, and the PC has a task. DEFAULT: no policy yet. */
  decidedBy: 'PC' | 'DOCUMENT' | 'UNCONFIRMED' | 'DEFAULT';
  decidedAt?: string | null;
  basis?: string | null;
  /** The PC's confirmation on record. `agrees` false: the documents show
   *  otherwise and it is set aside; null: the documents do not decide. */
  pcAnswer?: { source: 'INHOUSE' | 'SELF'; at?: string | null; agrees?: boolean | null } | null;
  /** False once a document decides: the Deal tab shows the decision and takes no other answer. */
  pcMayDecide?: boolean;
  invoiceOnFile: boolean;
  vehicleInvoiced: boolean;
  /** The premium counts in the deal only when confirmed in-house: a billing
   *  document charges it, the policy carries the dealer's code, or the PC
   *  confirmed it (2026-11-02). */
  inDeal?: boolean;
};

export function setP2InsuranceSource(
  tenantId: string, journeyId: string,
  command: { source: P2DealInsurance['source']; reason?: string }, accessToken?: string,
) {
  return auditCoreRequest<P2DealInsurance>(path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/insurance-source`), {
    method: 'PUT', accessToken, body: JSON.stringify(command),
  });
}




type P2ControlItem = {
  code: string;
  label: string;
  category: string;
  severity?: string | null;
  executor?: string;
  status: string;
  reason: string;
  evaluatedAtUtc?: string | null;
  leftValue?: unknown;
  rightValue?: unknown;
};

type P2ControlStats = Record<'total' | 'pass' | 'fail' | 'waiting' | 'notApplicable' | 'retry' | 'error', number>;

export type VehicleCategory = 'PV' | 'CV' | 'EV';

export const VEHICLE_CATEGORY_LABELS: Record<VehicleCategory, string> = {
  PV: 'Passenger vehicle (PV)', CV: 'Commercial vehicle (CV)', EV: 'Electric vehicle (EV)',
};

export type P2Journey360 = {
  journey: {
    closed?: boolean; reviewerClosure?: ReviewerClosureFlag | null; reviewedAtUtc?: string | null;
    journeyId: string; reference?: string | null; customerName: string; customerType?: string | null;
    /** Deal Type, Customer Type and the insurance decision (2026-11-11). */
    dealType?: string | null; classification?: P2JourneyClassification | null;
    mobileLast4?: string | null; dealerName: string; outletName: string; city?: string | null;
    vehicle?: string | null; skuCode?: string | null; vehicleResolution?: string | null; vin?: string | null;
    /** PV / CV / EV from the price master; null when it does not say. */
    vehicleCategory?: VehicleCategory | null;
    registrationNumber?: string | null; financier?: string | null; insurer?: string | null;
    createdAtUtc: string; deliveredAtUtc?: string | null;
  };
  stage: P2BookingStage & { delivery?: { passed: boolean; requiredCount?: number; receivedCount?: number; missing?: Array<{ key: string; label: string }> } };
  money: P2DealSummary & { flagged: number; minimumBookingAmount?: Money; bookingReceiptTotal?: Money };
  numbers: { documents: number; vehiclePhotos: number; openTasks: number; overdueTasks: number; openFindings: number };
  controls: Record<'BOOKING' | 'DELIVERY', P2ControlStats>;
  sections: string[];
};

export type P2Record = Record<string, unknown>;

/** The Customer tab: one row per fact in display order, with the document
 * the KYC-reviewed value came from when it did. */
/** What was taken with the car, with the invoice items bought. */
export type P2TakenAddon = { taken: boolean; amount: string | null;
  /** Where the amount comes from: the invoice or cover note, an add-on record, or only the booking form. */
  amountSource?: 'billed' | 'record' | 'booking' | null;
  provider?: string | null;
  items: Array<{ name: string; amount: string | null; quantity?: unknown; itemCode?: string | null; documentId: string }>;
  /** What the cover note, warranty invoice or add-on record says. */
  details: Record<string, unknown>;
  /** The documents that prove it was taken. */
  documentIds?: string[] };

export type P2InvoiceLine = { description?: string | null; category?: string | null; itemCode?: string | null; hsnSac?: string | null;
  quantity?: unknown; unitRate?: string | null; grossAmount?: string | null; discountAmount?: string | null; taxableAmount?: string | null;
  taxRate?: unknown; taxAmount?: string | null; netAmount?: string | null };

type P2Invoice360 = { documentId: string; documentType: string; label: string; linkedAtUtc?: string | null;
  header: Record<string, unknown>; totals: Record<string, string | null>; particulars?: unknown; lineItems: P2InvoiceLine[] };

export type P2Vehicle360 = {
  product: P2Record | null;
  units: P2Record[];
  photoCount: number;
  addons: { accessories: P2TakenAddon; warranty: P2TakenAddon; insurance: P2TakenAddon };
  booking: { bookingReference?: string | null; bookingDate?: string | null; salesConsultant?: string | null;
    /** The booking's enquiry number; enquiryNumberFromDms when only the DMS booking dump gives it. */
    enquiryNumber?: string | null; enquiryNumberFromDms?: boolean;
    /** The customer's mailing PIN in the DMS booking dump; the KYC's PIN is kept apart. */
    dmsPin?: string | null;
    dealerBranch?: string | null; dealType?: string | null; dealSource?: string | null; leadSource?: string | null;
    expectedDelivery?: string | null };
  delivery: P2Record | null;
  /** Registration, financier, insurer on file and when the journey started. */
  journey?: { startedAtUtc?: string | null; registrationNumber?: string | null; financier?: string | null; insurer?: string | null };
};

type P2TradeIn360 = {
  exchange: { applicable: boolean | null; value: string | null };
  tradeIn: P2Record | null;
  certificates: P2Record[];
  valuations: P2Record[];
};

type P2Customer360 = {
  fields: Array<{ key: string; label: string; value: unknown; source?: string | null }>;
  identityStatus: 'DOCUMENT_VERIFIED' | 'VERIFIED' | 'CONFLICT' | 'PENDING';
  kycDocuments: string[];
};

export type P2Addons = {
  /** The same answer the Vehicle tab gives: taken or not, and for how much. */
  taken?: { accessories: P2TakenAddon; warranty: P2TakenAddon; insurance: P2TakenAddon };
  insurance: { records: P2Record[]; charges?: P2DealCategory | null; discount?: P2DiscountRow | null;
    /** Insurance policies on file with a figure not read (2026-11-05). */
    figuresNotRead?: P2FigureNotRead[] };
  accessories: { records: P2Record[]; charges?: P2DealCategory | null; discount?: P2DiscountRow | null };
  protection: { records: P2Record[]; charges?: P2DealCategory | null; discounts: P2DiscountRow[] };
  finance: { records: P2Record[] };
  exchange: { records: P2Record[]; discount?: P2DiscountRow | null };
  scrappage: { discounts: P2DiscountRow[] };
};

type P2DocumentFieldView = {
  key: string; label: string; value: unknown; machineValue: unknown; corrected: boolean;
  confidence: number | null; reviewed: boolean; needsReview: boolean; keyField: boolean;
};

export type P2Documents360 = {
  documents: Array<{
    documentId: string; evidenceId: string | null; queueId?: string | null; documentType?: string | null;
    templateKey: string; label: string; stage: string; pages: number[]; linkedAtUtc?: string | null;
    fields: P2DocumentFieldView[]; fieldCount: number; needsReview: number; corrected: number;
  }>;
};

/** How a receipt meets the bank statement. */
type P2BankMatch = {
  status: 'MATCHED' | 'UNMATCHED' | 'AMBIGUOUS' | 'NOT_APPLICABLE' | 'NO_STATEMENT';
  method?: 'REFERENCE' | 'UTR' | 'AMOUNT_DATE' | 'DEALER_STATEMENT' | null;
  documentId?: string | null; date?: string | null; reference?: string | null;
  /** Found on the dealership's own bank statement (Data uploads, 2026-11-14): which account. */
  dealerStatement?: boolean; account?: string | null;
  /** True when the reconciliation had already recorded this match. */
  recorded: boolean;
};

/** One bank statement entry as the statement prints it. */
type P2BankLine = {
  documentId: string; bank?: string | null; accountHolder?: string | null; accountNumber?: string | null;
  date?: string | null; description?: string | null; reference?: string | null; counterparty?: string | null;
  credit: Money; debit: Money; balance: Money;
  matchedPaymentId?: string | null; matchedReceipt?: string | null; matchMethod?: string | null;
};

export type P2PaymentItem = {
  paymentId: string; amount: Money; receiptNumber?: string | null; receiptDate?: string | null;
  mode?: string | null; stage?: string | null; bank?: string | null; reference?: string | null;
  documentId?: string | null; document?: string | null; counted: boolean; notCountedReason?: string | null;
  /** The earlier receipt this one repeats (same number, amount and date). */
  duplicateOf?: string | null;
  bankMatch?: string | null;
  bankStatement?: P2BankMatch | null;
  /** The receipt linked as the loan disbursement: counted as the loan, not a customer receipt. */
  isLoanReceipt?: boolean;
};

/** A loan with no dealership receipt, as the lender's letter states it (2026-10-31): shown with an asterisk. */
export type P2LoanWithoutReceipt = {
  amount: string; documentId: string; document: string; financier?: unknown; date?: unknown;
  letterNumber?: unknown; note: string;
};

export type P2CreditNote = {
  documentId: string; number?: unknown; date?: unknown; amount: Money; taxable?: Money;
  reason?: string | null; issuedTo?: unknown;
  /** The one benefit of the deal with this amount; null when none or several do. */
  benefit?: { key: string; label: string } | null;
  /** The benefits with this amount when more than one has it. */
  benefitCandidates?: string[];
};

/** A document on file with a key figure not read (2026-11-04). */
export type P2FigureNotRead = { documentId: string; documentType: string; document: string; pageNumber?: number | null; missing: string[] };

export type P2Payments360 = {
  items: P2PaymentItem[];
  /** Receipts on file with a figure not read (2026-11-05). */
  figuresNotRead?: P2FigureNotRead[];
  /** receiptsTotal: the customer's receipts; loanDisbursed: the loan (its linked receipt included). */
  receiptsTotal: string; loanDisbursed: string; loanReceiptsTotal?: string; paidTotal: string; byStage: Record<string, string>;
  /** The loan as the Deal and the Audit Summary count it (2026-11-03): where it comes from, and
   * whether it is unknown on a financed deal; paidTotal is the Deal's total received. */
  loanSource?: string | null; loanUnknown?: boolean;
  oldVehicle?: string | null; refunds?: string | null;
  /** Only when the bank letter's sanction is the loan counted. */
  loanWithoutReceipt?: P2LoanWithoutReceipt | null;
  duplicates?: number;
  /** The journey's bank verification against the dealership's bank statements (2026-11-14). */
  bankVerification?: {
    // null: no bank receipt to verify, only a loan credit tied to the Journey
    status: 'BANK_VERIFIED' | 'PARTIAL' | 'NOT_VERIFIED' | 'CASH_ONLY' | null; bankVerified: boolean;
    bankReceipts: string; verified: string; left: string; cash: string; bankVerifiedAtUtc: string | null;
    // the financier's credits tied to this Journey's loan on the dealership's statements
    loans?: { date: string | null; amount: string; narration: string | null; basisLabel: string | null;
      bankName: string | null; receiptOnFile: boolean }[];
  } | null;
  bankStatement?: {
    lines: P2BankLine[]; creditsTotal: string; matchedTotal: string;
    matched: number; unmatchedCredits: number; receiptsWithoutCredit: number;
  };
};

export type P2DuplicatePair = {
  findingId: string;
  role: 'THIS_IS_DUPLICATE' | 'THIS_HOLDS_BOOKING';
  severity: string; status: string; raisedAtUtc: string;
  matchBasis?: string | null; matchBasisLabel?: string | null; matchConfidencePercent?: number | null; matchConfidenceLabel?: string | null;
  originalityBasis?: string | null;
  otherJourney: { journey_id: string; journey_reference?: string | null; customer_name?: string | null;
    outlet_name?: string | null; vehicle?: string | null; created_at_utc?: string | null };
};

export type P2Compliance360 = {
  stages: Record<'BOOKING' | 'DELIVERY', P2ControlItem[]>;
  statistics: Record<'BOOKING' | 'DELIVERY', P2ControlStats>;
};

type P2ComplianceReport = {
  generatedAtUtc: string;
  /** Draft until the Team Lead reviews the completed delivery. */
  review?: { status: 'DRAFT' | 'REVIEWED'; reviewedAtUtc: string | null; reviewerRole: string | null; label: string };
  header: Record<string, string | null>;
  summary: { totalFindings: number; openFindings: number; resolvedFindings: number; highOrCriticalOpen: number };
  sections: Array<{
    key: string; label: string;
    lineItems: Array<{ label: string; detail?: string | null; standardAmount?: number | null; actualAmount?: number | null }>;
    flags: Array<{ findingId: string; findingTypeCode: string; title: string; severity: string; findingClass?: string | null; status: string; createdAtUtc: string; isNew: boolean }>;
  }>;
  resolvedHistory: Array<{ findingId: string; findingTypeCode: string; title: string; severity: string; createdAtUtc: string; resolvedAtUtc?: string | null; resolutionReason?: string | null }>;
  verdict: { code: 'COMPLIANT' | 'INCOMPLETE' | 'NON_COMPLIANT'; label: string; failedControls: number; incompleteControls: number; openTasks: number; duplicatePairs: number; highOrCriticalFindings: number };
  stage: { code: string; gates: Record<string, P2BookingGate>; delivery?: P2Journey360['stage']['delivery'] };
  controls: Partial<Record<'BOOKING' | 'DELIVERY', P2ControlItem[]>>;
  controlStatistics: Record<'BOOKING' | 'DELIVERY', P2ControlStats>;
  deal: { summary: P2DealSummary; sku: P2Deal['sku']; flaggedLines: Array<{ label: string; category: string; standard: Money; booking: Money; billed: Money; ledger: Money; variance: Money; flags: string[] }> };
  duplicates: P2DuplicatePair[];
  openTasks: Array<{ task_id: string; title: string; task_type: string; priority?: string | null; assigned_role_code?: string | null; task_status: string; due_at_utc?: string | null }>;
  /** The Reviewer's closure summary (2026-11-04); null until the journey is closed by a Reviewer. */
  reviewerClosure?: ReviewerClosureRecord | null;
  /** The crisp report (2026-11-09): every required document, on file or missed. */
  documentChecklist?: Array<{ key: string; label: string; stage: string; requirement: 'MANDATORY' | 'CONDITIONAL';
    reason?: string | null; onFile: boolean }>;
  /** Until a closure decides them: what it will list as observations, with a suggested severity. */
  observationCandidates?: Array<{ key: string; kind: ClosureItemKind; stage?: string | null; label: string;
    detail?: string | null; suggestedSeverity: ObservationSeverity; suggestedStands: boolean;
    prefilledAnswer?: string | null }>;
};

/** Audit summary of a Journey (2026-10-29): built on demand from the Deal,
 * Payments, Add-ons and Trade-in figures, each row concluded by a fixed rule. */
export type P2AuditConclusion = 'OK' | 'EXCEPTION' | 'UNSUPPORTED' | 'DISPUTED' | 'CANNOT_DETERMINE' | 'INFO';
export type P2AuditRow = {
  section: string; key: string; label: string; category?: string;
  entitled: string | null; booked: string | null; billed: string | null; billedFrom: string | null;
  proof: { documents: string[]; onFile: boolean; amount?: string | null } | null;
  difference: string | null; conclusion: P2AuditConclusion; impact: 'CUSTOMER' | 'COMPANY' | null;
  reason: string | null; rule: string | null; documents: { document: string | null; amount: string | null }[];
  eligibility?: string | null; taken?: boolean | null;
  /** The line's rows written FREE on the NDC (2026-11-22). */
  note?: string | null;
};
export type P2AuditCheck = { conclusion: P2AuditConclusion; rule: string; reason: string | null };
export type P2AuditSummary = {
  generatedAtUtc: string; tolerance: string; rules: Record<string, string>; billedSource?: string | null;
  verdict: {
    status: 'CLEAN' | 'EXCEPTIONS' | 'INCOMPLETE';
    counts: Record<'OK' | 'EXCEPTION' | 'UNSUPPORTED' | 'DISPUTED' | 'CANNOT_DETERMINE', number>;
    amountAtRisk: { customerOvercharged: string; companyLeakage: string };
    missing: string[];
  };
  deal: { charges: P2AuditRow[]; gross?: string | null; discounts?: string | null;
    /** Accessories bought beyond the NDC (2026-11-12): in the net payable, in no charge line. */
    accessoriesAddOn?: string | null; netPayable?: string | null };
  benefits: P2AuditRow[];
  products: P2AuditRow[];
  funding: {
    receipts: string;
    /** The loan counted as received; null when none, or unknown on a financed deal (loanNote says). */
    loanDisbursed: string | null;
    /** Where the loan figure is from: the finance record, the NDC, or the ERP settlement printout. */
    loanSource?: string | null; loanNote?: string | null;
    /** The loan is the Bank Approval Letter's figure: no dealership receipt stands for it (shown with *). */
    loanWithoutReceipt?: boolean;
    /** Money the settlement printout records as refunded or adjusted out. */
    refunds?: string | null; refundsSource?: string | null;
    /** The old vehicle the NDC takes against the price: paid in kind, in received. */
    oldVehicle?: string | null;
    received: string;
    bankCheck: P2AuditCheck & { verified: string; cash: string; notFound: string; noStatement: string };
    loans: (P2AuditCheck & { lender: string | null; sanctioned: string | null; disbursed: string | null;
      deliveryOrder: string | null; difference?: string | null })[];
    /** AS-13: the financier's credits tied to this loan on the dealership's bank statements (17 Nov 2026). */
    loanBank?: (P2AuditCheck & { received: string; difference?: string | null;
      credits: { date: string | null; amount: string; bankName: string | null; basisLabel: string | null }[] }) | null;
    bankApprovalOnFile: boolean; deliveryOrderOnFile: boolean;
    exchange: { applicable: boolean | null; bookedValue: string | null; quotedValue: string | null;
      actualValue: string | null; valuationReports: number };
    scrappage: { certificates: number };
    creditNotes: { count: number; total: string; items?: P2CreditNote[] };
    insurance: { by: string; decidedBy?: string | null; basis?: string | null };
    /** The deal's balance checked against the Tally customer ledger's (AS-10, 2026-11-03); null with no ledger. */
    customerLedger?: (P2AuditCheck & { ledgerBalance: string | null; dealBalance: string | null;
      difference: string | null; documentId?: string | null }) | null;
  };
  settlement: P2AuditCheck & { payable: string | null; received: string; balance: string | null;
    status: 'SETTLED' | 'SHORT' | 'EXCESS' | null };
  disputed: { label: string; documents: { document: string | null; amount: string | null }[] }[];
  /** The documents the file needs (mandatory, and conditional ones the deal made mandatory), missing first. */
  requiredDocuments?: { key: string; label: string; stage: 'BOOKING' | 'DELIVERY'; requirement: 'MANDATORY' | 'CONDITIONAL';
    reason: string | null; onFile: boolean; count: number }[];
  /** AS-11 (2026-11-05): NDC / cost-sheet totals their rows do not give; the dealer's own sum once the PC confirms the reading. */
  statementTotals?: (P2AuditCheck & { label: string; documentId: string; document: string; pageNumber: number | null;
    total: string; printed: string | null; rows: string | null; difference: string | null;
    impact: 'CUSTOMER' | 'COMPANY' | null; dealerArithmetic: boolean })[];
};

/** A System remark (Audit Core uc03_system_remarks, 2026-11-15): noted on the journey instead of a task. */
export type P2SystemRemark = {
  code: 'SCRAPPAGE_CONCESSION' | 'NOT_TAKEN' | 'BH_REGISTRATION' | 'DEALER_NOT_PROVIDED' | 'TEMPORARY_REGISTRATION' | string;
  title: string;
  text: string;
  /** Where it comes from: the Deal, the Registration, or a closed task. */
  source: string;
  at: string | null;
  by: string | null;
};

export type P2SectionMap = {
  deal: P2Deal;
  'audit-summary': P2AuditSummary;
  addons: P2Addons;
  documents: P2Documents360;
  payments: P2Payments360;
  vehicle: P2Vehicle360;
  invoices: { documents: P2Invoice360[]; count: number };
  remarks: { remarks: P2SystemRemark[]; count: number };
  tradein: P2TradeIn360;
  customer: P2Customer360;
  registration: { records: P2Record[]; charges?: P2DealCategory | null };
  compliance: P2Compliance360;
  duplicates: { pairs: P2DuplicatePair[] };
  'compliance-report': P2ComplianceReport;
  audit: P2AuditTrail;
};

type P2AuditTrail = {
  pc?: string | null;
  milestones: Array<{ key: string; label: string; atUtc: string; who?: string | null; hoursSincePrevious: number | null }>;
  pending: Array<{ key: string; label: string }>;
  /** How long each stage took and the time each role spent. */
  stages?: P2Timeline['stages'];
  roles?: P2Timeline['roles'];
  tasks: {
    summary: { opened: number; closed: number; open: number; avgHoursToClose: number | null };
    items: Array<{
      taskId: string; title: string; category: string; taskType: string; role: string; raisedBy?: string | null;
      severity: string; status: string; openedAtUtc: string; closedAtUtc?: string | null; hoursOpen: number | null;
    }>;
  };
  events: Array<{
    atUtc: string; kind: 'journey' | 'document' | 'review' | 'stage' | 'check' | 'task' | 'other';
    type: string; subject?: string | null; who?: string | null; details?: Record<string, unknown> | null;
  }>;
  /** How each stage completed: the gates the stage engine evaluated and
   * every rule that ran for it. Absent from an older Audit Core. */
  completion?: Record<'booking' | 'delivery', P2StageCompletion>;
};

export type P2StageCompletion = {
  completedAtUtc?: string | null;
  status?: string | null;
  gates: Array<{ key: string; label: string; kind: string; status: 'WAITING' | 'PASS' | 'FAIL'; evaluatedAtUtc?: string | null; details: Record<string, unknown> }>;
  controls: Array<{ code: string; label: string; executor: string; status: string; reason?: string | null; evaluatedAtUtc?: string | null;
    evaluations: number; leftValue?: unknown; rightValue?: unknown }>;
  counts: { fired: number; passed: number; failed: number; waiting: number };
};

export function getP2Journey360(tenantId: string, journeyId: string, accessToken?: string): Promise<P2Journey360> {
  return auditCoreRequest<P2Journey360>(path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/360`), { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS });
}

export function getP2Journey360Section<K extends keyof P2SectionMap>(
  tenantId: string, journeyId: string, section: K, accessToken?: string,
): Promise<P2SectionMap[K]> {
  return auditCoreRequest<P2SectionMap[K]>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/360/${section}`), { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}

// ── Vehicle photos (no DI, no classification) ───────────────────────────────
export type P2VehiclePhoto = {
  photoId: string; filename: string; contentType: string; sizeBytes: number; viewCode?: string | null;
  uploadedByActorId: string; uploadedAtUtc?: string | null; url?: string | null;
};

export type P2VehiclePhotoList = {
  photos: P2VehiclePhoto[]; limit: number; maxBytes: number; views: string[];
  /** PDFs allowed beside the photos, per booking, and the largest one (2026-10-30). */
  pdfLimit?: number; maxPdfBytes?: number;
};

export function getP2VehiclePhotos(tenantId: string, journeyId: string, accessToken?: string): Promise<P2VehiclePhotoList> {
  return auditCoreRequest<P2VehiclePhotoList>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/vehicle-photos`), { accessToken, cache: 'no-store' },
  );
}

export function p2PhotoTransport(tenantId: string, journeyId: string, accessToken?: string) {
  const base = path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/vehicle-photos`);
  return {
    intents: async (files: Array<{ clientUploadId: string; filename: string; contentType: string; sizeBytes: number; viewCode?: string | null }>) =>
      (await auditCoreRequest<{ uploads: Array<{ clientUploadId: string; uploadUrl?: string; uploadHeaders?: Record<string, string>; photoId?: string; alreadyStored: boolean }> }>(
        `${base}:upload-intents`, { method: 'POST', accessToken, body: JSON.stringify({ files }) },
      )).uploads,
    put: xhrPut,
    finalize: (file: { clientUploadId: string; filename: string; contentType: string; viewCode?: string | null }) =>
      auditCoreRequest<P2VehiclePhoto>(`${base}:finalize`, { method: 'POST', accessToken, body: JSON.stringify(file) }),
    remove: (photoId: string) =>
      auditCoreRequest<void>(`${base}/${encodeURIComponent(photoId)}`, { method: 'DELETE', accessToken }),
  };
}

// ── Duplicate bookings (tenant-wide, existing Audit Core report) ────────────
export type DuplicateBookingSide = {
  closed?: boolean; reviewerClosure?: ReviewerClosureFlag | null;
  journeyId: string; journeyReference?: string | null; customerName?: string | null; dealerName?: string | null;
  outletName?: string | null; productLabel?: string | null; bookingReference?: string | null; bookingConfirmDate?: string | null;
  /** The PC who created the journey (absent from an older Audit Core). */
  pcName?: string | null;
};

/** One field the two bookings were compared on, and what each carried.
 * Absent on a finding raised before the evidence was recorded. */
export type DuplicateMatchedField = {
  field: string; label: string;
  thisValue?: string | null; otherValue?: string | null; exact?: boolean;
};

export type DuplicateBookingPair = {
  findingId: string; status: string; severity: string; raisedAtUtc: string; matchBasis?: string | null;
  matchBasisLabel?: string | null; matchConfidencePercent?: number | null; matchConfidenceLabel?: string | null;
  matchedFields?: DuplicateMatchedField[];
  duplicate: DuplicateBookingSide; holder: DuplicateBookingSide;
};

export function getDuplicateBookings(tenantId: string, accessToken?: string, includeClosed = false) {
  return auditCoreRequest<{ generatedAtUtc: string; pairs: DuplicateBookingPair[] }>(
    `/v1/tenants/${encodeURIComponent(tenantId)}/uc03/duplicate-bookings?includeClosed=${includeClosed ? 'true' : 'false'}`,
    { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}

/** A booking the system deleted as the same file uploaded again (product
 * owner 2026-11-02): same PAN and/or Aadhaar, mobile, model and booking
 * reference number as the copy kept, at one dealership. PAN and mobile in
 * full; the Aadhaar only ever masked to its last four digits. Deletions from
 * before 2026-11-02 carry the PAN and mobile masked and no Aadhaar or
 * booking reference number. */
export type DeletedDuplicateBooking = {
  deletionId: string; deletedAtUtc: string; status: string;
  journeyId: string; journeyReference?: string | null;
  keptJourneyId?: string | null; keptJourneyReference?: string | null;
  customerName?: string | null; pcName?: string | null; dealerName?: string | null; outletName?: string | null;
  model?: string | null; pan?: string | null; aadhaarMasked?: string | null; mobile?: string | null;
  bookingReference?: string | null;
};

export function getDeletedDuplicateBookings(tenantId: string, accessToken?: string) {
  return auditCoreRequest<{ generatedAtUtc: string; items: DeletedDuplicateBooking[] }>(
    `/v1/tenants/${encodeURIComponent(tenantId)}/uc03/duplicate-bookings/deleted`,
    { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}

// ── Deal actions: pricing date, model catalogue by date, recheck ────────────
export type P2PriceListRef = {
  priceListVersionId: string; priceList?: string | null; version?: number | null;
  effectiveFrom?: string | null; effectiveTo?: string | null;
} | null;

export type P2Pricing = {
  bookingDate?: string | null;
  /** No booking date on the booking form (nor entered by hand): the deal is
   * not priced until the PC enters it; a Medium task asks. */
  bookingDateMissing?: boolean;
  invoiceDate?: string | null;
  appliedDate: string | null;
  /** TL_PRICE_LIST: a Team Lead approved pricing on another month's list. */
  basis: 'BOOKING_DATE' | 'INVOICE_DATE' | 'TL_PRICE_LIST';
  reason?: string | null;
  setByActorId?: string | null;
  setAtUtc?: string | null;
  appliedPriceList: P2PriceListRef | null;
  appliedSchemeCount: number;
  options: Array<{ basis: 'BOOKING_DATE' | 'INVOICE_DATE'; date: string; priceList: P2PriceListRef; schemeVersions: string[]; differsFromApplied: boolean }>;
  sku: { productSkuId?: string | null; skuCode?: string | null; model?: string | null; variant?: string | null; colour?: string | null; selectionStatus?: string | null; category?: VehicleCategory | null };
  modelChange: 'CONFIRM_SKU' | 'PROPOSE_CORRECTION';
  repriced?: boolean;
  repriceNote?: string | null;
};

export type P2CatalogSku = {
  productSkuId: string; skuCode: string; modelName: string; variantName: string | null; colourName: string | null;
  fuel: string | null; transmission: string | null; drive: string | null; seater: string | null; trim: string | null;
  exShowroomPrice: string | null; totalPrice: string | null;
};

export function getP2Pricing(tenantId: string, journeyId: string, accessToken?: string) {
  return auditCoreRequest<P2Pricing>(path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/pricing`), { accessToken, cache: 'no-store' });
}

export function setP2Pricing(
  tenantId: string, journeyId: string,
  command: { basis: P2Pricing['basis']; reason?: string }, accessToken?: string,
) {
  return auditCoreRequest<P2Pricing>(path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/pricing`), {
    method: 'PUT', accessToken, body: JSON.stringify(command),
  });
}

export function getP2PricingCatalog(tenantId: string, journeyId: string, onDate?: string, accessToken?: string) {
  const query = onDate ? `?onDate=${encodeURIComponent(onDate)}` : '';
  return auditCoreRequest<{ onDate: string; priceList: P2PriceListRef; skus: P2CatalogSku[] }>(
    `${path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/pricing/catalog`)}${query}`, { accessToken, cache: 'no-store' },
  );
}

// ── Price masters: a whole month's book ─────────────────────────────────────
export type P2PriceComponent = {
  key: string; label: string; commercialKey?: string | null;
  amount: string | null; priceSince?: string | null;
};

export type P2PriceMasterVariant = {
  productSkuId: string; skuCode: string; model: string; variant: string | null;
  trim: string | null; fuel: string | null; transmission: string | null;
  drive: string | null; seater: string | null; category: string | null;
  components: P2PriceComponent[];
  onRoad: { individual: string | null; corporate: string | null; basis: string; amount: string | null };
};

export type P2PriceMasterModel = {
  modelId: string;
  model: string;
  /** The name this model was priced under in the previous book, when the
   * OEM has respelt it. Mahindra does this between months (September's
   * XUV3XO is October's 'XUV 3XO'), and the two are separate catalogue
   * rows, so both can appear in one book — the old one carried forward. */
  previousName: string | null;
  variants: P2PriceMasterVariant[];
};

export function getP2PriceMaster(
  tenantId: string, on: string, basis: 'INDIVIDUAL' | 'CORPORATE' = 'INDIVIDUAL', accessToken?: string,
) {
  const query = `?on=${encodeURIComponent(on)}&registrationBasis=${basis}`;
  return auditCoreRequest<{
    on: string;
    basis: string;
    priceList: P2PriceListRef;
    previous: P2PriceListRef;
    models: P2PriceMasterModel[];
  }>(`${path(tenantId, '/standard/price-master')}${query}`, { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS });
}

// ── Masters loaded: every version published and the dates it answers for ────
export type P2MasterDocumentRef = {
  uploadId: string; fileName: string; effectiveFrom: string; openable: boolean;
} | null;

export type P2MastersLoaded = {
  priceLists: Array<{
    priceListVersionId: string; priceList: string | null; version: number;
    effectiveFrom: string; inForceTo: string | null; status: string;
    /** False for a version a later upload on the same date replaced. */
    answers: boolean; skus: number; document: P2MasterDocumentRef;
  }>;
  schemes: Array<{
    kind: 'CONSUMER_SCHEME' | 'EXCHANGE_SCHEME' | 'CORPORATE_POLICY';
    categories: string[]; effectiveFrom: string; effectiveTo: string | null;
    schemes: number; withdrawn: number; document: P2MasterDocumentRef;
  }>;
  grids: Array<{
    gridVersionId: string; version: number; effectiveFrom: string; effectiveTo: string | null;
    status: string; answers: boolean; lines: number; document: P2MasterDocumentRef;
  }>;
};

export function getP2MastersLoaded(tenantId: string, accessToken?: string) {
  return auditCoreRequest<P2MastersLoaded>(path(tenantId, '/standard/masters-loaded'), {
    accessToken, cache: 'no-store', timeoutMs: LIST_READ_TIMEOUT_MS,
  });
}

// ── Offers: every scheme line and the grid standing on a date ───────────────
export type P2SchemeRef = {
  code: string; name: string; category: string; version: number;
  validFrom: string; validTo: string | null;
};

export type P2OfferLine = {
  key: string; label: string; amount: string | null; percentage: string | null;
  section?: string | null; schemeType?: string | null; oldVehicleModel?: string | null;
  description?: string | null; contributions?: Record<string, string> | null;
};

export type P2Offers = {
  on: string;
  consumer: Array<{ modelId: string; model: string; variant: string | null; scheme: P2SchemeRef; benefits: P2OfferLine[]; total: string | null }>;
  exchange: Array<P2OfferLine & { modelId: string; model: string; variant: string | null; scheme: P2SchemeRef }>;
  corporate: Array<{ modelId: string; model: string; scheme: P2SchemeRef; byCategory: Record<string, string | null> }>;
  corporateCategories: string[];
  grid: {
    version: number; effectiveFrom: string; effectiveTo: string | null;
    parameters: Array<Record<string, unknown>>;
    lines: Array<{
      modelAsWritten: string; model: string | null; variantGroup: string | null; inScope: boolean;
      bookingProtectionDays: number | null; agreedBuffer: string | null;
      insuranceOdPercentMax: string | null; outOfTerritory: string | null;
    }>;
  } | null;
  /** Lines a bulletin wrote for variants the price book does not carry: not an offer on any variant. */
  notApplied: Array<{ model: string; scheme: P2SchemeRef; variantTexts: string[]; lines: P2OfferLine[] }>;
};

export function getP2Offers(tenantId: string, on: string, accessToken?: string) {
  return auditCoreRequest<P2Offers>(`${path(tenantId, '/standard/offers')}?on=${encodeURIComponent(on)}`, {
    accessToken, timeoutMs: LIST_READ_TIMEOUT_MS,
  });
}

// ── Master documents: what a month's figures were read from ─────────────────
export type P2MasterDocument = {
  uploadId: string;
  oemCode: string;
  masterKind: 'PRICE_LIST' | 'CONSUMER_SCHEME' | 'EXCHANGE_SCHEME' | 'CORPORATE_POLICY' | 'DISCOUNT_GRID' | string;
  effectiveFrom: string;
  fileName: string;
  sha256: string;
  status: 'STAGED' | 'PUBLISHED' | 'SUPERSEDED' | 'FAILED' | string;
  rowCounts: Record<string, unknown>;
  errorDetail: string | null;
  uploadedBy: string | null;
  uploadedAtUtc: string;
  publishedAtUtc: string | null;
  /** False for documents uploaded before the file itself was kept. */
  openable: boolean;
  /** Published in an earlier month and still standing on this month's first day
   * (absent from an older Audit Core). */
  carriedForward?: boolean;
};

export function getP2MasterDocuments(tenantId: string, month: string, accessToken?: string) {
  return auditCoreRequest<{ month: string; documents: P2MasterDocument[]; missingKinds: string[] }>(
    `${path(tenantId, '/standard/master-documents')}?month=${encodeURIComponent(month)}`,
    { accessToken, cache: 'no-store' },
  );
}

/** A short-lived signed link to the document itself, to open or save. */
export function openP2MasterDocument(tenantId: string, uploadId: string, accessToken?: string) {
  return auditCoreRequest<{ uploadId: string; fileName: string; url: string; expiresInSeconds: number }>(
    path(tenantId, `/standard/master-documents/${encodeURIComponent(uploadId)}/open`),
    { accessToken, cache: 'no-store' },
  );
}

export function recheckP2Journey(tenantId: string, journeyId: string, accessToken?: string) {
  return auditCoreRequest<{
    journeyId: string; factVersion: number; checks: string[];
    pagesReread?: number; documentHealth?: P2DocumentHealthSummary;
  }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}:recheck`), { method: 'POST', accessToken },
  );
}

// ── Bookings summary, submission, timeline ──────────────────────────────────
export type P2BookingsSummary = {
  open: { bookings: number; deliveries: number };
  /** All-time closed stages and open tasks across the journeys in scope
   * (added 2026-09-28; absent from an older Audit Core). */
  closed?: { bookings: number; deliveries: number };
  /** Open tasks of the open journeys as the rows count them: all roles, the PC's and the
   * Team Lead's (`pc` and `tl` absent from an older Audit Core). */
  tasks?: { open: number; pc?: number; tl?: number };
  week: { bookingsStarted: number; bookingsCompleted: number; deliveriesCompleted: number };
  month: { bookingsStarted: number; bookingsCompleted: number; deliveriesCompleted: number; avgBookingHours: number | null; avgDeliveryHours: number | null };
};

export function getP2BookingsSummary(tenantId: string, accessToken?: string) {
  return auditCoreRequest<P2BookingsSummary>(path(tenantId, '/journeys:summary'), { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS });
}

export type P2UploadCounts = {
  documents: number; pages: number; uploading: number; classified: number; extracted: number;
  supporting: number; notExtracted: number; notClassified: number; duplicates: number;
};

type P2Timeline = {
  stages: Record<'BOOKING' | 'DELIVERY', {
    status?: string | null; startedAtUtc?: string | null; submittedAtUtc?: string | null; completedAtUtc?: string | null;
    cancelled: boolean; hoursToSubmit?: number | null; hoursToComplete?: number | null; bookingConfirmDate?: string | null;
  }>;
  roles: Array<{ role: string; tasks: number; open: number; avgHoursToClose: number | null; totalHours: number }>;
  workflowEvents: Array<{ stage_code: string; event_type: string; source_kind: string; actor_role_snapshot?: string | null; occurred_at_utc: string }>;
};


/** Per-journey (and per-PC) figures for one day of the daily processing report. */
export type P2DailyCounts = {
  files: number;
  pages: number;
  duplicateFiles: number;
  documents: { extracted: number; readNoValues: number; notRead: number; waiting: number; failed: number; rejectedScans: number };
  /** Pages rejected at upload by the scan-quality check, by reason. */
  rejections?: P2RejectionReasons;
  /** How the pages became documents: a multi-page document is one document; a repeated page is dropped. */
  pageMath?: { multiPageDocuments: number; pagesInMultiPage: number; repeatPages: number };
  tasksOpened: number;
  tasksOpenedPc: number;
  tasksOpenedTl: number;
  tasksReopened: number;
  autoRetries: number;
  retriesExhausted: number;
  pcRetries: number;
  readAgain: number;
  resyncs: number;
  nightRequests: number;
  nightFixed: number;
};

export type P2DailyJourneyRow = P2DailyCounts & {
  journeyId: string;
  customerName: string | null;
  outletName: string | null;
  outletCode: string | null;
  dealerName: string | null;
  pcActorId: string | null;
  pcName: string | null;
  /** The closed marker every view shows (2026-11-04). */
  closed?: boolean;
  reviewerClosure?: ReviewerClosureFlag | null;
  uploadStartedAt: string | null;
  processingFinishedAt: string | null;
  processingMinutes: number | null;
  /** False: a journey the PC did not upload that day (system re-checks only). */
  uploadedOnDay?: boolean;
};

export type P2DailyPcRow = P2DailyCounts & {
  pcActorId: string | null;
  pcName: string | null;
  journeys: number;
  journeysUploaded: number;
  pagesPerJourney: number | null;
  firstUploadAt: string | null;
  lastFinishedAt: string | null;
  stillProcessing: number;
  spanMinutes: number | null;
  /** Journeys the PC did not upload that day: tasks and fixes the system's own re-checks made. */
  earlier?: P2DailyCounts & { journeys: number };
  /** Delivery files of this PC that closed on the day (2026-11-02). */
  deliveryFilesClosed?: number;
};

/** A delivery file (Journey) that closed on the day: delivery uploaded, mandatory documents in
 * (or their "Upload the ..." task closed by the PC) and every document task closed. */
export type P2DailyClosedDeliveryFile = {
  journeyId: string;
  journeyReference: string | null;
  customerName: string | null;
  dealerName: string | null;
  outletName: string | null;
  outletCode: string | null;
  pcActorId: string | null;
  pcName: string | null;
  closedAtUtc: string | null;
};

export type P2DailyDeliveryFilesClosed = {
  total: number;
  byPc: { pcActorId: string | null; pcName: string | null; deliveryFilesClosed: number; files: P2DailyClosedDeliveryFile[] }[];
  files: P2DailyClosedDeliveryFile[];
};

export type P2RejectionReasons = { faded: number; blurred: number; tooSmall: number; unreadable: number; other: number };

export type P2DailyQuality = {
  files: number;
  pages: number;
  documents: number;
  rejected: number;
  rejectedPct: number | null;
  byReason: P2RejectionReasons;
};

export type P2DailyTrendDay = {
  day: string;
  documents: number;
  rejected: number;
  rejectedPct: number | null;
  byReason: P2RejectionReasons;
};

/** Where one uploaded file stands. */
export type P2UploadedFileState =
  | 'READ' | 'READING' | 'PARTLY_FAILED' | 'NOT_UPLOADED' | 'UPLOAD_PENDING' | 'NOT_SPLIT' | 'DUPLICATE' | 'CANCELLED';

/** One file uploaded on the day (2026-10-26), with a link that opens the original. */
export type P2DailyUploadedFile = {
  batchId: string;
  journeyId: string;
  journeyReference: string | null;
  customerName: string | null;
  dealerName: string | null;
  outletName: string | null;
  outletCode: string | null;
  pcActorId: string | null;
  pcName: string | null;
  filename: string;
  pages: number;
  state: P2UploadedFileState;
  failureReason: string | null;
  uploadedAtUtc: string | null;
  documents: { read: number; waiting: number; failed: number; rejected: number };
  /** More pages than the limit: the PC was asked to review it (never a blocker). */
  large: boolean;
  /** Every page already uploaded before, or the same file again: nothing new added (2026-11-03). */
  exactDuplicate?: boolean;
  /** The PC's notice on a large file: open until they close it with a comment. */
  review: { status: 'OPEN' | 'CLOSED'; comment: string | null } | null;
  /** Short-lived storage link; null when the file never arrived. */
  openUrl: string | null;
  /** App endpoint that issues a fresh link. */
  filePath: string | null;
};

export type P2DailyStatusCounts = {
  filesUploaded: number;
  filesNotUploaded: number;
  filesUploadPending: number;
  filesNotSplit: number;
  duplicateFiles: number;
  /** Files that added nothing: every page already uploaded before, or the same file again (2026-11-03). */
  exactDuplicateFiles?: number;
  largeUploads: number;
  documents: number;
  read: number;
  rejected: number;
  failedOther: number;
  waiting: number;
  retriedAutomatically: number;
  retriedByPc: number;
  retriesExhausted: number;
};

export type P2DailyDocumentStatus = {
  total: P2DailyStatusCounts;
  byPc: Array<P2DailyStatusCounts & { pcActorId: string | null; pcName: string | null }>;
};

export type P2DailyWorkTask = {
  taskId: string;
  journeyId: string;
  journeyReference: string | null;
  customerName: string | null;
  taskType: string;
  title: string;
  status: string;
  closedOnDay: boolean;
  actions: string[];
  lastAt: string | null;
  lastComment: string | null;
};

export type P2DailyWorkPerson = {
  actorId: string;
  name: string | null;
  role: string | null;
  actions: number;
  byAction: Record<string, number>;
  byTaskType: Record<string, number>;
  tasksWorked: number;
  tasksClosed: number;
  journeys: number;
  firstAt: string | null;
  lastAt: string | null;
  tasks: P2DailyWorkTask[];
  tasksTruncated: boolean;
};

export type P2DailyTeamWork = {
  people: P2DailyWorkPerson[];
  totals: { people: number; tasksWorked: number; actions: number; tasksClosed: number };
};

export type P2DailyProcessingReport = {
  day: string;
  timezone: string;
  /** Daily status of Journey Tasks and Task Manager tasks (2026-10-26). */
  taskStatus?: TmTaskStatus;
  documentStatus?: P2DailyDocumentStatus;
  teamWork?: P2DailyTeamWork;
  /** Delivery files closed on the day, per PC, with the files (2026-11-02). */
  deliveryFilesClosed?: P2DailyDeliveryFilesClosed;
  files?: P2DailyUploadedFile[];
  filesTruncated?: boolean;
  linkExpiresInSeconds?: number;
  /** Files with more pages than the threshold (25): highlighted in the report. */
  largeUploads?: { threshold: number; count: number; files: P2DailyUploadedFile[] };
  /** Scan quality of the day's uploads (rejections at upload). */
  quality?: P2DailyQuality;
  /** The last 14 days up to the day: documents uploaded and rejected. */
  trend?: P2DailyTrendDay[];
  pcs: P2DailyPcRow[];
  journeys: P2DailyJourneyRow[];
  notes: string[];
};

/** GET /p2/v1/tenants/{t}/reports/daily-processing?day=YYYY-MM-DD (TL, PM, Executive).
 *  part 'work': only the work done on tasks and the delivery files closed (the Project Tracker's tab,
 *  2026-11-13), without the uploads, files, task status and trend the full report reads. */
export function getP2DailyProcessingReport(tenantId: string, day: string, accessToken?: string, part?: 'work') {
  return auditCoreRequest<P2DailyProcessingReport>(
    `${path(tenantId, '/reports/daily-processing')}?day=${encodeURIComponent(day)}${part ? `&part=${part}` : ''}`,
    { accessToken, timeoutMs: LIST_READ_TIMEOUT_MS },
  );
}

/** A file as the PC uploaded it (before it was split into pages), for Journey 360 (2026-11-06). */
export type P2UploadedFile = {
  batchId: string;
  filename: string;
  contentType: string | null;
  sizeBytes: number;
  pages: number;
  status: string;
  uploadedAtUtc: string | null;
  uploadedBy: string | null;
  replacesDocument: boolean;
};

/** GET .../journeys/{j}/uploads: every file uploaded to the journey, newest first. */
export function getP2UploadedFiles(tenantId: string, journeyId: string, accessToken?: string) {
  return auditCoreRequest<{ journeyId: string; files: P2UploadedFile[] }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/uploads`),
    { accessToken },
  );
}

/** GET .../journeys/{j}/uploads/{batch}/file: a fresh short-lived link to the file as uploaded. */
export function getP2UploadFileLink(tenantId: string, journeyId: string, batchId: string, accessToken?: string) {
  return auditCoreRequest<{ url: string; filename: string; expiresInSeconds: number }>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/uploads/${encodeURIComponent(batchId)}/file`),
    { accessToken },
  );
}

// ── Team Lead deletes a journey (2026-10-23) ────────────────────────────────
export type P2JourneyDeletion = {
  deletionId: string;
  journeyId: string;
  journeyReference: string | null;
  diDocumentsDeleted: number;
  storageObjectsDeleted: number;
};

/** Removes the journey, its Document Intelligence documents and its stored
 * files, and keeps an audit record with the reason. Team Leads only; refused
 * once a stage is reviewed or the journey is closed. */
export function deleteP2Journey(tenantId: string, journeyId: string, reason: string, accessToken?: string) {
  return auditCoreRequest<P2JourneyDeletion>(
    path(tenantId, `/journeys/${encodeURIComponent(journeyId)}/delete`),
    { method: 'POST', accessToken, body: JSON.stringify({ reason }) },
  );
}
