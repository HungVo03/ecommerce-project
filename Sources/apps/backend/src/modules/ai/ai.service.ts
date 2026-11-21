import { Injectable } from '@nestjs/common';
import { CatalogRepository } from '../catalog/catalog.repository';

export interface SommelierInput {
  prompt: string;
  preferences?: {
    sweet?: string;
    temperature?: string;
    caffeine?: boolean;
    milk?: boolean;
  };
}

export interface CareAssistInput {
  feedbackText: string;
  rating: number;
  customerName?: string;
  orderCode?: string;
}

export interface GenerateSettingsDraftInput {
  prompt: string;
  themeStyle?: string;
}

export interface SettingsDraftResult {
  displayName?: string;
  tagline?: string;
  announcementBanner?: {
    enabled: boolean;
    text: string;
    linkUrl?: string;
  };
  accentColor?: string;
  seo?: {
    metaTitle: string;
    metaDescription: string;
    keywords: string[];
  };
  delivery?: {
    deliveryFeeVnd: number;
    freeDeliveryThresholdVnd: number;
    estimatedPrepMinutes: number;
    deliveryRadiusKm: number;
  };
  aiConfig?: {
    model: string;
    tone: string;
    systemInstructionSnippet?: string;
  };
  policySnippet?: string;
}

@Injectable()
export class AiService {
  private genAI: any = null;

  constructor(private readonly catalogRepo: CatalogRepository) {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.GOOGLE_GENAI_API_KEY;
    if (apiKey) {
      try {
        const { GoogleGenAI } = require('@google/genai');
        this.genAI = new GoogleGenAI({ apiKey });
      } catch (err) {
        console.warn('Could not initialize GoogleGenAI client:', err);
      }
    }
  }

  /** AI-powered Tea Sommelier recommendation */
  async recommendTea(input: SommelierInput): Promise<{
    recommendation: string;
    recommendedItems: Array<{ id: string; name: string; reason: string }>;
  }> {
    // 1. Fetch available menu items from catalog
    let availableTeas: Array<{ id: string; name: string; tasteDescription: string | null; fromPrice: number }> = [];
    try {
      const menu: any = await this.catalogRepo.listPublicMenu({ limit: 20 });
      if (menu && Array.isArray(menu.items)) {
        availableTeas = menu.items.filter((i: any) => i.available);
      }
    } catch {}

    const teaCatalogPrompt = availableTeas.length > 0
      ? availableTeas.map(t => `- ${t.name} (ID: ${t.id}, Giá: ${t.fromPrice}đ): ${t.tasteDescription || 'Trà tuyển chọn thủ công'}`).join('\n')
      : `
- Trà Ô Long Sen Vàng Tuyết Sơn (ID: prd_oolong_sen_vang): Hương thanh khiết, sen tuyết bùi béo nhẹ, hậu vị sâu.
- Trà Sữa Thiết Quan Âm Nướng Khói (ID: prd_thiet_quan_am): Nốt khói gỗ sồi, đậm đà, kết hợp sữa tươi thanh trùng Ba Vì.
- Bạch Trà Shan Tuyết Ủ Lạnh 24H (ID: prd_bach_tra_coldbrew): Búp trà cổ thụ Tây Côn Lĩnh ủ lạnh, thanh mát tự nhiên, ít caffeine.
- Hồng Trà Quế Hoa Mật Mía Ba Đồn (ID: prd_hong_tra_que_hoa): Thơm hoa mộc quế hoa, ngọt dịu ấm áp, thích hợp ngày mưa.
- Lục Trà Nhài Sữa Tươi Mộc Mạc (ID: prd_luc_tra_nhai): Thơm ngát hoa nhài tự nhiên, vị béo nhẹ cân bằng.
`;

    // 2. Call Gemini API if available
    const prefParts: string[] = [];
    if (input.preferences) {
      if (input.preferences.sweet) prefParts.push(`Độ ngọt: ${input.preferences.sweet}`);
      if (input.preferences.temperature) prefParts.push(`Nhiệt độ: ${input.preferences.temperature}`);
      if (input.preferences.caffeine !== undefined) prefParts.push(input.preferences.caffeine ? 'Có chứa caffeine' : 'Ít/không caffeine');
      if (input.preferences.milk !== undefined) prefParts.push(input.preferences.milk ? 'Có dùng sữa tươi' : 'Thuần trà, không dùng sữa');
    }
    const prefInfo = prefParts.length > 0 ? ` [Khẩu vị mong muốn: ${prefParts.join(', ')}]` : '';

    if (this.genAI) {
      try {
        const systemInstruction = `
Bạn là Chuyên gia Trà Đạo (Tea Sommelier) của thương hiệu trà cao cấp VÉRITÉ Haute Théologie.
Phong cách giao tiếp: Tinh tế, am hiểu sâu sắc về văn hóa trà Việt, tôn trọng nốt vị nguyên bản (Swiss Modern Luxury), nhã nhặn, ấm áp.
Danh sách các dòng trà hiện có của quán:
${teaCatalogPrompt}

Quy tắc:
- Dựa trên sở thích/yêu cầu của khách, hãy gợi ý 1 hoặc 2 món trà phù hợp nhất từ danh sách trên.
- Giải thích lý do chọn món trà này (nốt vị, thời điểm thưởng thức, mức đường đá khuyên dùng).
- Câu trả lời súc tích, sang trọng, giàu cảm xúc, khoảng 3-4 câu.
`;

        let outputText = '';
        if (typeof this.genAI.models?.generateContent === 'function') {
          try {
            const resp = await this.genAI.models.generateContent({
              model: 'gemini-2.5-flash',
              contents: `Yêu cầu của khách hàng: "${input.prompt}"${prefInfo}`,
              config: {
                systemInstruction,
              },
            });
            outputText = resp.text || '';
          } catch (e1) {
            try {
              const resp = await this.genAI.models.generateContent({
                model: 'gemini-2.5-flash-lite',
                contents: `${systemInstruction}\n\nYêu cầu của khách hàng: "${input.prompt}"${prefInfo}`,
              });
              outputText = resp.text || '';
            } catch {
              const resp = await this.genAI.models.generateContent({
                model: 'gemini-1.5-flash',
                contents: `${systemInstruction}\n\nYêu cầu của khách hàng: "${input.prompt}"${prefInfo}`,
              });
              outputText = resp.text || '';
            }
          }
        } else if (typeof this.genAI.interactions?.create === 'function') {
          const interaction = await this.genAI.interactions.create({
            model: 'gemini-3.8-flash',
            input: `${systemInstruction}\n\nYêu cầu của khách hàng: "${input.prompt}"${prefInfo}`,
          });
          outputText = interaction?.output_text || interaction?.text || '';
        }

        if (outputText.trim()) {
          const matched = availableTeas.filter(t => outputText.toLowerCase().includes(t.name.toLowerCase()));
          return {
            recommendation: outputText.trim(),
            recommendedItems: matched.length > 0
              ? matched.map(m => ({ id: m.id, name: m.name, reason: m.tasteDescription || 'Phù hợp với khẩu vị của bạn' }))
              : [{ id: 'prd_oolong_sen_vang', name: 'Trà Ô Long Sen Vàng Tuyết Sơn', reason: 'Dòng trà đặc sắc nhất của VÉRITÉ' }]
          };
        }
      } catch (err) {
        console.warn('Gemini API call failed, using intelligent rule-based sommelier:', err);
      }
    }

    // 3. Fallback Rule-based Sommelier
    const p = (input.prompt || '').toLowerCase();
    const pref = input.preferences || {};

    if (pref.milk === false) {
      if (p.includes('lạnh') || p.includes('mát') || pref.temperature === 'COLD' || pref.caffeine === false) {
        return {
          recommendation: 'Dành cho Quý khách yêu thích sự thanh khiết không dùng sữa, VÉRITÉ trân trọng giới thiệu "Bạch Trà Shan Tuyết Ủ Lạnh 24H". Búp trà cổ thụ Tây Côn Lĩnh chiết xuất lạnh giữ trọn tinh túy tự nhiên, êm dịu và không chứa sữa.',
          recommendedItems: [{ id: 'prd_bach_tra_coldbrew', name: 'Bạch Trà Shan Tuyết Ủ Lạnh 24H', reason: 'Thuần vị trà tự nhiên, không chứa sữa' }]
        };
      }
      return {
        recommendation: 'Lựa chọn thuần trà lý tưởng cho Quý khách là "Trà Ô Long Sen Vàng Tuyết Sơn" (không dùng sữa). Cốt trà ô long sao củi ấm nồng kết hợp hạt sen hấp mộc mang lại cảm giác an yên và trọn vẹn.',
        recommendedItems: [{ id: 'prd_oolong_sen_vang', name: 'Trà Ô Long Sen Vàng Tuyết Sơn', reason: 'Thuần vị trà ô long và hạt sen tươi mộc mạc' }]
      };
    }

    if (pref.caffeine === false || p.includes('ít caffeine') || p.includes('không caffeine') || p.includes('dễ ngủ')) {
      return {
        recommendation: 'Để thư giãn và không ảnh hưởng đến giấc ngủ, "Bạch Trà Shan Tuyết Ủ Lạnh 24H" là sự lựa chọn hoàn hảo nhờ phương pháp ủ lạnh chiết xuất chậm, hàm lượng caffeine thấp và vị ngọt aminic tự nhiên.',
        recommendedItems: [{ id: 'prd_bach_tra_coldbrew', name: 'Bạch Trà Shan Tuyết Ủ Lạnh 24H', reason: 'Ủ lạnh chiết xuất chậm, hàm lượng caffeine rất thấp' }]
      };
    }

    if (pref.milk === true || p.includes('sữa') || p.includes('béo') || p.includes('ngọt')) {
      return {
        recommendation: 'Chào bạn, VÉRITÉ trân trọng gợi ý "Trà Sữa Thiết Quan Âm Nướng Khói". Lá trà Thiết Quan Âm được sao nướng trên than củi, hòa cùng sữa tươi thanh trùng Ba Vì mang đến nốt hương khói ấm áp và hậu vị ngọt sâu lắng.',
        recommendedItems: [{ id: 'prd_thiet_quan_am', name: 'Trà Sữa Thiết Quan Âm Nướng Khói', reason: 'Vị béo ngậy mộc mạc, hương khói gỗ sồi ấm áp' }]
      };
    } else if (pref.temperature === 'HOT' || p.includes('uống nóng') || p.includes('trà nóng') || p.includes('nóng') || p.includes('ấm') || p.includes('mưa') || p.includes('se lạnh') || p.includes('lành lạnh')) {
      return {
        recommendation: 'Trong tiết trời se lạnh hoặc ngày mưa, một ly "Hồng Trà Quế Hoa Mật Mía Ba Đồn" ấm nóng sẽ vỗ về tâm hồn với hương thơm hoa mộc quế hoa dịu dàng và vị ngọt đằm sâu của mật mía tự nhiên.',
        recommendedItems: [{ id: 'prd_hong_tra_que_hoa', name: 'Hồng Trà Quế Hoa Mật Mía Ba Đồn', reason: 'Ấm nóng, hương hoa quế nồng nàn và mật mía Ba Đồn' }]
      };
    } else if (pref.temperature === 'COLD' || p.includes('uống lạnh') || p.includes('đá') || p.includes('mát') || p.includes('tập trung') || p.includes('làm việc') || p.includes('không đường')) {
      return {
        recommendation: 'Một ly "Bạch Trà Shan Tuyết Ủ Lạnh 24H" sẽ là sự lựa chọn lý tưởng. Búp trà cổ thụ Tây Côn Lĩnh được chiết xuất chậm 24 giờ trong nước lạnh, giữ trọn vị ngọt tự nhiên của aminic và hương cỏ sớm tinh khôi giúp tâm trí tỉnh thức.',
        recommendedItems: [{ id: 'prd_bach_tra_coldbrew', name: 'Bạch Trà Shan Tuyết Ủ Lạnh 24H', reason: 'Thanh khiết, ủ lạnh 24 giờ, hậu vị ngọt nguyên bản' }]
      };
    } else {
      return {
        recommendation: 'VÉRITÉ trân trọng giới thiệu "Trà Ô Long Sen Vàng Tuyết Sơn" — tác phẩm signature của chúng tôi. Sự hòa quyện giữa cốt trà ô long nướng dịu nhẹ, hạt sen hấp mộc bùi bùi và lớp kem sen tuyết thanh tao tạo nên trải nghiệm thưởng trà trọn vẹn.',
        recommendedItems: [{ id: 'prd_oolong_sen_vang', name: 'Trà Ô Long Sen Vàng Tuyết Sơn', reason: 'Tuyển tập đặc trưng cân bằng hoàn hảo' }]
      };
    }
  }

  /** AI-powered Customer Care Assistant (Feedback summary & response suggestion) */
  async assistCareCase(input: CareAssistInput): Promise<{
    sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
    summary: string;
    suggestedResponse: string;
    suggestedVoucherCode?: string;
  }> {
    if (this.genAI) {
      try {
        const prompt = `
Bạn là Trợ lý AI Chăm sóc Khách hàng của thương hiệu trà cao cấp VÉRITÉ.
Đánh giá từ khách hàng:
- Tên khách hàng: ${input.customerName || 'Quý khách'}
- Đơn hàng: ${input.orderCode || 'N/A'}
- Số sao: ${input.rating}/5
- Nội dung: "${input.feedbackText}"

Nhiệm vụ:
1. Phân tích cảm xúc (POSITIVE, NEUTRAL, hoặc NEGATIVE).
2. Tóm tắt ngắn gọn vấn đề khách nêu trong 1 câu.
3. Soạn câu phản hồi lịch thiệp, chân thành, thể hiện văn hóa dịch vụ hiếu khách của thương hiệu cao cấp.

Trả về định dạng JSON:
{
  "sentiment": "POSITIVE" | "NEUTRAL" | "NEGATIVE",
  "summary": "...",
  "suggestedResponse": "..."
}
`;
        let text = '';
        if (typeof this.genAI.models?.generateContent === 'function') {
          try {
            const resp = await this.genAI.models.generateContent({
              model: 'gemini-2.5-flash',
              contents: prompt,
              config: { responseMimeType: 'application/json' }
            });
            text = resp.text || '';
          } catch {
            const resp = await this.genAI.models.generateContent({
              model: 'gemini-1.5-flash',
              contents: prompt,
            });
            text = resp.text || '';
          }
        } else if (typeof this.genAI.interactions?.create === 'function') {
          const interaction = await this.genAI.interactions.create({
            model: 'gemini-3.8-flash',
            input: prompt,
          });
          text = interaction?.output_text || interaction?.text || '';
        }
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          try {
            const parsed = JSON.parse(match[0]);
            return {
              sentiment: parsed.sentiment || (input.rating >= 4 ? 'POSITIVE' : 'NEGATIVE'),
              summary: parsed.summary || 'Ý kiến phản hồi từ khách hàng',
              suggestedResponse: parsed.suggestedResponse || 'Cảm ơn quý khách đã gửi phản hồi cho VÉRITÉ.',
              suggestedVoucherCode: input.rating <= 3 ? 'VERITECARE15' : undefined
            };
          } catch (jsonErr) {
            console.warn('Could not parse Gemini JSON response:', jsonErr);
          }
        }
      } catch (err) {
        console.warn('Gemini care assist failed, using fallback:', err);
      }
    }

    const isPositive = input.rating >= 4;
    return {
      sentiment: isPositive ? 'POSITIVE' : input.rating === 3 ? 'NEUTRAL' : 'NEGATIVE',
      summary: isPositive ? 'Khách hàng hài lòng về chất lượng đồ uống' : 'Khách hàng có trải nghiệm chưa hài lòng, cần liên hệ giải thích/chăm sóc',
      suggestedResponse: isPositive
        ? `Kính gửi ${input.customerName || 'Quý khách'}, VÉRITÉ chân thành cảm ơn những chia sẻ quý báu của bạn. Sự hài lòng của bạn là nguồn cảm hứng lớn nhất để đội ngũ nghệ nhân không ngừng hoàn thiện từng tách trà mộc.`
        : `Kính gửi ${input.customerName || 'Quý khách'}, VÉRITÉ rất tiếc vì trải nghiệm của bạn chưa thực sự trọn vẹn. Chúng tôi đã ghi nhận phản hồi và muốn gửi tặng bạn mã ưu đãi đặc quyền cho lần ghé thăm tiếp theo.`,
      suggestedVoucherCode: !isPositive ? 'VERITECARE15' : undefined
    };
  }

  /** AI-powered Backoffice Settings Generator */
  async generateSettingsDraft(input: GenerateSettingsDraftInput): Promise<SettingsDraftResult> {
    const prompt = input.prompt || 'Trà đạo thủ công cao cấp Swiss Modern Luxury';
    const style = input.themeStyle || 'luxury';

    if (this.genAI) {
      try {
        const systemInstruction = `
Bạn là Giám đốc Thương hiệu và Kiến trúc sư Hệ thống E-Commerce cao cấp của VÉRITÉ Haute Théologie.
Nhiệm vụ: Dựa trên mô tả/ý tưởng của người quản trị, hãy thiết lập một bộ cấu hình đề xuất hoàn chỉnh cho website và cửa hàng.
Định dạng trả về duy nhất là JSON thuần túy (không kèm markdown ngoài block json nếu dùng responseMimeType), cấu trúc:
{
  "displayName": "Tên thương hiệu & chi nhánh gợi ý",
  "tagline": "Khẩu hiệu thương hiệu ngắn gọn, sang trọng",
  "announcementBanner": {
    "enabled": true,
    "text": "Nội dung thanh thông báo đầu trang (khuyến mãi, sự kiện)",
    "linkUrl": "/#menu"
  },
  "accentColor": "#1B3B2B" (hoặc mã màu hex phù hợp: xanh thông Swiss Pine #1B3B2B, vàng kim Amber #C5A880, than củi Charcoal #222222),
  "seo": {
    "metaTitle": "Tiêu đề SEO tối ưu (dưới 65 ký tự)",
    "metaDescription": "Mô tả SEO thu hút, sang trọng (dưới 155 ký tự)",
    "keywords": ["từ khóa 1", "từ khóa 2", "từ khóa 3", "từ khóa 4"]
  },
  "delivery": {
    "deliveryFeeVnd": 15000,
    "freeDeliveryThresholdVnd": 150000,
    "estimatedPrepMinutes": 15,
    "deliveryRadiusKm": 5.0
  },
  "aiConfig": {
    "model": "gemini-3.8-flash",
    "tone": "Swiss Luxury & Tinh Tế",
    "systemInstructionSnippet": "Chỉ dẫn phong cách phục vụ cho AI Sommelier"
  },
  "policySnippet": "Tóm tắt cam kết chất lượng hoặc chính sách đổi trả"
}
`;
        let outputText = '';
        if (typeof this.genAI.models?.generateContent === 'function') {
          try {
            const resp = await this.genAI.models.generateContent({
              model: 'gemini-3.8-flash',
              contents: `Ý tưởng cấu hình từ Quản trị viên: "${prompt}" (Phong cách: ${style})`,
              config: {
                systemInstruction,
                responseMimeType: 'application/json'
              }
            });
            outputText = resp.text || '';
          } catch {
            const resp = await this.genAI.models.generateContent({
              model: 'gemini-3.5-flash-lite',
              contents: `${systemInstruction}\n\nÝ tưởng cấu hình: "${prompt}" (Phong cách: ${style})`,
            });
            outputText = resp.text || '';
          }
        } else if (typeof this.genAI.interactions?.create === 'function') {
          const interaction = await this.genAI.interactions.create({
            model: 'gemini-3.8-flash',
            input: `${systemInstruction}\n\nÝ tưởng cấu hình: "${prompt}" (Phong cách: ${style})`,
          });
          outputText = interaction?.output_text || interaction?.text || '';
        }

        const match = outputText.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          return parsed as SettingsDraftResult;
        }
      } catch (err) {
        console.warn('Gemini settings draft generation failed, using intelligent rule fallback:', err);
      }
    }

    // Fallback: Intelligent heuristic generation based on prompt keywords
    const p = prompt.toLowerCase();
    const isPromo = p.includes('khai trương') || p.includes('ưu đãi') || p.includes('freeship') || p.includes('giảm giá');
    const isZen = p.includes('zen') || p.includes('mộc') || p.includes('tĩnh lặng') || p.includes('thiền');
    const isThaoDien = p.includes('thảo điền') || p.includes('quận 2');

    return {
      displayName: isThaoDien ? 'VÉRITÉ Haute Théologie · Thảo Điền' : 'VÉRITÉ Haute Théologie · Flagship',
      tagline: isZen ? 'Tinh hoa trà mộc · Tĩnh lặng trong từng nhịp thở' : 'Đỉnh cao nghệ thuật trà thủ công Swiss Modern Luxury',
      announcementBanner: {
        enabled: true,
        text: isPromo
          ? '✨ Đặc quyền Khai trương: Miễn phí giao hàng cho đơn từ 120.000 ₫ · Tặng kèm quà lưu niệm thủ công'
          : '🍃 Chào mừng bạn đến với VÉRITÉ — Trải nghiệm bộ sưu tập Bạch Trà Shan Tuyết cổ thụ 2026',
        linkUrl: '/#menu'
      },
      accentColor: isZen ? '#2C4A3E' : '#1B3B2B',
      seo: {
        metaTitle: isThaoDien ? 'VÉRITÉ Thảo Điền · Không Gian Trà Đạo Thượng Hạng' : 'VÉRITÉ Haute Théologie · Trà Thủ Công Cao Cấp',
        metaDescription: 'Khám phá thế giới trà thượng hạng tuyển chọn từ vùng thổ nhưỡng Tây Côn Lĩnh kết hợp chuẩn mực ẩm thực Swiss Modern Luxury.',
        keywords: ['trà cao cấp', 'bạch trà shan tuyết', 'ô long sen vàng', 'vérité', 'swiss luxury tea']
      },
      delivery: {
        deliveryFeeVnd: isPromo ? 10000 : 15000,
        freeDeliveryThresholdVnd: isPromo ? 120000 : 150000,
        estimatedPrepMinutes: 12,
        deliveryRadiusKm: 6.5
      },
      aiConfig: {
        model: 'gemini-3.8-flash',
        tone: 'Swiss Luxury & Nhã Nhặn',
        systemInstructionSnippet: 'Tư vấn trà dựa trên thổ nhưỡng (terroir) và nốt vị tự nhiên, đối thoại trang nhã và thấu cảm.'
      },
      policySnippet: 'Cam kết 100% lá trà hữu cơ vụ xuân. Miễn phí đổi ly mới trong vòng 30 phút nếu hương vị không đạt chuẩn cam kết.'
    };
  }
}
