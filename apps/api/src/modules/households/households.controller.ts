import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiEnvelope,
  ApiListEnvelope,
  FamilyMemberDto,
  HouseHoldingDto,
  HouseholdDto,
  PersonDirectoryItemDto,
} from '@petawarga/contracts';
import type { Response } from 'express';
import { CsrfGuard } from '../../common/auth/csrf.guard';
import {
  CurrentWorkspaceAccess,
  TraceId,
  type WorkspaceAccessContext,
} from '../../common/auth/decorators';
import { buildDetailEnvelope, buildListEnvelope } from '../../common/errors/response-envelope';
import { WorkspaceAccessGuard } from '../../common/tenant/workspace-access.guard';
import {
  RequireWorkspaceRoles,
  WorkspaceRolesGuard,
} from '../../common/tenant/workspace-roles.guard';
import { assertIfMatch, assertUuid } from '../../common/validation/uuid';
import { SessionGuard } from '../auth/session.guard';
import {
  CreateFamilyMemberDto,
  CreateHouseholdDto,
  EndOccupancyDto,
  MoveHouseholdDto,
  UpdateFamilyMemberDto,
  UpdateHouseholdDto,
} from './households.dto';
import { HouseholdsService } from './households.service';

@Controller('workspaces/:workspaceId')
@UseGuards(SessionGuard, WorkspaceAccessGuard, WorkspaceRolesGuard)
export class HouseholdsController {
  constructor(private readonly householdsService: HouseholdsService) {}

  private assertUuid(value: string, code: string): void {
    assertUuid(value, code);
  }

  private assertIfMatch(ifMatch: string | undefined): number {
    return assertIfMatch(ifMatch);
  }

  @Get('people')
  async listPeople(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<PersonDirectoryItemDto>> {
    const items = await this.householdsService.listPeople(access.workspaceId, access.role);
    return buildListEnvelope(
      traceId,
      'PW-PEOPLE-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: items.length || 25 },
    );
  }

  @Get('houses/:id/households')
  async listByHouse(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<HouseholdDto>> {
    this.assertUuid(houseId, 'PW-INVALID-HOUSE-ID');
    const items = await this.householdsService.listByHouse(
      access.workspaceId,
      houseId,
      access.role,
    );
    return buildListEnvelope(
      traceId,
      'PW-HOUSEHOLD-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Post('houses/:id/households')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async createInHouse(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') houseId: string,
    @Body() dto: CreateHouseholdDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseholdDto>> {
    this.assertUuid(houseId, 'PW-INVALID-HOUSE-ID');
    const created = await this.householdsService.createInHouse(access.workspaceId, houseId, dto);
    res.setHeader('ETag', `"${created.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-HOUSEHOLD-201',
      { id: 'Keluarga ditambahkan', en: 'Household created' },
      created,
    );
  }

  @Patch('households/:id')
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async updateHousehold(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') householdId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateHouseholdDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseholdDto>> {
    this.assertUuid(householdId, 'PW-INVALID-HOUSEHOLD-ID');
    const expectedVersion = this.assertIfMatch(ifMatch);
    const updated = await this.householdsService.updateHousehold(
      access.workspaceId,
      householdId,
      expectedVersion,
      dto,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-HOUSEHOLD-200',
      { id: 'Keluarga diperbarui', en: 'Household updated' },
      updated,
    );
  }

  @Post('households/:id/end-occupancy')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async endOccupancy(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') householdId: string,
    @Body() dto: EndOccupancyDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseHoldingDto>> {
    this.assertUuid(householdId, 'PW-INVALID-HOUSEHOLD-ID');
    const holding = await this.householdsService.endOccupancy(
      access.workspaceId,
      householdId,
      dto,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-HOUSEHOLD-200',
      { id: 'Hunian diakhiri tanpa menghapus riwayat', en: 'Occupancy ended' },
      holding,
    );
  }

  @Post('households/:id/move')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async moveHousehold(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') householdId: string,
    @Body() dto: MoveHouseholdDto,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<HouseHoldingDto>> {
    this.assertUuid(householdId, 'PW-INVALID-HOUSEHOLD-ID');
    const holding = await this.householdsService.moveHousehold(
      access.workspaceId,
      householdId,
      dto,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-HOUSEHOLD-200',
      { id: 'Keluarga dipindahkan', en: 'Household moved' },
      holding,
    );
  }

  @Get('households/:id/members')
  async listMembers(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') householdId: string,
    @TraceId() traceId: string,
  ): Promise<ApiListEnvelope<FamilyMemberDto>> {
    this.assertUuid(householdId, 'PW-INVALID-HOUSEHOLD-ID');
    const items = await this.householdsService.listMembers(
      access.workspaceId,
      householdId,
      access.role,
    );
    return buildListEnvelope(
      traceId,
      'PW-MEMBER-200',
      { id: 'Berhasil', en: 'Success' },
      items,
      { page: 1, total: items.length, size: items.length, rows_per_page: 100 },
    );
  }

  @Post('households/:id/members')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async createMember(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') householdId: string,
    @Body() dto: CreateFamilyMemberDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<FamilyMemberDto>> {
    this.assertUuid(householdId, 'PW-INVALID-HOUSEHOLD-ID');
    const created = await this.householdsService.createMember(
      access.workspaceId,
      householdId,
      dto,
    );
    res.setHeader('ETag', `"${created.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-MEMBER-201',
      { id: 'Anggota keluarga ditambahkan', en: 'Family member created' },
      created,
    );
  }

  @Patch('members/:id')
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async updateMember(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') memberId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() dto: UpdateFamilyMemberDto,
    @Res({ passthrough: true }) res: Response,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<FamilyMemberDto>> {
    this.assertUuid(memberId, 'PW-INVALID-MEMBER-ID');
    const expectedVersion = this.assertIfMatch(ifMatch);
    const updated = await this.householdsService.updateMember(
      access.workspaceId,
      memberId,
      expectedVersion,
      dto,
    );
    res.setHeader('ETag', `"${updated.version}"`);
    return buildDetailEnvelope(
      traceId,
      'PW-MEMBER-200',
      { id: 'Anggota keluarga diperbarui', en: 'Family member updated' },
      updated,
    );
  }

  @Delete('members/:id')
  @UseGuards(CsrfGuard)
  @RequireWorkspaceRoles('OWNER', 'ADMIN', 'EDITOR')
  async archiveMember(
    @CurrentWorkspaceAccess() access: WorkspaceAccessContext,
    @Param('id') memberId: string,
    @Headers('if-match') ifMatch: string | undefined,
    @TraceId() traceId: string,
  ): Promise<ApiEnvelope<{ id: string; archived: true }>> {
    this.assertUuid(memberId, 'PW-INVALID-MEMBER-ID');
    const expectedVersion = this.assertIfMatch(ifMatch);
    const result = await this.householdsService.archiveMember(
      access.workspaceId,
      memberId,
      expectedVersion,
    );
    return buildDetailEnvelope(
      traceId,
      'PW-MEMBER-200',
      { id: 'Anggota keluarga diarsipkan', en: 'Family member archived' },
      result,
    );
  }
}
