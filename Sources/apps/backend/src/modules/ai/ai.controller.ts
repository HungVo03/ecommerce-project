import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AiService, SommelierInput, CareAssistInput, GenerateSettingsDraftInput } from './ai.service';

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  /** AI Sommelier endpoint */
  @Post('sommelier')
  @HttpCode(200)
  async recommendTea(@Body() body: SommelierInput): Promise<object> {
    const data = await this.aiService.recommendTea(body);
    return { data };
  }

  /** AI Care Assistant endpoint */
  @Post('care-assist')
  @HttpCode(200)
  async assistCare(@Body() body: CareAssistInput): Promise<object> {
    const data = await this.aiService.assistCareCase(body);
    return { data };
  }

  /** AI Backoffice Settings Generator endpoint */
  @Post('generate-settings-draft')
  @HttpCode(200)
  async generateSettingsDraft(@Body() body: GenerateSettingsDraftInput): Promise<object> {
    const data = await this.aiService.generateSettingsDraft(body);
    return { data };
  }
}
