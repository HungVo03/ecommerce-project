import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { AiService } from './ai.service';
import { CatalogRepository } from '../catalog/catalog.repository';

// Mock catalog repository
const mockCatalogRepo = {
  listPublicMenu: async () => ({
    items: [
      { id: 'prd_oolong_sen_vang', name: 'Trà Ô Long Sen Vàng Tuyết Sơn', tasteDescription: 'Sen tuyết bùi béo', fromPrice: 63000, available: true },
      { id: 'prd_thiet_quan_am', name: 'Trà Sữa Thiết Quan Âm Nướng Khói', tasteDescription: 'Khói gỗ sồi đậm đà', fromPrice: 58000, available: true },
      { id: 'prd_bach_tra_coldbrew', name: 'Bạch Trà Shan Tuyết Ủ Lạnh 24H', tasteDescription: 'Thanh mát ủ lạnh', fromPrice: 68000, available: true },
    ]
  })
} as unknown as CatalogRepository;

test('recommendTea provides milk tea recommendation when customer asks for milk/sweetness', async () => {
  const service = new AiService(mockCatalogRepo);
  const result = await service.recommendTea({ prompt: 'Tôi thích trà sữa béo ngậy' });

  assert.ok(result.recommendation.includes('Trà Sữa Thiết Quan Âm Nướng Khói'));
  assert.equal(result.recommendedItems.length, 1);
  assert.equal(result.recommendedItems[0].id, 'prd_thiet_quan_am');
  assert.equal(result.recommendedItems[0].name, 'Trà Sữa Thiết Quan Âm Nướng Khói');
});

test('recommendTea provides cold brew recommendation for refreshing / working', async () => {
  const service = new AiService(mockCatalogRepo);
  const result = await service.recommendTea({ prompt: 'Một ly trà mát lạnh giúp tập trung làm việc' });

  assert.ok(result.recommendation.includes('Bạch Trà Shan Tuyết Ủ Lạnh 24H'));
  assert.equal(result.recommendedItems[0].id, 'prd_bach_tra_coldbrew');
});

test('recommendTea defaults to signature Oolong Sen Vang', async () => {
  const service = new AiService(mockCatalogRepo);
  const result = await service.recommendTea({ prompt: 'Món trà đặc trưng của quán là gì?' });

  assert.ok(result.recommendation.includes('Trà Ô Long Sen Vàng Tuyết Sơn'));
  assert.equal(result.recommendedItems[0].id, 'prd_oolong_sen_vang');
});

test('assistCareCase generates courteous appreciation for positive feedback (rating 5)', async () => {
  const service = new AiService(mockCatalogRepo);
  const result = await service.assistCareCase({
    customerName: 'Chị Mai',
    orderCode: 'VRT-8899',
    rating: 5,
    feedbackText: 'Trà ô long sen vàng rất thơm và thanh, kem béo vừa vặn!'
  });

  assert.equal(result.sentiment, 'POSITIVE');
  assert.ok(result.suggestedResponse.includes('Chị Mai'));
  assert.ok(result.suggestedResponse.includes('VÉRITÉ'));
  assert.equal(result.suggestedVoucherCode, undefined);
});

test('assistCareCase handles negative feedback (rating 2) with compensation voucher', async () => {
  const service = new AiService(mockCatalogRepo);
  const result = await service.assistCareCase({
    customerName: 'Anh Tuấn',
    orderCode: 'VRT-1234',
    rating: 2,
    feedbackText: 'Giao hàng hơi chậm, đá tan nhiều làm nhạt vị trà.'
  });

  assert.equal(result.sentiment, 'NEGATIVE');
  assert.ok(result.suggestedResponse.includes('Anh Tuấn'));
  assert.equal(result.suggestedVoucherCode, 'VERITECARE15');
});

test('assistCareCase works with mock Gemini GenAI generating valid JSON', async () => {
  const service = new AiService(mockCatalogRepo);
  // Inject mock GenAI
  (service as any).genAI = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          sentiment: 'POSITIVE',
          summary: 'Khách hàng khen ngợi hương vị trà mộc',
          suggestedResponse: 'Kính gửi Quý khách, VÉRITÉ chân thành cảm ơn đánh giá tuyệt vời từ bạn!'
        })
      })
    }
  };

  const result = await service.assistCareCase({
    customerName: 'Hoàng Yến',
    rating: 5,
    feedbackText: 'Vị trà rất đặc biệt, đúng chất nghệ nhân.'
  });

  assert.equal(result.sentiment, 'POSITIVE');
  assert.equal(result.summary, 'Khách hàng khen ngợi hương vị trà mộc');
  assert.ok(result.suggestedResponse.includes('VÉRITÉ chân thành cảm ơn'));
});

test('recommendTea respects lactose-free preference (milk: false)', async () => {
  const service = new AiService(mockCatalogRepo);
  const result = await service.recommendTea({
    prompt: 'Tôi muốn ly trà thơm ngon',
    preferences: { milk: false }
  });

  assert.notEqual(result.recommendedItems[0].id, 'prd_thiet_quan_am');
  assert.ok(result.recommendation.includes('không dùng sữa'));
});

test('recommendTea respects low caffeine preference (caffeine: false)', async () => {
  const service = new AiService(mockCatalogRepo);
  const result = await service.recommendTea({
    prompt: 'Muốn uống trà buổi tối',
    preferences: { caffeine: false }
  });

  assert.equal(result.recommendedItems[0].id, 'prd_bach_tra_coldbrew');
  assert.ok(result.recommendation.includes('giấc ngủ'));
});

test('recommendTea respects hot beverage preference (temperature: HOT)', async () => {
  const service = new AiService(mockCatalogRepo);
  const result = await service.recommendTea({
    prompt: 'Hôm nay trời mưa lành lạnh',
    preferences: { temperature: 'HOT' }
  });

  assert.equal(result.recommendedItems[0].id, 'prd_hong_tra_que_hoa');
  assert.ok(result.recommendation.includes('ấm nóng'));
});

test('generateSettingsDraft returns structured settings draft with rule fallback', async () => {
  const service = new AiService(mockCatalogRepo);
  const result = await service.generateSettingsDraft({
    prompt: 'Khai trương chi nhánh Thảo Điền, freeship đơn từ 100k, trà mộc thanh khiết phong cách Zen'
  });

  assert.ok(result.displayName);
  assert.ok(result.tagline);
  assert.ok(result.announcementBanner);
  assert.equal(result.announcementBanner.enabled, true);
  assert.ok(result.seo);
  assert.ok(result.seo.metaTitle.length > 0);
  assert.ok(result.delivery);
  assert.ok(result.delivery.deliveryFeeVnd >= 0);
  assert.ok(result.aiConfig);
  assert.equal(result.aiConfig.model, 'gemini-3.8-flash');
});

test('generateSettingsDraft uses Gemini GenAI response when client is configured', async () => {
  const service = new AiService(mockCatalogRepo);
  (service as any).genAI = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          displayName: 'VÉRITÉ Haute Théologie · Pasteur Flagship',
          tagline: 'Đỉnh cao nghệ thuật trà mộc',
          announcementBanner: { enabled: true, text: 'Ưu đãi mùa lễ hội', linkUrl: '/#menu' },
          accentColor: '#1B3B2B',
          seo: {
            metaTitle: 'VÉRITÉ · Trà Đạo Thượng Hạng',
            metaDescription: 'Thương hiệu trà mộc tinh tế',
            keywords: ['tra dao', 'verite']
          },
          delivery: { deliveryFeeVnd: 15000, freeDeliveryThresholdVnd: 150000, estimatedPrepMinutes: 15, deliveryRadiusKm: 5 },
          aiConfig: { model: 'gemini-3.8-flash', tone: 'Swiss Luxury', systemInstructionSnippet: 'Tư vấn tận tâm' },
          policySnippet: 'Bảo đảm 100% trà organic'
        })
      })
    }
  };

  const result = await service.generateSettingsDraft({ prompt: 'Cấu hình chuẩn flagship' });
  assert.equal(result.displayName, 'VÉRITÉ Haute Théologie · Pasteur Flagship');
  assert.equal(result.accentColor, '#1B3B2B');
  assert.equal(result.aiConfig?.model, 'gemini-3.8-flash');
});
