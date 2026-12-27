import { HttpStatus } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { ApiHttpException } from '../errors/api-error';

export async function assertAreaInWorkspace(
  manager: EntityManager,
  workspaceId: string,
  areaId: string,
): Promise<void> {
  const rows = await manager.query<Array<{ id: string }>>(
    `SELECT id FROM areas WHERE workspace_id = $1 AND id = $2 AND archived_at IS NULL`,
    [workspaceId, areaId],
  );
  if (!rows[0]) {
    throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-AREA-NOT-FOUND', {
      id: 'Area tidak ditemukan',
      en: 'Area not found',
    });
  }
}

export async function assertActiveRegisteredHouse(
  manager: EntityManager,
  workspaceId: string,
  houseId: string,
): Promise<string> {
  const rows = await manager.query<Array<{ id: string; building_id: string }>>(
    `
      SELECT h.id, h.building_id
      FROM houses h
      INNER JOIN buildings b
        ON b.workspace_id = h.workspace_id
       AND b.id = h.building_id
      WHERE h.workspace_id = $1
        AND h.id = $2
        AND h.archived_at IS NULL
        AND b.archived_at IS NULL
        AND b.state = 'REGISTERED'
    `,
    [workspaceId, houseId],
  );
  if (!rows[0]) {
    throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-HOUSE-NOT-FOUND', {
      id: 'Rumah tidak ditemukan',
      en: 'House not found',
    });
  }
  return rows[0].building_id;
}

export async function assertActiveRegisteredBuilding(
  manager: EntityManager,
  workspaceId: string,
  buildingId: string,
): Promise<void> {
  const rows = await manager.query<Array<{ id: string }>>(
    `
      SELECT id
      FROM buildings
      WHERE workspace_id = $1
        AND id = $2
        AND archived_at IS NULL
        AND state = 'REGISTERED'
    `,
    [workspaceId, buildingId],
  );
  if (!rows[0]) {
    throw new ApiHttpException(HttpStatus.NOT_FOUND, 'PW-BUILDING-NOT-FOUND', {
      id: 'Bangunan terdaftar tidak ditemukan',
      en: 'Registered building not found',
    });
  }
}
