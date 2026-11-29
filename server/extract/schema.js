import { z } from 'zod';

export const TAGS = ['veg', 'non-veg', 'egg', 'vegan', 'spicy', 'jain', 'bestseller', 'chef-special', 'new'];

/** The structure every extractor (Claude, OCR) must produce. */
export const ExtractedMenu = z.object({
  restaurant_name: z.string().nullable(),
  currency_symbol: z.string().nullable(),
  categories: z.array(
    z.object({
      name: z.string(),
      items: z.array(
        z.object({
          name: z.string(),
          description: z.string().nullable(),
          price: z.number().nullable(),
          variants: z.array(z.object({ label: z.string(), price: z.number() })),
          tags: z.array(z.enum(TAGS)),
        }),
      ),
    }),
  ),
});
