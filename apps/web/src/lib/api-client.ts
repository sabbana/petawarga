import {
  API_PREFIX,
  CSRF_HEADER_NAME,
  type AcceptInvitationResponseDto,
  type ApiEnvelope,
  type ApiErrorDetail,
  type ApiListEnvelope,
  type AreaBoundary,
  type AreaDto,
  type AreaKind,
  type AuditEventDto,
  type AuthProvidersConfigDto,
  type AuthUserDto,
  type BuildingClassification,
  type BuildingDetailDto,
  type BuildingGeometry,
  type BuildingProfileDto,
  type BuildingState,
  type BuildingViewportResponseDto,
  type CommunityDiscoveryItemDto,
  type CommunityJoinRequestDto,
  type CommunitySettingsDto,
  type ContributionProposalDto,
  type ContributionProposalStatus,
  type CreateIncidentShareResponseDto,
  type CreateInvitationResponseDto,
  type CreatePublicShareResponseDto,
  type CsrfTokenDto,
  type DiscoveryJobDto,
  type FamilyMemberDto,
  type HoldingRelation,
  type HouseDto,
  type HouseholdDto,
  type HouseNoteDto,
  type HousePhotoDto,
  type HouseRecognitionDto,
  type IncidentCategory,
  type IncidentGeometry,
  type IncidentPhotoDto,
  type IncidentReportDto,
  type IncidentSeverity,
  type IncidentShareLinkDto,
  type IncidentShareTtlHours,
  type IncidentStatus,
  type InsightsSummaryDto,
  type InvitableWorkspaceRole,
  type MappingMethod,
  type MarkerDuplicateStrategy,
  type MarkerImportResultDto,
  type OccupancyStatus,
  type PersonDirectoryItemDto,
  type PublicIncidentMapDto,
  type PublicIncidentSubmissionResponseDto,
  type PublicShareLinkDto,
  type PublicShareTtlDays,
  type PublicSharedPointDto,
  type RecognitionInsightsDto,
  type RecognitionStatus,
  type SearchResponseDto,
  type SharingCategory,
  type SharingGrantDto,
  type SharingRecordType,
  type TestNotificationResultDto,
  type UpsertBuildingProfileRequest,
  type WorkspaceDto,
  type WorkspaceInvitationDto,
  type WorkspaceMemberDto,
  type WorkspaceNotificationSettingsDto,
  type WorkspaceSharingPolicyDto,
  type WorkspaceVisibility,
} from '@petawarga/contracts';

let inMemoryCsrfToken: string | null = null;

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly errorCode: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

function isEnLocale(): boolean {
  return typeof document !== 'undefined' && document.documentElement.lang === 'en';
}

async function ensureCsrfToken(): Promise<string> {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  const res = await fetch(`${API_PREFIX}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      'PW-CSRF-FETCH-FAILED',
      isEnLocale() ? 'Failed to fetch security token' : 'Gagal mengambil token keamanan',
    );
  }
  const body = (await res.json()) as ApiEnvelope<CsrfTokenDto>;
  inMemoryCsrfToken = body.response_output.detail.csrfToken;
  return inMemoryCsrfToken;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const payload = (await res.json().catch(() => null)) as
    | ApiEnvelope<ApiErrorDetail>
    | T
    | null;
  if (!res.ok) {
    const err = payload as ApiEnvelope<ApiErrorDetail> | null;
    const msg = err?.response_schema?.response_message;
    const en = isEnLocale();
    const message = en
      ? (msg?.en ?? msg?.id ?? 'Request failed to process')
      : (msg?.id ?? msg?.en ?? 'Permintaan gagal diproses');
    const errorCode = err?.response_output?.detail?.error_code ?? `HTTP_${res.status}`;
    throw new ApiClientError(res.status, errorCode, message);
  }
  if (!payload) {
    throw new ApiClientError(
      res.status,
      'PW-EMPTY-RESPONSE',
      isEnLocale() ? 'Invalid server response' : 'Respons server tidak valid',
    );
  }
  return payload as T;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  ifMatch?: number;
  idempotencyKey?: string;
  csrf?: boolean;
  signal?: AbortSignal;
}

/**
 * DRY authenticated JSON/FormData request helper.
 * Automatically attaches session credentials, CSRF token for mutating routes, and If-Match headers.
 */
async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};
  const needsCsrf = options.csrf ?? method !== 'GET';

  if (needsCsrf) {
    headers[CSRF_HEADER_NAME] = await ensureCsrfToken();
  }
  if (options.ifMatch !== undefined) {
    headers['If-Match'] = `"${options.ifMatch}"`;
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const res = await fetch(`${API_PREFIX}${path}`, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers,
    body,
    signal: options.signal,
  });
  return parseJsonOrThrow<T>(res);
}

async function getDetail<T>(path: string, options?: RequestOptions): Promise<T> {
  const env = await apiRequest<ApiEnvelope<T>>(path, options);
  return env.response_output.detail;
}

async function getList<T>(path: string, options?: RequestOptions): Promise<T[]> {
  const env = await apiRequest<ApiListEnvelope<T>>(path, options);
  return env.response_output.list.content;
}

function wsPath(workspaceId: string, suffix = ''): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}${suffix}`;
}

export function getAuthProviders(): Promise<AuthProvidersConfigDto> {
  return getDetail<AuthProvidersConfigDto>('/auth/providers');
}

export async function registerAccount(input: {
  email: string;
  password: string;
  displayName: string;
}): Promise<AuthUserDto> {
  const detail = await getDetail<{ user: AuthUserDto; csrfToken: string }>('/auth/register', {
    method: 'POST',
    body: input,
    csrf: false,
  });
  setCsrfToken(detail.csrfToken);
  return detail.user;
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<AuthUserDto> {
  const detail = await getDetail<{ user: AuthUserDto; csrfToken: string }>('/auth/login', {
    method: 'POST',
    body: input,
    csrf: false,
  });
  setCsrfToken(detail.csrfToken);
  return detail.user;
}

export async function logoutAccount(): Promise<void> {
  await apiRequest<unknown>('/auth/logout', { method: 'POST' });
  setCsrfToken(null);
}

export function getCurrentUser(): Promise<AuthUserDto> {
  return getDetail<AuthUserDto>('/auth/me');
}

export function listWorkspaces(): Promise<WorkspaceDto[]> {
  return getList<WorkspaceDto>('/workspaces');
}

export function createWorkspace(name: string): Promise<WorkspaceDto> {
  return getDetail<WorkspaceDto>('/workspaces', { method: 'POST', body: { name } });
}

export function updateWorkspace(
  workspaceId: string,
  version: number,
  input: { name?: string; visibility?: WorkspaceVisibility },
): Promise<WorkspaceDto> {
  return getDetail<WorkspaceDto>(wsPath(workspaceId, ''), {
    method: 'PATCH',
    body: input,
    ifMatch: version,
  });
}

export function listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDto[]> {
  return getList<WorkspaceMemberDto>(wsPath(workspaceId, '/memberships'));
}

export function updateWorkspaceMemberRole(
  workspaceId: string,
  memberId: string,
  role: InvitableWorkspaceRole,
): Promise<WorkspaceMemberDto> {
  return getDetail<WorkspaceMemberDto>(
    wsPath(workspaceId, `/memberships/${encodeURIComponent(memberId)}`),
    { method: 'PATCH', body: { role } },
  );
}

export async function revokeWorkspaceMember(workspaceId: string, memberId: string): Promise<void> {
  await apiRequest<unknown>(wsPath(workspaceId, `/memberships/${encodeURIComponent(memberId)}`), {
    method: 'DELETE',
  });
}

export function listWorkspaceInvitations(
  workspaceId: string,
): Promise<WorkspaceInvitationDto[]> {
  return getList<WorkspaceInvitationDto>(wsPath(workspaceId, '/invitations'));
}

export function createWorkspaceInvitation(
  workspaceId: string,
  input: { role: InvitableWorkspaceRole; inviteeEmail?: string | null; expiresInHours?: number },
): Promise<CreateInvitationResponseDto> {
  return getDetail<CreateInvitationResponseDto>(wsPath(workspaceId, '/invitations'), {
    method: 'POST',
    body: input,
  });
}

export function revokeWorkspaceInvitation(
  workspaceId: string,
  invitationId: string,
): Promise<WorkspaceInvitationDto> {
  return getDetail<WorkspaceInvitationDto>(
    wsPath(workspaceId, `/invitations/${encodeURIComponent(invitationId)}/revoke`),
    { method: 'POST' },
  );
}

export function acceptInvitation(token: string): Promise<AcceptInvitationResponseDto> {
  return getDetail<AcceptInvitationResponseDto>('/invitations/accept', {
    method: 'POST',
    body: { token },
  });
}

export function listAuditEvents(workspaceId: string): Promise<AuditEventDto[]> {
  return getList<AuditEventDto>(wsPath(workspaceId, '/audit-events'));
}

export function listAreas(workspaceId: string): Promise<AreaDto[]> {
  return getList<AreaDto>(wsPath(workspaceId, '/areas'));
}

export function createArea(
  workspaceId: string,
  input: {
    name: string;
    kind: AreaKind;
    parentId?: string | null;
    boundary?: AreaBoundary | null;
  },
): Promise<AreaDto> {
  return getDetail<AreaDto>(wsPath(workspaceId, '/areas'), { method: 'POST', body: input });
}

export function updateArea(
  workspaceId: string,
  areaId: string,
  version: number,
  input: {
    name?: string;
    kind?: AreaKind;
    parentId?: string | null;
    boundary?: AreaBoundary | null;
  },
): Promise<AreaDto> {
  return getDetail<AreaDto>(wsPath(workspaceId, `/areas/${encodeURIComponent(areaId)}`), {
    method: 'PATCH',
    body: input,
    ifMatch: version,
  });
}

export function listBuildingsViewport(
  workspaceId: string,
  bbox: string,
  options?: {
    areaId?: string;
    state?: BuildingState;
    classification?: BuildingClassification;
    recognition?: RecognitionStatus;
    occupancyStatus?: OccupancyStatus;
    signal?: AbortSignal;
  },
): Promise<BuildingViewportResponseDto> {
  const params = new URLSearchParams({ bbox });
  if (options?.areaId) params.set('areaId', options.areaId);
  if (options?.state) params.set('state', options.state);
  if (options?.classification) params.set('classification', options.classification);
  if (options?.recognition) params.set('recognition', options.recognition);
  if (options?.occupancyStatus) params.set('occupancyStatus', options.occupancyStatus);
  return getDetail<BuildingViewportResponseDto>(
    wsPath(workspaceId, `/buildings?${params.toString()}`),
    { signal: options?.signal },
  );
}

export function listBuildingsOverview(
  workspaceId: string,
  options?: {
    areaId?: string;
    state?: BuildingState;
    classification?: BuildingClassification;
    recognition?: RecognitionStatus;
    occupancyStatus?: OccupancyStatus;
    signal?: AbortSignal;
  },
): Promise<BuildingViewportResponseDto> {
  const params = new URLSearchParams();
  if (options?.areaId) params.set('areaId', options.areaId);
  if (options?.state) params.set('state', options.state);
  if (options?.classification) params.set('classification', options.classification);
  if (options?.recognition) params.set('recognition', options.recognition);
  if (options?.occupancyStatus) params.set('occupancyStatus', options.occupancyStatus);
  const qs = params.toString();
  return getDetail<BuildingViewportResponseDto>(
    wsPath(workspaceId, `/buildings/overview${qs ? `?${qs}` : ''}`),
    { signal: options?.signal },
  );
}

export function updateBuildingGeometry(
  workspaceId: string,
  buildingId: string,
  version: number,
  input: {
    mappingMethod: Extract<MappingMethod, 'MANUAL_POLYGON' | 'MANUAL_MARKER'>;
    geometry: BuildingGeometry;
  },
): Promise<BuildingDetailDto> {
  return getDetail<BuildingDetailDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}`),
    {
      method: 'PATCH',
      body: input,
      ifMatch: version,
    },
  );
}

export function createManualBuilding(
  workspaceId: string,
  input: {
    areaId?: string | null;
    classification: BuildingClassification;
    mappingMethod: Extract<MappingMethod, 'MANUAL_POLYGON' | 'MANUAL_MARKER'>;
    geometry: BuildingGeometry;
    label?: string | null;
  },
): Promise<BuildingDetailDto> {
  return getDetail<BuildingDetailDto>(wsPath(workspaceId, '/buildings'), {
    method: 'POST',
    body: input,
  });
}

export function getBuildingDetail(
  workspaceId: string,
  buildingId: string,
): Promise<BuildingDetailDto> {
  return getDetail<BuildingDetailDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}`),
  );
}

export function startDiscoveryJob(
  workspaceId: string,
  areaId: string,
  idempotencyKey?: string,
): Promise<DiscoveryJobDto> {
  const key = idempotencyKey ?? `ui-${areaId}-${Date.now()}`;
  return getDetail<DiscoveryJobDto>(
    wsPath(workspaceId, `/areas/${encodeURIComponent(areaId)}/discovery-jobs`),
    { method: 'POST', idempotencyKey: key },
  );
}

export function listDiscoveryJobs(workspaceId: string): Promise<DiscoveryJobDto[]> {
  return getList<DiscoveryJobDto>(wsPath(workspaceId, '/discovery-jobs'));
}

export function retryDiscoveryJob(workspaceId: string, jobId: string): Promise<DiscoveryJobDto> {
  return getDetail<DiscoveryJobDto>(
    wsPath(workspaceId, `/discovery-jobs/${encodeURIComponent(jobId)}/retry`),
    { method: 'POST' },
  );
}

export function classifyBuilding(
  workspaceId: string,
  buildingId: string,
  version: number,
  input: {
    classification: BuildingClassification;
    label?: string | null;
    confirmArchiveEmptyHouse?: boolean;
  },
): Promise<BuildingDetailDto> {
  return getDetail<BuildingDetailDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/classify`),
    { method: 'POST', body: input, ifMatch: version },
  );
}

export function getBuildingProfile(
  workspaceId: string,
  buildingId: string,
): Promise<BuildingProfileDto | null> {
  return getDetail<BuildingProfileDto | null>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/profile`),
  );
}

export function saveBuildingProfile(
  workspaceId: string,
  buildingId: string,
  input: UpsertBuildingProfileRequest,
  version?: number,
): Promise<BuildingProfileDto> {
  return getDetail<BuildingProfileDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/profile`),
    { method: 'PUT', body: input, ifMatch: version },
  );
}

export function buildingLifecycleAction(
  workspaceId: string,
  buildingId: string,
  version: number,
  action: 'ignore' | 'restore' | 'archive',
): Promise<BuildingDetailDto> {
  return getDetail<BuildingDetailDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/${action}`),
    { method: 'POST', ifMatch: version },
  );
}

export function listHouses(workspaceId: string): Promise<HouseDto[]> {
  return getList<HouseDto>(wsPath(workspaceId, '/houses'));
}

export function getHouseDetail(workspaceId: string, houseId: string): Promise<HouseDto> {
  return getDetail<HouseDto>(wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}`));
}

export function updateHouse(
  workspaceId: string,
  houseId: string,
  version: number,
  input: {
    label?: string | null;
    houseNumber?: string | null;
    address?: string | null;
    occupancyStatus?: OccupancyStatus;
  },
): Promise<HouseDto> {
  return getDetail<HouseDto>(wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}`), {
    method: 'PATCH',
    body: input,
    ifMatch: version,
  });
}

export function listHouseholdsByHouse(
  workspaceId: string,
  houseId: string,
): Promise<HouseholdDto[]> {
  return getList<HouseholdDto>(
    wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}/households`),
  );
}

export function listPeople(workspaceId: string): Promise<PersonDirectoryItemDto[]> {
  return getList<PersonDirectoryItemDto>(wsPath(workspaceId, '/people'));
}

export function createHousehold(
  workspaceId: string,
  houseId: string,
  input: { label?: string | null; relation?: HoldingRelation; startOn?: string },
): Promise<HouseholdDto> {
  return getDetail<HouseholdDto>(
    wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}/households`),
    { method: 'POST', body: input },
  );
}

export function endHouseholdOccupancy(
  workspaceId: string,
  householdId: string,
  endOn?: string,
): Promise<HouseholdDto> {
  return getDetail<HouseholdDto>(
    wsPath(workspaceId, `/households/${encodeURIComponent(householdId)}/end-occupancy`),
    { method: 'POST', body: endOn ? { endOn } : {} },
  );
}

export function createFamilyMember(
  workspaceId: string,
  householdId: string,
  input: {
    displayName?: string | null;
    nickname?: string | null;
    relation?: string | null;
    isHead?: boolean;
  },
): Promise<FamilyMemberDto> {
  return getDetail<FamilyMemberDto>(
    wsPath(workspaceId, `/households/${encodeURIComponent(householdId)}/members`),
    { method: 'POST', body: input },
  );
}

export async function archiveFamilyMember(
  workspaceId: string,
  memberId: string,
  version: number,
): Promise<void> {
  await apiRequest<unknown>(wsPath(workspaceId, `/members/${encodeURIComponent(memberId)}`), {
    method: 'DELETE',
    ifMatch: version,
  });
}

export function getMyRecognition(
  workspaceId: string,
  houseId: string,
): Promise<HouseRecognitionDto> {
  return getDetail<HouseRecognitionDto>(
    wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}/my-recognition`),
  );
}

export function saveMyRecognition(
  workspaceId: string,
  houseId: string,
  input: { status: RecognitionStatus; isHome?: boolean },
): Promise<HouseRecognitionDto> {
  return getDetail<HouseRecognitionDto>(
    wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}/my-recognition`),
    { method: 'PUT', body: input },
  );
}

export function listMyNotes(workspaceId: string, houseId: string): Promise<HouseNoteDto[]> {
  return getList<HouseNoteDto>(
    wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}/my-notes`),
  );
}

export function createMyNote(
  workspaceId: string,
  houseId: string,
  bodyText: string,
): Promise<HouseNoteDto> {
  return getDetail<HouseNoteDto>(
    wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}/my-notes`),
    { method: 'POST', body: { body: bodyText } },
  );
}

export function listBuildingNotes(workspaceId: string, buildingId: string): Promise<HouseNoteDto[]> {
  return getList<HouseNoteDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/my-notes`),
  );
}

export function createBuildingNote(
  workspaceId: string,
  buildingId: string,
  bodyText: string,
): Promise<HouseNoteDto> {
  return getDetail<HouseNoteDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/my-notes`),
    { method: 'POST', body: { body: bodyText } },
  );
}

export async function deleteMyNote(workspaceId: string, noteId: string): Promise<void> {
  await apiRequest<unknown>(wsPath(workspaceId, `/my-notes/${encodeURIComponent(noteId)}`), {
    method: 'DELETE',
  });
}

export function getRecognitionInsights(
  workspaceId: string,
  areaId?: string,
): Promise<RecognitionInsightsDto> {
  const qs = areaId ? `?areaId=${encodeURIComponent(areaId)}` : '';
  return getDetail<RecognitionInsightsDto>(wsPath(workspaceId, `/insights/recognition${qs}`));
}

export function getHousePhotoContentUrl(workspaceId: string, photoId: string): string {
  return `${API_PREFIX}${wsPath(workspaceId, `/photos/${encodeURIComponent(photoId)}/content`)}`;
}

export function listHousePhotos(workspaceId: string, houseId: string): Promise<HousePhotoDto[]> {
  return getList<HousePhotoDto>(
    wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}/photos`),
  );
}

export function uploadHousePhoto(
  workspaceId: string,
  houseId: string,
  file: File,
): Promise<HousePhotoDto> {
  const formData = new FormData();
  formData.append('file', file);
  return getDetail<HousePhotoDto>(
    wsPath(workspaceId, `/houses/${encodeURIComponent(houseId)}/photos`),
    { method: 'POST', formData },
  );
}

export function listBuildingPhotos(
  workspaceId: string,
  buildingId: string,
): Promise<HousePhotoDto[]> {
  return getList<HousePhotoDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/photos`),
  );
}

export function uploadBuildingPhoto(
  workspaceId: string,
  buildingId: string,
  file: File,
): Promise<HousePhotoDto> {
  const formData = new FormData();
  formData.append('file', file);
  return getDetail<HousePhotoDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/photos`),
    { method: 'POST', formData },
  );
}

export function setPhotoVisibility(
  workspaceId: string,
  photoId: string,
  publicVisible: boolean,
): Promise<HousePhotoDto> {
  return getDetail<HousePhotoDto>(
    wsPath(workspaceId, `/photos/${encodeURIComponent(photoId)}/visibility`),
    {
      method: 'PATCH',
      body: { publicVisible },
    },
  );
}

export async function deleteHousePhoto(workspaceId: string, photoId: string): Promise<void> {
  await apiRequest<unknown>(wsPath(workspaceId, `/photos/${encodeURIComponent(photoId)}`), {
    method: 'DELETE',
  });
}

export function searchWorkspace(
  workspaceId: string,
  query: string,
  areaId?: string,
): Promise<SearchResponseDto> {
  const params = new URLSearchParams({ q: query });
  if (areaId) params.set('areaId', areaId);
  return getDetail<SearchResponseDto>(wsPath(workspaceId, `/search?${params.toString()}`));
}

export function getInsightsSummary(
  workspaceId: string,
  areaId?: string,
): Promise<InsightsSummaryDto> {
  const qs = areaId ? `?areaId=${encodeURIComponent(areaId)}` : '';
  return getDetail<InsightsSummaryDto>(wsPath(workspaceId, `/insights/summary${qs}`));
}

export function getSharingPolicy(workspaceId: string): Promise<WorkspaceSharingPolicyDto> {
  return getDetail<WorkspaceSharingPolicyDto>(wsPath(workspaceId, '/sharing-policy'));
}

export function updateSharingPolicy(
  workspaceId: string,
  version: number,
  allowedCategories: SharingCategory[],
): Promise<WorkspaceSharingPolicyDto> {
  return getDetail<WorkspaceSharingPolicyDto>(wsPath(workspaceId, '/sharing-policy'), {
    method: 'PUT',
    ifMatch: version,
    body: { allowedCategories },
  });
}

export function listSharingGrants(
  workspaceId: string,
  recordId?: string,
): Promise<SharingGrantDto[]> {
  const qs = recordId ? `?recordId=${encodeURIComponent(recordId)}` : '';
  return getList<SharingGrantDto>(wsPath(workspaceId, `/sharing-grants${qs}`));
}

export function createSharingGrant(
  workspaceId: string,
  input: {
    recordType: SharingRecordType;
    recordId: string;
    category: SharingCategory;
    authorizationBasis: string;
  },
): Promise<SharingGrantDto> {
  return getDetail<SharingGrantDto>(wsPath(workspaceId, '/sharing-grants'), {
    method: 'POST',
    body: input,
  });
}

export function revokeSharingGrant(
  workspaceId: string,
  grantId: string,
): Promise<SharingGrantDto> {
  return getDetail<SharingGrantDto>(
    wsPath(workspaceId, `/sharing-grants/${encodeURIComponent(grantId)}`),
    { method: 'DELETE' },
  );
}

export function createPublicShare(
  workspaceId: string,
  buildingId: string,
  ttlDays: PublicShareTtlDays,
): Promise<CreatePublicShareResponseDto> {
  return getDetail<CreatePublicShareResponseDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/public-shares`),
    { method: 'POST', body: { ttlDays } },
  );
}

export function listPublicShares(
  workspaceId: string,
  buildingId: string,
): Promise<PublicShareLinkDto[]> {
  return getList<PublicShareLinkDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/public-shares`),
  );
}

export function revokePublicShare(
  workspaceId: string,
  shareId: string,
): Promise<PublicShareLinkDto> {
  return getDetail<PublicShareLinkDto>(
    wsPath(workspaceId, `/public-shares/${encodeURIComponent(shareId)}`),
    { method: 'DELETE' },
  );
}

export function getPublicSharedPoint(token: string): Promise<PublicSharedPointDto> {
  return getDetail<PublicSharedPointDto>(`/public/shares/${encodeURIComponent(token)}`);
}

export function requestPasswordReset(email: string): Promise<{ accepted: true }> {
  return getDetail<{ accepted: true }>('/auth/forgot-password', {
    method: 'POST',
    body: { email },
  });
}

export function confirmPasswordReset(token: string, newPassword: string): Promise<{ reset: true }> {
  return getDetail<{ reset: true }>('/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword },
  });
}

export function verifyAccountEmail(token: string): Promise<{ verified: true }> {
  return getDetail<{ verified: true }>('/auth/verify-email', {
    method: 'POST',
    body: { token },
  });
}

export function resendAccountVerification(): Promise<{ sent: boolean }> {
  return getDetail<{ sent: boolean }>('/auth/resend-verification', {
    method: 'POST',
  });
}

export interface ExportMarkersParams {
  areaId?: string;
  classification?: BuildingClassification;
  includeResidentialLabels?: boolean;
  includeNonResidentialLabels?: boolean;
  includeProfiles?: boolean;
}

export async function downloadMarkersGeoJson(
  workspaceId: string,
  params: ExportMarkersParams = {},
): Promise<{ blob: Blob; filename: string }> {
  const qs = new URLSearchParams();
  if (params.areaId) qs.set('areaId', params.areaId);
  if (params.classification) qs.set('classification', params.classification);
  if (params.includeResidentialLabels !== undefined) {
    qs.set('includeResidentialLabels', String(params.includeResidentialLabels));
  }
  if (params.includeNonResidentialLabels !== undefined) {
    qs.set('includeNonResidentialLabels', String(params.includeNonResidentialLabels));
  }
  if (params.includeProfiles !== undefined) {
    qs.set('includeProfiles', String(params.includeProfiles));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const response = await fetch(`${API_PREFIX}${wsPath(workspaceId, `/markers/export${suffix}`)}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!response.ok) {
    let message = 'Failed to export markers';
    let code = 'PW-EXPORT-ERROR';
    try {
      const json = (await response.json()) as {
        trace_id?: string;
        response_schema?: { response_code?: string; response_message?: { id?: string; en?: string } };
      };
      const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
      message =
        (isEn
          ? json.response_schema?.response_message?.en
          : json.response_schema?.response_message?.id) ?? message;
      code = json.response_schema?.response_code ?? code;
      throw new ApiClientError(response.status, code, message);
    } catch (err) {
      if (err instanceof ApiClientError) throw err;
      throw new ApiClientError(response.status, code, message);
    }
  }
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match?.[1] ?? 'petawarga-markers.geojson';
  return { blob: await response.blob(), filename };
}

export function importMarkersGeoJson(
  workspaceId: string,
  payload: {
    targetAreaId?: string | null;
    duplicateStrategy?: MarkerDuplicateStrategy;
    dryRun?: boolean;
    features: unknown[];
  },
): Promise<MarkerImportResultDto> {
  return getDetail<MarkerImportResultDto>(wsPath(workspaceId, '/markers/import'), {
    method: 'POST',
    body: payload,
  });
}

export function copyMarkersToWorkspace(
  sourceWorkspaceId: string,
  payload: {
    targetWorkspaceId: string;
    targetAreaId?: string | null;
    sourceAreaId?: string | null;
    classification?: BuildingClassification;
    duplicateStrategy?: MarkerDuplicateStrategy;
    includeResidentialLabels?: boolean;
    includeNonResidentialLabels?: boolean;
    includeProfiles?: boolean;
    dryRun?: boolean;
  },
): Promise<MarkerImportResultDto> {
  return getDetail<MarkerImportResultDto>(wsPath(sourceWorkspaceId, '/markers/copy-to'), {
    method: 'POST',
    body: payload,
  });
}

// Phase 3 (PW-15): Closed community discovery & join requests
export function listCommunityWorkspaces(query?: string): Promise<CommunityDiscoveryItemDto[]> {
  const qs = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  return getList<CommunityDiscoveryItemDto>(`/community/workspaces${qs}`);
}

export function submitCommunityJoinRequest(
  workspaceId: string,
  message?: string | null,
): Promise<{ id: string; workspaceId: string; status: string }> {
  return getDetail<{ id: string; workspaceId: string; status: string }>(
    `/community/workspaces/${encodeURIComponent(workspaceId)}/join-requests`,
    { method: 'POST', body: { message: message ?? null } },
  );
}

export function getCommunitySettings(workspaceId: string): Promise<CommunitySettingsDto> {
  return getDetail<CommunitySettingsDto>(wsPath(workspaceId, '/community/settings'));
}

export function updateCommunitySettings(
  workspaceId: string,
  payload: { discoverable: boolean; regionLabel?: string | null },
): Promise<CommunitySettingsDto> {
  return getDetail<CommunitySettingsDto>(wsPath(workspaceId, '/community/settings'), {
    method: 'PUT',
    body: payload,
  });
}

export function listCommunityJoinRequests(
  workspaceId: string,
): Promise<CommunityJoinRequestDto[]> {
  return getList<CommunityJoinRequestDto>(wsPath(workspaceId, '/community/join-requests'));
}

export function approveCommunityJoinRequest(
  workspaceId: string,
  requestId: string,
  role: 'VIEWER' | 'EDITOR' = 'VIEWER',
): Promise<CommunityJoinRequestDto> {
  return getDetail<CommunityJoinRequestDto>(
    wsPath(workspaceId, `/community/join-requests/${encodeURIComponent(requestId)}/approve`),
    { method: 'POST', body: { role } },
  );
}

export function rejectCommunityJoinRequest(
  workspaceId: string,
  requestId: string,
): Promise<CommunityJoinRequestDto> {
  return getDetail<CommunityJoinRequestDto>(
    wsPath(workspaceId, `/community/join-requests/${encodeURIComponent(requestId)}/reject`),
    { method: 'POST' },
  );
}

// Phase 3 (PW-16): Contribution proposals & moderation
export function submitContributionProposal(
  workspaceId: string,
  buildingId: string,
  payload: {
    baseVersion: number;
    patch: Record<string, unknown>;
    summary?: string | null;
  },
): Promise<ContributionProposalDto> {
  return getDetail<ContributionProposalDto>(
    wsPath(workspaceId, `/buildings/${encodeURIComponent(buildingId)}/proposals`),
    { method: 'POST', body: payload },
  );
}

export function listContributionProposals(
  workspaceId: string,
  status?: ContributionProposalStatus,
): Promise<ContributionProposalDto[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return getList<ContributionProposalDto>(wsPath(workspaceId, `/proposals${qs}`));
}

export function approveContributionProposal(
  workspaceId: string,
  proposalId: string,
): Promise<ContributionProposalDto> {
  return getDetail<ContributionProposalDto>(
    wsPath(workspaceId, `/proposals/${encodeURIComponent(proposalId)}/approve`),
    { method: 'POST' },
  );
}

export function rejectContributionProposal(
  workspaceId: string,
  proposalId: string,
  reason?: string | null,
): Promise<ContributionProposalDto> {
  return getDetail<ContributionProposalDto>(
    wsPath(workspaceId, `/proposals/${encodeURIComponent(proposalId)}/reject`),
    { method: 'POST', body: { reason: reason ?? null } },
  );
}

// BR-17: Full owner backup export & soft-archive workspace
export async function downloadFullWorkspaceBackup(
  workspaceId: string,
): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch(
    `${API_PREFIX}${wsPath(workspaceId, '/export/full-backup')}`,
    { method: 'GET', credentials: 'include' },
  );
  if (!response.ok) {
    throw new ApiClientError(response.status, 'PW-BACKUP-ERROR', 'Failed to export backup');
  }
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match?.[1] ?? 'petawarga-backup.json';
  return { blob: await response.blob(), filename };
}

export function archiveWorkspace(
  workspaceId: string,
  version: number,
): Promise<{ archived: true; workspaceId: string }> {
  return getDetail<{ archived: true; workspaceId: string }>(
    wsPath(workspaceId, '/archive'),
    { method: 'POST', ifMatch: version },
  );
}

// Phase 4 (D36 / PW-18..PW-20): Public Incidents & Hazard Layer
export function listIncidents(
  workspaceId: string,
  params?: {
    scope?: 'active' | 'history' | 'all';
    areaId?: string;
    category?: IncidentCategory;
    status?: IncidentStatus;
  },
): Promise<IncidentReportDto[]> {
  const qs = new URLSearchParams();
  if (params?.scope) qs.set('scope', params.scope);
  if (params?.areaId) qs.set('areaId', params.areaId);
  if (params?.category) qs.set('category', params.category);
  if (params?.status) qs.set('status', params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return getList<IncidentReportDto>(wsPath(workspaceId, `/incidents${suffix}`));
}

export function getIncident(
  workspaceId: string,
  incidentId: string,
): Promise<IncidentReportDto> {
  return getDetail<IncidentReportDto>(
    wsPath(workspaceId, `/incidents/${encodeURIComponent(incidentId)}`),
  );
}

export function createIncident(
  workspaceId: string,
  payload: {
    areaId?: string | null;
    category: IncidentCategory;
    severity?: IncidentSeverity;
    title: string;
    description?: string | null;
    waterDepthCm?: number | null;
    ttlHours?: number;
    geometry: IncidentGeometry;
  },
): Promise<IncidentReportDto> {
  return getDetail<IncidentReportDto>(wsPath(workspaceId, '/incidents'), {
    method: 'POST',
    body: payload,
  });
}

export function updateIncident(
  workspaceId: string,
  incidentId: string,
  version: number,
  payload: {
    areaId?: string | null;
    category?: IncidentCategory;
    severity?: IncidentSeverity;
    status?: 'VERIFIED' | 'IN_PROGRESS';
    title?: string;
    description?: string | null;
    waterDepthCm?: number | null;
    extendHours?: number;
    geometry?: IncidentGeometry;
  },
): Promise<IncidentReportDto> {
  return getDetail<IncidentReportDto>(
    wsPath(workspaceId, `/incidents/${encodeURIComponent(incidentId)}`),
    { method: 'PATCH', ifMatch: version, body: payload },
  );
}

export function verifyIncident(
  workspaceId: string,
  incidentId: string,
  version: number,
): Promise<IncidentReportDto> {
  return getDetail<IncidentReportDto>(
    wsPath(workspaceId, `/incidents/${encodeURIComponent(incidentId)}/verify`),
    { method: 'POST', ifMatch: version },
  );
}

export function rejectIncident(
  workspaceId: string,
  incidentId: string,
  version: number,
): Promise<IncidentReportDto> {
  return getDetail<IncidentReportDto>(
    wsPath(workspaceId, `/incidents/${encodeURIComponent(incidentId)}/reject`),
    { method: 'POST', ifMatch: version },
  );
}

export function resolveIncident(
  workspaceId: string,
  incidentId: string,
  version: number,
): Promise<IncidentReportDto> {
  return getDetail<IncidentReportDto>(
    wsPath(workspaceId, `/incidents/${encodeURIComponent(incidentId)}/resolve`),
    { method: 'POST', ifMatch: version },
  );
}

export function listIncidentPhotos(
  workspaceId: string,
  incidentId: string,
): Promise<IncidentPhotoDto[]> {
  return getList<IncidentPhotoDto>(
    wsPath(workspaceId, `/incidents/${encodeURIComponent(incidentId)}/photos`),
  );
}

export function uploadIncidentPhoto(
  workspaceId: string,
  incidentId: string,
  file: File,
): Promise<IncidentPhotoDto> {
  const formData = new FormData();
  formData.append('file', file);
  return getDetail<IncidentPhotoDto>(
    wsPath(workspaceId, `/incidents/${encodeURIComponent(incidentId)}/photos`),
    { method: 'POST', formData },
  );
}

export function getIncidentPhotoContentUrl(workspaceId: string, photoId: string): string {
  return `${API_PREFIX}${wsPath(workspaceId, `/incident-photos/${encodeURIComponent(photoId)}/content`)}`;
}

export function setIncidentPhotoVisibility(
  workspaceId: string,
  photoId: string,
  publicVisible: boolean,
): Promise<IncidentPhotoDto> {
  return getDetail<IncidentPhotoDto>(
    wsPath(workspaceId, `/incident-photos/${encodeURIComponent(photoId)}/visibility`),
    { method: 'PATCH', body: { publicVisible } },
  );
}

export async function deleteIncidentPhoto(workspaceId: string, photoId: string): Promise<void> {
  await apiRequest<unknown>(
    wsPath(workspaceId, `/incident-photos/${encodeURIComponent(photoId)}`),
    { method: 'DELETE' },
  );
}

export function createIncidentShare(
  workspaceId: string,
  payload: {
    areaId?: string | null;
    ttlHours: IncidentShareTtlHours;
    allowPublicSubmissions?: boolean;
  },
): Promise<CreateIncidentShareResponseDto> {
  return getDetail<CreateIncidentShareResponseDto>(wsPath(workspaceId, '/incident-shares'), {
    method: 'POST',
    body: payload,
  });
}

export function listIncidentShares(workspaceId: string): Promise<IncidentShareLinkDto[]> {
  return getList<IncidentShareLinkDto>(wsPath(workspaceId, '/incident-shares'));
}

export function updateIncidentShare(
  workspaceId: string,
  shareId: string,
  payload: { allowPublicSubmissions: boolean },
): Promise<IncidentShareLinkDto> {
  return getDetail<IncidentShareLinkDto>(
    wsPath(workspaceId, `/incident-shares/${encodeURIComponent(shareId)}`),
    { method: 'PATCH', body: payload },
  );
}

export function revokeIncidentShare(
  workspaceId: string,
  shareId: string,
): Promise<IncidentShareLinkDto> {
  return getDetail<IncidentShareLinkDto>(
    wsPath(workspaceId, `/incident-shares/${encodeURIComponent(shareId)}`),
    { method: 'DELETE' },
  );
}

export function getPublicIncidentMap(token: string): Promise<PublicIncidentMapDto> {
  return getDetail<PublicIncidentMapDto>(`/public/incidents/${encodeURIComponent(token)}`);
}

export async function submitPublicIncident(
  token: string,
  formData: FormData,
): Promise<PublicIncidentSubmissionResponseDto> {
  const res = await fetch(
    `${API_PREFIX}/public/incidents/${encodeURIComponent(token)}/submissions`,
    {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      body: formData,
    },
  );
  const env = await parseJsonOrThrow<ApiEnvelope<PublicIncidentSubmissionResponseDto>>(res);
  return env.response_output.detail;
}

export function getNotificationSettings(
  workspaceId: string,
): Promise<WorkspaceNotificationSettingsDto> {
  return getDetail<WorkspaceNotificationSettingsDto>(wsPath(workspaceId, '/notification-settings'));
}

export function updateNotificationSettings(
  workspaceId: string,
  payload: {
    emailOnIncidentReport?: boolean;
    telegramEnabled?: boolean;
    telegramChatId?: string | null;
  },
): Promise<WorkspaceNotificationSettingsDto> {
  return getDetail<WorkspaceNotificationSettingsDto>(wsPath(workspaceId, '/notification-settings'), {
    method: 'PATCH',
    body: payload,
  });
}

export function sendTestNotification(workspaceId: string): Promise<TestNotificationResultDto> {
  return getDetail<TestNotificationResultDto>(wsPath(workspaceId, '/notification-settings/test'), {
    method: 'POST',
  });
}
