// Validates concepts/*.json, builds docs/lessons/<id>.html and writes docs/concepts.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const TRACKS = ['swe', 'security', 'devops'];

const isText = (v) => typeof v === 'string' && v.trim() !== '';

// Returns a list of error strings. An empty list means the concept is valid.
export function validateConcept(c, fileId) {
  const errs = [];
  if (!c || typeof c !== 'object' || Array.isArray(c)) return ['concept is not a JSON object'];
  for (const k of ['id', 'track', 'title', 'why']) if (!isText(c[k])) errs.push(`missing or empty field "${k}"`);
  if (isText(c.id)) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(c.id)) errs.push(`id "${c.id}" must use lowercase letters, digits and "-"`);
    if (fileId !== undefined && c.id !== fileId) errs.push(`id "${c.id}" must equal the file name "${fileId}"`);
  }
  if (isText(c.track) && !TRACKS.includes(c.track)) errs.push(`unknown track "${c.track}", use one of ${TRACKS.join(', ')}`);
  if (c.sources !== undefined && !(Array.isArray(c.sources) && c.sources.every((s) => /^https?:\/\//.test(s)))) {
    errs.push('"sources" must be an array of http(s) URLs');
  }
  const steps = c.lesson && Array.isArray(c.lesson.steps) ? c.lesson.steps.length : 0;
  if (!c.lesson || typeof c.lesson !== 'object') errs.push('missing field "lesson"');
  else if (steps === 0) errs.push('"lesson.steps" must be a non-empty array');
  if (!Array.isArray(c.cards) || c.cards.length === 0) errs.push('"cards" must be a non-empty array');
  else {
    const seen = new Set();
    c.cards.forEach((card, i) => {
      const where = `cards[${i}]`;
      if (!card || typeof card !== 'object') return errs.push(`${where} is not an object`);
      for (const k of ['id', 'q', 'a']) if (!isText(card[k])) errs.push(`${where} missing or empty field "${k}"`);
      if (isText(card.id)) {
        if (seen.has(card.id)) errs.push(`${where} duplicate card id "${card.id}"`);
        seen.add(card.id);
      }
      if (!Number.isInteger(card.step)) errs.push(`${where} "step" must be an integer`);
      else if (steps > 0 && (card.step < 1 || card.step > steps)) errs.push(`${where} step ${card.step} is out of range 1..${steps}`);
    });
  }
  return errs;
}

function main() {
  const root = path.dirname(fileURLToPath(import.meta.url));
  const engine = process.env.ANIMATED_DIAGRAM_BUILD || path.join(os.homedir(), '.claude', 'skills', 'animated-diagram', 'build.mjs');
  if (!fs.existsSync(engine)) {
    console.error(`animated-diagram engine not found at ${engine}\nSet ANIMATED_DIAGRAM_BUILD to the path of its build.mjs.`);
    process.exit(1);
  }
  const conceptsDir = path.join(root, 'concepts');
  const lessonsDir = path.join(root, 'docs', 'lessons');
  fs.mkdirSync(lessonsDir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'recall-'));
  const built = [];
  let skipped = 0;
  const skip = (id, why) => { skipped++; console.error(`SKIP ${id}: ${why}`); };

  for (const file of fs.readdirSync(conceptsDir).filter((f) => f.endsWith('.json')).sort()) {
    const id = file.slice(0, -5);
    let c;
    try { c = JSON.parse(fs.readFileSync(path.join(conceptsDir, file), 'utf8')); }
    catch (e) { skip(id, `not valid JSON (${e.message})`); continue; }
    const errs = validateConcept(c, id);
    if (errs.length) { skip(id, errs.join('; ')); continue; }
    const lessonFile = path.join(tmp, `${id}.json`);
    fs.writeFileSync(lessonFile, JSON.stringify(c.lesson));
    try {
      execFileSync(process.execPath, [engine, lessonFile, path.join(lessonsDir, `${id}.html`)], { stdio: 'pipe' });
    } catch (e) {
      skip(id, `lesson build failed\n${e.stdout || ''}${e.stderr || e.message}`);
      continue;
    }
    const { lesson, ...rest } = c;
    built.push({ ...rest, steps: lesson.steps.length });
    console.log(`ok   ${id}  ${c.track}  ${lesson.steps.length} steps  ${c.cards.length} cards`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.writeFileSync(path.join(root, 'docs', 'concepts.json'), JSON.stringify(built, null, 2) + '\n');
  console.log(`built ${built.length} concepts, skipped ${skipped}`);
  if (skipped) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
