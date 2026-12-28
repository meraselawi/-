import { speechToText } from '../../lib/integrations-openai-ai-server/src/audio/client';
import { readNarrationPack, validateJourneyNarration } from './journey-narration-validation';

const packs = { ar: await readNarrationPack('ar'), en: await readNarrationPack('en') };
const { manifest } = await validateJourneyNarration();
const samples = (['ar', 'en'] as const).flatMap(locale => [
  manifest[locale].tutorials[0],
  manifest[locale].levels[0][0],
  manifest[locale].levels[1][2],
  manifest[locale].levels[3][5],
  manifest[locale].levels[4][9],
].map(entry => ({ locale, entry })));
const requestedFile = process.argv[2];
const selectedSamples = samples.filter(({ entry }) => !requestedFile || entry.file === requestedFile);

if (requestedFile && selectedSamples.length === 0) {
  throw new Error(`The requested file is not one of the optional audio-check samples: ${requestedFile}`);
}

for (const { locale, entry } of selectedSamples) {
  const heard = await speechToText(
    packs[locale][entry.file].audio,
    'mp3',
  );
  const script = locale === 'ar' ? /[\u0600-\u06ff]/ : /[a-zA-Z]/;
  if (!script.test(heard)) throw new Error(`Wrong language in ${entry.file}: ${heard}`);
  console.log(`${entry.file}\n  expected: ${entry.text}\n  heard:    ${heard}`);
}
