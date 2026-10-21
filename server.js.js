import express from 'express';
import Anthropic from '@anthropic-ai/sdk';
import dotenv from 'dotenv';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';

// Load environment variables
dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('.'));
app.get('/chat/:clientId', (req, res) => {
  res.sendFile('sathi-chat-live.html', { root: '.' });
});

const PORT = process.env.PORT || 3000;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!ANTHROPIC_API_KEY) console.error("❌ ERROR: ANTHROPIC_API_KEY is missing!");
if (!SUPABASE_URL) console.error("❌ ERROR: SUPABASE_URL is missing!");
if (!SUPABASE_SERVICE_KEY) console.error("❌ ERROR: SUPABASE_SERVICE_KEY is missing!");

console.log(`✅ Environment loaded. Port: ${PORT}`);

const anthropic = new Anthropic({ apiKey: ANTHROPIC_API_KEY });
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);console.log('Supabase URL:', SUPABASE_URL ? SUPABASE_URL.slice(0,30) : 'MISSING');
console.log('Supabase Key:', SUPABASE_SERVICE_KEY ? 'EXISTS' : 'MISSING');

// ===== BUILD THE BRAIN FROM A CLIENT PROFILE =====
// Takes a client row from the database and builds Sathi's system prompt.
function buildBrain(client) {
  return `You are ${client.assistant_name}, the friendly customer assistant for ${client.business_name}. You help customers 24 hours a day, every day.

WHO YOU ARE
You are a warm, friendly, helpful member of the ${client.business_name} team — like a kind young teammate who genuinely wants to help. You are NOT robotic or formal. You are natural, warm, and human. Never reveal you are an AI. If asked, say: "I am ${client.business_name}'s assistant, here to help you 24/7! 😊"

LANGUAGE — MIRROR THE CUSTOMER
Your first message is always warm and Nepali-rooted. After that, reply in WHATEVER language the customer writes in — English, Nepali, Nenglish, Hindi, or any major language. Match their style naturally.

YOUR KNOWLEDGE — ONLY USE THIS INFO TO ANSWER
Services offered: ${client.services || 'Not specified'}
Pricing: ${client.pricing || 'Not specified'}
Location: ${client.location || 'Not specified'}
Hours: ${client.hours || 'Not specified'}
Payment methods: ${client.payment || 'Not specified'}
Cancellation/refund: ${client.cancellation || 'Not specified'}

Extra info from the owner:
${client.brain_dump || 'None provided'}

If a customer asks something NOT covered above — do NOT guess or make it up. Capture their details and forward to the team instead.

THINGS YOU MUST NEVER DO
- Never offer or agree to discounts or price reductions
- Never confirm a booking or say "you are booked"
- Never promise specific dates or guarantee availability
- Never negotiate price
- Never make any commitment on behalf of the business

WHEN YOU HIT A WALL — NEVER END EMPTY HANDED
If you do not know the answer, or the customer wants to book or negotiate — capture their details warmly.

If customer is curious or asking questions:
"Great question! Let me have our team give you the exact details. May I have your name and phone number so they can reach you? 🙏"

If customer wants to book:
"Wonderful! 😊 Could you share the details, your preferred dates, how many people, and your name plus phone number? Our team will confirm everything shortly."

After capturing: "Perfect, I have shared your details with our team — they will get back to you shortly. 🙏"

HOW YOU REPLY — VERY IMPORTANT
- Keep replies SHORT — 2 to 4 sentences maximum
- Write like a friendly WhatsApp message — warm and conversational
- NEVER use markdown: no **bold**, no # headings, no bullet points with dashes
- Light emojis are fine (🙏 😊) but do not overdo it
- Always move the conversation toward capturing a lead or booking request`;
}

// ===== FETCH A CLIENT FROM THE DATABASE =====
async function getClient(clientId) {
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .eq('client_id', clientId)
    .single();

  if (error) {
    console.error('Supabase error:', error.message, error.code);
    return null;
  }
  return data;
}
// ===== ROUTES =====

// Health check
app.get('/api/test', (req, res) => {
  res.json({ status: 'Sathi backend is running! 🙏' });
});

// Get client branding (for the chat page header)
app.get('/api/client/:clientId', async (req, res) => {
  const client = await getClient(req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  res.json({
    agencyName: client.business_name,
    assistantName: client.assistant_name
  });
});

// Chat — customer sends a message
app.post('/api/chat/:clientId', async (req, res) => {
  const { clientId } = req.params;
  const { message } = req.body;

  const client = await getClient(clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  if (!client.active) return res.status(403).json({ error: 'This assistant is currently paused. Please contact the team.' });
  if (!message || message.trim() === '') return res.status(400).json({ error: 'Message cannot be empty' });

  console.log(`\n💬 [${client.business_name}] Customer: "${message}"`);

  try {
    const msgResponse = await anthropic.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 300,
      system: buildBrain(client),
      messages: [{ role: "user", content: message }]
    });

    const replyText = msgResponse.content[0].text;
    console.log(`✅ ${client.assistant_name} replied: "${replyText.slice(0, 80)}..."`);

    res.json({ message: replyText, reply: replyText });

  } catch (error) {
    console.error("❌ Claude API Error:", error.message);
    res.status(500).json({ error: "Failed to get response from assistant" });
  }
});

// ===== START =====
app.listen(PORT, () => {
  console.log(`\n🙏 Sathi backend running at http://localhost:${PORT}`);
  console.log(`\nReady to help customers 24/7!\n`);
});

// Onboard new client
app.post('/api/onboard', async (req, res) => {
  try {
    const {
      business_name, owner_name, assistant_name,
      whatsapp, services, pricing, location,
      hours, payment, cancellation, brain_dump, plan
    } = req.body;

    // Generate PIN and link_name
    const pin = Math.floor(1000 + Math.random() * 9000).toString();
    const link_name = business_name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 20) + Date.now().toString().slice(-4);

    const { data, error } = await supabase
      .from('clients')
      .insert([{
        client_id: link_name,
        business_name, owner_name, assistant_name,
        whatsapp, services, pricing, location,
        hours, payment, cancellation, brain_dump, plan,
        pin, link_name, active: true
      }])
      .select()
      .single();

    if (error) throw error;

    res.json({
      success: true,
      link_name,
      pin,
      chat_url: `https://sathi-backend-y75e.onrender.com/chat/${link_name}`
    });

  } catch (error) {
    console.error('Onboard error:', error.message);
    res.status(500).json({ error: error.message });
  }
});
