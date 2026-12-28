import { validateJourneyNarration } from './journey-narration-validation';

const { uniqueFiles, buttonCount } = await validateJourneyNarration();
console.log(`Verified ${uniqueFiles.length} narration clips cover all ${buttonCount} narration buttons.`);