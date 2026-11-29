/** Selects only contact information intended for the public website. */
export function publicSettings(settings: Record<string, unknown>) {
  const config = settings.customConfig && typeof settings.customConfig === 'object' && !Array.isArray(settings.customConfig)
    ? settings.customConfig as Record<string, unknown> : {};
  return {
    displayName: typeof settings.displayName === 'string' ? settings.displayName : '',
    hotline: typeof settings.hotline === 'string' ? settings.hotline : '',
    address: typeof config.address === 'string' ? config.address : '',
    deliveryFeeVnd: typeof settings.deliveryFeeVnd === 'number' ? settings.deliveryFeeVnd : 0,
    freeDeliveryThreshold: Number.isSafeInteger(config.freeDeliveryThreshold) && Number(config.freeDeliveryThreshold) >= 0 ? Number(config.freeDeliveryThreshold) : null,
    pickupEnabled: settings.pickupEnabled === true,
    deliveryEnabled: settings.deliveryEnabled === true,
    hours: Array.isArray(settings.hours) ? settings.hours.filter((value: unknown) => value !== null && typeof value === 'object' && !Array.isArray(value)).map((value: unknown) => {
      const day = value as Record<string, unknown>;
      return { dayOfWeek: day.dayOfWeek, opensAt: day.opensAt, closesAt: day.closesAt };
    }).filter(day => Number.isInteger(day.dayOfWeek) && typeof day.opensAt === 'string' && typeof day.closesAt === 'string') : [],
  };
}
