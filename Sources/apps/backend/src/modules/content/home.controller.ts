import { Controller, Get } from '@nestjs/common';
import { ContentService } from './content.service';

@Controller('home')
export class HomeController {
  constructor(private readonly service: ContentService) {}

  /** M07: Read published home page sections (Public). */
  @Get()
  async getPublishedHome(): Promise<object> {
    const data = await this.service.readPublishedHome();
    return { data };
  }
}
