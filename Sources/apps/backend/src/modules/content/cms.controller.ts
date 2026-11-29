import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ContentService } from './content.service';

@Controller('cms')
export class CmsController {
  constructor(private readonly service: ContentService) {}

  private extractToken(request: Request): string {
    const auth = request.header('Authorization');
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    const cookies = (request.headers.cookie ?? '')
      .split(';')
      .map(x => x.trim())
      .filter(x => x.startsWith('staff_session='));
    return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
  }

  /** Direct upload of media asset to Google Drive. */
  @Post('media/upload-drive')
  @HttpCode(201)
  async uploadDriveMedia(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = (msg = 'Dữ liệu không hợp lệ.') => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: msg } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;

    const fileName = String(b.fileName || '').trim();
    const contentType = String(b.contentType || '').trim();
    const alt = b.alt ? String(b.alt) : undefined;
    const source = b.source ? String(b.source) : undefined;

    let buffer: Buffer;
    if (b.base64Data && typeof b.base64Data === 'string') {
      const cleaned = b.base64Data.replace(/^data:[^;]+;base64,/, '');
      buffer = Buffer.from(cleaned, 'base64');
    } else if (Buffer.isBuffer(b.buffer)) {
      buffer = b.buffer;
    } else {
      throw invalid('Thiếu dữ liệu tệp nhị phân (base64Data hoặc buffer).');
    }

    if (!fileName || !contentType || buffer.length === 0) {
      throw invalid('Tên tệp, định dạng tệp hoặc nội dung tệp không hợp lệ.');
    }

    const token = this.extractToken(request);
    const data = await this.service.uploadDriveMedia(
      token,
      request.header('X-CSRF-Token') ?? '',
      { fileName, contentType, buffer, alt, source },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** M01: Initiate media asset upload. */
  @Post('media/uploads')
  @HttpCode(201)
  async initiateMediaUpload(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const token = this.extractToken(request);
    const data = await this.service.initiateMediaUpload(
      token,
      request.header('X-CSRF-Token') ?? '',
      {
        fileName: String(b.fileName || ''),
        contentType: String(b.contentType || ''),
        sizeBytes: Number(b.sizeBytes || 0),
        alt: String(b.alt || ''),
        source: String(b.source || ''),
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** M02: Complete media asset upload. */
  @Post('media/:mediaId/complete')
  @HttpCode(202)
  async completeMediaUpload(
    @Param('mediaId') mediaId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.completeMediaUpload(
      token,
      request.header('X-CSRF-Token') ?? '',
      mediaId,
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** M03: List media assets. */
  @Get('media')
  async listMedia(@Query() query: Record<string, unknown>, @Req() request: Request): Promise<object> {
    const q = query as Record<string, string>;
    const token = this.extractToken(request);
    const data = await this.service.listMedia(token, {
      q: q.q,
      status: q.status,
      cursor: q.cursor,
      limit: q.limit ? Number(q.limit) : 25,
    });
    return { data };
  }

  /** M04: Read home draft. */
  @Get('home/draft')
  async readHomeDraft(@Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readHomeDraft(token);
    return { data };
  }

  /** M05: Save home draft. */
  @Put('home/draft')
  @HttpCode(200)
  async saveHomeDraft(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!Number.isSafeInteger(b.expectedVersion) || !Array.isArray(b.sections)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.saveHomeDraft(
      token,
      request.header('X-CSRF-Token') ?? '',
      {
        expectedVersion: Number(b.expectedVersion),
        sections: b.sections as object[],
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** M06: Create home preview session. */
  @Post('home/preview-sessions')
  @HttpCode(201)
  async createHomePreview(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!Number.isSafeInteger(b.draftVersion)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.createHomePreview(
      token,
      request.header('X-CSRF-Token') ?? '',
      Number(b.draftVersion),
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** M08: Publish or schedule home revision. */
  @Post('home/publications')
  @HttpCode(201)
  async publishOrScheduleHome(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!Number.isSafeInteger(b.draftVersion)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.publishOrScheduleHome(
      token,
      request.header('X-CSRF-Token') ?? '',
      {
        draftVersion: Number(b.draftVersion),
        publishAt: (b.publishAt as string) || null,
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** M09: List home revisions. */
  @Get('home/revisions')
  async listHomeRevisions(@Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.listHomeRevisions(token);
    return { data };
  }

  /** M10: Rollback home revision. */
  @Post('home/rollbacks')
  @HttpCode(200)
  async restoreHomeRevision(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.revisionId || !Number.isSafeInteger(b.expectedPublicationVersion)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.restoreHomeRevision(
      token,
      request.header('X-CSRF-Token') ?? '',
      {
        revisionId: b.revisionId as string,
        expectedPublicationVersion: Number(b.expectedPublicationVersion),
        reason: (b.reason as string) || 'Rollback',
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** M11: Read preview session. */
  @Get('home/previews/:previewId')
  async readHomePreview(@Param('previewId') previewId: string, @Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readHomePreview(token, previewId);
    return { data };
  }
}
