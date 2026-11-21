import { HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AccessService } from '../access/access.service';
import { ContentRepository } from './content.repository';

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
  constructor(
    private readonly access: AccessService,
    private readonly repository: ContentRepository
  ) {}

  /** M01: Initiates a media upload session. */
  async initiateMediaUpload(
    token: string,
    csrf: string,
    input: MediaUploadInput,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);

    if (!input.fileName || !input.contentType || !input.sizeBytes || input.sizeBytes <= 0) {
      throw invalid('Thông tin tệp không hợp lệ.');
    }

    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'cms.media.write');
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
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'cms.media.write');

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
    await this.access.requirePermission(token, 'cms.media.read');
    return this.repository.listMedia(filters);
  }

  /** M04: Reads home draft sections. */
  async readHomeDraft(token: string): Promise<object> {
    await this.access.requirePermission(token, 'cms.edit');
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
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'cms.edit');

      const draft = await client.query<{ id: string; version: number }>(
        'SELECT id, version FROM home_drafts ORDER BY updated_at DESC LIMIT 1 FOR UPDATE'
      );
      if (!draft.rows[0] || draft.rows[0].version !== input.expectedVersion) {
        throw conflict();
      }

      const nextVersion = input.expectedVersion + 1;
      await client.query(
        'UPDATE home_drafts SET version=$2, sections=$3, updated_by=$4, updated_at=now() WHERE id=$1',
        [draft.rows[0].id, nextVersion, JSON.stringify(input.sections), actorId]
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
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'cms.preview');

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

  /** M07: Reads published home sections (Public). */
  async readPublishedHome(): Promise<object> {
    return this.repository.readPublishedHome();
  }

  /** M08: Publishes immediately or schedules home draft. */
  async publishOrScheduleHome(
    token: string,
    csrf: string,
    input: PublishHomeInput,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'cms.publish');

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

        return {
          revisionId,
          publicationId: scheduleId,
          status: 'SCHEDULED',
          publishAt: input.publishAt,
        };
      }
    });
  }

  /** M09: Lists historical revisions of home publications. */
  async listHomeRevisions(token: string): Promise<object> {
    await this.access.requirePermission(token, 'cms.history');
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
    return this.repository.transaction(async client => {
      await this.access.authorizeWrite(client, token, csrf, 'cms.publish');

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

      return {
        revisionId: input.revisionId,
        publicationVersion: nextVersion,
        status: 'PUBLISHED',
      };
    });
  }

  /** M11: Reads a preview session by ID. */
  async readHomePreview(token: string, previewId: string): Promise<object> {
    await this.access.requirePermission(token, 'cms.preview');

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
