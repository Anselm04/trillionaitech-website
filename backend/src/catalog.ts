export type ProductId =
  | 'ai-business-starter'
  | 'content-marketing-planner'
  | 'digital-business-bundle';

export interface CatalogProduct {
  id: ProductId;
  name: string;
  description: string;
  displayPriceNzd: number;
  stripePriceEnv: string;
}

export const catalog: Record<ProductId, CatalogProduct> = {
  'ai-business-starter': {
    id: 'ai-business-starter',
    name: 'AI Business Starter Kit',
    description:
      'A practical workbook and planning system for turning an idea into a structured online business.',
    displayPriceNzd: 29,
    stripePriceEnv: 'STRIPE_PRICE_AI_BUSINESS_STARTER',
  },
  'content-marketing-planner': {
    id: 'content-marketing-planner',
    name: '30-Day AI Content & Marketing Planner',
    description:
      'A practical 30-day content, campaign and performance planning system.',
    displayPriceNzd: 19,
    stripePriceEnv: 'STRIPE_PRICE_CONTENT_PLANNER',
  },
  'digital-business-bundle': {
    id: 'digital-business-bundle',
    name: 'TrillionAi Digital Business Bundle',
    description:
      'The complete starter bundle with business planning, content systems and launch resources.',
    displayPriceNzd: 69,
    stripePriceEnv: 'STRIPE_PRICE_DIGITAL_BUSINESS_BUNDLE',
  },
};
