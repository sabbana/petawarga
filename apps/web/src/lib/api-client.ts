import {
  API_PREFIX,
  CSRF_HEADER_NAME,
  type ApiEnvelope,
  type ApiErrorDetail,
  type ApiListEnvelope,
  type AreaBoundary,
  type AreaDto,
  type AreaKind,
  type AuthUserDto,
  type BuildingClassification,
  type BuildingDetailDto,
  type BuildingGeometry,
  type BuildingState,
  type BuildingViewportResponseDto,
  type CsrfTokenDto,
  type DiscoveryJobDto,
  type FamilyMemberDto,
  type HoldingRelation,
  type HouseDto,
  type HouseHoldingDto,
  type HouseholdDto,
  type HouseNoteDto,
  type HousePhotoDto,
  type HouseRecognitionDto,
  type InsightsSummaryDto,
  type MappingMethod,
  type OccupancyStatus,
  type RecognitionInsightsDto,
  type RecognitionStatus,
  type SearchResponseDto,
  type WorkspaceDto,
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

async function ensureCsrfToken(): Promise<string> {
  if (inMemoryCsrfToken) {
    return inMemoryCsrfToken;
  }
  const res = await fetch(`${API_PREFIX}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new ApiClientError(res.status, 'PW-CSRF-FETCH-FAILED', 'Gagal mengambil token keamanan');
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
    const message = err?.response_schema?.response_message?.id ?? 'Permintaan gagal diproses';
    const errorCode = err?.response_output?.detail?.error_code ?? `HTTP_${res.status}`;
    throw new ApiClientError(res.status, errorCode, message);
  }
  if (!payload) {
    throw new ApiClientError(res.status, 'PW-EMPTY-RESPONSE', 'Respons server tidak valid');
  }
  return payload as T;
}

export async function registerAccount(input: {
  email: string;
  password: string;
  displayName: string;
}): Promise<AuthUserDto> {
  const res = await fetch(`${API_PREFIX}/auth/register`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = await parseJsonOrThrow<ApiEnvelope<{ user: AuthUserDto; csrfToken: string }>>(res);
  setCsrfToken(body.response_output.detail.csrfToken);
  return body.response_output.detail.user;
}

export async function loginAccount(input: {
  email: string;
  password: string;
}): Promise<AuthUserDto> {
  const res = await fetch(`${API_PREFIX}/auth/login`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = await parseJsonOrThrow<ApiEnvelope<{ user: AuthUserDto; csrfToken: string }>>(res);
  setCsrfToken(body.response_output.detail.csrfToken);
  return body.response_output.detail.user;
}

export async function logoutAccount(): Promise<void> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(`${API_PREFIX}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { [CSRF_HEADER_NAME]: csrfToken },
  });
  await parseJsonOrThrow<ApiEnvelope<{ revoked: true }>>(res);
  setCsrfToken(null);
}

export async function getCurrentUser(): Promise<AuthUserDto> {
  const res = await fetch(`${API_PREFIX}/auth/me`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const body = await parseJsonOrThrow<ApiEnvelope<AuthUserDto>>(res);
  return body.response_output.detail;
}

export async function listWorkspaces(): Promise<WorkspaceDto[]> {
  const res = await fetch(`${API_PREFIX}/workspaces`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const body = await parseJsonOrThrow<ApiListEnvelope<WorkspaceDto>>(res);
  return body.response_output.list.content;
}

export async function createWorkspace(name: string): Promise<WorkspaceDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(`${API_PREFIX}/workspaces`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'content-type': 'application/json',
      [CSRF_HEADER_NAME]: csrfToken,
    },
    body: JSON.stringify({ name }),
  });
  const body = await parseJsonOrThrow<ApiEnvelope<WorkspaceDto>>(res);
  return body.response_output.detail;
}

export async function listAreas(workspaceId: string): Promise<AreaDto[]> {
  const res = await fetch(`${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/areas`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const body = await parseJsonOrThrow<ApiListEnvelope<AreaDto>>(res);
  return body.response_output.list.content;
}

export async function createArea(
  workspaceId: string,
  input: {
    name: string;
    kind: AreaKind;
    parentId?: string | null;
    boundary?: AreaBoundary | null;
  },
): Promise<AreaDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(`${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/areas`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'content-type': 'application/json',
      [CSRF_HEADER_NAME]: csrfToken,
    },
    body: JSON.stringify(input),
  });
  const body = await parseJsonOrThrow<ApiEnvelope<AreaDto>>(res);
  return body.response_output.detail;
}

export async function updateArea(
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
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/areas/${encodeURIComponent(areaId)}`,
    {
      method: 'PATCH',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        'If-Match': `"${version}"`,
        [CSRF_HEADER_NAME]: csrfToken,
      },
      body: JSON.stringify(input),
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<AreaDto>>(res);
  return body.response_output.detail;
}

export async function listBuildingsViewport(
  workspaceId: string,
  bbox: string,
  options?: {
    areaId?: string;
    state?: BuildingState;
    classification?: BuildingClassification;
    signal?: AbortSignal;
  },
): Promise<BuildingViewportResponseDto> {
  const qs = new URLSearchParams({ bbox });
  if (options?.areaId) qs.set('areaId', options.areaId);
  if (options?.state) qs.set('state', options.state);
  if (options?.classification) qs.set('classification', options.classification);

  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/buildings?${qs.toString()}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      signal: options?.signal,
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<BuildingViewportResponseDto>>(res);
  return body.response_output.detail;
}

export async function createManualBuilding(
  workspaceId: string,
  input: {
    areaId?: string | null;
    classification: BuildingClassification;
    mappingMethod: MappingMethod;
    geometry: BuildingGeometry;
    label?: string | null;
  },
): Promise<BuildingDetailDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(`${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/buildings`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'content-type': 'application/json',
      [CSRF_HEADER_NAME]: csrfToken,
    },
    body: JSON.stringify(input),
  });
  const body = await parseJsonOrThrow<ApiEnvelope<BuildingDetailDto>>(res);
  return body.response_output.detail;
}

export async function getBuildingDetail(
  workspaceId: string,
  buildingId: string,
): Promise<BuildingDetailDto> {
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/buildings/${encodeURIComponent(buildingId)}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<BuildingDetailDto>>(res);
  return body.response_output.detail;
}

export async function startDiscoveryJob(
  workspaceId: string,
  areaId: string,
  idempotencyKey = crypto.randomUUID(),
): Promise<DiscoveryJobDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/areas/${encodeURIComponent(areaId)}/discovery-jobs`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Idempotency-Key': idempotencyKey,
        [CSRF_HEADER_NAME]: csrfToken,
      },
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<DiscoveryJobDto>>(res);
  return body.response_output.detail;
}

export async function listDiscoveryJobs(workspaceId: string): Promise<DiscoveryJobDto[]> {
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/discovery-jobs`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    },
  );
  const body = await parseJsonOrThrow<ApiListEnvelope<DiscoveryJobDto>>(res);
  return body.response_output.list.content;
}

export async function retryDiscoveryJob(
  workspaceId: string,
  jobId: string,
): Promise<DiscoveryJobDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/discovery-jobs/${encodeURIComponent(jobId)}/retry`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        [CSRF_HEADER_NAME]: csrfToken,
      },
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<DiscoveryJobDto>>(res);
  return body.response_output.detail;
}

export async function classifyBuilding(
  workspaceId: string,
  buildingId: string,
  version: number,
  input: { classification: BuildingClassification; label?: string | null },
): Promise<BuildingDetailDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/buildings/${encodeURIComponent(buildingId)}/classify`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        'If-Match': `"${version}"`,
        [CSRF_HEADER_NAME]: csrfToken,
      },
      body: JSON.stringify(input),
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<BuildingDetailDto>>(res);
  return body.response_output.detail;
}

export async function buildingLifecycleAction(
  workspaceId: string,
  buildingId: string,
  version: number,
  action: 'ignore' | 'restore' | 'archive',
): Promise<BuildingDetailDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/buildings/${encodeURIComponent(buildingId)}/${action}`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'If-Match': `"${version}"`,
        [CSRF_HEADER_NAME]: csrfToken,
      },
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<BuildingDetailDto>>(res);
  return body.response_output.detail;
}

export async function listHouses(workspaceId: string): Promise<HouseDto[]> {
  const res = await fetch(`${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const body = await parseJsonOrThrow<ApiListEnvelope<HouseDto>>(res);
  return body.response_output.list.content;
}

export async function getHouseDetail(workspaceId: string, houseId: string): Promise<HouseDto> {
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<HouseDto>>(res);
  return body.response_output.detail;
}

export async function updateHouse(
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
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}`,
    {
      method: 'PATCH',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        'If-Match': `"${version}"`,
        [CSRF_HEADER_NAME]: csrfToken,
      },
      body: JSON.stringify(input),
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<HouseDto>>(res);
  return body.response_output.detail;
}

export async function listHouseholdsByHouse(
  workspaceId: string,
  houseId: string,
): Promise<HouseholdDto[]> {
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}/households`,
    { method: 'GET', credentials: 'include', cache: 'no-store' },
  );
  const body = await parseJsonOrThrow<ApiListEnvelope<HouseholdDto>>(res);
  return body.response_output.list.content;
}

export async function createHousehold(
  workspaceId: string,
  houseId: string,
  input: { label?: string | null; relation?: HoldingRelation; startOn?: string },
): Promise<HouseholdDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}/households`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        [CSRF_HEADER_NAME]: csrfToken,
      },
      body: JSON.stringify(input),
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<HouseholdDto>>(res);
  return body.response_output.detail;
}

export async function endHouseholdOccupancy(
  workspaceId: string,
  householdId: string,
  endOn?: string,
): Promise<HouseHoldingDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/households/${encodeURIComponent(householdId)}/end-occupancy`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        [CSRF_HEADER_NAME]: csrfToken,
      },
      body: JSON.stringify(endOn ? { endOn } : {}),
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<HouseHoldingDto>>(res);
  return body.response_output.detail;
}

export async function createFamilyMember(
  workspaceId: string,
  householdId: string,
  input: {
    displayName?: string | null;
    nickname?: string | null;
    relation?: string | null;
    isHead?: boolean;
  },
): Promise<FamilyMemberDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/households/${encodeURIComponent(householdId)}/members`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        [CSRF_HEADER_NAME]: csrfToken,
      },
      body: JSON.stringify(input),
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<FamilyMemberDto>>(res);
  return body.response_output.detail;
}

export async function archiveFamilyMember(
  workspaceId: string,
  memberId: string,
  version: number,
): Promise<void> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'If-Match': `"${version}"`,
        [CSRF_HEADER_NAME]: csrfToken,
      },
    },
  );
  await parseJsonOrThrow<ApiEnvelope<{ id: string; archived: true }>>(res);
}

export async function getMyRecognition(
  workspaceId: string,
  houseId: string,
): Promise<HouseRecognitionDto> {
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}/my-recognition`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<HouseRecognitionDto>>(res);
  return body.response_output.detail;
}

export async function saveMyRecognition(
  workspaceId: string,
  houseId: string,
  input: { status: RecognitionStatus; isHome?: boolean },
): Promise<HouseRecognitionDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}/my-recognition`,
    {
      method: 'PUT',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        [CSRF_HEADER_NAME]: csrfToken,
      },
      body: JSON.stringify(input),
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<HouseRecognitionDto>>(res);
  return body.response_output.detail;
}

export async function listMyNotes(workspaceId: string, houseId: string): Promise<HouseNoteDto[]> {
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}/my-notes`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    },
  );
  const body = await parseJsonOrThrow<ApiListEnvelope<HouseNoteDto>>(res);
  return body.response_output.list.content;
}

export async function createMyNote(
  workspaceId: string,
  houseId: string,
  bodyText: string,
): Promise<HouseNoteDto> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}/my-notes`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'content-type': 'application/json',
        [CSRF_HEADER_NAME]: csrfToken,
      },
      body: JSON.stringify({ body: bodyText }),
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<HouseNoteDto>>(res);
  return body.response_output.detail;
}

export async function deleteMyNote(workspaceId: string, noteId: string): Promise<void> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/my-notes/${encodeURIComponent(noteId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        [CSRF_HEADER_NAME]: csrfToken,
      },
    },
  );
  await parseJsonOrThrow<ApiEnvelope<{ deleted: true; id: string }>>(res);
}

export async function getRecognitionInsights(
  workspaceId: string,
  areaId?: string,
): Promise<RecognitionInsightsDto> {
  const query = new URLSearchParams();
  if (areaId) query.set('areaId', areaId);
  const qs = query.toString();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/insights/recognition${qs ? `?${qs}` : ''}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<RecognitionInsightsDto>>(res);
  return body.response_output.detail;
}

export function getHousePhotoContentUrl(workspaceId: string, photoId: string): string {
  return `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/photos/${encodeURIComponent(photoId)}/content`;
}

export async function listHousePhotos(
  workspaceId: string,
  houseId: string,
): Promise<HousePhotoDto[]> {
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}/photos`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    },
  );
  const body = await parseJsonOrThrow<ApiListEnvelope<HousePhotoDto>>(res);
  return body.response_output.list.content;
}

export async function uploadHousePhoto(
  workspaceId: string,
  houseId: string,
  file: File,
): Promise<HousePhotoDto> {
  const csrfToken = await ensureCsrfToken();
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/houses/${encodeURIComponent(houseId)}/photos`,
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        [CSRF_HEADER_NAME]: csrfToken,
      },
      body: formData,
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<HousePhotoDto>>(res);
  return body.response_output.detail;
}

export async function deleteHousePhoto(workspaceId: string, photoId: string): Promise<void> {
  const csrfToken = await ensureCsrfToken();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/photos/${encodeURIComponent(photoId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        [CSRF_HEADER_NAME]: csrfToken,
      },
    },
  );
  await parseJsonOrThrow<ApiEnvelope<{ deleted: true; id: string }>>(res);
}

export async function searchWorkspace(
  workspaceId: string,
  query: string,
  areaId?: string,
): Promise<SearchResponseDto> {
  const params = new URLSearchParams({ q: query });
  if (areaId) params.set('areaId', areaId);
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/search?${params.toString()}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<SearchResponseDto>>(res);
  return body.response_output.detail;
}

export async function getInsightsSummary(
  workspaceId: string,
  areaId?: string,
): Promise<InsightsSummaryDto> {
  const query = new URLSearchParams();
  if (areaId) query.set('areaId', areaId);
  const qs = query.toString();
  const res = await fetch(
    `${API_PREFIX}/workspaces/${encodeURIComponent(workspaceId)}/insights/summary${qs ? `?${qs}` : ''}`,
    {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    },
  );
  const body = await parseJsonOrThrow<ApiEnvelope<InsightsSummaryDto>>(res);
  return body.response_output.detail;
}
