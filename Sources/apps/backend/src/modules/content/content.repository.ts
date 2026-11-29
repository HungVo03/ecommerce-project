import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { getDatabasePool } from '../../platform/database';

@Injectable()
export class ContentRepository implements OnModuleDestroy {
  private readonly pool = getDatabasePool();

  async onModuleDestroy(): Promise<void> {}

  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /** M03: Lists media assets. */
  async listMedia(filters: { q?: string; status?: string; cursor?: string; limit: number }): Promise<object> {
    const res = await this.pool.query<{
      id: string;
      status: string;
      alt: string;
      file_name: string;
      image_url: string | null;
      drive_file_id: string | null;
    }>(
      `SELECT id, status, alt, file_name, image_url, drive_file_id
       FROM media_assets
       WHERE ($1::text IS NULL OR strpos(lower(file_name), lower($1)) > 0 OR strpos(lower(alt), lower($1)) > 0)
         AND ($2::text IS NULL OR status = $2)
         AND ($3::text IS NULL OR id > $3)
       ORDER BY id ASC LIMIT $4`,
      [filters.q ?? null, filters.status ?? null, filters.cursor ?? null, filters.limit + 1]
    );

    const page = res.rows.slice(0, filters.limit);
    return {
      items: page.map(r => ({
        mediaId: r.id,
        status: r.status,
        alt: r.alt,
        fileName: r.file_name,
        driveFileId: r.drive_file_id,
        url: r.image_url || (r.status === 'READY' ? `/api/v1/media/${r.id}` : null),
      })),
      nextCursor: res.rows.length > filters.limit ? page[page.length - 1].id : null,
    };
  }

  /** M04: Reads or seeds home draft. */
  async readHomeDraft(): Promise<{ draftId: string; version: number; sections: object[] }> {
    const res = await this.pool.query<{ id: string; version: number; sections: object[] }>(
      'SELECT id, version, sections FROM home_drafts ORDER BY updated_at DESC LIMIT 1'
    );
    if (res.rows[0]) {
      return {
        draftId: res.rows[0].id,
        version: res.rows[0].version,
        sections: res.rows[0].sections,
      };
    }

    const defaultSections = [
      {
        id: 'sec_1',
        type: 'HERO',
        enabled: true,
        preset: 'SPLIT',
        title: 'Tra moi moi ngay',
        cta: { label: 'Xem menu', href: '/menu' },
      },
    ];
    await this.pool.query(
      'INSERT INTO home_drafts(id, version, sections) VALUES($1, 1, $2) ON CONFLICT (id) DO NOTHING',
      ['draft_1', JSON.stringify(defaultSections)]
    );
    return {
      draftId: 'draft_1',
      version: 1,
      sections: defaultSections,
    };
  }

  /** M07: Reads the latest publication id and version for cache freshness checks. */
  async readLatestPublicationVersion(): Promise<{ id: string; version: number } | null> {
    const res = await this.pool.query<{ id: string; version: number }>(
      'SELECT id, version FROM home_publications ORDER BY version DESC LIMIT 1'
    );
    return res.rows[0] ?? null;
  }

  /** M07: Reads current published home page sections. */
  async readPublishedHome(): Promise<{ revisionId: string | null; sections: object[] }> {
    const res = await this.pool.query<{ revision_id: string; sections: object[] }>(
      `SELECT p.revision_id, r.sections
       FROM home_publications p
       JOIN home_revisions r ON r.id = p.revision_id
       ORDER BY p.version DESC LIMIT 1`
    );
    if (!res.rows[0]) {
      return {
        revisionId: null,
        sections: [
          {
            id: 'sec_1',
            type: 'HERO',
            preset: 'SPLIT',
            title: 'Swiss Modern Luxury Tea',
            cta: { label: 'Explore Menu', href: '/menu' },
          },
        ],
      };
    }
    return {
      revisionId: res.rows[0].revision_id,
      sections: res.rows[0].sections,
    };
  }

  /** M09: Lists home publication revisions. */
  async listHomeRevisions(): Promise<{ items: object[]; publicationVersion: number }> {
    const res = await this.pool.query<{
      revision_id: string;
      publication_id: string;
      version: number;
      published_at: string;
    }>(
      `SELECT p.id AS publication_id, p.revision_id, p.version, p.published_at::text
       FROM home_publications p
       ORDER BY p.version DESC LIMIT 50`
    );

    const maxVer = res.rows.length > 0 ? res.rows[0].version : 0;
    const items = res.rows.map(r => ({
      revisionId: r.revision_id,
      status: 'PUBLISHED',
      createdAt: r.published_at,
      publicationId: r.publication_id,
    }));

    return {
      items,
      publicationVersion: maxVer,
    };
  }
}
