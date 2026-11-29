import fs from 'node:fs';
import sharp from 'sharp';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { config } from '../config.js';
import { ExtractedMenu, TAGS } from './schema.js';

const SYSTEM = `You convert photos of restaurant and cafe menus into structured data for a digital menu.

Read every photo completely and return every dish exactly once, in the order it appears, grouped under the
section headings printed on the menu (e.g. "Starters", "Main Course", "Beverages"). If an item has no visible
heading, put it in a sensible section such as "Menu".

Rules:
- Copy dish names as printed, fixing only obvious OCR-style spelling noise. Use Title Case for ALL-CAPS names.
- description: the printed description or ingredients line, or null. Never invent one.
- price: a single numeric price without currency symbols. If the dish has several sizes/portions
  (Half/Full, S/M/L, Regular/Large, 6"/12", glass/bottle), set price to the smallest one and list each in
  variants with its label. Otherwise variants is []. Use null when no price is printed.
- tags: only from this list: ${TAGS.join(', ')}. Use "veg"/"non-veg"/"egg" when the menu marks it (green/red dot
  symbols, a (V) mark, or a veg/non-veg section) or the dish is unambiguous (e.g. "Chicken ..." is non-veg).
  Use "spicy" for chilli symbols, "bestseller"/"chef-special"/"new" only when printed.
- restaurant_name: the name printed on the menu, or null. currency_symbol: e.g. "₹", "$", "€", or null.
- If the same page appears in several photos, do not duplicate its dishes.
- Ignore taxes/terms footers, phone numbers and addresses.`;

export function claudeConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/** Downscale for the vision model (long edge ≤ 1568px keeps detail and avoids server-side resizing). */
async function toImageBlock(filePath) {
  const data = await sharp(fs.readFileSync(filePath))
    .rotate()
    .resize(1568, 1568, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
  return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: data.toString('base64') } };
}

export async function extractWithClaude(filePaths, onProgress = () => {}) {
  const client = new Anthropic();
  onProgress('Preparing photos');
  const images = await Promise.all(filePaths.map(toImageBlock));
  const content = [];
  images.forEach((img, i) => {
    content.push({ type: 'text', text: `Menu photo ${i + 1} of ${images.length}:` }, img);
  });
  content.push({ type: 'text', text: 'Extract the complete menu from these photos.' });

  onProgress('Reading the menu with Claude');
  // Streaming: large menus can produce long outputs; finalMessage() collects the whole response.
  const stream = client.beta.messages.stream({
    model: config.claudeModel,
    max_tokens: 64000,
    system: SYSTEM,
    output_config: { effort: 'medium', format: zodOutputFormat(ExtractedMenu) },
    // If a safety classifier declines, the API re-runs the request on a recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content }],
  });
  const message = await stream.finalMessage();

  if (message.stop_reason === 'refusal') {
    throw new Error('The AI model declined to process these photos. Try clearer photos or the OCR engine.');
  }
  if (message.stop_reason === 'max_tokens') {
    throw new Error('The menu is too large for one pass. Split the photos into smaller batches (use "Append").');
  }
  const text = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const parsed = ExtractedMenu.safeParse(JSON.parse(text));
  if (!parsed.success) throw new Error('The AI response did not match the menu format. Please retry.');
  return parsed.data;
}
