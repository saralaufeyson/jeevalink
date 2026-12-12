import { checkArtifacts } from './generate-seed.mjs';
await checkArtifacts();
console.log('PASS: generated seed artifacts match the deterministic source.');
