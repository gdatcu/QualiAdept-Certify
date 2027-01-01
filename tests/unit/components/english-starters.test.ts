import { describe, it, expect } from 'vitest';
import { stripCodeComments } from '@/lib/static-evaluator';
import { findInertTestCode } from '@/lib/test-integrity';
import { checkUnsafeRunnerPatterns } from '@/lib/dynamic-runner';
import { parseInitialFiles } from '@/app/[locale]/assignment/[id]/AssignmentWorkspace';

// Starters in English for learners on /en (Romanian-word audit item (b), 31 Dec 2026: Sessions 10–20 in
// PR #55, Sessions 0–9 after it). The Romanian starters stay byte for byte (the encrypted module tests
// pin them as the 02-starter variant, M9 keeps its own copy). Sessions 10–20: the English copies have the
// same code; only comments, titles, sample data and the starter's own names are English, and the
// encrypted module tests check that every Stage 1 rule gives the same result on both copies.
// Sessions 0–9: only comments, TODOs and the Codegen sample text are English. Everything a Stage 1 rule
// reads stays: the HTML markup and page text (cheerio selectors), every JS/TS string and every identifier
// (regex rules run on the code after comment stripping), so after stripping both copies are the same code.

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
const EARLY_MODULES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ENGLISH_MODULES = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const ALL_MODULES = [...EARLY_MODULES, ...ENGLISH_MODULES];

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

// Romanian the English starters keep on purpose: the Task Tracker's own UI labels and texts, which the
// learner's tests must match, and (Sessions 0–6) the page text of the Task Tracker the learner builds.
const APP_TEXT = [
  'Nu, mulțumesc',
  'Se încarcă datele de la server...',
  'Salvează',
  'Ridicată',
  'Am înțeles',
  'Șterge',
  'Parolă',
  'Adaugă Task',
  'Nume Task',
  'Adaugă un Scenariu Nou',
  'Scenarii de Testare (Live)',
  'Numele task-ului nu poate fi gol!',
  'Eroare la aducerea datelor!',
  'A picat serverul!',
];

// Sessions 0–9: the Romanian names the rules grade (and the rule texts use in both languages).
const GRADED_NAMES =
  /\b(?:listaTaskuri|nume|completat|proceseazaTaskNou|incarcaTaskuriInitiale|afiseazaTask|Produs|ProdusTest|produs|pret|inStoc|navigeazaLa|valideazaIncarcarea|adaugaInCos|extrageDateDinPagina|dateSimulate)\b/g;
// Sessions 0–9: STARTER_HTML_S3 (index.html of Sessions 3–5) has no comments, so it has no English copy.
const NO_ENGLISH_COPY: Record<number, string[]> = { 3: ['index.html'], 4: ['index.html'], 5: ['index.html'] };
// Sessions 0–9: the one string that changes, sample text typed into the Task Tracker by the Session 9 Codegen recording.
const SAMPLE_TEXT: Array<[string, string]> = [["'Primul meu test'", "'My first test'"]];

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

/** The label as a whole text, not inside a longer word (Romanian comments say „Ștergere”, which holds „Șterge”). */
const hasLabel = (code: string, label: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(code);

function expectSameLayout(en: string, ro: string, label: string) {
  const roLines = ro.split('\n');
  const enLines = en.split('\n');
  expect(enLines.length, label).toBe(roLines.length);
  roLines.forEach((line, i) => {
    expect(todoNumbers(enLines[i]), `${label}:${i + 1}`).toEqual(todoNumbers(line));
    expect(enLines[i].length - enLines[i].trimStart().length, `${label}:${i + 1} indent`).toBe(
      line.length - line.trimStart().length
    );
  });
}

// Previous passed submissions for the Sessions 2–7 inheritance (the learner's own files).
const PREVIOUS: Record<number, string> = {
  4: JSON.stringify({
    files: {
      'index.html': '<html><body><script src="app.js"></script></body></html>',
      'style.css': '.navbar { display: flex; }',
      'app.js': 'const listaTaskuri = [{ id: 1001, nume: "Task 1", completat: true }];',
    },
  }),
  5: JSON.stringify({
    files: {
      'index.html':
        '<html><body><main><section class="task-history-section"><table></table></section></main><script src="app.js"></script></body></html>',
      'style.css': '.navbar { display: flex; }',
      'app.js': 'const form = document.querySelector("#add-task-form");',
    },
  }),
  6: JSON.stringify({
    files: {
      'index.html': '<html><body><main><form></form><ul id="active-tasks-list"></ul></main><script src="app.js"></script></body></html>',
      'style.css': '.navbar { display: flex; }',
      'app.js': 'const incarcaTaskuriInitiale = async () => {};\nincarcaTaskuriInitiale();',
    },
  }),
  7: JSON.stringify({
    files: {
      'index.html': '<html><body><script src="app.js"></script></body></html>',
      'style.css': '.navbar { display: flex; }',
      'app.js': 'const a = 1;',
    },
  }),
};

describe('English starters (Sessions 0–20)', () => {
  it('Romanian learners keep the Romanian starters', () => {
    for (let moduleNum = 0; moduleNum <= 20; moduleNum++) {
      const type = typeOf(moduleNum);
      expect(parseInitialFiles(null, moduleNum, type, null, null, 'ro'), `M${moduleNum}`).toEqual(roStarter(moduleNum));
      expect(parseInitialFiles(null, moduleNum, type, null, null, 'RO'), `M${moduleNum}`).toEqual(roStarter(moduleNum));
    }
  });

  it('every Session 0–9 starter file has an English copy, except the one without comments', () => {
    for (const moduleNum of EARLY_MODULES) {
      const ro = roStarter(moduleNum);
      const en = enStarter(moduleNum);
      expect(Object.keys(en), `M${moduleNum}`).toEqual(Object.keys(ro));
      for (const name of Object.keys(ro)) {
        if (NO_ENGLISH_COPY[moduleNum]?.includes(name)) {
          expect(en[name], `M${moduleNum} ${name}`).toBe(ro[name]);
          expect(stripCodeComments(ro[name], name), `M${moduleNum} ${name} has no comments`).toBe(ro[name]);
        } else {
          expect(en[name], `M${moduleNum} ${name}`).not.toBe(ro[name]);
        }
      }
      expect(parseInitialFiles(null, moduleNum, typeOf(moduleNum), null, null, 'EN')).toEqual(en);
    }
    // e2e.spec.ts, the generic starter of a dynamic module without its own files
    const ro = parseInitialFiles(null, 0, 'DYNAMIC', null, null, 'ro')['e2e.spec.ts'];
    const en = parseInitialFiles(null, 0, 'DYNAMIC', null, null, 'en')['e2e.spec.ts'];
    expect(en).not.toBe(ro);
    expect(stripCodeComments(en, 'e2e.spec.ts')).toBe(stripCodeComments(ro, 'e2e.spec.ts'));
    expectSameLayout(en, ro, 'e2e.spec.ts');
  });

  it('the English Session 0–9 copy is the same code once comments are stripped (what every rule reads)', () => {
    for (const moduleNum of EARLY_MODULES) {
      const ro = roStarter(moduleNum);
      const en = enStarter(moduleNum);
      for (const name of Object.keys(ro)) {
        const label = `M${moduleNum} ${name}`;
        let roCode = stripCodeComments(ro[name], name);
        for (const [roText, enText] of SAMPLE_TEXT) roCode = roCode.split(roText).join(enText);
        expect(stripCodeComments(en[name], name), label).toBe(roCode);
        expectSameLayout(en[name], ro[name], label);
      }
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

  it('the English Session 10–20 copy has the same code, the same lines and the same TODO numbers', () => {
    for (const moduleNum of ENGLISH_MODULES) {
      const ro = roStarter(moduleNum);
      const en = enStarter(moduleNum);
      for (const name of Object.keys(ro)) {
        const label = `M${moduleNum} ${name}`;
        expect(codeShape(en[name], name, false), label).toBe(codeShape(ro[name], name, true));
        expectSameLayout(en[name], ro[name], label);
      }
    }
  });

  it('has no Romanian left except the Task Tracker labels and the graded names', () => {
    for (const moduleNum of ALL_MODULES) {
      for (const [name, code] of Object.entries(enStarter(moduleNum))) {
        let rest = code;
        for (const text of APP_TEXT) rest = rest.split(text).join('');
        if (moduleNum <= 9) rest = rest.replace(GRADED_NAMES, '');
        expect(rest, `M${moduleNum} ${name}`).not.toMatch(/[ăâîșțşţĂÂÎȘȚŞŢ]/);
        expect(rest, `M${moduleNum} ${name}`).not.toMatch(
          /\b(?:Modulul|Sesiunea|Sesiunile|Completează|Cerința|Cerință|Cerințe|TODO-urile|buton|rand|randNou|bifa|nume|prioritate|salveaza|TASKURI_SIMULATE|lista|testele)\b/
        );
      }
    }
  });

  it('keeps every Task Tracker label in the code exactly where the Romanian starter has it', () => {
    // Per label, in the code a test or rule reads (comments stripped: a Romanian comment may name a label,
    // e.g. the M12 comment about the „Șterge” button, and its English comment says Delete).
    for (const moduleNum of ALL_MODULES) {
      const ro = roStarter(moduleNum);
      const en = enStarter(moduleNum);
      for (const name of Object.keys(ro)) {
        const roCode = stripCodeComments(ro[name], name);
        const enCode = stripCodeComments(en[name], name);
        for (const text of APP_TEXT) {
          expect(hasLabel(enCode, text), `M${moduleNum} ${name}: ${text}`).toBe(hasLabel(roCode, text));
        }
      }
    }
  });

  it('test integrity and the runner safety gate see the same code in both copies', () => {
    for (const moduleNum of ALL_MODULES) {
      const ro = roStarter(moduleNum);
      const en = enStarter(moduleNum);
      expect(findInertTestCode(en), `M${moduleNum}`).toEqual(findInertTestCode(ro));
      for (const name of Object.keys(ro)) {
        expect(checkUnsafeRunnerPatterns(en[name]), `M${moduleNum} ${name}`).toEqual(checkUnsafeRunnerPatterns(ro[name]));
      }
    }
  });

  it('Sessions 4–7: the starter parts added on top of the inherited code are in the learner’s language', () => {
    const en4 = parseInitialFiles(null, 4, 'STATIC', null, PREVIOUS[4], 'en')['app.js'];
    expect(en4).toContain('const listaTaskuri = [{ id: 1001, nume: "Task 1", completat: true }];');
    expect(en4).toContain('// Session 4: JS DOM Manipulation (Task Tracker)');
    expect(en4).not.toContain('Sesiunea');

    const en5 = parseInitialFiles(null, 5, 'STATIC', null, PREVIOUS[5], 'en');
    expect(en5['app.js']).toContain('// Session 5: Asynchronous JS (Fetch API & Active Tasks)');
    expect(en5['app.js']).not.toContain('Sesiunea');
    expect(en5['index.html']).toContain('<ul id="active-tasks-list"></ul>');

    const en6 = parseInitialFiles(null, 6, 'STATIC', null, PREVIOUS[6], 'en');
    const ro6 = parseInitialFiles(null, 6, 'STATIC', null, PREVIOUS[6], 'ro');
    expect(en6['app.js']).toContain('// Session 6: Delivering the "Task Tracker" Project (Capstone)');
    expect(en6['app.js']).not.toMatch(/Sesiunea|Cerin/);
    expect(ro6['app.js']).toContain('// Sesiunea 6: Livrarea Proiectului "Task Tracker" (Capstone)');
    expect(stripCodeComments(en6['app.js'], 'app.js')).toBe(stripCodeComments(ro6['app.js'], 'app.js'));
    expect(en6['app.js'].split('\n').length).toBe(ro6['app.js'].split('\n').length);
    expect(en6['style.css']).toBe(`.navbar { display: flex; }\n\n${enStarter(6)['style.css']}`);
    expect(ro6['style.css']).toBe(`.navbar { display: flex; }\n\n${roStarter(6)['style.css']}`);

    // The Session 6 block is added once, whichever language added it first
    const again = JSON.stringify({ files: { ...JSON.parse(PREVIOUS[6]).files, 'app.js': en6['app.js'] } });
    expect(parseInitialFiles(null, 6, 'STATIC', null, again, 'en')['app.js']).toBe(en6['app.js']);
    expect(parseInitialFiles(null, 6, 'STATIC', null, again, 'ro')['app.js']).toBe(en6['app.js']);
    const againRo = JSON.stringify({ files: { ...JSON.parse(PREVIOUS[6]).files, 'app.js': ro6['app.js'] } });
    expect(parseInitialFiles(null, 6, 'STATIC', null, againRo, 'ro')['app.js']).toBe(ro6['app.js']);
    expect(parseInitialFiles(null, 6, 'STATIC', null, againRo, 'en')['app.js']).toBe(ro6['app.js']);

    expect(parseInitialFiles(null, 7, 'STATIC', null, PREVIOUS[7], 'en')['app.ts']).toBe(enStarter(7)['app.ts']);
    expect(parseInitialFiles(null, 7, 'STATIC', null, PREVIOUS[7], 'ro')['app.ts']).toBe(roStarter(7)['app.ts']);
  });

  it('an untouched starter saved in either language gives way to the inherited code', () => {
    for (const moduleNum of [4, 5, 6]) {
      for (const locale of ['en', 'ro']) {
        const inherited = parseInitialFiles(null, moduleNum, 'STATIC', null, PREVIOUS[moduleNum], locale)['app.js'];
        for (const starter of [enStarter(moduleNum), roStarter(moduleNum)]) {
          const saved = JSON.stringify({ files: starter });
          expect(parseInitialFiles(saved, moduleNum, 'STATIC', null, PREVIOUS[moduleNum], locale)['app.js'], `M${moduleNum} ${locale}`).toBe(inherited);
        }
      }
    }
  });

  it('only replaces an unchanged starter: saved code and the Session 13 class stay', () => {
    const saved = JSON.stringify({ files: { 'task-tracker-mocking.spec.ts': '// my own code' } });
    expect(parseInitialFiles(saved, 16, 'DYNAMIC', null, null, 'en')['task-tracker-mocking.spec.ts']).toBe('// my own code');

    const own = JSON.stringify({ files: { 'index.html': '<main>mine</main>', 'style.css': '.mine {}' } });
    expect(parseInitialFiles(own, 2, 'STATIC', null, null, 'en')).toEqual({ 'index.html': '<main>mine</main>', 'style.css': '.mine {}' });

    const m13 = JSON.stringify({ files: { 'TaskTrackerPage.ts': 'export class TaskTrackerPage {}' } });
    const en = parseInitialFiles(null, 14, 'DYNAMIC', null, m13, 'en');
    expect(en['TaskTrackerPage.ts']).toBe('export class TaskTrackerPage {}');
    expect(en['fixtures.ts']).toBe(enStarter(14)['fixtures.ts']);
  });

  it('self-heals a corrupted index.html with the starter in the learner’s language', () => {
    const corrupted = JSON.stringify({ files: { 'index.html': '/* css */\n.navbar { display: flex; }', 'style.css': '.navbar { display: flex; }' } });
    expect(parseInitialFiles(corrupted, 2, 'STATIC', null, null, 'en')['index.html']).toBe(enStarter(2)['index.html']);
    expect(parseInitialFiles(corrupted, 2, 'STATIC', null, null, 'ro')['index.html']).toBe(roStarter(2)['index.html']);
  });
});
