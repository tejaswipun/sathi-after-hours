import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'brains');
const core = fs.readFileSync(path.join(dir, 'core.md'), 'utf8');
const verticals = {};
for (const f of fs.readdirSync(path.join(dir, 'verticals'))) {
  if (f.endsWith('.md') && !f.startsWith('_')) verticals[f.replace('.md', '')] = fs.readFileSync(path.join(dir, 'verticals', f), 'utf8');
}

const val = (v) => (v && String(v).trim() ? String(v).trim() : 'Not provided');

export function buildSystem(client, learned = []) {
  const profile = [
    `Business name: ${client.business_name}`,
    `Services / treks: ${val(client.services)}`,
    `Pricing: ${val(client.pricing)}`,
    `Location: ${val(client.location)}`,
    `Hours: ${val(client.hours)}`,
    `Payment methods: ${val(client.payment)}`,
    `Cancellation / refund: ${val(client.cancellation)}`,
    `Team WhatsApp / phone: ${val(client.whatsapp)}`,
    `Extra info from the owner:\n${val(client.brain_dump)}`,
  ].join('\n');

  const learnedText = learned.length ? learned.map((l) => `Q: ${l.question}\nA: ${l.answer}`).join('\n\n') : 'None yet';
  const vertical = verticals[client.vertical] || verticals.generic || verticals.trekking || '';
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kathmandu' });

  const vars = {
    assistant_name: client.assistant_name || 'Sathi',
    business_name: client.business_name,
    vertical_brain: vertical,
    profile,
    learned_answers: learnedText,
    today,
  };
  // single pass: inserted values are never re-scanned for placeholders
  return core.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}

// The system prompt is identical for every turn of a client's conversation, so it is the
// cheapest thing we can cache. Cached input reads cost ~10% of normal input price.
// Below the provider's minimum cacheable length this is silently ignored — never an error.
export function buildSystemBlocks(client, learned = []) {
  return [{ type: 'text', text: buildSystem(client, learned), cache_control: { type: 'ephemeral' } }];
}

export const tools = [
  {
    name: 'save_lead',
    description:
      'Save the customer as a lead and notify the business team. Call once you have the customer name AND at least a phone/WhatsApp number or email. Call again if they later give more details.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        phone: { type: 'string', description: 'Phone or WhatsApp with country code' },
        email: { type: 'string' },
        country: { type: 'string' },
        service: { type: 'string', description: 'Trek / package / service they are interested in' },
        preferred_dates: { type: 'string' },
        group_size: { type: 'string' },
        notes: { type: 'string', description: 'Anything else useful for the team' },
      },
      required: ['name'],
    },
  },
  {
    name: 'flag_unanswered',
    description:
      "Record a customer question you could not answer from the business profile or learned answers, so the owner can answer it. Use the customer's own words.",
    input_schema: { type: 'object', properties: { question: { type: 'string' } }, required: ['question'] },
  },
];
