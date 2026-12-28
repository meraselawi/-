import OpenAI from 'openai';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const voiceWords = {
  ar: {
    happy: 'سَعِيد',
    sad: 'حَزِين',
    angry: 'غَاضِب',
    scared: 'خَائِف',
    tired: 'تَعْبَان',
    shy: 'خَجُول',
    surprised: 'مُتَفَاجِئ',
    hungry: 'جَائِع',
  },
  en: {
    happy: 'Happy',
    sad: 'Sad',
    angry: 'Angry',
    scared: 'Scared',
    tired: 'Tired',
    shy: 'Shy',
    surprised: 'Surprised',
    hungry: 'Hungry',
  },
};

if (!process.env.AI_INTEGRATIONS_OPENAI_BASE_URL || !process.env.AI_INTEGRATIONS_OPENAI_API_KEY) {
  throw new Error('The Replit OpenAI integration is required to generate emotion voices.');
}

const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  timeout: 90_000,
});
const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../artifacts/feelings-match-game/public/emotions');
const only = process.argv[2];
const entries = Object.entries(voiceWords).flatMap(([locale, words]) =>
  Object.entries(words).map(([id, word]) => ({ locale, id, word })),
).filter(({ id, locale }) => !only || `${locale}/${id}` === only);

if (!entries.length) throw new Error('No matching emotion. Use an argument such as ar/happy.');

for (const { locale, id, word } of entries) {
  const response = await openai.chat.completions.create({
    model: 'gpt-audio',
    modalities: ['text', 'audio'],
    audio: { voice: 'shimmer', format: 'wav' },
    messages: [
      {
        role: 'system',
         content: locale === 'ar'
           ? 'أنت متحدثة عربية فصيحة تسجلين كلمة واحدة للطفل. انطقي الكلمة العربية التالية فقط بوضوح وبنبرة هادئة وودودة. لا تقولي جملة ولا تضيفي كلمات أو موسيقى أو مؤثرات.'
           : 'You are creating a calm, friendly audio label for a children’s feelings game. Pronounce only the one English word supplied. Speak clearly and gently at an unhurried pace. No extra words, music, or sounds.',
      },
      { role: 'user', content: word },
    ],
  });
  const data = response.choices[0]?.message?.audio?.data;
  if (!data) throw new Error(`The audio model returned no voice for ${locale}/${id}`);
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length < 44 || bytes.toString('ascii', 0, 4) !== 'RIFF') {
    throw new Error(`The audio model returned an invalid WAV for ${locale}/${id}`);
  }
  const directory = resolve(root, locale);
  await mkdir(directory, { recursive: true });
  await writeFile(resolve(directory, `${id}.wav`), bytes);
   console.log(`Created ${locale}/${id}.wav (${bytes.length} bytes; model transcript: ${response.choices[0]?.message?.audio?.transcript || 'unavailable'})`);
}