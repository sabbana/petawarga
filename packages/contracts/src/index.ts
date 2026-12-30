/**
 * Shared HTTP API contracts for PetaWarga.
 * Matches docs/architecture/API_CONTRACT.md (v1).
 * Contains pure TypeScript types only — no ORM classes.
 */

export interface LocalizedMessage {
  id: string;
  en: string;
}

export interface ResponseSchema {
  response_code: string;
  response_message: LocalizedMessage;
}

export interface ApiPagination {
  page: number;
  total: number;
  size: number;
  rows_per_page: number;
}

export interface ApiListOutput<T> {
  content: T[];
  pagination: ApiPagination;
}

export interface ApiErrorDetail {
  error_code: string;
  field_errors?: Record<string, string[]>;
}

export interface ApiEnvelope<T> {
  trace_id: string;
  response_schema: ResponseSchema;
  response_output: {
    detail: T;
  };
}

export interface ApiListEnvelope<T> {
  trace_id: string;
  response_schema: ResponseSchema;
  response_output: {
    list: ApiListOutput<T>;
  };
}

export type HealthStatus = 'ok' | 'unavailable';

export interface HealthResponse {
  status: HealthStatus;
}

export type WorkspaceVisibility = 'PRIVATE' | 'SHARED' | 'COMMUNITY';
export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
export type WorkspaceMemberStatus = 'ACTIVE' | 'REVOKED';

export interface AuthUserDto {
  id: string;
  email: string;
  displayName: string;
  emailVerifiedAt?: string | null;
}

export interface CsrfTokenDto {
  csrfToken: string;
}

export interface AuthProvidersConfigDto {
  googleEnabled: boolean;
}

export interface WorkspaceDto {
  id: string;
  name: string;
  visibility: WorkspaceVisibility;
  role: WorkspaceRole;
  version: number;
  /** Count of active unverified (REPORTED) incidents awaiting moderation (populated for OWNER/ADMIN). */
  pendingIncidentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type InvitableWorkspaceRole = Exclude<WorkspaceRole, 'OWNER'>;
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';

export interface WorkspaceMemberDto {
  id: string;
  userId: string;
  displayName: string;
  role: WorkspaceRole;
  status: WorkspaceMemberStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceInvitationDto {
  id: string;
  workspaceId: string;
  role: InvitableWorkspaceRole;
  inviteeEmail: string | null;
  status: InvitationStatus;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreateInvitationResponseDto {
  invitation: WorkspaceInvitationDto;
  /** Plaintext opaque token returned strictly once on creation; server stores SHA-256 hash only. */
  inviteToken: string;
  /** True when the optional invitation email was accepted by the configured mail provider (D35). */
  emailSent?: boolean;
}

export interface AcceptInvitationResponseDto {
  workspaceId: string;
  role: InvitableWorkspaceRole;
}

export interface AuditEventDto {
  id: string;
  workspaceId: string;
  actorUserId: string | null;
  action: string;
  objectId: string | null;
  traceId: string;
  outcome: 'ok' | 'denied' | 'error';
  createdAt: string;
}

export const INVITATION_DEFAULT_TTL_HOURS = 72;
export const INVITATION_MAX_TTL_HOURS = 168;

/** Explicit shareable categories for Phase 2 (BR-13). Notes, recognition & isHome are NEVER shareable. */
export type SharingCategory =
  | 'BUILDING_GEOMETRY'
  | 'HOUSE_DETAILS'
  | 'HOUSEHOLDS'
  | 'FAMILY_MEMBERS'
  | 'PHOTOS';

export const SHARING_CATEGORIES: readonly SharingCategory[] = [
  'BUILDING_GEOMETRY',
  'HOUSE_DETAILS',
  'HOUSEHOLDS',
  'FAMILY_MEMBERS',
  'PHOTOS',
];

export type SharingRecordType =
  | 'BUILDING'
  | 'HOUSE'
  | 'HOUSEHOLD'
  | 'FAMILY_MEMBER'
  | 'PHOTO';

export interface WorkspaceSharingPolicyDto {
  workspaceId: string;
  allowedCategories: SharingCategory[];
  version: number;
  updatedAt: string | null;
}

export interface SharingGrantDto {
  id: string;
  workspaceId: string;
  recordType: SharingRecordType;
  recordId: string;
  category: SharingCategory;
  authorizationBasis: string;
  grantedByUserId: string;
  grantedAt: string;
  revokedAt: string | null;
}

export type AreaKind = 'CUSTOM' | 'VILLAGE' | 'HAMLET' | 'RW' | 'RT';

export type GeoJsonPosition = [number, number];

export interface GeoJsonPoint {
  type: 'Point';
  coordinates: GeoJsonPosition;
}

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: GeoJsonPosition[][];
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: GeoJsonPosition[][][];
}

export type AreaBoundary = GeoJsonPolygon | GeoJsonMultiPolygon;

export interface AreaDto {
  id: string;
  workspaceId: string;
  parentId: string | null;
  kind: AreaKind;
  name: string;
  boundary: GeoJsonMultiPolygon | null;
  areaSqm: number | null;
  areaWarning: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export const AREA_MAX_VERTICES = 500;
export const AREA_MAX_SQM = 4_000_000; // 4 km² (D23)
export const AREA_WARN_SQM = 1_000_000; // 1 km² warning threshold (D23)

export type BuildingState = 'CANDIDATE' | 'REGISTERED' | 'IGNORED';
export type BuildingClassification =
  | 'UNKNOWN'
  | 'RESIDENTIAL'
  | 'COMMERCIAL'
  | 'RELIGIOUS'
  | 'PUBLIC_FACILITY'
  | 'EDUCATION'
  | 'STORAGE'
  | 'OTHER';
export type MappingMethod = 'PROVIDER' | 'MANUAL_POLYGON' | 'MANUAL_MARKER';
export type OverlapStatus = 'CONTAINED' | 'PARTIAL';

export type BuildingGeometry = GeoJsonPoint | GeoJsonPolygon | GeoJsonMultiPolygon;

export interface BuildingViewportItemDto {
  buildingId: string;
  geometry: BuildingGeometry;
  state: BuildingState;
  classification: BuildingClassification;
  mappingMethod: MappingMethod;
  overlapStatus: OverlapStatus | null;
  houseId?: string | null;
  recognition?: RecognitionStatus | null;
  isHome?: boolean;
  version: number;
}

export interface BuildingViewportResponseDto {
  items: BuildingViewportItemDto[];
  truncated: boolean;
}

export interface BuildingDetailDto {
  id: string;
  workspaceId: string;
  areaId: string | null;
  state: BuildingState;
  classification: BuildingClassification;
  mappingMethod: MappingMethod;
  geometry: BuildingGeometry;
  label: string | null;
  overlapStatus: OverlapStatus | null;
  houseId?: string | null;
  recognition?: RecognitionStatus | null;
  isHome?: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type OccupancyStatus = 'UNKNOWN' | 'OCCUPIED' | 'VACANT';

export interface HouseDto {
  id: string;
  workspaceId: string;
  buildingId: string;
  areaId: string | null;
  label: string | null;
  houseNumber: string | null;
  address: string | null;
  occupancyStatus: OccupancyStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type HoldingRelation = 'OWNER' | 'TENANT' | 'OTHER' | 'UNKNOWN';

export interface HouseHoldingDto {
  id: string;
  houseId: string;
  householdId: string;
  relation: HoldingRelation;
  startOn: string;
  endOn: string | null;
}

export interface FamilyMemberDto {
  id: string;
  householdId: string;
  displayName: string | null;
  nickname: string | null;
  relation: string | null;
  isHead: boolean;
  version: number;
}

export interface PersonDirectoryItemDto {
  id: string;
  householdId: string;
  householdLabel: string | null;
  houseId: string;
  buildingId: string;
  houseLabel: string | null;
  displayName: string | null;
  nickname: string | null;
  relation: string | null;
  isHead: boolean;
}

export interface HouseholdDto {
  id: string;
  workspaceId: string;
  label: string | null;
  version: number;
  activeHolding: HouseHoldingDto | null;
  members: FamilyMemberDto[];
  createdAt: string;
  updatedAt: string;
}

export type RecognitionStatus = 'UNKNOWN' | 'PARTIAL' | 'KNOWN';

export interface HouseRecognitionDto {
  houseId: string;
  status: RecognitionStatus;
  isHome: boolean;
  updatedAt: string | null;
}

export type OperationalStatus =
  | 'UNKNOWN'
  | 'ACTIVE'
  | 'TEMPORARILY_CLOSED'
  | 'UNDER_RENOVATION'
  | 'INACTIVE';

export interface BuildingProfileDto {
  buildingId: string;
  categorySubtype: string | null;
  operationalStatus: OperationalStatus;
  operatingHours: string | null;
  contactLabel: string | null;
  shortDescription: string | null;
  version: number;
  updatedAt: string;
}

export interface UpsertBuildingProfileRequest {
  categorySubtype?: string | null;
  operationalStatus?: OperationalStatus;
  operatingHours?: string | null;
  contactLabel?: string | null;
  shortDescription?: string | null;
}

export interface HouseNoteDto {
  id: string;
  buildingId?: string;
  houseId: string | null;
  body: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface RecognitionInsightsDto {
  areaId: string | null;
  totalHouses: number;
  knownCount: number;
  partialCount: number;
  unknownCount: number;
  knownPercent: number;
}

export interface BuildingTypeCountDto {
  classification: BuildingClassification;
  count: number;
}

export interface InsightsSummaryDto {
  areaId: string | null;
  registeredHouses: number;
  candidateCount: number;
  occupiedHouses: number;
  vacantHouses: number;
  unknownOccupancyHouses: number;
  totalActiveHouseholds: number;
  knownCount: number;
  partialCount: number;
  unknownRecognitionCount: number;
  knownPercent: number;
  buildingTypeCounts?: BuildingTypeCountDto[];
}

export type PhotoContentType = 'image/jpeg' | 'image/png' | 'image/webp';
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024; // 4 MB (D35: safely under Vercel 4.5 MB body limit)
export const MAX_PHOTOS_PER_BUILDING = 10; // D23: max 10 photos per building/house
export const ALLOWED_PHOTO_CONTENT_TYPES: readonly PhotoContentType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export interface HousePhotoDto {
  id: string;
  buildingId?: string;
  houseId: string | null;
  contentType: PhotoContentType;
  byteSize: number;
  width: number;
  height: number;
  /** True only when OWNER explicitly opts in a non-residential building photo for public share gallery (D42). */
  publicVisible: boolean;
  createdAt: string;
}

export type SearchResultKind = 'HOUSE' | 'BUILDING' | 'HOUSEHOLD' | 'MEMBER' | 'NOTE';

export interface SearchResultItemDto {
  kind: SearchResultKind;
  id: string;
  buildingId: string;
  houseId: string | null;
  title: string;
  subtitle: string | null;
  center: GeoJsonPosition | null;
}

export interface SearchResponseDto {
  query: string;
  items: SearchResultItemDto[];
  truncated: boolean;
}

export const SEARCH_MAX_RESULTS = 25;

export const VIEWPORT_MAX_SPAN_DEG = 0.02; // D23
export const VIEWPORT_MAX_BUILDINGS = 500; // D23
export const BUILDING_MAX_VERTICES = 500; // D23

export type DiscoveryJobStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export interface DiscoveryJobDto {
  jobId: string;
  workspaceId: string;
  areaId: string;
  provider: string;
  status: DiscoveryJobStatus;
  attempts: number;
  pagesProcessed: number;
  processedCount: number;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export const DISCOVERY_MAX_PAGES = 10; // D23
export const DISCOVERY_MAX_CANDIDATES = 500; // D23
export const DISCOVERY_MAX_RETRIES = 3; // D23
export const DISCOVERY_TIMEOUT_MS = 30_000; // D23
export const DISCOVERY_LEASE_MS = 5 * 60_000; // D23

export const API_PREFIX = '/api/v1';
export const SESSION_COOKIE_NAME = 'pw_session';
export const PROD_SESSION_COOKIE_NAME = '__Host-pw_session';
export const PRE_AUTH_CSRF_COOKIE_NAME = 'pw_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';
export const TRACE_ID_HEADER_NAME = 'x-trace-id';

/**
 * D34: Strictly non-residential registered building classifications eligible for
 * OWNER-created expiring public share links. RESIDENTIAL & UNKNOWN are NEVER eligible.
 */
export type PublicShareClassification =
  | 'COMMERCIAL'
  | 'RELIGIOUS'
  | 'PUBLIC_FACILITY'
  | 'EDUCATION'
  | 'STORAGE'
  | 'OTHER';

export const PUBLIC_SHARE_ELIGIBLE_CLASSIFICATIONS: readonly PublicShareClassification[] = [
  'COMMERCIAL',
  'RELIGIOUS',
  'PUBLIC_FACILITY',
  'EDUCATION',
  'STORAGE',
  'OTHER',
];

export const PUBLIC_SHARE_TTL_DAYS_OPTIONS = [7, 30] as const;
export type PublicShareTtlDays = (typeof PUBLIC_SHARE_TTL_DAYS_OPTIONS)[number];

export interface PublicShareLinkDto {
  id: string;
  ttlDays: number;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreatePublicShareResponseDto {
  share: PublicShareLinkDto;
  /** Plaintext opaque token returned strictly once on creation; server stores SHA-256 hash only. */
  shareToken: string;
}

/**
 * Strictly non-PII public representation of an eligible non-residential point (D34, D42).
 * Intentionally excludes workspaceId, buildingId, houseId, contactLabel, notes,
 * recognition, isHome, households, family members, and non-opted-in private photos.
 */
export interface PublicSharedPointDto {
  classification: PublicShareClassification;
  label: string | null;
  categorySubtype: string | null;
  operationalStatus: OperationalStatus | null;
  operatingHours: string | null;
  shortDescription: string | null;
  geometry: BuildingGeometry;
  center: GeoJsonPosition;
  /** Token-scoped anonymous proxy URLs for OWNER-opted-in public gallery photos (D42). */
  photoUrls: string[];
  expiresAt: string;
}

/**
 * Portable marker/building export & import (GeoJSON FeatureCollection).
 * Intentionally excludes internal IDs, notes, recognition, isHome, households,
 * family members, photos, and contactLabel PII (BR-11, BR-13, BR-17).
 */
export const MARKER_TRANSFER_FORMAT = 'petawarga.markers/v1' as const;
export const MARKER_TRANSFER_MAX_ITEMS = 500;
export const MARKER_IMPORT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB (under Vercel 4.5 MB limit)
export const MARKER_DUPLICATE_DISTANCE_METERS = 3;

export type MarkerDuplicateStrategy = 'SKIP_NEARBY' | 'IMPORT_ALL';

export interface MarkerExportProfileDto {
  categorySubtype: string | null;
  operationalStatus: OperationalStatus;
  operatingHours: string | null;
  shortDescription: string | null;
}

export interface MarkerExportFeaturePropertiesDto {
  classification: BuildingClassification;
  mappingMethod: MappingMethod;
  label: string | null;
  areaName: string | null;
  profile: MarkerExportProfileDto | null;
}

export interface MarkerExportFeatureDto {
  type: 'Feature';
  geometry: BuildingGeometry;
  properties: MarkerExportFeaturePropertiesDto;
}

export interface MarkerExportCollectionDto {
  type: 'FeatureCollection';
  petawargaFormat: typeof MARKER_TRANSFER_FORMAT;
  exportedAt: string;
  truncated: boolean;
  features: MarkerExportFeatureDto[];
}

export interface MarkerImportErrorDto {
  index: number;
  reason: string;
}

export interface MarkerImportResultDto {
  dryRun: boolean;
  totalReceived: number;
  importedCount: number;
  skippedDuplicates: number;
  invalidCount: number;
  errors: MarkerImportErrorDto[];
}

/**
 * Phase 3 (PW-15): Closed community membership & strictly coarse metadata-only discovery (BR-13).
 * Never exposes coordinates, precise homes, resident directories, or private records.
 */
export type CommunityJoinRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface CommunityDiscoveryItemDto {
  workspaceId: string;
  name: string;
  regionLabel: string | null;
  memberCount: number;
  requestStatus: 'NONE' | CommunityJoinRequestStatus;
}

export interface CommunitySettingsDto {
  workspaceId: string;
  visibility: WorkspaceVisibility;
  discoverable: boolean;
  regionLabel: string | null;
}

export interface CommunityJoinRequestDto {
  id: string;
  workspaceId: string;
  requesterUserId: string;
  requesterDisplayName: string;
  message: string | null;
  status: CommunityJoinRequestStatus;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

/**
 * Phase 3 (PW-16): Immutable versioned contribution proposals & moderation (BR-15).
 * Strictly excludes personal notes, recognition, isHome, households, photos, and contactLabel.
 */
export type ContributionProposalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'STALE';

export interface ContributionProposalPatchDto {
  label?: string | null;
  classification?: BuildingClassification;
  geometry?: BuildingGeometry;
  profile?: MarkerExportProfileDto | null;
}

export interface ContributionProposalDto {
  id: string;
  workspaceId: string;
  buildingId: string;
  baseVersion: number;
  authorUserId: string;
  authorDisplayName: string;
  patch: ContributionProposalPatchDto;
  summary: string | null;
  status: ContributionProposalStatus;
  moderationReason: string | null;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Phase 4 (D36 / PW-18..PW-21): Layer Kejadian & Bencana Publik.
 * Strictly isolated from residential/household/notes/recognition tables (BR-18..BR-23).
 */
export interface GeoJsonLineString {
  type: 'LineString';
  coordinates: GeoJsonPosition[];
}

export type IncidentGeometry = GeoJsonPoint | GeoJsonPolygon | GeoJsonLineString;

export type IncidentCategory =
  | 'FLOOD'
  | 'BRIDGE_COLLAPSE'
  | 'LANDSLIDE'
  | 'FALLEN_TREE'
  | 'FIRE'
  | 'ROAD_BLOCKED'
  | 'OTHER';

export const INCIDENT_CATEGORIES: readonly IncidentCategory[] = [
  'FLOOD',
  'BRIDGE_COLLAPSE',
  'LANDSLIDE',
  'FALLEN_TREE',
  'FIRE',
  'ROAD_BLOCKED',
  'OTHER',
];

export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export const INCIDENT_SEVERITIES: readonly IncidentSeverity[] = [
  'LOW',
  'MEDIUM',
  'HIGH',
  'CRITICAL',
];

export type IncidentStatus = 'REPORTED' | 'VERIFIED' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';

export const INCIDENT_STATUSES: readonly IncidentStatus[] = [
  'REPORTED',
  'VERIFIED',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
];

/** Category-based default active TTL in hours (D36). */
export const INCIDENT_DEFAULT_TTL_HOURS: Record<IncidentCategory, number> = {
  FIRE: 24,
  FLOOD: 48,
  FALLEN_TREE: 72,
  ROAD_BLOCKED: 72,
  LANDSLIDE: 168,
  BRIDGE_COLLAPSE: 720,
  OTHER: 72,
};

export const INCIDENT_SHARE_TTL_HOURS_OPTIONS = [24, 168, 720] as const;
export type IncidentShareTtlHours = (typeof INCIDENT_SHARE_TTL_HOURS_OPTIONS)[number];
export const INCIDENT_MAX_PHOTOS = 5;

export interface IncidentReportDto {
  id: string;
  workspaceId: string;
  areaId: string | null;
  areaName: string | null;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  title: string;
  description: string | null;
  waterDepthCm: number | null;
  geometry: IncidentGeometry;
  center: GeoJsonPosition;
  reportedByUserId: string | null;
  submittedViaPublicLink?: boolean;
  reporterLabel?: string | null;
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  expiresAt: string;
  resolvedAt: string | null;
  isExpired: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentPhotoDto {
  id: string;
  incidentId: string;
  contentType: PhotoContentType;
  byteSize: number;
  width: number;
  height: number;
  publicVisible: boolean;
  createdAt: string;
}

export interface IncidentShareLinkDto {
  id: string;
  areaId: string | null;
  areaName: string | null;
  ttlHours: number;
  allowPublicSubmissions: boolean;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreateIncidentShareResponseDto {
  share: IncidentShareLinkDto;
  /** Plaintext opaque token returned strictly once; server stores SHA-256 hash only. */
  shareToken: string;
}

/**
 * Strictly anonymous public incident representation (BR-18..BR-21).
 * Never exposes reporter/approver identity, workspaceId, incidentId, or residential/PII data.
 */
export interface PublicIncidentItemDto {
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: 'VERIFIED' | 'IN_PROGRESS';
  title: string;
  description: string | null;
  waterDepthCm: number | null;
  geometry: IncidentGeometry;
  center: GeoJsonPosition;
  verifiedAt: string | null;
  expiresAt: string;
  /** Relative proxy URLs for explicitly opted-in EXIF-stripped photos only. */
  photoUrls: string[];
}

export interface PublicIncidentMapDto {
  workspaceName: string;
  areaName: string | null;
  allowPublicSubmissions: boolean;
  defaultCenter?: GeoJsonPosition | null;
  expiresAt: string;
  generatedAt: string;
  items: PublicIncidentItemDto[];
}

export interface PublicIncidentSubmissionResponseDto {
  accepted: true;
  status: 'REPORTED';
  photoAttached: boolean;
}

export interface WorkspaceNotificationSettingsDto {
  emailOnIncidentReport: boolean;
  telegramEnabled: boolean;
  telegramChatId: string | null;
  emailProviderConfigured: boolean;
  telegramBotConfigured: boolean;
}

export interface TestNotificationResultDto {
  emailSent: number;
  telegramSent: boolean;
}
