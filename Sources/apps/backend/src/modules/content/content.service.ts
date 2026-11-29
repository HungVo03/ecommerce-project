import { HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import { AccessService } from '../access/access.service';
import { ContentRepository } from './content.repository';
import { GoogleDriveService } from '../../platform/google-drive.service';

const ALLOWED_IMAGE_CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif)$/i;
const MAX_MEDIA_SIZE_BYTES = 15 * 1024 * 1024;

export interface UploadDriveMediaInput {
  fileName: string;
  contentType: string;
  buffer: Buffer;
  alt?: string;
  source?: string;
}

export interface MediaUploadInput {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  alt: string;
  source: string;
}

export interface HomeDraftInput {
  expectedVersion: number;
  sections: object[];
}

export interface PublishHomeInput {
  draftVersion: number;
  publishAt: string | null;
}

export interface RollbackHomeInput {
  revisionId: string;
  expectedPublicationVersion: number;
  reason: string;
}

@Injectable()
export class ContentService {
  private cachedHome: { data: object; publicationId: string | null; publicationVersion: number; expiresAt: number } | null = null;
  private static readonly HOME_CACHE_TTL_MS = 60 * 1000;

  constructor(
    private readonly access: AccessService,
    private readonly repository: ContentRepository,
    private readonly googleDrive: GoogleDriveService
  ) {}

  /** Invalidates cached home page sections. */
  invalidateHomeCache(): void {
    this.cachedHome = null;
  }

  private validateImageUpload(fileName: string, contentType: string, sizeBytes: number): void {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);
    const trimmedName = fileName.trim();
    const normalizedType = contentType.trim().toLowerCase();

    if (!trimmedName || !normalizedType || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      throw invalid('Thông tin tệp không hợp lệ.');
    }
    if (!ALLOWED_IMAGE_EXT_RE.test(trimmedName) || !ALLOWED_IMAGE_CONTENT_TYPES.has(normalizedType)) {
      throw invalid('Định dạng tệp không được hỗ trợ. Chỉ chấp nhận ảnh JPG, JPEG, PNG, WEBP, GIF.');
    }
    if (sizeBytes > MAX_MEDIA_SIZE_BYTES) {
      throw invalid('Kích thước tệp vượt quá giới hạn 15MB.');
    }
  }

  private async requireAnyCmsPermission(token: string, permissions: string[]): Promise<void> {
    const staff = await this.access.getSessionStaff(token);
    if (!permissions.some((p) => staff.permissions.includes(p))) {
      throw new HttpException({ error: { code: 'FORBIDDEN', message: 'Không có quyền thực hiện.' } }, 403);
    }
  }

  private async authorizeAnyCmsWrite(
    client: PoolClient,
    token: string,
    csrf: string,
    permissions: string[]
  ): Promise<string> {
    const staff = await this.access.getSessionStaff(token);
    const matched = permissions.find((p) => staff.permissions.includes(p));
    if (!matched) {
      throw new HttpException({ error: { code: 'FORBIDDEN', message: 'Không có quyền thực hiện.' } }, 403);
    }
    return this.access.authorizeWrite(client, token, csrf, matched);
  }

  private async recordAudit(
    client: PoolClient,
    actorId: string,
    action: string,
    resourceId: string,
    requestId: string,
    beforeData: unknown,
    afterData: unknown,
    ip: string | undefined
  ): Promise<void> {
    await client.query(
      'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
      [
        'aud_' + randomBytes(16).toString('hex'),
        actorId,
        action,
        resourceId,
        requestId || null,
        beforeData !== undefined && beforeData !== null ? JSON.stringify(beforeData) : null,
        afterData !== undefined && afterData !== null ? JSON.stringify(afterData) : null,
        ip ?? null,
      ]
    );
  }

  /** Uploads media asset directly to Google Drive and saves record into media_assets. */
  async uploadDriveMedia(
    token: string,
    csrf: string,
    input: UploadDriveMediaInput,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);

    if (!input.fileName || !input.contentType || !input.buffer || input.buffer.length === 0) {
      throw invalid('Thông tin tệp không hợp lệ hoặc dữ liệu tệp rỗng.');
    }
    this.validateImageUpload(input.fileName, input.contentType, input.buffer.length);

    return this.repository.transaction(async client => {
      const actorId = await this.authorizeAnyCmsWrite(client, token, csrf, ['cms.write', 'cms.manage', 'cms.media.write']);

      let driveResult;
      try {
        driveResult = await this.googleDrive.uploadFile({
          fileName: input.fileName,
          contentType: input.contentType,
          buffer: input.buffer,
        });
      } catch (err) {
        throw invalid((err as Error).message);
      }

      const mediaId = 'img_' + randomBytes(8).toString('hex');
      const objectKey = `gdrive/${driveResult.fileId}/${input.fileName}`;

      await client.query(
        'INSERT INTO media_assets(id, object_key, file_name, content_type, size_bytes, alt, source, status, created_by, image_url, drive_file_id) VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
        [
          mediaId,
          objectKey,
          input.fileName,
          input.contentType,
          driveResult.sizeBytes,
          input.alt || input.fileName,
          input.source || 'Backoffice Upload',
          'READY',
          actorId,
          driveResult.publicUrl,
          driveResult.fileId,
        ]
      );

      return {
        mediaId,
        driveFileId: driveResult.fileId,
        fileName: input.fileName,
        publicUrl: driveResult.publicUrl,
        webViewLink: driveResult.webViewLink,
        status: 'READY',
        sizeBytes: driveResult.sizeBytes,
      };
    });
  }

  /** M01: Initiates a media upload session. */
  async initiateMediaUpload(
    token: string,
    csrf: string,
    input: MediaUploadInput,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    this.validateImageUpload(input.fileName, input.contentType, input.sizeBytes);

    return this.repository.transaction(async client => {
      const actorId = await this.authorizeAnyCmsWrite(client, token, csrf, ['cms.write', 'cms.manage', 'cms.media.write']);
      const mediaId = 'img_' + randomBytes(8).toString('hex');
      const objectKey = `media/${mediaId}/${input.fileName}`;

      await client.query(
        'INSERT INTO media_assets(id, object_key, file_name, content_type, size_bytes, alt, source, status, created_by) VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9)',
        [mediaId, objectKey, input.fileName, input.contentType, input.sizeBytes, input.alt || '', input.source || '', 'PENDING_UPLOAD', actorId]
      );

      const expiresAt = new Date(Date.now() + 300000).toISOString();
      return {
        mediaId,
        uploadUrl: `https://storage.example/upload/${mediaId}`,
        expiresAt,
        uploadHeaders: { 'Content-Type': input.contentType },
      };
    });
  }

  /** M02: Completes media upload and transitions to READY. */
  async completeMediaUpload(token: string, csrf: string, mediaId: string, requestId: string, ip: string | undefined): Promise<object> {
    return this.repository.transaction(async client => {
      await this.authorizeAnyCmsWrite(client, token, csrf, ['cms.write', 'cms.manage', 'cms.media.write']);

      const media = await client.query<{ id: string; status: string }>(
        'SELECT id, status FROM media_assets WHERE id=$1 FOR UPDATE',
        [mediaId]
      );
      if (!media.rows[0]) {
        throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Tệp không tồn tại.' } }, 404);
      }

      await client.query('UPDATE media_assets SET status=$2 WHERE id=$1', [mediaId, 'READY']);

      return {
        mediaId,
        status: 'READY',
      };
    });
  }

  /** M03: Lists media library assets. */
  async listMedia(
    token: string,
    filters: { q?: string; status?: string; cursor?: string; limit: number }
  ): Promise<object> {
    await this.requireAnyCmsPermission(token, ['cms.write', 'cms.manage', 'cms.media.read']);
    return this.repository.listMedia(filters);
  }

  /** M04: Reads home draft sections. */
  async readHomeDraft(token: string): Promise<object> {
    await this.requireAnyCmsPermission(token, ['cms.write', 'cms.manage', 'cms.edit']);
    return this.repository.readHomeDraft();
  }

  /** M05: Saves home draft sections. */
  async saveHomeDraft(
    token: string,
    csrf: string,
    input: HomeDraftInput,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const conflict = () => new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);

    return this.repository.transaction(async client => {
      const actorId = await this.authorizeAnyCmsWrite(client, token, csrf, ['cms.write', 'cms.manage', 'cms.edit']);

      const draft = await client.query<{ id: string; version: number; sections: object[] }>(
        'SELECT id, version, sections FROM home_drafts ORDER BY updated_at DESC LIMIT 1 FOR UPDATE'
      );
      if (!draft.rows[0] || draft.rows[0].version !== input.expectedVersion) {
        throw conflict();
      }

      const nextVersion = input.expectedVersion + 1;
      await client.query(
        'UPDATE home_drafts SET version=$2, sections=$3, updated_by=$4, updated_at=now() WHERE id=$1',
        [draft.rows[0].id, nextVersion, JSON.stringify(input.sections), actorId]
      );

      await this.recordAudit(
        client,
        actorId,
        'cms.draft.save',
        draft.rows[0].id,
        requestId,
        { version: draft.rows[0].version, sections: draft.rows[0].sections },
        { version: nextVersion, sections: input.sections },
        ip
      );

      return {
        draftId: draft.rows[0].id,
        version: nextVersion,
      };
    });
  }

  /** M06: Creates secure preview session for home draft. */
  async createHomePreview(token: string, csrf: string, draftVersion: number, requestId: string, ip: string | undefined): Promise<object> {
    return this.repository.transaction(async client => {
      const actorId = await this.authorizeAnyCmsWrite(client, token, csrf, ['cms.write', 'cms.manage', 'cms.preview']);

      const draft = await client.query<{ id: string; version: number; sections: object[] }>(
        'SELECT id, version, sections FROM home_drafts WHERE version=$1',
        [draftVersion]
      );
      if (!draft.rows[0]) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const previewId = 'prev_' + randomBytes(8).toString('hex');
      const expiresAt = new Date(Date.now() + 3600000).toISOString();

      await client.query(
        'INSERT INTO home_previews(token_hash, draft_id, draft_version, sections, expires_at, created_by) VALUES($1, $2, $3, $4, $5, $6)',
        [previewId, draft.rows[0].id, draftVersion, JSON.stringify(draft.rows[0].sections), expiresAt, actorId]
      );

      return {
        previewId,
        previewUrl: `/preview/home/${previewId}`,
        expiresAt,
      };
    });
  }

  /** M07: Reads published home sections (Public) with DB-version-verified TTL cache. */
  async readPublishedHome(): Promise<object> {
    const now = Date.now();
    const latest = await this.repository.readLatestPublicationVersion();
    const latestId = latest?.id ?? null;
    const latestVersion = latest?.version ?? 0;

    if (
      this.cachedHome &&
      this.cachedHome.expiresAt > now &&
      this.cachedHome.publicationId === latestId &&
      this.cachedHome.publicationVersion === latestVersion
    ) {
      return this.cachedHome.data;
    }

    const data = await this.repository.readPublishedHome();
    this.cachedHome = {
      data,
      publicationId: latestId,
      publicationVersion: latestVersion,
      expiresAt: now + ContentService.HOME_CACHE_TTL_MS,
    };
    return data;
  }

  /** M08: Publishes immediately or schedules home draft. */
  async publishOrScheduleHome(
    token: string,
    csrf: string,
    input: PublishHomeInput,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    if (input.publishAt && !Number.isFinite(Date.parse(input.publishAt))) {
      throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Thời gian xuất bản không hợp lệ.' } }, 400);
    }

    const res = await this.repository.transaction(async client => {
      const actorId = await this.authorizeAnyCmsWrite(client, token, csrf, ['cms.manage', 'cms.write', 'cms.publish']);

      const draft = await client.query<{ id: string; version: number; sections: object[] }>(
        'SELECT id, version, sections FROM home_drafts ORDER BY updated_at DESC LIMIT 1 FOR UPDATE'
      );
      if (!draft.rows[0] || draft.rows[0].version !== input.draftVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const revisionId = 'rev_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO home_revisions(id, draft_id, source_version, sections, created_by) VALUES($1, $2, $3, $4, $5)',
        [revisionId, draft.rows[0].id, input.draftVersion, JSON.stringify(draft.rows[0].sections), actorId]
      );

      if (!input.publishAt) {
        const latestPub = await client.query<{ version: number }>(
          'SELECT COALESCE(MAX(version), 0) AS version FROM home_publications'
        );
        const nextPubVersion = (latestPub.rows[0]?.version ?? 0) + 1;
        const publicationId = 'pub_' + randomBytes(8).toString('hex');

        await client.query(
          'INSERT INTO home_publications(id, revision_id, version) VALUES($1, $2, $3)',
          [publicationId, revisionId, nextPubVersion]
        );

        await this.recordAudit(
          client,
          actorId,
          'cms.home.publish',
          publicationId,
          requestId,
          { draftId: draft.rows[0].id, draftVersion: input.draftVersion },
          { revisionId, publicationId, version: nextPubVersion, status: 'PUBLISHED' },
          ip
        );

        return {
          revisionId,
          publicationId,
          status: 'PUBLISHED',
          publishAt: null,
        };
      } else {
        const scheduleId = 'sch_' + randomBytes(8).toString('hex');
        await client.query(
          'INSERT INTO scheduled_publications(id, revision_id, publish_at, status, created_by) VALUES($1, $2, $3, $4, $5)',
          [scheduleId, revisionId, input.publishAt, 'SCHEDULED', actorId]
        );

        await this.recordAudit(
          client,
          actorId,
          'cms.home.schedule',
          scheduleId,
          requestId,
          { draftId: draft.rows[0].id, draftVersion: input.draftVersion },
          { revisionId, publicationId: scheduleId, publishAt: input.publishAt, status: 'SCHEDULED' },
          ip
        );

        return {
          revisionId,
          publicationId: scheduleId,
          status: 'SCHEDULED',
          publishAt: input.publishAt,
        };
      }
    });

    if (!input.publishAt) {
      this.invalidateHomeCache();
    }
    return res;
  }

  /** M09: Lists historical revisions of home publications. */
  async listHomeRevisions(token: string): Promise<object> {
    await this.requireAnyCmsPermission(token, ['cms.write', 'cms.manage', 'cms.history']);
    return this.repository.listHomeRevisions();
  }

  /** M10: Rolls back home page to an earlier revision. */
  async restoreHomeRevision(
    token: string,
    csrf: string,
    input: RollbackHomeInput,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const res = await this.repository.transaction(async client => {
      const actorId = await this.authorizeAnyCmsWrite(client, token, csrf, ['cms.manage', 'cms.write', 'cms.publish']);

      const rev = await client.query('SELECT id FROM home_revisions WHERE id=$1', [input.revisionId]);
      if (!rev.rowCount) {
        throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Phiên bản không tồn tại.' } }, 404);
      }

      const latestPub = await client.query<{ version: number }>(
        'SELECT COALESCE(MAX(version), 0) AS version FROM home_publications'
      );
      const currentVersion = latestPub.rows[0]?.version ?? 0;
      if (currentVersion !== input.expectedPublicationVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const nextVersion = currentVersion + 1;
      const pubId = 'pub_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO home_publications(id, revision_id, version) VALUES($1, $2, $3)',
        [pubId, input.revisionId, nextVersion]
      );

      await this.recordAudit(
        client,
        actorId,
        'cms.home.rollback',
        pubId,
        requestId,
        { publicationVersion: currentVersion },
        { revisionId: input.revisionId, publicationVersion: nextVersion, reason: input.reason },
        ip
      );

      return {
        revisionId: input.revisionId,
        publicationVersion: nextVersion,
        status: 'PUBLISHED',
      };
    });

    this.invalidateHomeCache();
    return res;
  }

  /** M11: Reads a preview session by ID. */
  async readHomePreview(token: string, previewId: string): Promise<object> {
    await this.requireAnyCmsPermission(token, ['cms.write', 'cms.manage', 'cms.preview']);

    const res = await this.repository.transaction(async client => {
      return client.query<{ draft_id: string; sections: object[] }>(
        'SELECT draft_id, sections FROM home_previews WHERE token_hash=$1 AND expires_at > now()',
        [previewId]
      );
    });

    if (!res.rows[0]) {
      throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Phiên xem trước không tồn tại hoặc đã hết hạn.' } }, 404);
    }

    return {
      revisionId: res.rows[0].draft_id,
      sections: res.rows[0].sections,
    };
  }
}
