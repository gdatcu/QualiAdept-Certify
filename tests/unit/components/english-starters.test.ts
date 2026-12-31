import { describe, it, expect } from 'vitest';
import { stripCodeComments } from '@/lib/static-evaluator';
import { findInertTestCode } from '@/lib/test-integrity';
import { checkUnsafeRunnerPatterns } from '@/lib/dynamic-runner';
import { parseInitialFiles } from '@/app/[locale]/assignment/[id]/AssignmentWorkspace';

// Session 10–20 starters in English for learners on /en (Romanian-word audit item (b), 31 Dec 2026).
// The Romanian starters stay byte for byte (the encrypted module tests pin them as the 02-starter
// variant). The English copies have the same code; only comments, titles, sample data and the
// starter's own names are English. The encrypted module tests also check that every Stage 1 rule
// gives the same result on both copies.

const TYPES: Record<number, string> = {
  10: 'DYNAMIC',
  11: 'DYNAMIC',
  12: 'DYNAMIC',
  14: 'DYNAMIC',
  15: 'DYNAMIC',
  16: 'DYNAMIC',
  17: 'DYNAMIC',
  19: 'DYNAMIC',
  20: 'DYNAMIC',
};
const typeOf = (moduleNum: number) => TYPES[moduleNum] ?? 'STATIC';
const roStarter = (moduleNum: number) => parseInitialFiles(null, moduleNum, typeOf(moduleNum));
const enStarter = (moduleNum: number) => parseInitialFiles(null, moduleNum, typeOf(moduleNum), null, null, 'en');
const ENGLISH_MODULES = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

// The starter's own names, Romanian -> English.
const RENAMES: Record<string, string> = {
  buton: 'button',
  randNou: 'newRow',
  rand: 'row',
  bifa: 'checkbox',
  prioritate: 'priority',
  salveaza: 'saveButton',
  nume: 'taskName',
  TASKURI_SIMULATE: 'MOCK_TASKS',
};

// Lines outside code comments that are plain text in YAML, JSON and Markdown files.
const TEXT_LINES: Array<[string, string]> = [
  ['      - name: Instalează dependențele', '      - name: Install the dependencies'],
  [
    '  { "name": "Testare login cu date valide", "priority": "high", "label": "Ridicată" }',
    '  { "name": "Login test with valid data", "priority": "high", "label": "Ridicată" }',
  ],
  ['Proiectul meu final: teste E2E pentru Task Tracker.', 'My final project: E2E tests for the Task Tracker.'],
  ['## Cum rulezi testele', '## How to run the tests'],
  ['## Structura proiectului', '## Project structure'],
];

// Romanian the English starters keep on purpose: the Task Tracker's own UI labels and texts,
// which the learner's tests must match.
const APP_TEXT = ['Nu, mulțumesc', 'Se încarcă datele de la server...', 'Salvează', 'Ridicată', 'Am înțeles', 'Șterge', 'Parolă'];

const STRING_LITERAL = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\[\s\S]|[^`\\])*`/g;
const RENAME_PATTERN = new RegExp(`\\b(${Object.keys(RENAMES).join('|')})\\b`, 'g');

/** The code a rule sees, with every string emptied (titles and sample data may be translated). */
function codeShape(code: string, fileName: string, renameRomanian: boolean): string {
  let stripped = stripCodeComments(code, fileName);
  if (fileName.endsWith('.ts')) {
    stripped = stripped.replace(STRING_LITERAL, (s) => s[0] + s[0]);
    if (renameRomanian) stripped = stripped.replace(RENAME_PATTERN, (name) => RENAMES[name]);
  } else if (renameRomanian) {
    for (const [ro, en] of TEXT_LINES) stripped = stripped.split(ro).join(en);
  }
  return stripped.replace(/[ \t]+$/gm, '');
}

const todoNumbers = (line: string) => line.match(/TODO[ -]?\d+(?:\s*\+\s*\d+)?|TODO/g) ?? [];

describe('English starters (Sessions 10–20)', () => {
  it('Romanian learners keep the Romanian starters', () => {
    for (let moduleNum = 0; moduleNum <= 20; moduleNum++) {
      const type = typeOf(moduleNum);
      expect(parseInitialFiles(null, moduleNum, type, null, null, 'ro'), `M${moduleNum}`).toEqual(roStarter(moduleNum));
      expect(parseInitialFiles(null, moduleNum, type, null, null, 'RO'), `M${moduleNum}`).toEqual(roStarter(moduleNum));
    }
  });

  it('Sessions 0–9 keep one starter for both languages', () => {
    for (let moduleNum = 0; moduleNum <= 9; moduleNum++) {
      expect(enStarter(moduleNum), `M${moduleNum}`).toEqual(roStarter(moduleNum));
    }
  });

  it('every Session 10–20 starter file has an English copy', () => {
    for (const moduleNum of ENGLISH_MODULES) {
      const ro = roStarter(moduleNum);
      const en = enStarter(moduleNum);
      expect(Object.keys(en), `M${moduleNum}`).toEqual(Object.keys(ro));
      for (const name of Object.keys(ro)) expect(en[name], `M${moduleNum} ${name}`).not.toBe(ro[name]);
      expect(parseInitialFiles(null, moduleNum, typeOf(moduleNum), null, null, 'EN')).toEqual(en);
    }
  });

  it('the English copy has the same code, the same lines and the same TODO numbers', () => {
    for (const moduleNum of ENGLISH_MODULES) {
      const ro = roStarter(moduleNum);
      const en = enStarter(moduleNum);
      for (const name of Object.keys(ro)) {
        const label = `M${moduleNum} ${name}`;
        expect(codeShape(en[name], name, false), label).toBe(codeShape(ro[name], name, true));
        const roLines = ro[name].split('\n');
        const enLines = en[name].split('\n');
        expect(enLines.length, label).toBe(roLines.length);
        roLines.forEach((line, i) => {
          expect(todoNumbers(enLines[i]), `${label}:${i + 1}`).toEqual(todoNumbers(line));
          expect(enLines[i].length - enLines[i].trimStart().length, `${label}:${i + 1} indent`).toBe(
            line.length - line.trimStart().length
          );
        });
      }
    }
  });

  it('has no Romanian left except the Task Tracker labels the tests must match', () => {
    for (const moduleNum of ENGLISH_MODULES) {
      for (const [name, code] of Object.entries(enStarter(moduleNum))) {
        let rest = code;
        for (const text of APP_TEXT) rest = rest.split(text).join('');
        expect(rest, `M${moduleNum} ${name}`).not.toMatch(/[ăâîșțşţĂÂÎȘȚŞŢ]/);
        expect(rest, `M${moduleNum} ${name}`).not.toMatch(
          /\b(?:Modulul|Sesiunea|Sesiunile|Completează|TODO-urile|buton|rand|randNou|bifa|nume|prioritate|salveaza|TASKURI_SIMULATE|lista|testele)\b/
        );
      }
    }
  });

  it('test integrity and the runner safety gate see the same code in both copies', () => {
    for (const moduleNum of ENGLISH_MODULES) {
      const ro = roStarter(moduleNum);
      const en = enStarter(moduleNum);
      expect(findInertTestCode(en), `M${moduleNum}`).toEqual(findInertTestCode(ro));
      for (const name of Object.keys(ro)) {
        expect(checkUnsafeRunnerPatterns(en[name]), `M${moduleNum} ${name}`).toEqual(checkUnsafeRunnerPatterns(ro[name]));
      }
    }
  });

  it('only replaces an unchanged starter: saved code and the Session 13 class stay', () => {
    const saved = JSON.stringify({ files: { 'task-tracker-mocking.spec.ts': '// my own code' } });
    expect(parseInitialFiles(saved, 16, 'DYNAMIC', null, null, 'en')['task-tracker-mocking.spec.ts']).toBe('// my own code');

    const m13 = JSON.stringify({ files: { 'TaskTrackerPage.ts': 'export class TaskTrackerPage {}' } });
    const en = parseInitialFiles(null, 14, 'DYNAMIC', null, m13, 'en');
    expect(en['TaskTrackerPage.ts']).toBe('export class TaskTrackerPage {}');
    expect(en['fixtures.ts']).toBe(enStarter(14)['fixtures.ts']);
  });
});
