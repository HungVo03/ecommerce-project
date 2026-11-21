import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';

@Controller('menu')
export class MenuController {
  constructor(private readonly catalogService: CatalogService) {}

  /** C05: Public menu listing with categories and search/filter. */
  @Get()
  async listMenu(@Query() query: Record<string, unknown>): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Tham số không hợp lệ.' } });
    if (
      Object.keys(query).some(k => !['q', 'categoryId', 'sort', 'cursor', 'limit'].includes(k)) ||
      Object.values(query).some(v => typeof v !== 'string' || v.length > 200)
    ) {
      throw invalid();
    }

    const q = query as Record<string, string>;
    if (
      (q.sort !== undefined && !['price_asc', 'price_desc', 'name'].includes(q.sort)) ||
      (q.limit !== undefined && !/^(?:[1-9]|[1-9]\d|100)$/.test(q.limit))
    ) {
      throw invalid();
    }

    const data = await this.catalogService.listPublicMenu({
      q: q.q,
      categoryId: q.categoryId,
      sort: q.sort,
      cursor: q.cursor,
      limit: q.limit ? Number(q.limit) : 25,
    });
    return { data };
  }

  /** C06: Public single menu item detail by slug. */
  @Get(':slug')
  async getMenuItem(@Param('slug') slug: string): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Slug không hợp lệ.' } });
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 200) {
      throw invalid();
    }

    const data = await this.catalogService.getPublicMenuItem(slug);
    return { data };
  }
}
