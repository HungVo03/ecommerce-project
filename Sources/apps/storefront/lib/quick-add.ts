import { apiRequest } from './api';
import type { CartItem, MenuItem, ModifierGroup, ModifierOption } from '../types';

function pickDefaultOptions(group: ModifierGroup): ModifierOption[] {
  const available = group.options.filter(o => o.available !== false);
  if (available.length === 0) return [];
  const chosen: ModifierOption[] = [];

  const preferred =
    available.find(o => o.isDefault) ||
    available.find(o => /50%|chuẩn/i.test(o.name)) ||
    available[0];

  if (group.minSelections > 0 && preferred) {
    chosen.push(preferred);
    for (const opt of available) {
      if (chosen.length >= group.minSelections) break;
      if (!chosen.some(c => c.id === opt.id)) chosen.push(opt);
    }
  }
  return chosen;
}

export async function buildQuickCartItem(
  item: MenuItem,
  quantity = 1
): Promise<CartItem | null> {
  if (!item.available) return null;

  let detailed = item;
  const needsDetailFetch =
    item.slug &&
    (!Array.isArray(item.variants) ||
      item.variants.length === 0 ||
      !Array.isArray(item.modifierGroups));

  if (needsDetailFetch) {
    try {
      const res = await apiRequest<{
        id?: string;
        variants?: MenuItem['variants'];
        modifierGroups?: MenuItem['modifierGroups'];
      }>(`/api/v1/menu/${encodeURIComponent(item.slug)}`);
      if (res.ok && res.data) {
        detailed = {
          ...item,
          variants: Array.isArray(res.data.variants) && res.data.variants.length > 0
            ? res.data.variants
            : item.variants,
          modifierGroups: Array.isArray(res.data.modifierGroups)
            ? res.data.modifierGroups
            : item.modifierGroups,
        };
      }
    } catch {
      // Fallback to item data already in memory
    }
  }

  const variants = detailed.variants || [];
  const chosenVariant =
    variants.find(v => v.available !== false && /m/i.test(v.name)) ||
    variants.find(v => v.available !== false) ||
    variants[0];

  const variantId = chosenVariant?.id || 'var_m';
  const variantPrice = chosenVariant?.price ?? detailed.fromPrice;
  const sizeCode: 'M' | 'L' = chosenVariant && /l\b|700/i.test(chosenVariant.name) ? 'L' : 'M';

  const groups = detailed.modifierGroups || [];
  const sugarGroup = groups.find(g => /ngọt|đường|sugar/i.test(g.name));
  const iceGroup = groups.find(g => g !== sugarGroup && /đá|ice|nhiệt/i.test(g.name));

  const sugarChosen = sugarGroup ? pickDefaultOptions(sugarGroup) : [];
  const iceChosen = iceGroup ? pickDefaultOptions(iceGroup) : [];
  const otherChosen = groups
    .filter(g => g !== sugarGroup && g !== iceGroup)
    .flatMap(pickDefaultOptions);

  const allChosen = [...sugarChosen, ...iceChosen, ...otherChosen];
  const optionIds = allChosen.map(o => o.id);
  const surchargeTotal = allChosen.reduce((sum, o) => sum + (o.surcharge || 0), 0);

  return {
    id: `${detailed.id}_${variantId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    productId: detailed.id,
    variantId,
    optionIds,
    name: detailed.name,
    imageUrl: detailed.imageUrl,
    basePrice: detailed.fromPrice,
    unitPrice: variantPrice + surchargeTotal,
    quantity,
    customization: {
      size: sizeCode,
      variantId,
      sizePriceDelta: variantPrice - detailed.fromPrice,
      sugar:
        (sugarChosen[0]?.name || '50%')
          .replace(/\s*\(.*?\)/g, '')
          .replace(/\s*đường/gi, '')
          .trim() || '50%',
      ice: (iceChosen[0]?.name || '50% Đá').replace(/\s*\(.*?\)/g, '').trim(),
      toppings: otherChosen.map(o => ({ name: o.name, price: o.surcharge || 0, optionId: o.id })),
      optionIds,
    },
  };
}
