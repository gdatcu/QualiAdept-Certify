'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useSession, signIn, signOut } from 'next-auth/react';
import { GITHUB_SYNC_SCOPE } from '@/lib/github-scopes';
import { useTranslations, useLocale } from 'next-intl';
import { Link } from '@/i18n/routing';
import type { OnMount } from '@monaco-editor/react';
import DOMPurify from 'isomorphic-dompurify';
import dynamic from 'next/dynamic';
import {
  documentNonce,
  nonceScriptCreatedStyles,
  previewNonceAttribute,
  previewStyleNonces,
} from '@/lib/csp';

// Shown while the editor bundle loads; follows the page language.
function EditorLoading() {
  const isRo = useLocale() === 'ro';
  return (
    <div className="h-[500px] w-full flex flex-col items-center justify-center gap-3 bg-zinc-950 text-zinc-400 font-mono text-xs border border-zinc-800 rounded-xl">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-500/20 border-t-emerald-400 animate-spin"></div>
      <span>{isRo ? 'Se încarcă editorul VS Code...' : 'Loading VS Code engine...'}</span>
    </div>
  );
}

// Monaco adds its theme <style> elements at run time: give them the page nonce first (src/lib/csp.ts).
const Editor = dynamic(
  () =>
    import('@monaco-editor/react').then((mod) => {
      nonceScriptCreatedStyles(documentNonce());
      return mod;
    }),
  {
    ssr: false,
    loading: () => <EditorLoading />,
  }
);

export interface FeedbackItem {
  check: string;
  passed: boolean;
  message: string;
  file?: string;
  ruleIndex?: number;
  diagnosticIndex?: number;
  diagnosticIndices?: number[];
}

interface ParsedValidationRule {
  file?: string;
  target?: string;
  name?: string;
  name_en?: string;
  title?: string;
  message?: string;
  message_en?: string;
  successMessage?: string;
  successMessage_en?: string;
  diagnostics?: Array<{
    pattern?: string;
    message?: string;
    message_en?: string;
  }>;
}

export function getWorkspaceFileIcon(fileName: string): string {
  if (fileName.includes('Playwright E2E')) return '⚡';
  if (fileName === 'playwright.config.ts') return '⚙️';
  if (fileName.endsWith('.spec.ts')) return '🎭';
  if (fileName === 'fixtures.ts') return '🧩';
  if (fileName.endsWith('.json')) return '🗂️';
  if (fileName.endsWith('.yml') || fileName.endsWith('.yaml')) return '🔁';
  if (fileName === '.gitignore') return '🙈';
  if (fileName.endsWith('.md')) return '📘';
  if (fileName.endsWith('.css')) return '🎨';
  if (fileName.endsWith('.ts') || fileName.endsWith('.tsx')) return '🔷';
  if (fileName.endsWith('.js') || fileName.endsWith('.jsx')) return '📜';
  return '🌐';
}

export function stripFilePrefix(label: string, fileName?: string): string {
  if (!label) return '';
  if (fileName) {
    const escaped = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return label.replace(new RegExp(`^\\[${escaped}\\]\\s*`, 'i'), '').trim();
  }
  return label.replace(/^\[[^\]]+\]\s*/, '').trim();
}

/**
 * Re-localizes saved FeedbackItems dynamically into the currently active UI locale
 * using assignment.validationRules metadata (supports both new ruleIndex-tagged
 * submissions and legacy submissions already stored in PostgreSQL).
 */
export function localizeFeedbackItems(
  feedback: FeedbackItem[],
  validationRulesJson: string | null | undefined,
  locale: string = 'ro'
): FeedbackItem[] {
  if (!validationRulesJson || feedback.length === 0) return feedback;

  let rules: ParsedValidationRule[] = [];
  try {
    const parsed = JSON.parse(validationRulesJson);
    if (Array.isArray(parsed)) rules = parsed;
  } catch {
    return feedback;
  }

  if (rules.length === 0) return feedback;

  const isEn = locale === 'en';
  const defaultPassMsg = isEn ? 'Requirement validated successfully.' : 'Cerință validată cu succes.';

  const resolveRuleFile = (r: ParsedValidationRule): string =>
    r.file || (r.target === 'css' ? 'style.css' : r.target === 'ts' ? 'app.ts' : r.target === 'js' ? 'app.js' : 'index.html');

  // Pre-group rules by file for legacy submissions that lack ruleIndex
  const rulesByFile: Record<string, ParsedValidationRule[]> = {};
  for (const r of rules) {
    const f = resolveRuleFile(r);
    if (!rulesByFile[f]) rulesByFile[f] = [];
    rulesByFile[f].push(r);
  }
  const perFileCursor: Record<string, number> = {};
  const hasAnyRuleIndex = feedback.some((f) => typeof f.ruleIndex === 'number');

  const isNonCurriculumItem = (check: string): boolean =>
    check.startsWith('[Playwright E2E]') ||
    check.startsWith('[Securitate Sandbox]') ||
    check.startsWith('[Security Sandbox]');

  return feedback.map((item, idx) => {
    if (isNonCurriculumItem(item.check)) {
      return item;
    }

    let matchedRule: ParsedValidationRule | undefined;

    if (typeof item.ruleIndex === 'number' && rules[item.ruleIndex]) {
      matchedRule = rules[item.ruleIndex];
    } else if (!hasAnyRuleIndex) {
      if (feedback.length === rules.length) {
        matchedRule = rules[idx];
      } else if (item.file && rulesByFile[item.file]) {
        const pos = perFileCursor[item.file] || 0;
        matchedRule = rulesByFile[item.file][pos];
        perFileCursor[item.file] = pos + 1;
      }
    }

    if (!matchedRule) return item;

    const localizedCheck =
      (isEn && matchedRule.name_en)
        ? matchedRule.name_en
        : (matchedRule.name || matchedRule.title || item.check);

    let localizedMessage = item.message;
    if (item.passed) {
      localizedMessage =
        (isEn && matchedRule.successMessage_en)
          ? matchedRule.successMessage_en
          : (matchedRule.successMessage || defaultPassMsg);
    } else {
      let diagMessage: string | undefined;
      if (
        Array.isArray(item.diagnosticIndices) &&
        item.diagnosticIndices.length > 0 &&
        Array.isArray(matchedRule.diagnostics)
      ) {
        const parts = item.diagnosticIndices
          .map((dIdx) => {
            const diag = matchedRule.diagnostics?.[dIdx];
            return diag ? ((isEn && diag.message_en) ? diag.message_en : diag.message) : undefined;
          })
          .filter((m): m is string => Boolean(m));
        if (parts.length > 0) {
          diagMessage = parts.join(' | ');
        }
      } else if (
        typeof item.diagnosticIndex === 'number' &&
        matchedRule.diagnostics?.[item.diagnosticIndex]
      ) {
        const diag = matchedRule.diagnostics[item.diagnosticIndex];
        diagMessage = (isEn && diag.message_en) ? diag.message_en : diag.message;
      } else if (Array.isArray(matchedRule.diagnostics)) {
        const rawParts = item.message.includes(' | ') ? item.message.split(' | ') : [item.message];
        const parts = rawParts
          .map((part) => {
            const matchedDiag = matchedRule.diagnostics?.find(
              (d) => d.message === part || d.message_en === part
            );
            return matchedDiag
              ? ((isEn && matchedDiag.message_en) ? matchedDiag.message_en : matchedDiag.message)
              : undefined;
          })
          .filter((m): m is string => Boolean(m));
        if (parts.length > 0) {
          diagMessage = parts.join(' | ');
        }
      }
      localizedMessage =
        diagMessage ||
        ((isEn && matchedRule.message_en) ? matchedRule.message_en : (matchedRule.message || item.message));
    }

    return {
      ...item,
      check: localizedCheck,
      message: localizedMessage,
    };
  });
}

interface ValidationResponse {
  status: 'pass' | 'fail' | 'pending';
  score: number;
  feedback: FeedbackItem[];
  isPartial?: boolean;
  targetFile?: string;
  submissionId?: string;
  stage?: 'static' | 'dynamic_queued' | 'dynamic_completed';
  executionLogs?: string;
}

interface AssignmentData {
  id: string;
  title: string;
  description: string;
  module: number;
  validationType: string;
  passingSample?: string | null;
  failingSample?: string | null;
  validationRules?: string | null;
}

export interface SubmissionRecord {
  id: string;
  codePayload: string;
  status: string;
  score: number;
  feedbackJSON: string;
  submittedAt: string;
}

export interface NextModuleInfo {
  module: number;
  isPublished: boolean;
  unlockDate: string | null;
}

export function isVirtualFeedbackGroup(groupKey: string): boolean {
  return groupKey.startsWith('Playwright E2E');
}

export interface AssignmentWorkspaceProps {
  assignment: AssignmentData;
  initialSubmissions?: SubmissionRecord[];
  initialTotalSubmissions?: number;
  previousPassedPayload?: string | null;
  nextModule?: NextModuleInfo | null;
  /** The page's CSP nonce (src/proxy.ts); the live preview's inline script needs it. */
  cspNonce?: string | null;
  /** Set (RO/EN text) while this user may not sync to GitHub yet: learners before the portfolio code
   * date (src/lib/portfolio-visibility.ts). Then the sync buttons are hidden and this notice shows. */
  githubSyncLockedNotice?: string | null;
}

export function getNextModuleBannerMessage(
  nextModule: NextModuleInfo | null | undefined,
  isTrainer: boolean,
  locale: string = 'ro',
  now: Date = new Date()
): string {
  const isRo = locale === 'ro';
  const dateLocale = isRo ? 'ro-RO' : 'en-GB';

  if (nextModule === null) {
    return isRo
      ? 'Ai finalizat ultimul modul din programă! Verifică Dashboard-ul pentru progresul și certificatul tău.'
      : 'You completed the final module in the curriculum! Check your Dashboard for your progress and certificate.';
  }

  if (!nextModule) {
    return isRo
      ? 'Revino în Dashboard pentru a continua traseul tău de învățare.'
      : 'Return to your Dashboard to continue your learning path.';
  }

  const nextLabel = `${nextModule.module}`;

  if (!isTrainer && !nextModule.isPublished) {
    return isRo
      ? `Sesiunea ${nextLabel} este în pregătire și va fi disponibilă în curând.`
      : `Session ${nextLabel} is being prepared and will be available soon.`;
  }

  const hasFutureUnlock = Boolean(nextModule.unlockDate && new Date(nextModule.unlockDate) > now);
  if (hasFutureUnlock && nextModule.unlockDate) {
    const formattedDate = new Date(nextModule.unlockDate).toLocaleDateString(dateLocale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    if (isTrainer) {
      return isRo
        ? `Sesiunea ${nextLabel} este accesibilă acum în Dashboard (acces Trainer; pentru cursanți se deblochează pe ${formattedDate}).`
        : `Session ${nextLabel} is accessible now on your Dashboard (Trainer access; unlocks for students on ${formattedDate}).`;
    }
    return isRo
      ? `Sesiunea ${nextLabel} se va debloca automat pe ${formattedDate}.`
      : `Session ${nextLabel} will automatically unlock on ${formattedDate}.`;
  }

  return isRo
    ? `Sesiunea ${nextLabel} este acum deblocată în Dashboard.`
    : `Session ${nextLabel} is now unlocked on your Dashboard.`;
}

export interface ProjectFile {
  name: string;
  language: string;
  icon: string;
  badge?: string;
}

export function getModuleFiles(moduleNum: number, validationType: string): ProjectFile[] {
  if (moduleNum === 10) {
    return [{ name: 'task-tracker-e2e.spec.ts', language: 'typescript', icon: '🎭' }];
  }
  if (moduleNum === 11) {
    return [{ name: 'task-tracker-locators.spec.ts', language: 'typescript', icon: '🎭' }];
  }
  if (moduleNum === 12) {
    return [{ name: 'task-tracker-assertions.spec.ts', language: 'typescript', icon: '🎭' }];
  }
  if (moduleNum === 13) {
    return [
      { name: 'TaskTrackerPage.ts', language: 'typescript', icon: '🔷' },
      { name: 'task-tracker-pom.spec.ts', language: 'typescript', icon: '🎭' },
    ];
  }
  if (moduleNum === 14) {
    return [
      { name: 'TaskTrackerPage.ts', language: 'typescript', icon: '🔷' },
      { name: 'fixtures.ts', language: 'typescript', icon: '🧩' },
      { name: 'tasks.json', language: 'json', icon: '🗂️' },
      { name: 'task-tracker-data.spec.ts', language: 'typescript', icon: '🎭' },
    ];
  }
  if (moduleNum === 20) {
    return [
      { name: 'TaskTrackerPage.ts', language: 'typescript', icon: '🔷' },
      { name: 'fixtures.ts', language: 'typescript', icon: '🧩' },
      { name: 'task-tracker-final.spec.ts', language: 'typescript', icon: '🎭' },
      { name: 'README.md', language: 'markdown', icon: '📘' },
    ];
  }
  if (moduleNum === 19) {
    return [
      { name: 'playwright.yml', language: 'yaml', icon: '🔁' },
      { name: 'task-tracker-ci.spec.ts', language: 'typescript', icon: '🎭' },
    ];
  }
  if (moduleNum === 18) {
    return [
      { name: 'playwright.yml', language: 'yaml', icon: '🔁' },
      { name: '.gitignore', language: 'plaintext', icon: '🙈' },
    ];
  }
  if (moduleNum === 17) {
    return [
      { name: 'playwright.config.ts', language: 'typescript', icon: '⚙️' },
      { name: 'task-tracker-debug.spec.ts', language: 'typescript', icon: '🎭' },
    ];
  }
  if (moduleNum === 16) {
    return [{ name: 'task-tracker-mocking.spec.ts', language: 'typescript', icon: '🎭' }];
  }
  if (moduleNum === 15) {
    return [
      { name: 'auth.setup.ts', language: 'typescript', icon: '🔐' },
      { name: 'task-tracker-auth.spec.ts', language: 'typescript', icon: '🎭' },
    ];
  }
  if (validationType === 'DYNAMIC') {
    return [{ name: 'e2e.spec.ts', language: 'typescript', icon: '⚡' }];
  }
  if (moduleNum <= 1) {
    return [{ name: 'index.html', language: 'html', icon: '🌐' }];
  }
  if (moduleNum === 2) {
    return [
      { name: 'index.html', language: 'html', icon: '🌐' },
      { name: 'style.css', language: 'css', icon: '🎨' },
    ];
  }
  if (moduleNum === 7) {
    return [
      { name: 'index.html', language: 'html', icon: '🌐' },
      { name: 'style.css', language: 'css', icon: '🎨' },
      { name: 'app.ts', language: 'typescript', icon: '🔷' },
    ];
  }
  if (moduleNum === 8) {
    return [
      { name: 'pom.ts', language: 'typescript', icon: '🔷' },
    ];
  }
  if (moduleNum === 9) {
    return [
      { name: 'playwright.config.ts', language: 'typescript', icon: '⚙️' },
      { name: 'task-tracker.spec.ts', language: 'typescript', icon: '🎭' },
    ];
  }
  return [
    { name: 'index.html', language: 'html', icon: '🌐' },
    { name: 'style.css', language: 'css', icon: '🎨' },
    { name: 'app.js', language: 'javascript', icon: '📜' },
  ];
}

export interface CurriculumCriterion {
  file: string;
  title: string;
  title_en?: string;
  detail?: string;
  detail_en?: string;
}

export interface CurriculumModuleTask {
  businessTask: string;
  businessTask_en?: string;
  notes?: string;
  notes_en?: string;
  criteria: CurriculumCriterion[];
}

export const CURRICULUM_TASKS: Record<number, CurriculumModuleTask> = {
  0: {
    businessTask:
      'Modul de acomodare cu platforma QualiAdept. Testează editorul Monaco, verifică aserțiunile automate în timp real și trimite primul tău layout HTML pentru a te familiariza cu fluxul de validare înainte de începerea cursului.',
    businessTask_en:
      'Platform onboarding and sandbox module. Test the Monaco code editor, verify real-time automated assertions, and submit your first HTML layout to become familiar with the validation workflow before the live sessions start.',
    criteria: [
      {
        file: 'index.html',
        title: 'Tag-ul semantic <main>',
        title_en: 'Semantic <main> tag',
        detail: 'Documentul trebuie să includă elementul structural semantic <main>.',
        detail_en: 'Document must include the semantic structural <main> element.',
      },
      {
        file: 'index.html',
        title: 'Secțiune de practică cu id="practice-section"',
        title_en: 'Practice section with id="practice-section"',
        detail: 'Adaugă un container sau secțiune având atributul id="practice-section".',
        detail_en: 'Add a container or section having id="practice-section".',
      },
      {
        file: 'index.html',
        title: 'Buton submit cu data-testid="submit-btn"',
        title_en: 'Submit button with data-testid="submit-btn"',
        detail: 'Buton de acțiune având atributul data-testid="submit-btn".',
        detail_en: 'Action button with attribute data-testid="submit-btn".',
      },
    ],
  },
  1: {
    businessTask:
      'Construiește o pagină HTML de "Login și Înregistrare" pentru aplicația noastră Task Tracker, structurată conform bunelor practici și pregătită din start pentru a fi testată de roboții de automatizare.',
    businessTask_en:
      'Build a "Login and Registration" HTML page for our Task Tracker application, structured according to best practices and ready to be tested by automated Playwright robots.',
    criteria: [
      {
        file: 'index.html',
        title: 'Structură Boilerplate validă',
        title_en: 'Valid Boilerplate structure',
        detail: 'Documentul trebuie să aibă structura standard completă: <!DOCTYPE html>, <html>, <head> și <body>.',
        detail_en: 'Document must contain standard Boilerplate structure: <!DOCTYPE html>, <html>, <head>, and <body>.',
      },
      {
        file: 'index.html',
        title: 'Titlul paginii în browser (tag <title>)',
        title_en: 'Page title in browser tab (<title>)',
        detail: 'Titlul paginii în tab-ul browserului trebuie să fie: Task Tracker Login.',
        detail_en: 'Page title in browser tab must be: Task Tracker Login.',
      },
      {
        file: 'index.html',
        title: 'Container părinte <div class="login-container">',
        title_en: 'Parent container <div class="login-container">',
        detail: 'Formularul trebuie să aibă un container părinte având clasa "login-container".',
        detail_en: 'Form must be wrapped inside a parent container with class "login-container".',
      },
      {
        file: 'index.html',
        title: 'Formular de autentificare (<form>)',
        title_en: 'Authentication form (<form>)',
        detail: 'Include un element <form> care încapsulează câmpurile de login.',
        detail_en: 'Include a semantic <form> element encapsulating the login fields.',
      },
      {
        file: 'index.html',
        title: 'Câmp Email (id="login-email", data-testid="input-email")',
        title_en: 'Email input (id="login-email", data-testid="input-email")',
        detail: 'Un <input> pentru Email, având id="login-email" și data-testid="input-email".',
        detail_en: 'An <input> for Email with id="login-email" and data-testid="input-email".',
      },
      {
        file: 'index.html',
        title: 'Câmp Parolă (type="password", id="login-password", data-testid="input-password")',
        title_en: 'Password input (type="password", id="login-password", data-testid="input-password")',
        detail: 'Un <input> pentru Parolă (type="password"), având id="login-password" și data-testid="input-password".',
        detail_en: 'An <input> for Password with type="password", id="login-password" and data-testid="input-password".',
      },
      {
        file: 'index.html',
        title: 'Buton trimitere "Log In" (data-testid="btn-submit-login")',
        title_en: 'Submit button "Log In" (data-testid="btn-submit-login")',
        detail: 'Un <button> pentru trimitere, având textul "Log In" și atributul data-testid="btn-submit-login".',
        detail_en: 'A <button> to submit with text "Log In" and attribute data-testid="btn-submit-login".',
      },
    ],
  },
  2: {
    businessTask:
      'Transformă scheletul HTML simplu al "Task Tracker-ului" din Sesiunea 1 într-o aplicație structurată, pregătită atât vizual (cu un layout flexibil de bază), cât și tehnic (cu clase, id-uri și data-testid-uri) pentru prima noastră interacțiune cu Playwright.',
    businessTask_en:
      'Transform the simple HTML skeleton of the "Task Tracker" into a structured application, prepared visually (with a flexible base layout) and technically (with classes, IDs, and data-testid attributes) for our first Playwright interaction.',
    criteria: [
      {
        file: 'index.html',
        title: 'Conectare fișier CSS extern în <head>',
        title_en: 'Connect external CSS file in <head>',
        detail: 'Tag <link rel="stylesheet" href="style.css"> conectat în <head>.',
        detail_en: '<link rel="stylesheet" href="style.css"> tag correctly linked inside <head>.',
      },
      {
        file: 'index.html',
        title: 'Meniu Flexibil (Navbar)',
        title_en: 'Flexible menu (Navbar)',
        detail: 'În <header>, adaugă un <nav> care să aibă clasa "navbar".',
        detail_en: 'Inside <header>, add a <nav> element with class "navbar".',
      },
      {
        file: 'index.html',
        title: 'Element Logo în navbar',
        title_en: 'Logo element in navbar',
        detail: 'În interiorul acestui <nav>, include un element cu id-ul "logo".',
        detail_en: 'Inside <nav>, include an element with id="logo".',
      },
      {
        file: 'index.html',
        title: 'Buton de Login în navbar',
        title_en: 'Login button in navbar',
        detail: 'Un buton de login având atributul data-testid="btn-login".',
        detail_en: 'A login button inside <nav> having data-testid="btn-login".',
      },
      {
        file: 'index.html',
        title: 'Selector structural tabel (Rândul 3)',
        title_en: 'Table structural selector (Row 3)',
        detail: 'Al 3-lea rând din <tbody> (elementul <tr>) conține un buton de "Șterge" având clasa "delete-row".',
        detail_en: '3rd row in <tbody> (<tr> element) contains a Delete button with class "delete-row".',
      },
      {
        file: 'index.html',
        title: 'Buton cu Stare Dinamică (disabled)',
        title_en: 'Submit button with dynamic state (disabled)',
        detail: 'În formularul de adăugare task, butonul are data-testid="submit-task-btn" și atributul HTML disabled.',
        detail_en: 'In task creation form, button has data-testid="submit-task-btn" and native disabled HTML attribute.',
      },
      {
        file: 'style.css',
        title: 'Layout Flexbox pentru navbar',
        title_en: 'Flexbox layout for navbar',
        detail: 'Stilizare .navbar cu display: flex (și align-items / justify-content) pentru aliniere.',
        detail_en: '.navbar CSS rule with display: flex for proper alignment.',
      },
      {
        file: 'style.css',
        title: 'Selector pseudo-clasă structural tr:nth-child(3)',
        title_en: 'Structural pseudo-class selector tr:nth-child(3)',
        detail: 'Regulă CSS dedicată folosind pseudo-clasa :nth-child(3) pe rândurile tabelului.',
        detail_en: 'CSS rule using :nth-child(3) pseudo-class targeting table rows.',
      },
      {
        file: 'style.css',
        title: 'Stare interactivă :hover pentru butoane',
        title_en: ':hover interactive state for buttons',
        detail: 'Regulă CSS cu pseudo-clasa :hover definită pentru butoane.',
        detail_en: 'CSS rule with :hover pseudo-class defined for buttons.',
      },
      {
        file: 'style.css',
        title: 'Stare :disabled pentru butoane',
        title_en: ':disabled state for buttons',
        detail: 'Regulă CSS cu pseudo-clasa :disabled definită pentru butoanele dezactivate.',
        detail_en: 'CSS rule with :disabled pseudo-class defined for disabled buttons.',
      },
    ],
  },
  3: {
    businessTask:
      'Construiește prima parte din "creierul" aplicației (logica de bază în JavaScript). Scrie un script care stochează și procesează lista de task-uri, validând datele înainte de a fi afișate pe ecran.',
    businessTask_en:
      'Build the first part of the application\'s "brain" (core business logic in JavaScript). Write a script that stores and processes tasks, validating data before displaying it on screen.',
    notes:
      'Vei scrie acest cod fie în fișierul app.js (legat cu <script src="app.js"></script> la finalul <body>), fie direct în tab-ul Console din Chrome DevTools.',
    notes_en:
      'Write this code in app.js linked in index.html with <script src="app.js"></script> before the closing </body> tag.',
    criteria: [
      {
        file: 'index.html',
        title: 'Conectare fișier script app.js',
        title_en: 'Connect app.js script file',
        detail: 'Fișierul app.js este inclus în index.html folosind tag-ul <script src="app.js"></script>.',
        detail_en: 'Include app.js in index.html using <script src="app.js"></script>.',
      },
      {
        file: 'app.js',
        title: 'Structura Datelor E2E (Arrays & Objects)',
        title_en: 'Data structure: listaTaskuri array',
        detail: 'Declară o constantă numită listaTaskuri inițializată ca Array cu 2 obiecte ({ id, nume, completat }).',
        detail_en: 'Declare a constant named listaTaskuri initialized as an array of 2 task objects ({ id, nume, completat }).',
      },
      {
        file: 'app.js',
        title: 'Funcția Săgeată de Validare (Business Logic)',
        title_en: 'Validation Arrow Function proceseazaTaskNou',
        detail: 'Scrie o Arrow Function numită proceseazaTaskNou primind parametrul taskObj.',
        detail_en: 'Write arrow function proceseazaTaskNou accepting taskObj as parameter.',
      },
      {
        file: 'app.js',
        title: 'Validare strictă dacă numele lipsește sau e invalid',
        title_en: 'Strict validation if name is missing or invalid',
        detail: 'Verifică condițional (if/else) dacă numele task-ului lipsește ("") SAU este undefined.',
        detail_en: 'Check conditionally (if/else) whether task name is empty ("") or undefined.',
      },
      {
        file: 'app.js',
        title: 'Afișare mesaj de eroare în consolă',
        title_en: 'Console error message for invalid task',
        detail: 'Dacă datele sunt invalide, folosește console.log pentru a afișa: "Eroare: Task-ul trebuie să aibă un nume!".',
        detail_en: 'Log error message: "Eroare: Task-ul trebuie să aibă un nume!" via console.log.',
      },
      {
        file: 'app.js',
        title: 'Adăugare în Array prin push() și mesaj de succes',
        title_en: 'Add to collection via push() with success message',
        detail: 'Dacă datele sunt corecte, adaugă în listaTaskuri prin push() și afișează: "Task adăugat cu succes!".',
        detail_en: 'If valid, push taskObj to listaTaskuri and log "Task adăugat cu succes!".',
      },
      {
        file: 'app.js',
        title: 'Bucla de Raportare (Repetiția)',
        title_en: 'Reporting loop (for loop)',
        detail: 'Parcurge întregul Array listaTaskuri cu o buclă for și afișează în consolă doar numele fiecărui task.',
        detail_en: 'Loop through listaTaskuri with a for loop and console.log only the name of each task.',
      },
    ],
  },
  4: {
    businessTask:
      'Interceptează formularul de adăugare și injectează noile task-uri direct ca rânduri noi în tabelul HTML, fiecare venind la pachet cu propriul buton funcțional de ștergere.',
    businessTask_en:
      'Connect JavaScript to the DOM! Intercept the submission form and inject new tasks dynamically as table rows in HTML, each with its own functional delete button.',
    notes:
      'Testează de fiecare dată în browser dând refresh la pagina index.html, iar la final validează-ți munca în platformă!',
    notes_en:
      'Test in browser by refreshing index.html, then validate your work in the QualiAdept platform!',
    criteria: [
      {
        file: 'index.html',
        title: 'Conectarea fișierului app.js în index.html',
        title_en: 'Include app.js in index.html',
        detail: 'Asigură-te că fișierul app.js este inclus în index.html folosind tag-ul <script>.',
        detail_en: 'Ensure app.js is linked in index.html with <script> tag.',
      },
      {
        file: 'app.js',
        title: 'Selectarea Elementelor DOM',
        title_en: 'Select essential DOM elements',
        detail: 'Folosește document.querySelector(...) sau getElementById(...) pentru formular (#add-task-form), input (#task-name) și tabel (tbody).',
        detail_en: 'Use querySelector or getElementById for form (#add-task-form), input (#task-name), and table body (tbody).',
      },
      {
        file: 'app.js',
        title: 'Ascultător de Eveniment pe formular',
        title_en: 'Form submit event listener',
        detail: 'Adaugă un ascultător de eveniment pentru formular folosind addEventListener(\'submit\', ...).',
        detail_en: 'Attach submit event listener to form using addEventListener(\'submit\', ...).',
      },
      {
        file: 'app.js',
        title: 'Prevenirea Reîncărcării Paginii',
        title_en: 'Prevent default page reload',
        detail: 'În interiorul ascultătorului, apelează metoda e.preventDefault() pentru a opri reîncărcarea nativă.',
        detail_en: 'Call e.preventDefault() inside the event handler to stop native form submission.',
      },
      {
        file: 'app.js',
        title: 'Crearea Dinamică a elementului de rând',
        title_en: 'Dynamic creation of table row (<tr>)',
        detail: 'Extrage textul din input, apoi creează un rând nou folosind document.createElement(\'tr\').',
        detail_en: 'Extract text from input and create row using document.createElement(\'tr\').',
      },
      {
        file: 'app.js',
        title: 'Structura Rândului și Buton de Ștergere',
        title_en: 'Row structure with delete button',
        detail: 'Adaugă celulele (<td>), inclusiv butonul de ștergere având obligatoriu clasa "delete-row".',
        detail_en: 'Add cells (<td>), including delete button required to have class "delete-row".',
      },
      {
        file: 'app.js',
        title: 'Inserarea în DOM',
        title_en: 'Insert row into table body',
        detail: 'Adaugă noul rând în corpul tabelului folosind metoda .appendChild(...) sau .append(...).',
        detail_en: 'Append new row into table body using .appendChild(...) or .append(...).',
      },
      {
        file: 'app.js',
        title: 'Curățarea Inputului',
        title_en: 'Reset input field',
        detail: 'Resetează valoarea câmpului de input la un string gol (input.value = \'\') după salvarea task-ului.',
        detail_en: 'Clear text input value (input.value = \'\') after saving task.',
      },
      {
        file: 'app.js',
        title: 'Ștergerea Dinamică din DOM',
        title_en: 'Dynamic removal from DOM on click',
        detail: 'Implementează logica de ștergere la apăsarea butonului folosind metoda .remove() pe rândul părinte (<tr>).',
        detail_en: 'Implement delete handler calling .remove() on parent <tr> when delete button is clicked.',
      },
    ],
  },
  5: {
    businessTask:
      'La încărcarea paginii, descarcă automat 5 task-uri de la un API public extern și desenează-le pe ecran în containerul listă!',
    businessTask_en:
      'Fetch tasks from an external API using asynchronous JavaScript! On page load, automatically download 5 test tasks from a public server and render them dynamically in the interface list.',
    notes:
      'Vei adăuga acest cod în fișierul app.js existent. Endpoint public: https://jsonplaceholder.typicode.com/todos?_limit=5.',
    notes_en:
      'Add this code in your existing app.js file. Public endpoint: https://jsonplaceholder.typicode.com/todos?_limit=5.',
    criteria: [
      {
        file: 'index.html',
        title: 'Containerul listă în DOM (#active-tasks-list)',
        title_en: 'List container in DOM (#active-tasks-list)',
        detail: 'În index.html trebuie să ai un element (ex: <ul> sau <div>) cu id-ul "active-tasks-list".',
        detail_en: 'index.html must have a container element (e.g. <ul> or <div>) with id="active-tasks-list".',
      },
      {
        file: 'app.js',
        title: 'Crearea funcției asincrone incarcaTaskuriInitiale',
        title_en: 'Declare async function incarcaTaskuriInitiale',
        detail: 'Declară o Arrow Function asincronă numită const incarcaTaskuriInitiale = async () => { ... }.',
        detail_en: 'Declare an async arrow function: const incarcaTaskuriInitiale = async () => { ... }.',
      },
      {
        file: 'app.js',
        title: 'Fetch API GET request',
        title_en: 'Fetch API GET request',
        detail: 'Folosește await fetch(\'https://jsonplaceholder.typicode.com/todos?_limit=5\') pentru cererea HTTP.',
        detail_en: 'Call await fetch(\'https://jsonplaceholder.typicode.com/todos?_limit=5\') inside the function.',
      },
      {
        file: 'app.js',
        title: 'Conversia răspunsului cu await .json()',
        title_en: 'Unpack response with await .json()',
        detail: 'Despachetează răspunsul primit folosind await raspuns.json() obținând un Array cu 5 Obiecte.',
        detail_en: 'Convert HTTP response into an array of 5 objects using await response.json().',
      },
      {
        file: 'app.js',
        title: 'Selectare container din DOM',
        title_en: 'Select DOM container element',
        detail: 'Găsește lista principală din HTML (#active-tasks-list) pentru populare.',
        detail_en: 'Select #active-tasks-list in DOM for inserting fetched tasks.',
      },
      {
        file: 'app.js',
        title: 'Iterare prin lista de task-uri',
        title_en: 'Iterate over fetched tasks',
        detail: 'Folosește o buclă for (sau .forEach()) pentru a parcurge Array-ul primit de la server.',
        detail_en: 'Use forEach or for..of loop to iterate over the array of 5 tasks.',
      },
      {
        file: 'app.js',
        title: 'Creare dinamică a elementelor <li>',
        title_en: 'Dynamically create <li> elements',
        detail: 'Pentru fiecare obiect din listă, creează dinamic un element cu document.createElement(\'li\').',
        detail_en: 'For each task in list, create element using document.createElement(\'li\').',
      },
      {
        file: 'app.js',
        title: 'Setare titlu din proprietatea .title',
        title_en: 'Set text from .title property',
        detail: 'Setează textul elementului <li> cu proprietatea .title a obiectului JSON primit de pe rețea.',
        detail_en: 'Set <li> text content using task.title from the JSON object.',
      },
      {
        file: 'app.js',
        title: 'Injectare în listă cu appendChild()',
        title_en: 'Append elements to list with appendChild()',
        detail: 'Injectează fiecare element <li> în containerul #active-tasks-list folosind appendChild().',
        detail_en: 'Append each created <li> element into #active-tasks-list.',
      },
      {
        file: 'app.js',
        title: 'Apelarea automată a funcției la pornire',
        title_en: 'Auto-invoke function on page load',
        detail: 'Scrie incarcaTaskuriInitiale(); la finalul fișierului app.js pentru declanșare imediată.',
        detail_en: 'Call incarcaTaskuriInitiale(); at bottom of app.js to trigger loading immediately.',
      },
    ],
  },
  6: {
    businessTask:
      'Livrarea Proiectului "Task Tracker" (Capstone): Ești la finalul sprintului de dezvoltare. Asamblează aplicația completă, adaugă funcționalitatea de Marcare ca Finalizat (line-through) și efectuează auditul strict de testabilitate QA pentru pregătirea testelor Playwright!',
    businessTask_en:
      'Delivery of the "Task Tracker" Project (Capstone): Assemble the complete application, implement the Mark as Completed feature (line-through), and run the strict QA testability audit to prepare for automated Playwright tests!',
    notes:
      'Asigură-te că toate cele 3 fișiere (index.html, style.css, app.js) sunt active și integrate!',
    notes_en:
      'Ensure all 3 files (index.html, style.css, app.js) are active and integrated!',
    criteria: [
      {
        file: 'index.html',
        title: 'Câmpul de text cu data-testid="input-task-name"',
        title_en: 'Text input with data-testid="input-task-name"',
        detail: 'Câmpul de input pentru task conține atributul data-testid="input-task-name".',
        detail_en: 'Task name input field must have attribute data-testid="input-task-name".',
      },
      {
        file: 'index.html',
        title: 'Buton salvare dezactivat inițial cu data-testid="submit-task-btn"',
        title_en: 'Save button initially disabled with data-testid="submit-task-btn"',
        detail: 'Butonul de salvare are data-testid="submit-task-btn" și atributul HTML disabled setat nativ.',
        detail_en: 'Submit button has data-testid="submit-task-btn" and disabled HTML attribute set natively.',
      },
      {
        file: 'index.html',
        title: 'Mesaj de eroare cu data-testid="error-message"',
        title_en: 'Error message element with data-testid="error-message"',
        detail: 'Element dedicat mesajelor de eroare având atributul data-testid="error-message".',
        detail_en: 'Dedicated error message element with data-testid="error-message".',
      },
      {
        file: 'index.html',
        title: 'Containerul listă cu data-testid="task-list"',
        title_en: 'List container with data-testid="task-list"',
        detail: 'Lista <ul> principală are atributul data-testid="task-list".',
        detail_en: 'Main <ul> list container has data-testid="task-list".',
      },
      {
        file: 'style.css',
        title: 'Stilizare task finalizat (.completed)',
        title_en: 'Completed task styling (.completed)',
        detail: 'Regulă CSS .completed { text-decoration: line-through; color: gray; } pentru marcarea vizuală.',
        detail_en: 'CSS rule .completed { text-decoration: line-through; color: gray; } for visual completion marking.',
      },
      {
        file: 'app.js',
        title: 'Task 1: Integrarea completă a codului (GET inițial)',
        title_en: 'Task 1: Complete integration (initial GET)',
        detail: 'Aplicația aduce cele 5 task-uri inițiale de la server la încărcare și ascunde spinnerul.',
        detail_en: 'App fetches initial 5 tasks from server on load and hides loading spinner.',
      },
      {
        file: 'app.js',
        title: 'Task 1: Salvare task nou pe rețea (POST fetch)',
        title_en: 'Task 1: Save task to network (POST fetch)',
        detail: 'Trimiterea formularului adaugă task-ul printr-o cerere POST către server.',
        detail_en: 'Form submit sends POST request to server to persist new task.',
      },
      {
        file: 'app.js',
        title: 'Task 2: Marcare ca Finalizat (.completed la click)',
        title_en: 'Task 2: Mark as Completed (.completed on click)',
        detail: 'La click pe elementul .task-title, activează/dezactivează clasa cu e.target.classList.toggle(\'completed\').',
        detail_en: 'Clicking on .task-title toggles completed class via e.target.classList.toggle(\'completed\').',
      },
      {
        file: 'app.js',
        title: 'Task 3: Buton de ștergere dinamic cu data-testid="delete-btn-ID"',
        title_en: 'Task 3: Dynamic delete button with data-testid="delete-btn-ID"',
        detail: 'Fiecare buton de ștergere generat dinamic conține atributul data-testid="delete-btn-ID".',
        detail_en: 'Each dynamically generated delete button contains data-testid="delete-btn-ID".',
      },
      {
        file: 'app.js',
        title: 'Task 3: Ștergere pe rețea (DELETE fetch) și eliminare din DOM',
        title_en: 'Task 3: Network deletion (DELETE fetch) and remove from DOM',
        detail: 'La ștergere, trimite cererea DELETE pe rețea și elimină rândul din DOM cu .remove().',
        detail_en: 'Clicking delete sends DELETE request to server and removes row via .remove().',
      },
      {
        file: 'app.js',
        title: 'Chaos Mode: Pop-up promoțional cu data-testid="close-promo-btn"',
        title_en: 'Chaos Mode: Promotional pop-up with data-testid="close-promo-btn"',
        detail: 'Pop-up-ul din Chaos Mode conține un buton de închidere cu data-testid="close-promo-btn".',
        detail_en: 'Chaos mode promotional pop-up has close button with data-testid="close-promo-btn".',
      },
      {
        file: 'app.js',
        title: 'Bonus Senior: Prevenire task-uri duplicate',
        title_en: 'Senior Bonus: Prevent duplicate tasks',
        detail: 'Blochează trimiterea unui task dacă textul există deja în lista afișată.',
        detail_en: 'Prevent adding a task if identical text already exists in current task list.',
      },
    ],
  },
  7: {
    businessTask:
      'Refactorizarea aplicației "Task Tracker" prin adăugarea primului strat de tipizare statică TypeScript. Înaintea începerii scrierii testelor automate de Playwright din Sesiunea 9, Lead Architect-ul și echipa de QA au decis migrarea codebase-ului către TypeScript pentru a garanta stabilitatea Enterprise. Sarcina ta este să transformi scriptul de logică într-un modul TypeScript securizat (app.ts), introducând tipuri explicite pentru toate datele manipulate și respectând politica Zero Any.',
    businessTask_en:
      'Refactor the "Task Tracker" application with static TypeScript typing. Before writing automated Playwright tests in Session 9, the Lead Architect and QA team decided to migrate the codebase to TypeScript for Enterprise stability. Your task is to turn the script into a secured TypeScript module (app.ts), introducing explicit types for all data and enforcing the Zero Any policy.',
    notes:
      'Vei scrie codul în fișierul app.ts (care preia și extinde logica din fostul app.js). În index.html, acesta va fi conectat prin <script src="app.ts"></script> (platforma compilează automat TypeScript pentru execuția Live Preview!).',
    notes_en:
      'You will write the code in app.ts (which extends the previous app.js logic). In index.html, link it via <script src="app.ts"></script> (the platform automatically transpiles TypeScript for Live Preview!).',
    criteria: [
      {
        file: 'index.html',
        title: 'Conectare script app.ts',
        title_en: 'Connect script app.ts',
        detail: 'Fișierul app.ts este conectat în index.html prin <script src="app.ts"></script>.',
        detail_en: 'File app.ts is linked in index.html via <script src="app.ts"></script>.',
      },
      {
        file: 'app.ts',
        title: 'Tipizare primitivă apiUrl: string',
        title_en: 'Primitive typing apiUrl: string',
        detail: 'Variabila apiUrl conține adnotarea explicită : string.',
        detail_en: 'Variable apiUrl includes explicit : string annotation.',
      },
      {
        file: 'app.ts',
        title: 'Tipizare primitivă maxTasksLimit: number',
        title_en: 'Primitive typing maxTasksLimit: number',
        detail: 'Variabila maxTasksLimit conține adnotarea explicită : number.',
        detail_en: 'Variable maxTasksLimit includes explicit : number annotation.',
      },
      {
        file: 'app.ts',
        title: 'Tipizare primitivă isAppReady: boolean',
        title_en: 'Primitive typing isAppReady: boolean',
        detail: 'Variabila isAppReady conține adnotarea explicită : boolean.',
        detail_en: 'Variable isAppReady includes explicit : boolean annotation.',
      },
      {
        file: 'app.ts',
        title: 'Union Type TaskStatus',
        title_en: 'Union Type TaskStatus',
        detail: 'Type Alias TaskStatus acceptă strict \'todo\' | \'in-progress\' | \'completed\'.',
        detail_en: 'Type Alias TaskStatus strictly allows \'todo\' | \'in-progress\' | \'completed\'.',
      },
      {
        file: 'app.ts',
        title: 'Model de date tipizat TaskItem',
        title_en: 'Typed data model TaskItem',
        detail: 'Type Alias TaskItem descrie proprietățile id, title, status, completed și opțional priority?.',
        detail_en: 'Type Alias TaskItem specifies id, title, status, completed and optional priority?.',
      },
      {
        file: 'app.ts',
        title: 'Colecție tipizată listaTaskuri: TaskItem[]',
        title_en: 'Typed collection listaTaskuri: TaskItem[]',
        detail: 'Array-ul principal listaTaskuri este declarat explicit ca TaskItem[] (sau Array<TaskItem>).',
        detail_en: 'Main array listaTaskuri is explicitly declared as TaskItem[] (or Array<TaskItem>).',
      },
      {
        file: 'app.ts',
        title: 'Semnătură funcție proceseazaTaskNou',
        title_en: 'Function signature proceseazaTaskNou',
        detail: 'Funcția proceseazaTaskNou primește (taskObj: TaskItem) și returnează explicit : boolean.',
        detail_en: 'Function proceseazaTaskNou accepts (taskObj: TaskItem) and returns explicit : boolean.',
      },
      {
        file: 'app.ts',
        title: 'Semnătură funcție afiseazaTask',
        title_en: 'Function signature afiseazaTask',
        detail: 'Funcția afiseazaTask primește (id: number) și returnează explicit : void.',
        detail_en: 'Function afiseazaTask accepts (id: number) and returns explicit : void.',
      },
      {
        file: 'app.ts',
        title: 'Funcție asincronă & Type Assertion',
        title_en: 'Async function & Type Assertion',
        detail: 'Funcția asincronă returnează : Promise<void> și asertează răspunsul cu as TaskItem[].',
        detail_en: 'Async function returns : Promise<void> and asserts server data with as TaskItem[].',
      },
      {
        file: 'app.ts',
        title: 'Zero Any Policy (fără tipul any)',
        title_en: 'Zero Any Policy (no any type)',
        detail: 'Regulă strictă QA: Este strict interzisă utilizarea lui any. Toate aparițiile lui any vor fi penalizate.',
        detail_en: 'Strict QA rule: any type is forbidden. Any occurrence of any will fail validation.',
      },
    ],
  },
  8: {
    businessTask:
      'Proiect Arhitectural (QA-Commerce): Echipa ta începe un proiect nou de QA Automation cu Playwright pentru magazinul online "QA-Commerce". Ca Test Architect, scrie structura de interfețe, Tipuri Utilitare (Omit) și clase Page Object Model (BasePage, HomePage, ProductPage) în pom.ts, demonstrând cei 4 Piloni OOP (Abstractizare, Moștenire, Încapsulare, Polimorfism).',
    businessTask_en:
      'Architecture Project (QA-Commerce): Your team is kicking off a new Playwright QA Automation project for the "QA-Commerce" online store. As Test Architect, build the interfaces, Utility Types (Omit), and Page Object Model classes (BasePage, HomePage, ProductPage) in pom.ts, demonstrating the 4 Pillars of OOP (Abstraction, Inheritance, Encapsulation, Polymorphism).',
    notes:
      'Provocare Bonus (Mid-Senior, opțională): Adaugă în BasePage metoda generică extrageDateDinPagina<T>(selector: string, dateSimulate: T): T și apeleaz-o cu <Produs> pentru a simula page.evaluate() tipizat din Playwright.',
    notes_en:
      'Bonus Challenge (Mid-Senior, optional): Add generic method extrageDateDinPagina<T>(selector: string, dateSimulate: T): T in BasePage and call it with <Produs> to simulate typed Playwright page.evaluate().',
    criteria: [
      {
        file: 'pom.ts',
        title: '1. Interfața de date Produs (id, nume, pret, inStoc)',
        title_en: '1. Data interface Produs (id, nume, pret, inStoc)',
        detail: 'Definește interface Produs cu proprietățile id: number, nume: string, pret: number și inStoc: boolean.',
        detail_en: 'Define interface Produs with id: number, nume: string, pret: number, and inStoc: boolean.',
      },
      {
        file: 'pom.ts',
        title: "2. Tipul Utilitar ProdusTest = Omit<Produs, 'id'>",
        title_en: "2. Utility Type ProdusTest = Omit<Produs, 'id'>",
        detail: "Folosește Omit<Produs, 'id'> pentru a elimina câmpul id din datele de test UI.",
        detail_en: "Use Omit<Produs, 'id'> to omit the id field from UI test payloads.",
      },
      {
        file: 'pom.ts',
        title: '3. Clasa abstractă BasePage (Abstractizare)',
        title_en: '3. Abstract class BasePage (Abstraction)',
        detail: 'Declară clasa părinte ca abstract class BasePage.',
        detail_en: 'Declare the base class as abstract class BasePage.',
      },
      {
        file: 'pom.ts',
        title: '4. Constructor protejat în BasePage (protected page)',
        title_en: '4. Protected constructor in BasePage (protected page)',
        detail: 'Primește și protejează obiectul page în constructor (ex: constructor(protected page: any) {} sau tip Mock Page).',
        detail_en: 'Accept and protect page in the constructor (e.g. constructor(protected page: any) {} or Mock Page type).',
      },
      {
        file: 'pom.ts',
        title: '5. Metoda comună navigeazaLa(url: string): void',
        title_en: '5. Common method navigeazaLa(url: string): void',
        detail: 'Adaugă metoda publică comună navigeazaLa(url: string): void în BasePage.',
        detail_en: 'Add shared public method navigeazaLa(url: string): void in BasePage.',
      },
      {
        file: 'pom.ts',
        title: '6. Metoda abstractă obligatorie valideazaIncarcarea(): void',
        title_en: '6. Mandatory abstract method valideazaIncarcarea(): void',
        detail: 'Declară abstract valideazaIncarcarea(): void; în BasePage pentru a impune contractul tuturor claselor copil.',
        detail_en: 'Declare abstract valideazaIncarcarea(): void; in BasePage to enforce the contract across child pages.',
      },
      {
        file: 'pom.ts',
        title: '7. Clasa HomePage extends BasePage (#search-bar privat + valideazaIncarcarea)',
        title_en: '7. HomePage extends BasePage (private #search-bar + valideazaIncarcarea)',
        detail: 'Extinde BasePage, încapsulează selectorul privat #search-bar și implementează valideazaIncarcarea().',
        detail_en: 'Extend BasePage, encapsulate private #search-bar selector, and implement valideazaIncarcarea().',
      },
      {
        file: 'pom.ts',
        title: '8. Clasa ProductPage extends BasePage (.add-to-cart-btn privat + valideazaIncarcarea)',
        title_en: '8. ProductPage extends BasePage (private .add-to-cart-btn + valideazaIncarcarea)',
        detail: 'Extinde BasePage, încapsulează selectorul privat .add-to-cart-btn și implementează valideazaIncarcarea().',
        detail_en: 'Extend BasePage, encapsulate private .add-to-cart-btn selector, and implement valideazaIncarcarea().',
      },
      {
        file: 'pom.ts',
        title: '9. Metoda E2E adaugaInCos(produs: ProdusTest) în ProductPage',
        title_en: '9. E2E method adaugaInCos(produs: ProdusTest) in ProductPage',
        detail: 'Primește parametrul tipizat ProdusTest și printează produs.nume în consolă cu console.log.',
        detail_en: 'Accept typed parameter ProdusTest and log produs.nume using console.log.',
      },
    ],
  },
  9: {
    businessTask:
      'Inițializarea oficială a framework-ului de automatizare Playwright pentru aplicația Task Tracker: configurează complet runner-ul în playwright.config.ts (țintind https://tasktracker.qualiadept.eu, cu atributul data-testid și trace-uri pentru debug) și curăță primul smoke test generat cu Playwright Codegen în task-tracker.spec.ts, respectând Zero Hard-Wait Policy.',
    businessTask_en:
      'Official Playwright automation framework initialization for Task Tracker: configure the runner in playwright.config.ts (targeting https://tasktracker.qualiadept.eu, with data-testid and failure traces) and clean up your first Codegen-generated smoke test in task-tracker.spec.ts following the Zero Hard-Wait Policy.',
    notes:
      'Lucrezi local în proiectul task-tracker-e2e și rulezi testul cu npx playwright test. Pe platformă ai două fișiere: playwright.config.ts (cu TODO-uri) și task-tracker.spec.ts (pornește cu cod brut Codegen pe care trebuie să-l cureți conform cerințelor 6–11).',
    notes_en:
      'Work locally in your task-tracker-e2e project and run npx playwright test. In this workspace you have two files: playwright.config.ts (with TODOs) and task-tracker.spec.ts (starts with raw Codegen output to clean up per criteria 6–11).',
    criteria: [
      {
        file: 'playwright.config.ts',
        title: '1. Importă defineConfig și devices din @playwright/test',
        title_en: '1. Import defineConfig and devices from @playwright/test',
        detail: "Importă ambele simboluri (defineConfig și devices) din '@playwright/test'.",
        detail_en: "Import both defineConfig and devices from '@playwright/test'.",
      },
      {
        file: 'playwright.config.ts',
        title: "2. Exportă defineConfig și setează testDir: './tests'",
        title_en: "2. Default export defineConfig with testDir: './tests'",
        detail: "Exportă configurația cu export default defineConfig({ testDir: './tests', ... }).",
        detail_en: "Export config via export default defineConfig({ testDir: './tests', ... }).",
      },
      {
        file: 'playwright.config.ts',
        title: '3. Timeout 30s și execuție paralelă (fullyParallel: true)',
        title_en: '3. 30s test timeout and fullyParallel: true',
        detail: 'Setează explicit timeout: 30_000 (sau 30000 / 30 * 1000) și fullyParallel: true.',
        detail_en: 'Explicitly set timeout: 30_000 (or 30000 / 30 * 1000) and fullyParallel: true.',
      },
      {
        file: 'playwright.config.ts',
        title: '4. Blocul use (baseURL, testIdAttribute, trace)',
        title_en: '4. use block (baseURL, testIdAttribute, trace)',
        detail:
          "Setează baseURL: 'https://tasktracker.qualiadept.eu' (sau 'http://localhost:3000' / process.env.BASE_URL ?? '...'), testIdAttribute: 'data-testid' și trace: 'on-first-retry'.",
        detail_en:
          "Set baseURL: 'https://tasktracker.qualiadept.eu' (or 'http://localhost:3000' / process.env.BASE_URL ?? '...'), testIdAttribute: 'data-testid', and trace: 'on-first-retry'.",
      },
      {
        file: 'playwright.config.ts',
        title: "5. Proiectul chromium cu devices['Desktop Chrome']",
        title_en: "5. chromium project using devices['Desktop Chrome']",
        detail: "Configurează în projects cel puțin proiectul { name: 'chromium', use: { ...devices['Desktop Chrome'] } } (recomandat și firefox, webkit).",
        detail_en: "Configure at least { name: 'chromium', use: { ...devices['Desktop Chrome'] } } inside projects (firefox and webkit recommended too).",
      },
      {
        file: 'task-tracker.spec.ts',
        title: '6. Importă test și expect din @playwright/test',
        title_en: '6. Import test and expect from @playwright/test',
        detail: "Importă runner-ul și asertările cu import { test, expect } from '@playwright/test';.",
        detail_en: "Import runner and assertions via import { test, expect } from '@playwright/test';.",
      },
      {
        file: 'task-tracker.spec.ts',
        title: '7. Test cu titlu descriptiv și fixture-ul { page }',
        title_en: '7. Descriptive test title and { page } fixture',
        detail: "Folosește test('...', async ({ page }) => { ... }) cu un titlu descriptiv de cel puțin 8 caractere (nu 'test').",
        detail_en: "Use test('...', async ({ page }) => { ... }) with a descriptive title of at least 8 characters (not 'test').",
      },
      {
        file: 'task-tracker.spec.ts',
        title: "8. Navigare relativă cu await page.goto('/')",
        title_en: "8. Relative navigation with await page.goto('/')",
        detail: "Navighează relativ cu await page.goto('/'), bazându-te pe baseURL din playwright.config.ts.",
        detail_en: "Navigate relatively via await page.goto('/'), relying on baseURL from playwright.config.ts.",
      },
      {
        file: 'task-tracker.spec.ts',
        title: '9. Interacțiune input-task-name (.fill) și submit-task-btn (.click)',
        title_en: '9. Fill input-task-name and click submit-task-btn',
        detail: "Folosește page.getByTestId('input-task-name').fill(...) și page.getByTestId('submit-task-btn').click().",
        detail_en: "Use page.getByTestId('input-task-name').fill(...) and page.getByTestId('submit-task-btn').click().",
      },
      {
        file: 'task-tracker.spec.ts',
        title: '10. Asertare web-first pe task-list (.toContainText)',
        title_en: '10. Web-first assertion on task-list (.toContainText)',
        detail: "Verifică lista cu await expect(page.getByTestId('task-list')).toContainText(...).",
        detail_en: "Assert the list contains the new task via await expect(page.getByTestId('task-list')).toContainText(...).",
      },
      {
        file: 'task-tracker.spec.ts',
        title: '11. Zero Hard-Wait Policy (fără waitForTimeout, force: true, URL absolut)',
        title_en: '11. Zero Hard-Wait Policy (no waitForTimeout, force: true, absolute URL)',
        detail: 'Regulă strictă QA: sunt interzise page.waitForTimeout(...), opțiunea { force: true } și URL-urile absolute în page.goto(...).',
        detail_en: 'Strict QA rule: page.waitForTimeout(...), { force: true }, and absolute URLs in page.goto(...) are forbidden.',
      },
    ],
  },
  10: {
    businessTask:
      'Scrie de la zero, fără Codegen, prima suită E2E completă pentru aplicația Task Tracker v1.1 în fișierul task-tracker-e2e.spec.ts: grupare cu test.describe, setup în test.beforeEach (handler pentru pop-up + navigare relativă), acțiuni de bază (fill, selectOption, click, check, uncheck) și respectarea politicii Clean Code & Inspector Hygiene.',
    businessTask_en:
      'Write from scratch, without Codegen, your first complete E2E suite for Task Tracker v1.1 in task-tracker-e2e.spec.ts: grouping with test.describe, setup in test.beforeEach (promo handler + relative navigation), core actions (fill, selectOption, click, check, uncheck), and the Clean Code & Inspector Hygiene Policy.',
    notes:
      'Lucrezi local în proiectul task-tracker-e2e (config-ul din S9 rămâne neschimbat) și rulezi suita cu npx playwright test tests/task-tracker-e2e.spec.ts. Starter-ul conține intenționat un apel page.pause() pe care trebuie să-l ștergi complet (inclusiv din comentarii) înainte de Submit.',
    notes_en:
      'Work locally in your task-tracker-e2e project (your S9 config stays unchanged) and run npx playwright test tests/task-tracker-e2e.spec.ts. The starter intentionally includes a page.pause() call that you must delete completely (including from comments) before Submit.',
    criteria: [
      {
        file: 'task-tracker-e2e.spec.ts',
        title: '1. Importă test și expect din @playwright/test',
        title_en: '1. Import test and expect from @playwright/test',
        detail: "Importă ambele simboluri (test și expect, în orice ordine) din '@playwright/test'.",
        detail_en: "Import both test and expect (in any order) from '@playwright/test'.",
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        title: "2. Grupează testele într-un test.describe('<titlu descriptiv>', () => { ... })",
        title_en: "2. Group the tests in a test.describe('<descriptive title>', () => { ... })",
        detail: 'Grupează toate testele într-un test.describe cu un titlu descriptiv de minimum 3 caractere.',
        detail_en: 'Group all tests inside a test.describe block with a descriptive title of at least 3 characters.',
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        title: "3. test.beforeEach cu page.addLocatorHandler pentru close-promo-btn și await page.goto('/')",
        title_en: "3. test.beforeEach with page.addLocatorHandler for close-promo-btn and await page.goto('/')",
        detail: "În test.beforeEach(async ({ page }) => { ... }), înregistrează page.addLocatorHandler pentru close-promo-btn și navighează relativ cu await page.goto('/').",
        detail_en: "Inside test.beforeEach(async ({ page }) => { ... }), register page.addLocatorHandler for close-promo-btn and navigate relatively with await page.goto('/').",
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        title: '4. Verifică submit-task-btn cu toBeDisabled() înainte și toBeEnabled() după completare',
        title_en: '4. Check submit-task-btn with toBeDisabled() before and toBeEnabled() after filling in',
        detail: 'Verifică starea butonului submit-task-btn cu web-first assertions: toBeDisabled() inițial și toBeEnabled() după completarea câmpului.',
        detail_en: 'Assert submit-task-btn state with web-first assertions: toBeDisabled() initially and toBeEnabled() after filling in.',
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        title: "5. fill() pe input-task-name, selectOption('high') pe select-task-priority, click() pe submit-task-btn",
        title_en: "5. fill() on input-task-name, selectOption('high') on select-task-priority, click() on submit-task-btn",
        detail: "Completează input-task-name cu .fill(...), alege prioritatea 'high' (sau eticheta 'Ridicată') din select-task-priority cu .selectOption(...) și salvează cu .click() pe submit-task-btn.",
        detail_en: "Fill input-task-name with .fill(...), pick priority 'high' (or label 'Ridicată') in select-task-priority via .selectOption(...), and click submit-task-btn.",
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        title: "6. Verifică lista cu toContainText(...) și câmpul golit cu toHaveValue('')",
        title_en: "6. Check the list with toContainText(...) and the cleared field with toHaveValue('')",
        detail: "Confirmă apariția task-ului în task-list cu .toContainText(...) și resetarea câmpului input-task-name cu .toHaveValue('') sau .toBeEmpty().",
        detail_en: "Confirm the new task appears in task-list using .toContainText(...) and that input-task-name cleared via .toHaveValue('') or .toBeEmpty().",
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        title: '7. checkbox-task-1: check() + toBeChecked(), apoi uncheck() + not.toBeChecked()',
        title_en: '7. checkbox-task-1: check() + toBeChecked(), then uncheck() + not.toBeChecked()',
        detail: 'Pe checkbox-task-1 folosește .check() (sau .setChecked(true)) + .toBeChecked(), apoi .uncheck() (sau .setChecked(false)) + .not.toBeChecked().',
        detail_en: 'On checkbox-task-1 use .check() (or .setChecked(true)) + .toBeChecked(), then .uncheck() (or .setChecked(false)) + .not.toBeChecked().',
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        title: '8. Șterge task-ul 1 (delete-btn-1) și confirmă eliminarea',
        title_en: '8. Delete task 1 (delete-btn-1) and confirm its removal',
        detail: 'Dă click pe delete-btn-1 și confirmă eliminarea cu not.toBeAttached(), toBeHidden(), toHaveCount(4), not.toContainText(...) sau not.toBeVisible().',
        detail_en: 'Click delete-btn-1 and verify removal with not.toBeAttached(), toBeHidden(), toHaveCount(4), not.toContainText(...), or not.toBeVisible().',
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        title: '9. Minimum 3 teste cu titluri descriptive și fixture-ul { page }',
        title_en: '9. At least 3 tests with descriptive titles and the { page } fixture',
        detail: "Suita trebuie să conțină cel puțin 3 teste test('...', async ({ page }) => { ... }) cu titluri descriptive de minimum 8 caractere (nu 'test').",
        detail_en: "The suite must have at least 3 tests test('...', async ({ page }) => { ... }) with descriptive titles of at least 8 characters (not 'test').",
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        title: '10. Clean Code & Inspector Hygiene (fără page.pause, waitForTimeout, force: true, URL absolut, expect(await))',
        title_en: '10. Clean Code & Inspector Hygiene (no page.pause, waitForTimeout, force: true, absolute URL, expect(await))',
        detail: 'Regulă strictă QA (inclusiv în comentarii!): sunt interzise page.pause(), waitForTimeout(), { force: true }, adresele absolute în goto() și expect(await ...).',
        detail_en: 'Strict QA rule (including inside comments!): page.pause(), waitForTimeout(), { force: true }, absolute URLs in goto(), and expect(await ...) are forbidden.',
      },
    ],
  },
  11: {
    businessTask:
      'Refactorizează suita legacy din task-tracker-locators.spec.ts într-o suită modernă și rezilientă folosind Piramida Localizatorilor Playwright (getByRole, getByPlaceholder, getByLabel, getByText), filtrare semantică (.filter({ hasText })) și chaining pentru task-uri create dinamic (ID generat cu Date.now()).',
    businessTask_en:
      'Refactor the legacy suite in task-tracker-locators.spec.ts into a modern, resilient suite using the Playwright Locator Pyramid (getByRole, getByPlaceholder, getByLabel, getByText), semantic row filtering (.filter({ hasText })), and chaining for dynamically created tasks (ID generated with Date.now()).',
    notes:
      'Lucrezi local în proiectul task-tracker-e2e (config-ul rămâne neschimbat) și rulezi cu npx playwright test tests/task-tracker-locators.spec.ts. Starter-ul conține intenționat selectoare fragile (XPath, CSS, .nth()) și waitForTimeout() — șterge-le complet, inclusiv din comentarii TODO, și folosește diacritice cu virgulă dedesubt ("Salvează", "Șterge", "Nu, mulțumesc").',
    notes_en:
      'Work locally in your task-tracker-e2e project (your config stays unchanged) and run npx playwright test tests/task-tracker-locators.spec.ts. The starter intentionally contains fragile selectors (XPath, CSS, .nth()) and waitForTimeout() — delete them completely, including from TODO comments, and match exact Romanian diacritics ("Salvează", "Șterge", "Nu, mulțumesc").',
    criteria: [
      {
        file: 'task-tracker-locators.spec.ts',
        title: '1. Importă test și expect din @playwright/test',
        title_en: '1. Import test and expect from @playwright/test',
        detail: "Importă ambele simboluri (test și expect, în orice ordine) din '@playwright/test'.",
        detail_en: "Import both test and expect (in any order) from '@playwright/test'.",
      },
      {
        file: 'task-tracker-locators.spec.ts',
        title: "2. Grupează testele într-un test.describe('<titlu descriptiv>', () => { ... })",
        title_en: "2. Group all tests inside test.describe('<descriptive title>', () => { ... })",
        detail: 'Grupează toate testele într-un test.describe cu un titlu descriptiv de minimum 3 caractere.',
        detail_en: 'Group all tests inside a test.describe block with a descriptive title of at least 3 characters.',
      },
      {
        file: 'task-tracker-locators.spec.ts',
        title: "3. test.beforeEach cu addLocatorHandler, goto('/') și getByRole('listitem')",
        title_en: "3. test.beforeEach with addLocatorHandler, goto('/'), and getByRole('listitem')",
        detail: "Înregistrează page.addLocatorHandler pentru pop-up-ul promoțional, navighează relativ cu await page.goto('/') și așteaptă cele 5 rânduri cu page.getByRole('listitem').",
        detail_en: "Register page.addLocatorHandler for the promo pop-up, navigate relatively via await page.goto('/'), and wait for the 5 rows using page.getByRole('listitem').",
      },
      {
        file: 'task-tracker-locators.spec.ts',
        title: "4. Locatori semantici pentru formular (getByPlaceholder / textbox și getByLabel('Prioritate') / combobox)",
        title_en: "4. Semantic form locators (getByPlaceholder / textbox and getByLabel('Prioritate') / combobox)",
        detail: "Completează numele task-ului cu getByPlaceholder(...) (sau getByRole('textbox')) și alege prioritatea cu getByLabel('Prioritate', { exact: true }) (sau getByRole('combobox')).",
        detail_en: "Fill the task name with getByPlaceholder(...) (or getByRole('textbox')) and select priority using getByLabel('Prioritate', { exact: true }) (or getByRole('combobox')).",
      },
      {
        file: 'task-tracker-locators.spec.ts',
        title: "5. Buton Salvează cu getByRole('button') + toBeDisabled() și toBeEnabled()",
        title_en: "5. Save button with getByRole('button') + toBeDisabled() and toBeEnabled()",
        detail: "Localizează butonul cu getByRole('button', { name: 'Salvează', exact: true }) și verifică .toBeDisabled() inițial și .toBeEnabled() după completare.",
        detail_en: "Locate the button with getByRole('button', { name: 'Salvează', exact: true }) and assert .toBeDisabled() initially and .toBeEnabled() after filling.",
      },
      {
        file: 'task-tracker-locators.spec.ts',
        title: "6. Filtrare semantică cu getByRole('listitem').filter({ hasText }) și verificare prioritate 'Ridicată'",
        title_en: "6. Semantic row filtering with getByRole('listitem').filter({ hasText }) and 'Ridicată' priority check",
        detail: "Localizează rândul cu page.getByRole('listitem').filter({ hasText: ... }) și verifică eticheta 'Ridicată' cu getByText(...) sau toContainText(...).",
        detail_en: "Locate the row via page.getByRole('listitem').filter({ hasText: ... }) and verify the 'Ridicată' badge with getByText(...) or toContainText(...).",
      },
      {
        file: 'task-tracker-locators.spec.ts',
        title: "7. Checkbox semantic cu getByRole('checkbox'): check() + toBeChecked(), apoi uncheck() + not.toBeChecked()",
        title_en: "7. Semantic checkbox with getByRole('checkbox'): check() + toBeChecked(), then uncheck() + not.toBeChecked()",
        detail: "Folosește getByRole('checkbox', ...) cu .check() + .toBeChecked(), apoi .uncheck() + .not.toBeChecked().",
        detail_en: "Use getByRole('checkbox', ...) with .check() + .toBeChecked(), then .uncheck() + .not.toBeChecked().",
      },
      {
        file: 'task-tracker-locators.spec.ts',
        title: "8. Ștergere task dinamic prin chaining (.filter({ hasText }) + getByRole('button', { name: 'Șterge' }))",
        title_en: "8. Dynamic task deletion via chaining (.filter({ hasText }) + getByRole('button', { name: 'Șterge' }))",
        detail: "Creează un task nou, izolează-l cu .filter({ hasText: ... }), apasă .getByRole('button', { name: 'Șterge' }).click() și confirmă dispariția (toHaveCount(0) / not.toBeAttached() / toBeHidden()).",
        detail_en: "Create a new task, isolate it with .filter({ hasText: ... }), click .getByRole('button', { name: 'Șterge' }).click(), and confirm removal (toHaveCount(0) / not.toBeAttached() / toBeHidden()).",
      },
      {
        file: 'task-tracker-locators.spec.ts',
        title: '9. Minimum 3 teste izolate cu titluri descriptive și fixture-ul { page }',
        title_en: '9. At least 3 isolated tests with descriptive titles and the { page } fixture',
        detail: "Suita trebuie să conțină cel puțin 3 teste test('...', async ({ page }) => { ... }) cu titluri descriptive de minimum 8 caractere (nu 'test').",
        detail_en: "The suite must have at least 3 tests test('...', async ({ page }) => { ... }) with descriptive titles of at least 8 characters (not 'test').",
      },
      {
        file: 'task-tracker-locators.spec.ts',
        title: '10. Zero Fragile Selectors & Clean Code Policy (fără XPath, CSS .locator, .nth(), waitForTimeout, pause, force, URL absolut, expect(await))',
        title_en: '10. Zero Fragile Selectors & Clean Code Policy (no XPath, CSS .locator, .nth(), waitForTimeout, pause, force, absolute URL, expect(await))',
        detail: 'Regulă strictă QA (inclusiv în comentarii!): sunt interzise selectoarele XPath/CSS în .locator(), .nth(), waitForTimeout(), page.pause(), { force: true }, URL-urile absolute în goto() și expect(await ...).',
        detail_en: 'Strict QA rule (including inside comments!): XPath/CSS .locator() selectors, .nth(), waitForTimeout(), page.pause(), { force: true }, absolute URLs in goto(), and expect(await ...) are forbidden.',
      },
    ],
  },
  12: {
    businessTask:
      'Transformă verificările de tip „fotografie” din task-tracker-assertions.spec.ts (isVisible(), count(), inputValue(), expect(await ...)) în asertări web-first care se reîncearcă: starea formularului, conținut și valori, clasa completed, asertări soft cu mesaj, alerta nativă la salvarea offline, ghidul din iframe și raportul deschis într-un tab nou.',
    businessTask_en:
      'Turn the snapshot checks in task-tracker-assertions.spec.ts (isVisible(), count(), inputValue(), expect(await ...)) into retrying web-first assertions: form state, content and values, the completed class, soft assertions with a message, the native alert on an offline save, the guide in the iframe and the report opened in a new tab.',
    notes:
      'Lucrezi local în proiectul task-tracker-e2e (config-ul rămâne neschimbat) și rulezi cu npx playwright test tests/task-tracker-assertions.spec.ts. Pornește de la starter: păstrează locatorii semantici din M11 și înlocuiește fiecare „fotografie” cu asertarea web-first potrivită. Șterge toate TODO-urile înainte de Submit — politica Zero Non-Retrying Assertions se aplică și în comentarii.',
    notes_en:
      'Work locally in your task-tracker-e2e project (your config stays unchanged) and run npx playwright test tests/task-tracker-assertions.spec.ts. Start from the starter: keep the semantic locators from M11 and replace every snapshot check with the matching web-first assertion. Delete all TODO comments before Submit — the Zero Non-Retrying Assertions policy also applies to comments.',
    criteria: [
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '1. Importă test și expect din @playwright/test',
        title_en: '1. Import test and expect from @playwright/test',
        detail: 'Importă test și expect din @playwright/test.',
        detail_en: 'Import test and expect from @playwright/test.',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '2. test.describe + test.beforeEach: pop-up, goto(\'/\'), spinner ascuns și 5 rânduri',
        title_en: '2. test.describe + test.beforeEach: pop-up, goto(\'/\'), hidden spinner and 5 rows',
        detail: 'Grupează testele într-un test.describe și adaugă test.beforeEach cu addLocatorHandler, await page.goto(\'/\'), spinner-ul „Se încarcă datele…” ascuns (toBeHidden) și cele 5 rânduri (getByRole(\'listitem\') + toHaveCount(5)).',
        detail_en: 'Group the tests in test.describe and add a test.beforeEach with addLocatorHandler, await page.goto(\'/\'), the hidden spinner (toBeHidden) and the 5 rows (getByRole(\'listitem\') + toHaveCount(5)).',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '3. Starea formularului: toBeDisabled / toBeEnabled și mesajul de eroare vizibil, cu text exact',
        title_en: '3. Form state: toBeDisabled / toBeEnabled and the visible error message with its exact text',
        detail: 'Verifică butonul Salvează (getByRole(\'button\', { name: \'Salvează\' })) cu toBeDisabled() și toBeEnabled(), apoi mesajul de eroare cu toBeVisible() și toHaveText(\'Numele task-ului nu poate fi gol!\').',
        detail_en: 'Check the Salvează button (getByRole(\'button\', { name: \'Salvează\' })) with toBeDisabled() and toBeEnabled(), then the error message with toBeVisible() and toHaveText(\'Numele task-ului nu poate fi gol!\').',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '4. Task urgent nou: eticheta „Ridicată”, formularul resetat (\'\' / \'medium\') și 6 rânduri',
        title_en: '4. New urgent task: the „Ridicată” badge, the form reset (\'\' / \'medium\') and 6 rows',
        detail: 'Creează un task cu prioritatea high, verifică eticheta „Ridicată”, câmpul gol (toHaveValue(\'\') sau toBeEmpty()), prioritatea resetată (toHaveValue(\'medium\')) și 6 rânduri (toHaveCount(6)).',
        detail_en: 'Create a task with priority high, check the „Ridicată” badge, the empty field (toHaveValue(\'\') or toBeEmpty()), the reset priority (toHaveValue(\'medium\')) and 6 rows (toHaveCount(6)).',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '5. Finalizare: toBeChecked + toContainClass(\'completed\'), apoi invers',
        title_en: '5. Completion: toBeChecked + toContainClass(\'completed\'), then the reverse',
        detail: 'Bifează task-ul cu getByRole(\'checkbox\') + check(), verifică toBeChecked() și clasa completed pe titlu (toContainClass(\'completed\')), apoi uncheck() + not.toBeChecked() + not.toContainClass(\'completed\').',
        detail_en: 'Check the task with getByRole(\'checkbox\') + check(), assert toBeChecked() and the completed class on the title (toContainClass(\'completed\')), then uncheck() + not.toBeChecked() + not.toContainClass(\'completed\').',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '6. Minimum două expect.soft și cel puțin o asertare cu mesaj personalizat',
        title_en: '6. At least two expect.soft and at least one assertion with a custom message',
        detail: 'Folosește cel puțin două asertări expect.soft(...) și cel puțin o asertare cu mesaj personalizat: expect(locator, \'mesaj\').toBe...().',
        detail_en: 'Use at least two expect.soft(...) assertions and at least one assertion with a custom message: expect(locator, \'message\').toBe...().',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '7. Alerta nativă la salvarea offline: setOffline(true), dialog, message() și accept()',
        title_en: '7. Native alert on an offline save: setOffline(true), dialog, message() and accept()',
        detail: 'Oprește rețeaua cu context.setOffline(true), prinde alerta cu page.waitForEvent(\'dialog\') (sau page.once(\'dialog\')), verifică dialog.message() = \'Eroare la salvarea pe rețea!\' și închide-o cu dialog.accept().',
        detail_en: 'Turn the network off with context.setOffline(true), catch the alert with page.waitForEvent(\'dialog\') (or page.once(\'dialog\')), check dialog.message() = \'Eroare la salvarea pe rețea!\' and close it with dialog.accept().',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '8. Ghidul din iframe: contentFrame() / frameLocator(), „Am înțeles” și „Ghid citit ✓”',
        title_en: '8. The guide in the iframe: contentFrame() / frameLocator(), „Am înțeles” and „Ghid citit ✓”',
        detail: 'Intră în iframe-ul „Ghid rapid” cu page.getByTitle(\'Ghid rapid\').contentFrame() (sau frameLocator), apasă „Am înțeles” și verifică mesajul „Ghid citit ✓” (toHaveText / toBeVisible).',
        detail_en: 'Enter the „Ghid rapid” iframe with page.getByTitle(\'Ghid rapid\').contentFrame() (or frameLocator), click „Am înțeles” and check the „Ghid citit ✓” message (toHaveText / toBeVisible).',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '9. Tab nou: waitForEvent(\'popup\') înainte de click pe Raport, toHaveURL și „Total: 5”',
        title_en: '9. New tab: waitForEvent(\'popup\') before clicking Raport, toHaveURL and „Total: 5”',
        detail: 'Pornește așteptarea cu const popupPromise = page.waitForEvent(\'popup\') ÎNAINTE de click pe linkul Raport (getByRole(\'link\', { name: \'Raport\' })), apoi verifică noul tab cu toHaveURL(...) și textul „Total: 5”.',
        detail_en: 'Start waiting with const popupPromise = page.waitForEvent(\'popup\') BEFORE clicking the Raport link (getByRole(\'link\', { name: \'Raport\' })), then check the new tab with toHaveURL(...) and the text „Total: 5”.',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '10. Minimum 5 teste izolate cu titluri descriptive și fixture-ul { page }',
        title_en: '10. At least 5 isolated tests with descriptive titles and the { page } fixture',
        detail: 'Suita trebuie să conțină cel puțin 5 teste test(\'...\', async ({ page }) => { ... }) cu titluri descriptive de minimum 8 caractere (nu \'test\').',
        detail_en: 'The suite must contain at least 5 tests test(\'...\', async ({ page }) => { ... }) with descriptive titles of at least 8 characters (not \'test\').',
      },
      {
        file: 'task-tracker-assertions.spec.ts',
        title: '11. Zero Non-Retrying Assertions & Clean Code (fără isVisible(), count(), inputValue(), textContent(), expect(await), selectori fragili, hard wait)',
        title_en: '11. Zero Non-Retrying Assertions & Clean Code (no isVisible(), count(), inputValue(), textContent(), expect(await), fragile selectors, hard waits)',
        detail: 'Elimină oriunde din fișier (inclusiv din comentarii) verificările care nu se reîncearcă (isVisible(), isChecked(), isDisabled(), inputValue(), textContent(), getAttribute(), count(), expect(await ...)) și tiparele interzise din M11 (XPath/CSS în locator(), css=, nth(), getByTestId pe formular/listă, page.pause(), waitForTimeout(), { force: true }, URL absolut în goto()).',
        detail_en: 'Remove everywhere in the file (including comments) the non-retrying checks (isVisible(), isChecked(), isDisabled(), inputValue(), textContent(), getAttribute(), count(), expect(await ...)) and the patterns banned since M11 (XPath/CSS in locator(), css=, nth(), getByTestId on the form/list, page.pause(), waitForTimeout(), { force: true }, absolute URL in goto()).',
      },
    ],
  },
  13: {
    businessTask:
      'Refactorizează suita M12 după modelul Page Object: clasa TaskTrackerPage (TaskTrackerPage.ts) ține locatorii semantici și acțiunile paginii (goto, addTask, taskRow, completeTask, deleteTask), iar task-tracker-pom.spec.ts descrie doar scenariile și asertările web-first.',
    businessTask_en:
      'Refactor the M12 suite using the Page Object pattern: the TaskTrackerPage class (TaskTrackerPage.ts) holds the semantic locators and the page actions (goto, addTask, taskRow, completeTask, deleteTask), and task-tracker-pom.spec.ts only describes the scenarios and the web-first assertions.',
    notes:
      'Lucrezi local în proiectul task-tracker-e2e: pune clasa în pages/TaskTrackerPage.ts (sau lângă test) și testele în tests/task-tracker-pom.spec.ts, apoi rulează npx playwright test tests/task-tracker-pom.spec.ts. În platformă completezi ambele fișiere. Regula de aur: clasa descrie pagina (locatori + acțiuni), testul o verifică (expect). Șterge toate TODO-urile înainte de Submit — politica Zero Raw Locators se aplică și în comentarii.',
    notes_en:
      'Work locally in your task-tracker-e2e project: put the class in pages/TaskTrackerPage.ts (or next to the test) and the tests in tests/task-tracker-pom.spec.ts, then run npx playwright test tests/task-tracker-pom.spec.ts. In the platform you fill in both files. Golden rule: the class describes the page (locators + actions), the test checks it (expect). Delete all TODO comments before Submit — the Zero Raw Locators policy also applies to comments.',
    criteria: [
      {
        file: 'TaskTrackerPage.ts',
        title: '1. Importă tipurile Page și Locator și exportă clasa TaskTrackerPage',
        title_en: '1. Import the Page and Locator types and export the TaskTrackerPage class',
        detail: 'Importă tipurile din Playwright (import { type Page, type Locator } from \'@playwright/test\') și exportă clasa: export class TaskTrackerPage { ... }.',
        detail_en: 'Import the Playwright types (import { type Page, type Locator } from \'@playwright/test\') and export the class: export class TaskTrackerPage { ... }.',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '2. constructor(page: Page) și minimum 4 câmpuri readonly de tip Locator',
        title_en: '2. constructor(page: Page) and at least 4 readonly Locator fields',
        detail: 'Clasa primește pagina în constructor (constructor(page: Page)) și declară cel puțin 4 câmpuri readonly cu tipul explicit Locator (ex: readonly saveButton: Locator;).',
        detail_en: 'The class receives the page in its constructor (constructor(page: Page)) and declares at least 4 readonly fields with the explicit Locator type (e.g. readonly saveButton: Locator;).',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '3. Locatori semantici creați în constructor: câmpul de text, prioritatea, butonul Salvează și rândurile',
        title_en: '3. Semantic locators built in the constructor: text field, priority, the Salvează button and the rows',
        detail: 'În constructor atribuie locatorii semantici din M11: this.x = page.getByPlaceholder(...) (sau getByRole(\'textbox\')), page.getByLabel(\'Prioritate\') (sau getByRole(\'combobox\')), page.getByRole(\'button\', { name: \'Salvează\' }) și page.getByRole(\'listitem\').',
        detail_en: 'In the constructor, assign the M11 semantic locators: this.x = page.getByPlaceholder(...) (or getByRole(\'textbox\')), page.getByLabel(\'Prioritate\') (or getByRole(\'combobox\')), page.getByRole(\'button\', { name: \'Salvează\' }) and page.getByRole(\'listitem\').',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '4. Metoda goto(): addLocatorHandler, goto(\'/\') și așteptarea spinner-ului ascuns',
        title_en: '4. The goto() method: addLocatorHandler, goto(\'/\') and waiting for the hidden spinner',
        detail: 'Adaugă async goto() care înregistrează this.page.addLocatorHandler(...) pentru pop-up, navighează cu await this.page.goto(\'/\') și așteaptă spinner-ul: await this.spinner.waitFor({ state: \'hidden\' }).',
        detail_en: 'Add async goto() that registers this.page.addLocatorHandler(...) for the pop-up, navigates with await this.page.goto(\'/\') and waits for the spinner: await this.spinner.waitFor({ state: \'hidden\' }).',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '5. Tipul Priority = \'low\' | \'medium\' | \'high\' și addTask(name: string, priority: Priority)',
        title_en: '5. The Priority = \'low\' | \'medium\' | \'high\' type and addTask(name: string, priority: Priority)',
        detail: 'Definește type Priority = \'low\' | \'medium\' | \'high\' și metoda async addTask(name: string, priority: Priority = \'medium\') care, în ordine, completează câmpul (fill), alege prioritatea (selectOption) și apasă Salvează (click).',
        detail_en: 'Define type Priority = \'low\' | \'medium\' | \'high\' and the method async addTask(name: string, priority: Priority = \'medium\') that, in order, fills the field (fill), picks the priority (selectOption) and clicks Salvează (click).',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '6. taskRow(name) cu .filter({ hasText }), apoi completeTask(name) și deleteTask(name) construite pe taskRow',
        title_en: '6. taskRow(name) with .filter({ hasText }), then completeTask(name) and deleteTask(name) built on taskRow',
        detail: 'Adaugă taskRow(name: string): Locator { return this.rows.filter({ hasText: name }); }, apoi completeTask(name: string) cu this.taskRow(name).getByRole(\'checkbox\').check() și deleteTask(name: string) cu this.taskRow(name).getByRole(\'button\', { name: \'Șterge\' }).click().',
        detail_en: 'Add taskRow(name: string): Locator { return this.rows.filter({ hasText: name }); }, then completeTask(name: string) with this.taskRow(name).getByRole(\'checkbox\').check() and deleteTask(name: string) with this.taskRow(name).getByRole(\'button\', { name: \'Șterge\' }).click().',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '7. Clasa de pagină fără asertări și fără selectori fragili (inclusiv în comentarii)',
        title_en: '7. Page class without assertions and without fragile selectors (including comments)',
        detail: 'Clasa de pagină descrie pagina, nu o verifică: fără expect(...) și fără test(...). Sunt interzise și aici selectorii fragili (XPath, CSS în locator(), nth(), getByTestId pe formular/listă), waitForTimeout(), pause(), { force: true } și URL-ul absolut în goto().',
        detail_en: 'The page class describes the page, it does not check it: no expect(...) and no test(...). Fragile selectors (XPath, CSS in locator(), nth(), getByTestId on the form/list), waitForTimeout(), pause(), { force: true } and absolute URLs in goto() are also banned here.',
      },
      {
        file: 'task-tracker-pom.spec.ts',
        title: '8. Importă test și expect din @playwright/test și TaskTrackerPage din fișierul clasei',
        title_en: '8. Import test and expect from @playwright/test and TaskTrackerPage from the class file',
        detail: 'Importă import { test, expect } from \'@playwright/test\' și import { TaskTrackerPage } from \'./TaskTrackerPage\' (sau calea relativă din proiectul tău, ex: \'../pages/TaskTrackerPage\').',
        detail_en: 'Import import { test, expect } from \'@playwright/test\' and import { TaskTrackerPage } from \'./TaskTrackerPage\' (or the relative path in your project, e.g. \'../pages/TaskTrackerPage\').',
      },
      {
        file: 'task-tracker-pom.spec.ts',
        title: '9. test.describe + test.beforeEach: new TaskTrackerPage(page) și await goto()',
        title_en: '9. test.describe + test.beforeEach: new TaskTrackerPage(page) and await goto()',
        detail: 'Grupează testele într-un test.describe și creează pagina o singură dată, în test.beforeEach(async ({ page }) => { tracker = new TaskTrackerPage(page); await tracker.goto(); }).',
        detail_en: 'Group the tests in a test.describe and create the page once, in test.beforeEach(async ({ page }) => { tracker = new TaskTrackerPage(page); await tracker.goto(); }).',
      },
      {
        file: 'task-tracker-pom.spec.ts',
        title: '10. Testele folosesc acțiunile clasei: addTask, taskRow, completeTask și deleteTask',
        title_en: '10. The tests use the class actions: addTask, taskRow, completeTask and deleteTask',
        detail: 'Scenariile trebuie să apeleze metodele clasei: tracker.addTask(...), tracker.taskRow(...), tracker.completeTask(...) și tracker.deleteTask(...).',
        detail_en: 'The scenarios must call the class methods: tracker.addTask(...), tracker.taskRow(...), tracker.completeTask(...) and tracker.deleteTask(...).',
      },
      {
        file: 'task-tracker-pom.spec.ts',
        title: '11. Asertări web-first pe locatorii clasei: rândul nou, 6 rânduri, clasa completed și rândul șters',
        title_en: '11. Web-first assertions on the class locators: the new row, 6 rows, the completed class and the deleted row',
        detail: 'Verifică prin locatorii clasei: await expect(tracker.taskRow(nume)).toBeVisible(), await expect(tracker.rows).toHaveCount(6), clasa completed pe titlu (toContainClass(\'completed\')) și dispariția rândului șters: await expect(tracker.taskRow(nume)).toHaveCount(0).',
        detail_en: 'Assert through the class locators: await expect(tracker.taskRow(name)).toBeVisible(), await expect(tracker.rows).toHaveCount(6), the completed class on the title (toContainClass(\'completed\')) and the deleted row being gone: await expect(tracker.taskRow(name)).toHaveCount(0).',
      },
      {
        file: 'task-tracker-pom.spec.ts',
        title: '12. Minimum 4 teste izolate cu titluri descriptive',
        title_en: '12. At least 4 isolated tests with descriptive titles',
        detail: 'Suita trebuie să conțină cel puțin 4 teste test(\'...\', async () => { ... }) cu titluri descriptive de minimum 8 caractere (nu \'test\').',
        detail_en: 'The suite must contain at least 4 tests test(\'...\', async () => { ... }) with descriptive titles of at least 8 characters (not \'test\').',
      },
      {
        file: 'task-tracker-pom.spec.ts',
        title: '13. Zero Raw Locators în teste (fără page.getBy..., page.goto, locator(), nth(), getByTestId, verificări „fotografie”, hard wait – inclusiv în comentarii)',
        title_en: '13. Zero Raw Locators in tests (no page.getBy..., page.goto, locator(), nth(), getByTestId, snapshot checks, hard waits – including comments)',
        detail: 'Testele vorbesc cu pagina doar prin TaskTrackerPage. Elimină oriunde din fișier (inclusiv din comentarii) page.getBy...(), page.goto(), locator(), nth(), getByTestId(), verificările care nu se reîncearcă (isVisible(), count(), inputValue(), expect(await ...)), waitForTimeout(), pause() și { force: true }.',
        detail_en: 'The tests talk to the page only through TaskTrackerPage. Remove everywhere in the file (including comments) page.getBy...(), page.goto(), locator(), nth(), getByTestId(), non-retrying checks (isVisible(), count(), inputValue(), expect(await ...)), waitForTimeout(), pause() and { force: true }.',
      },
    ],
  },
  14: {
    businessTask:
      'Scrie setup-ul o singură dată și rulează același test pe mai multe seturi de date: fixture-ul tracker (fixtures.ts) creează clasa ta TaskTrackerPage din Sesiunea 13 și deschide pagina, iar task-tracker-data.spec.ts generează câte un test pentru fiecare task din tasks.json. Testele rulează în Chromium real.',
    businessTask_en:
      'Write the setup once and run the same test on several data sets: the tracker fixture (fixtures.ts) creates your TaskTrackerPage class from Session 13 and opens the page, and task-tracker-data.spec.ts generates one test for every task in tasks.json. The tests run in real Chromium.',
    notes:
      'TaskTrackerPage.ts este completat automat cu clasa ta din Sesiunea 13 (exportă și tipul priorității). În platformă cele 4 fișiere stau în același folder, deci importurile folosesc \'./\': \'./fixtures\', \'./TaskTrackerPage\', \'./tasks.json\'. Local rulezi cu npx playwright test tests/task-tracker-data.spec.ts. Datele se importă (import tasks from \'./tasks.json\'), nu se citesc cu fs. Șterge toate TODO-urile înainte de Submit.',
    notes_en:
      'TaskTrackerPage.ts is filled in automatically with your Session 13 class (it also exports the priority type). In the platform the 4 files sit in the same folder, so imports use \'./\': \'./fixtures\', \'./TaskTrackerPage\', \'./tasks.json\'. Locally you run npx playwright test tests/task-tracker-data.spec.ts. The data is imported (import tasks from \'./tasks.json\'), not read with fs. Delete all TODO comments before Submit.',
    criteria: [
      {
        file: 'TaskTrackerPage.ts',
        title: '1. Clasa TaskTrackerPage din Sesiunea 13 (export, constructor(page: Page), goto, addTask, taskRow)',
        title_en: '1. The TaskTrackerPage class from Session 13 (export, constructor(page: Page), goto, addTask, taskRow)',
        detail: 'Fișierul trebuie să conțină clasa ta din Sesiunea 13: export class TaskTrackerPage cu constructor(page: Page), goto(), addTask(), taskRow() și tipul priorității exportat (export type Priority = \'low\' | \'medium\' | \'high\').',
        detail_en: 'The file must contain your Session 13 class: export class TaskTrackerPage with constructor(page: Page), goto(), addTask(), taskRow() and the exported priority type (export type Priority = \'low\' | \'medium\' | \'high\').',
      },
      {
        file: 'fixtures.ts',
        title: '2. Importă test (ca base) din @playwright/test și TaskTrackerPage din fișierul clasei',
        title_en: '2. Import test (as base) from @playwright/test and TaskTrackerPage from the class file',
        detail: 'Importă import { test as base } from \'@playwright/test\' și import { TaskTrackerPage } from \'./TaskTrackerPage\' (cu \'./\', fișierele stau în același folder).',
        detail_en: 'Import import { test as base } from \'@playwright/test\' and import { TaskTrackerPage } from \'./TaskTrackerPage\' (with \'./\', the files sit in the same folder).',
      },
      {
        file: 'fixtures.ts',
        title: '3. export const test = base.extend<{ tracker: TaskTrackerPage }>(...) – fixture tipizat',
        title_en: '3. export const test = base.extend<{ tracker: TaskTrackerPage }>(...) – typed fixture',
        detail: 'Creează și exportă testul extins, cu tipul fixture-ului: export const test = base.extend<{ tracker: TaskTrackerPage }>({ ... }) (sau cu un tip separat, ex: type TrackerFixtures = { tracker: TaskTrackerPage }).',
        detail_en: 'Create and export the extended test with the fixture type: export const test = base.extend<{ tracker: TaskTrackerPage }>({ ... }) (or with a separate type, e.g. type TrackerFixtures = { tracker: TaskTrackerPage }).',
      },
      {
        file: 'fixtures.ts',
        title: '4. Fixture-ul tracker: new TaskTrackerPage(page), await goto() și await use(...)',
        title_en: '4. The tracker fixture: new TaskTrackerPage(page), await goto() and await use(...)',
        detail: 'Scrie fixture-ul: tracker: async ({ page }, use) => { const tracker = new TaskTrackerPage(page); await tracker.goto(); await use(tracker); }.',
        detail_en: 'Write the fixture: tracker: async ({ page }, use) => { const tracker = new TaskTrackerPage(page); await tracker.goto(); await use(tracker); }.',
      },
      {
        file: 'fixtures.ts',
        title: '5. Exportă și expect din fișierul de fixture-uri',
        title_en: '5. Also export expect from the fixtures file',
        detail: 'Exportă expect, ca testele să importe totul dintr-un loc: export { expect } (sau export { expect } from \'@playwright/test\').',
        detail_en: 'Export expect so the tests import everything from one place: export { expect } (or export { expect } from \'@playwright/test\').',
      },
      {
        file: 'fixtures.ts',
        title: '6. Fixture-ul doar pregătește: fără teste, pauze fixe sau selectori fragili (inclusiv în comentarii)',
        title_en: '6. The fixture only prepares: no tests, hard waits or fragile selectors (including comments)',
        detail: 'Fișierul fixtures.ts nu declară teste și nu conține waitForTimeout(), pause(), { force: true }, URL absolut sau selectori fragili (XPath, CSS, nth(), getByTestId).',
        detail_en: 'fixtures.ts declares no tests and contains no waitForTimeout(), pause(), { force: true }, absolute URL or fragile selectors (XPath, CSS, nth(), getByTestId).',
      },
      {
        file: 'tasks.json',
        title: '7. Minimum 3 task-uri cu name, priority și label, care acoperă toate cele 3 priorități',
        title_en: '7. At least 3 tasks with name, priority and label, covering all 3 priorities',
        detail: 'tasks.json este un tablou JSON cu cel puțin 3 obiecte { "name", "priority", "label" }: nume de minimum 5 caractere și cele trei priorități – "low" (Scăzută), "medium" (Medie), "high" (Ridicată).',
        detail_en: 'tasks.json is a JSON array with at least 3 objects { "name", "priority", "label" }: names of at least 5 characters and all three priorities – "low" (Scăzută), "medium" (Medie), "high" (Ridicată).',
      },
      {
        file: 'task-tracker-data.spec.ts',
        title: '8. Importă test și expect din \'./fixtures\' și datele din \'./tasks.json\'',
        title_en: '8. Import test and expect from \'./fixtures\' and the data from \'./tasks.json\'',
        detail: 'Importă import { test, expect } from \'./fixtures\' și import tasks from \'./tasks.json\'. Testul nu mai vine direct din @playwright/test. Importurile folosesc \'./\'.',
        detail_en: 'Import import { test, expect } from \'./fixtures\' and import tasks from \'./tasks.json\'. The test no longer comes directly from @playwright/test. Imports use \'./\'.',
      },
      {
        file: 'task-tracker-data.spec.ts',
        title: '9. Date tipizate: interfață cu name: string, priority: Priority, label: string și tasks as TaskData[]',
        title_en: '9. Typed data: an interface with name: string, priority: Priority, label: string and tasks as TaskData[]',
        detail: 'Importă tipul Priority din TaskTrackerPage, descrie un rând (interface TaskData { name: string; priority: Priority; label: string }) și tipizează datele: const taskData = tasks as TaskData[];',
        detail_en: 'Import the Priority type from TaskTrackerPage, describe one row (interface TaskData { name: string; priority: Priority; label: string }) and type the data: const taskData = tasks as TaskData[];',
      },
      {
        file: 'task-tracker-data.spec.ts',
        title: '10. test.describe + un test generat pentru fiecare rând, cu titlu din date și fixture-ul { tracker }',
        title_en: '10. test.describe + one test generated per row, titled from the data and using the { tracker } fixture',
        detail: 'În test.describe, parcurge datele (for (const task of taskData) { ... } sau taskData.forEach(...)) și generează câte un test(`... ${task.name} ...`, async ({ tracker }) => { ... }). Titlul trebuie să conțină datele, altfel Playwright refuză testele cu același nume.',
        detail_en: 'Inside test.describe, loop over the data (for (const task of taskData) { ... } or taskData.forEach(...)) and generate one test(`... ${task.name} ...`, async ({ tracker }) => { ... }). The title must contain the data, otherwise Playwright rejects tests with the same name.',
      },
      {
        file: 'task-tracker-data.spec.ts',
        title: '11. În fiecare test: addTask din date, rândul vizibil, eticheta priorității și 6 rânduri',
        title_en: '11. In each test: addTask from the data, the row visible, the priority label and 6 rows',
        detail: 'În testul din buclă: await tracker.addTask(task.name, task.priority), apoi expect(tracker.taskRow(task.name)).toBeVisible(), eticheta (tracker.taskRow(task.name).getByText(task.label) vizibilă) și expect(tracker.rows).toHaveCount(6).',
        detail_en: 'In the test inside the loop: await tracker.addTask(task.name, task.priority), then expect(tracker.taskRow(task.name)).toBeVisible(), the label (tracker.taskRow(task.name).getByText(task.label) visible) and expect(tracker.rows).toHaveCount(6).',
      },
      {
        file: 'task-tracker-data.spec.ts',
        title: '12. Zero setup și date scrise de mână în teste (fără page., new TaskTrackerPage, goto, beforeEach, selectori fragili, verificări „fotografie” – inclusiv în comentarii)',
        title_en: '12. Zero hand-written setup and data in tests (no page., new TaskTrackerPage, goto, beforeEach, fragile selectors, snapshot checks – including comments)',
        detail: 'Setup-ul stă în fixture, datele în tasks.json. Elimină oriunde din fișier (inclusiv din comentarii) page.<...>(), new TaskTrackerPage, goto(), test.beforeEach, locator(), nth(), getByTestId(), verificările care nu se reîncearcă, waitForTimeout(), pause(), { force: true } și readFileSync.',
        detail_en: 'Setup lives in the fixture, data in tasks.json. Remove everywhere in the file (including comments) page.<...>(), new TaskTrackerPage, goto(), test.beforeEach, locator(), nth(), getByTestId(), non-retrying checks, waitForTimeout(), pause(), { force: true } and readFileSync.',
      },
    ],
  },
  15: {
    businessTask:
      'Autentifică-te o singură dată și refolosește sesiunea: auth.setup.ts se loghează pe login.html cu contul demo și salvează sesiunea (storageState) în playwright/.auth/user.json, iar testele din task-tracker-auth.spec.ts pornesc deja autentificate – deschid direct pagina protejată cont.html. Un grup separat verifică că, fără sesiune, pagina trimite la login. Testele rulează în Chromium real; setup-ul rulează primul, ca proiect separat.',
    businessTask_en:
      'Log in once and reuse the session: auth.setup.ts logs in on login.html with the demo account and saves the session (storageState) to playwright/.auth/user.json, and the tests in task-tracker-auth.spec.ts start already signed in – they open the protected cont.html page directly. A separate group checks that, without a session, the page redirects to login. The tests run in real Chromium; the setup runs first, as a separate project.',
    notes:
      'Contul demo este afișat pe pagina de login: qa@qualiadept.eu / Playwright2026!. În platformă configurația are deja proiectul setup (rulează fișierele *.setup.ts înaintea testelor), iar cele 2 fișiere stau în același folder. Local adaugi în playwright.config.ts proiectul { name: \'setup\', testMatch: /.*\\.setup\\.ts/ } și dependencies: [\'setup\'] la proiectul chromium, iar playwright/.auth/ în .gitignore. Platforma nu permite process.env, deci aici contul demo se scrie direct în auth.setup.ts; într-un proiect real vine din variabile de mediu (process.env). Șterge toate TODO-urile înainte de Submit.',
    notes_en:
      'The demo account is shown on the login page: qa@qualiadept.eu / Playwright2026!. In the platform the configuration already has the setup project (it runs the *.setup.ts files before the tests), and the 2 files sit in the same folder. Locally you add the project { name: \'setup\', testMatch: /.*\\.setup\\.ts/ } to playwright.config.ts, dependencies: [\'setup\'] to the chromium project, and playwright/.auth/ to .gitignore. The platform does not allow process.env, so here the demo account is written straight into auth.setup.ts; in a real project it comes from environment variables (process.env). Delete all TODO comments before Submit.',
    criteria: [
      {
        file: 'auth.setup.ts',
        title: '1. Importă test (cu aliasul setup) și expect din @playwright/test și scrie pasul setup(\'...\', ...)',
        title_en: '1. Import test (aliased as setup) and expect from @playwright/test and write the setup(\'...\', ...) step',
        detail: 'Importă import { test as setup, expect } from \'@playwright/test\' și scrie pasul cu setup(\'...\', async ({ page }) => { ... }), ca să fie clar că e pregătire, nu un test.',
        detail_en: 'Import import { test as setup, expect } from \'@playwright/test\' and write the step as setup(\'...\', async ({ page }) => { ... }), so it is clearly preparation, not a test.',
      },
      {
        file: 'auth.setup.ts',
        title: '2. Calea sesiunii într-o constantă: const authFile = \'playwright/.auth/user.json\'',
        title_en: '2. The session path in a constant: const authFile = \'playwright/.auth/user.json\'',
        detail: 'Declară calea fișierului de sesiune: const authFile = \'playwright/.auth/user.json\'; (din el își iau testele sesiunea; folderul .auth nu se urcă pe GitHub).',
        detail_en: 'Declare the session file path: const authFile = \'playwright/.auth/user.json\'; (the tests load the session from it; the .auth folder is never pushed to GitHub).',
      },
      {
        file: 'auth.setup.ts',
        title: '3. Deschide pagina de login cu adresă relativă: page.goto(\'/login.html\')',
        title_en: '3. Open the login page with a relative address: page.goto(\'/login.html\')',
        detail: 'Deschide pagina de login cu adresă relativă: await page.goto(\'/login.html\');',
        detail_en: 'Open the login page with a relative address: await page.goto(\'/login.html\');',
      },
      {
        file: 'auth.setup.ts',
        title: '4. Completează contul demo după etichete: getByLabel(\'Email\') și getByLabel(\'Parolă\')',
        title_en: '4. Fill in the demo account by label: getByLabel(\'Email\') and getByLabel(\'Parolă\')',
        detail: 'Completează contul demo: await page.getByLabel(\'Email\').fill(\'qa@qualiadept.eu\'); și await page.getByLabel(\'Parolă\').fill(\'Playwright2026!\');',
        detail_en: 'Fill in the demo account: await page.getByLabel(\'Email\').fill(\'qa@qualiadept.eu\'); and await page.getByLabel(\'Parolă\').fill(\'Playwright2026!\');',
      },
      {
        file: 'auth.setup.ts',
        title: '5. Trimite formularul: getByRole(\'button\', { name: \'Autentificare\' }).click()',
        title_en: '5. Submit the form: getByRole(\'button\', { name: \'Autentificare\' }).click()',
        detail: 'Trimite formularul: await page.getByRole(\'button\', { name: \'Autentificare\' }).click(); (sau Enter pe câmpul Parolă).',
        detail_en: 'Submit the form: await page.getByRole(\'button\', { name: \'Autentificare\' }).click(); (or Enter in the Parolă field).',
      },
      {
        file: 'auth.setup.ts',
        title: '6. Așteaptă să se termine login-ul ÎNAINTE de a salva sesiunea (ex: toHaveURL(/cont\\.html/))',
        title_en: '6. Wait for the login to finish BEFORE saving the session (e.g. toHaveURL(/cont\\.html/))',
        detail: 'Login-ul durează ~1,2 s. Înainte de storageState(...) așteaptă să ajungi în cont: await expect(page).toHaveURL(/cont\\.html/); – altfel salvezi o sesiune goală și testele ajung la login.',
        detail_en: 'The login takes ~1.2 s. Before storageState(...) wait until you reach the account: await expect(page).toHaveURL(/cont\\.html/); – otherwise you save an empty session and the tests end up on the login page.',
      },
      {
        file: 'auth.setup.ts',
        title: '7. Salvează sesiunea: await page.context().storageState({ path: authFile })',
        title_en: '7. Save the session: await page.context().storageState({ path: authFile })',
        detail: 'Salvează sesiunea (cookie + localStorage) în fișier: await page.context().storageState({ path: authFile });',
        detail_en: 'Save the session (cookie + localStorage) to the file: await page.context().storageState({ path: authFile });',
      },
      {
        file: 'auth.setup.ts',
        title: '8. Fără pauze fixe, pause(), { force: true }, .only sau verificări „fotografie”',
        title_en: '8. No hard waits, pause(), { force: true }, .only or snapshot checks',
        detail: 'Elimină din setup waitForTimeout(), pause(), { force: true }, .only și verificările care nu se reîncearcă (expect(await ...), isVisible(), textContent() ...).',
        detail_en: 'Remove from the setup waitForTimeout(), pause(), { force: true }, .only and the non-retrying checks (expect(await ...), isVisible(), textContent() ...).',
      },
      {
        file: 'task-tracker-auth.spec.ts',
        title: '9. Importă test și expect din @playwright/test (nu din auth.setup.ts)',
        title_en: '9. Import test and expect from @playwright/test (not from auth.setup.ts)',
        detail: 'Importă import { test, expect } from \'@playwright/test\'; – spec-ul nu importă nimic din auth.setup.ts.',
        detail_en: 'Import import { test, expect } from \'@playwright/test\'; – the spec imports nothing from auth.setup.ts.',
      },
      {
        file: 'task-tracker-auth.spec.ts',
        title: '10. Încarcă sesiunea salvată: test.use({ storageState: \'playwright/.auth/user.json\' })',
        title_en: '10. Load the saved session: test.use({ storageState: \'playwright/.auth/user.json\' })',
        detail: 'Încarcă sesiunea salvată pentru testele autentificate: test.use({ storageState: \'playwright/.auth/user.json\' }); (în grupul test.describe al acestor teste).',
        detail_en: 'Load the saved session for the signed-in tests: test.use({ storageState: \'playwright/.auth/user.json\' }); (in the test.describe group of these tests).',
      },
      {
        file: 'task-tracker-auth.spec.ts',
        title: '11. Contul se deschide direct: goto(\'/cont.html\'), titlul „Contul meu” și emailul contului demo',
        title_en: '11. The account opens directly: goto(\'/cont.html\'), the “Contul meu” heading and the demo account email',
        detail: 'Într-un test autentificat deschide await page.goto(\'/cont.html\'); apoi verifică await expect(page.getByRole(\'heading\', { name: \'Contul meu\' })).toBeVisible(); și await expect(page.getByTestId(\'account-email\')).toHaveText(\'qa@qualiadept.eu\');',
        detail_en: 'In a signed-in test open await page.goto(\'/cont.html\'); then check await expect(page.getByRole(\'heading\', { name: \'Contul meu\' })).toBeVisible(); and await expect(page.getByTestId(\'account-email\')).toHaveText(\'qa@qualiadept.eu\');',
      },
      {
        file: 'task-tracker-auth.spec.ts',
        title: '12. Deconectarea: click pe „Deconectare” și toHaveURL(/login\\.html/)',
        title_en: '12. Logging out: click “Deconectare” and toHaveURL(/login\\.html/)',
        detail: 'Scrie un test care apasă await page.getByRole(\'button\', { name: \'Deconectare\' }).click(); și verifică await expect(page).toHaveURL(/login\\.html/); – fiecare test primește o copie nouă a sesiunii, deci deconectarea nu le afectează pe celelalte.',
        detail_en: 'Write a test that clicks await page.getByRole(\'button\', { name: \'Deconectare\' }).click(); and checks await expect(page).toHaveURL(/login\\.html/); – every test gets a fresh copy of the session, so logging out does not affect the others.',
      },
      {
        file: 'task-tracker-auth.spec.ts',
        title: '13. Fără sesiune: test.describe separat cu storageState gol, cont.html trimite la login',
        title_en: '13. Without a session: a separate test.describe with an empty storageState, cont.html redirects to login',
        detail: 'Într-un test.describe separat pornește fără sesiune – test.use({ storageState: { cookies: [], origins: [] } }); – deschide await page.goto(\'/cont.html\'); și verifică await expect(page).toHaveURL(/login\\.html/);',
        detail_en: 'In a separate test.describe start without a session – test.use({ storageState: { cookies: [], origins: [] } }); – open await page.goto(\'/cont.html\'); and check await expect(page).toHaveURL(/login\\.html/);',
      },
      {
        file: 'task-tracker-auth.spec.ts',
        title: '14. Fără login în spec și fără pauze fixe sau verificări „fotografie” (inclusiv în comentarii)',
        title_en: '14. No login in the spec and no hard waits or snapshot checks (including comments)',
        detail: 'Login-ul se face o singură dată, în auth.setup.ts. Elimină oriunde din spec (inclusiv din comentarii) fill(), parola, butonul Autentificare, goto(\'/login.html\'), waitForTimeout(), pause(), { force: true }, .only și verificările care nu se reîncearcă.',
        detail_en: 'The login happens once, in auth.setup.ts. Remove everywhere in the spec (including comments) fill(), the password, the Autentificare button, goto(\'/login.html\'), waitForTimeout(), pause(), { force: true }, .only and the non-retrying checks.',
      },
    ],
  },
  16: {
    businessTask:
      'Testează interfața izolată de backend: cu page.route interceptezi cererile spre API înainte să plece din browser. Răspunzi tu cu date simulate, simulezi o eroare 500, modifici răspunsul real în timp real, verifici ce trimite aplicația la POST și faci ștergerea să eșueze ca să verifici alerta. Testele rulează în Chromium real.',
    businessTask_en:
      'Test the UI isolated from the backend: with page.route you intercept the API requests before they leave the browser. You answer with mocked data, simulate a 500 error, modify the real response on the fly, check what the app sends on POST and make the delete fail to check the alert. The tests run in real Chromium.',
    notes:
      'Lista vine din https://jsonplaceholder.typicode.com/todos?_limit=5; POST merge la /todos, DELETE la /todos/<id>. Pune rutele ÎNAINTE de page.goto, altfel lista se încarcă de pe serverul real. Fiecare cerință se rezolvă în testul ei: ruta, răspunsul simulat și verificările stau în același test (adresele pot fi în constante, iar context.route merge la fel ca page.route). Pop-up-ul promo se închide în test.beforeEach cu addLocatorHandler (fără goto acolo). Alertele native se prind cu page.waitForEvent(\'dialog\') înainte de click. route.fulfill({ status: 500 }) înseamnă un server care răspunde cu eroare; route.abort() înseamnă o rețea căzută. Șterge toate TODO-urile înainte de Submit.',
    notes_en:
      'The list comes from https://jsonplaceholder.typicode.com/todos?_limit=5; POST goes to /todos, DELETE to /todos/<id>. Set the routes BEFORE page.goto, otherwise the list loads from the real server. Each requirement is solved in its own test: the route, the mocked response and the checks sit in the same test (URLs may be constants, and context.route works like page.route). Close the promo pop-up in test.beforeEach with addLocatorHandler (no goto there). Catch native alerts with page.waitForEvent(\'dialog\') before the click. route.fulfill({ status: 500 }) means a server answering with an error; route.abort() means a dead network. Delete all TODO comments before Submit.',
    criteria: [
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '1. Importă test și expect din @playwright/test',
        title_en: '1. Import test and expect from @playwright/test',
        detail: 'Importă import { test, expect } from \'@playwright/test\'; – tema are un singur fișier, fără fixture-uri proprii.',
        detail_en: 'Import import { test, expect } from \'@playwright/test\'; – the assignment has a single file, with no custom fixtures.',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '2. Pop-up-ul promo închis automat în test.beforeEach (addLocatorHandler), fără goto în beforeEach',
        title_en: '2. The promo pop-up closed automatically in test.beforeEach (addLocatorHandler), no goto in beforeEach',
        detail: 'Pop-up-ul „Ofertă Specială” apare la 2–6 s după încărcare. În test.beforeEach scrie await page.addLocatorHandler(page.getByRole(\'button\', { name: \'Nu, mulțumesc\' }), async (buton) => { await buton.click(); }); – fără page.goto aici: fiecare test își pune întâi rutele, apoi deschide pagina.',
        detail_en: 'The “Ofertă Specială” pop-up appears 2–6 s after loading. In test.beforeEach write await page.addLocatorHandler(page.getByRole(\'button\', { name: \'Nu, mulțumesc\' }), async (button) => { await button.click(); }); – no page.goto here: every test sets up its routes first, then opens the page.',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '3. Date simulate în același test: ruta listei + route.fulfill({ json: [...] }) + numărul de rânduri',
        title_en: '3. Mocked data in the same test: the list route + route.fulfill({ json: [...] }) + the number of rows',
        detail: 'Răspunde tu la cererea listei, înainte de goto: await page.route(\'**/todos?_limit=5\', async (route) => { await route.fulfill({ json: TASKURI_SIMULATE }); }); apoi verifică exact rândurile simulate: await expect(page.getByRole(\'listitem\')).toHaveCount(3);',
        detail_en: 'Answer the list request yourself, before goto: await page.route(\'**/todos?_limit=5\', async (route) => { await route.fulfill({ json: MOCK_TASKS }); }); then check exactly the mocked rows: await expect(page.getByRole(\'listitem\')).toHaveCount(3);',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '4. Eroare de server: ruta listei răspunde cu route.fulfill({ status: 500 })',
        title_en: '4. Server error: the list route answers with route.fulfill({ status: 500 })',
        detail: 'Simulează căderea serverului pentru listă: await page.route(\'**/todos?_limit=5\', async (route) => { await route.fulfill({ status: 500, body: \'Internal Server Error\' }); });',
        detail_en: 'Simulate a server failure for the list: await page.route(\'**/todos?_limit=5\', async (route) => { await route.fulfill({ status: 500, body: \'Internal Server Error\' }); });',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '5. În testul cu eroare: mesajul „Eroare la aducerea datelor!” și lista goală (toHaveCount(0))',
        title_en: '5. In the error test: the “Eroare la aducerea datelor!” message and an empty list (toHaveCount(0))',
        detail: 'Verifică ce vede utilizatorul: await expect(page.getByTestId(\'loading-spinner\')).toHaveText(\'Eroare la aducerea datelor!\'); și await expect(page.getByRole(\'listitem\')).toHaveCount(0);',
        detail_en: 'Check what the user sees: await expect(page.getByTestId(\'loading-spinner\')).toHaveText(\'Eroare la aducerea datelor!\'); and await expect(page.getByRole(\'listitem\')).toHaveCount(0);',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '6. Răspuns real modificat și verificat: route.fetch(), o modificare, route.fulfill({ response, json }) și textul nou în pagină',
        title_en: '6. Real response modified and checked: route.fetch(), a change, route.fulfill({ response, json }) and the new text on the page',
        detail: 'Modifică răspunsul real și verifică modificarea, în același test: const response = await route.fetch(); const taskuri = await response.json(); taskuri[0].title = \'Titlu modificat de test\'; await route.fulfill({ response, json: taskuri }); apoi await expect(page.getByText(\'Titlu modificat de test\')).toBeVisible();',
        detail_en: 'Modify the real response and check the change, in the same test: const response = await route.fetch(); const tasks = await response.json(); tasks[0].title = \'Title changed by the test\'; await route.fulfill({ response, json: tasks }); then await expect(page.getByText(\'Title changed by the test\')).toBeVisible();',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '7. POST interceptat și verificat: postDataJSON(), răspuns 201 Created, datele trimise (expect) și rândul nou vizibil',
        title_en: '7. POST intercepted and checked: postDataJSON(), a 201 Created response, the sent data (expect) and the new row visible',
        detail: 'În testul de adăugare interceptează POST-ul: let cerere = {}; await page.route(\'**/todos\', async (route) => { cerere = route.request().postDataJSON(); await route.fulfill({ status: 201, json: { ...cerere, id: 201 } }); }); apoi verifică rândul nou și expect(cerere).toMatchObject({ priority: \'high\' });',
        detail_en: 'In the add test intercept the POST: let postedTask = {}; await page.route(\'**/todos\', async (route) => { postedTask = route.request().postDataJSON(); await route.fulfill({ status: 201, json: { ...postedTask, id: 201 } }); }); then check the new row and expect(postedTask).toMatchObject({ priority: \'high\' });',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '8. Ștergere eșuată: DELETE simulat cu eroare și, în același test, alerta prinsă (dialog), mesajul verificat și alerta închisă',
        title_en: '8. Failed delete: DELETE mocked with an error and, in the same test, the alert caught (dialog), its message checked and the alert closed',
        detail: 'Fă ștergerea să eșueze și prinde alerta: await page.route(\'**/todos/*\', (route) => route.fulfill({ status: 500 })); const alerta = page.waitForEvent(\'dialog\'); click pe „Șterge”, apoi const dialog = await alerta; expect(dialog.message()).toBe(\'Eroare de rețea la ștergere!\'); await dialog.accept();',
        detail_en: 'Make the delete fail and catch the alert: await page.route(\'**/todos/*\', (route) => route.fulfill({ status: 500 })); const dialogPromise = page.waitForEvent(\'dialog\'); click “Șterge”, then const dialog = await dialogPromise; expect(dialog.message()).toBe(\'Eroare de rețea la ștergere!\'); await dialog.accept();',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '9. După alertă, rândul rămâne în listă (toBeVisible / toHaveCount)',
        title_en: '9. After the alert, the row stays in the list (toBeVisible / toHaveCount)',
        detail: 'După ce închizi alerta, verifică că ștergerea a fost anulată: await expect(rand).toBeVisible(); – rândul e încă în listă, iar butonul „Șterge” e din nou activ.',
        detail_en: 'After closing the alert, check that the delete was cancelled: await expect(row).toBeVisible(); – the row is still in the list and the “Șterge” button is active again.',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '10. Rutele pentru listă se pun ÎNAINTE de page.goto, în fiecare test',
        title_en: '10. The list routes are set BEFORE page.goto, in every test',
        detail: 'În cel puțin un test ruta pentru listă e pusă după page.goto – lista s-a încărcat deja de pe serverul real. Ordinea corectă: await page.route(\'**/todos?_limit=5\', ...); apoi await page.goto(\'/\');',
        detail_en: 'In at least one test the list route comes after page.goto – the list has already loaded from the real server. The right order: await page.route(\'**/todos?_limit=5\', ...); then await page.goto(\'/\');',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '11. await pe page.route și pe route.fulfill / route.fetch (sau return din handler)',
        title_en: '11. await on page.route and on route.fulfill / route.fetch (or return from the handler)',
        detail: 'Fiecare page.route(...) are await în față, iar în handler scrii await route.fulfill(...) / await route.fetch() (sau route => route.fulfill(...), care întoarce promisiunea).',
        detail_en: 'Every page.route(...) has await in front, and in the handler you write await route.fulfill(...) / await route.fetch() (or route => route.fulfill(...), which returns the promise).',
      },
      {
        file: 'task-tracker-mocking.spec.ts',
        title: '12. Fără pauze fixe, pause(), { force: true }, .only sau verificări „fotografie”',
        title_en: '12. No hard waits, pause(), { force: true }, .only or snapshot checks',
        detail: 'Elimină waitForTimeout(), pause(), { force: true }, .only și verificările care nu se reîncearcă (expect(await ...), textContent(), isVisible() ...).',
        detail_en: 'Remove waitForTimeout(), pause(), { force: true }, .only and the non-retrying checks (expect(await ...), textContent(), isVisible() ...).',
      },
    ],
  },
  17: {
    businessTask:
      'Fă testele ușor de depanat: în playwright.config.ts configurezi retry-urile doar pe CI, trace-ul la prima reîncercare, capturile și video-ul doar la eșec și raportul HTML; în task-tracker-debug.spec.ts împarți un test în pași numiți, dai mesaje verificărilor, atașezi o captură la raport și construiești intenționat un test instabil, care pică la prima încercare și trece la reîncercare. Testele rulează în Chromium real.',
    businessTask_en:
      'Make your tests easy to debug: in playwright.config.ts you set retries only on CI, the trace on the first retry, screenshots and video only on failure, and the HTML report; in task-tracker-debug.spec.ts you split a test into named steps, give the checks messages, attach a screenshot to the report and build a flaky test on purpose, which fails on the first attempt and passes on retry. The tests run in real Chromium.',
    notes:
      'playwright.config.ts este verificat doar prin reguli: în platformă testele rulează cu configurația platformei (fără retry-uri, trace sau video). De aceea reîncercările testului instabil se dau din spec, cu test.describe.configure({ retries: 2 }). În raportul platformei testul instabil apare trecut; local, cu npx playwright test --retries=2 și npx playwright show-report, îl vezi marcat „flaky”, iar trace-ul îl deschizi cu npx playwright show-trace. testInfo e al doilea parametru al testului: async ({ page }, testInfo) => { ... }. test.skip / test.fixme nu sunt acceptate în platformă: un test care nu rulează contează ca eșuat. Șterge toate TODO-urile înainte de Submit.',
    notes_en:
      'playwright.config.ts is checked by the rules only: in the platform the tests run with the platform\'s configuration (no retries, trace or video). That is why the flaky test\'s retries come from the spec, with test.describe.configure({ retries: 2 }). In the platform report the flaky test shows as passed; locally, with npx playwright test --retries=2 and npx playwright show-report, you see it marked “flaky”, and you open the trace with npx playwright show-trace. testInfo is the test\'s second parameter: async ({ page }, testInfo) => { ... }. test.skip / test.fixme are not accepted in the platform: a test that does not run counts as failed. Delete all TODO comments before Submit.',
    criteria: [
      {
        file: 'playwright.config.ts',
        title: '1. defineConfig importat și exportat, cu baseURL https://tasktracker.qualiadept.eu',
        title_en: '1. defineConfig imported and exported, with baseURL https://tasktracker.qualiadept.eu',
        detail: 'Importă import { defineConfig, devices } from \'@playwright/test\'; și exportă configurația: export default defineConfig({ ... }), cu use: { baseURL: \'https://tasktracker.qualiadept.eu\' }.',
        detail_en: 'Import import { defineConfig, devices } from \'@playwright/test\'; and export the configuration: export default defineConfig({ ... }), with use: { baseURL: \'https://tasktracker.qualiadept.eu\' }.',
      },
      {
        file: 'playwright.config.ts',
        title: '2. Retry-uri doar pe CI: retries: process.env.CI ? 2 : 0',
        title_en: '2. Retries only on CI: retries: process.env.CI ? 2 : 0',
        detail: 'Pe CI un test care pică primește încă una–trei încercări, local niciuna: retries: process.env.CI ? 2 : 0,',
        detail_en: 'On CI a failing test gets one to three more attempts, locally none: retries: process.env.CI ? 2 : 0,',
      },
      {
        file: 'playwright.config.ts',
        title: '3. Trace Viewer doar când e nevoie: use: { trace: \'on-first-retry\' }',
        title_en: '3. Trace Viewer only when needed: use: { trace: \'on-first-retry\' }',
        detail: 'În use: { ... } înregistrează trace-ul doar la prima reîncercare: trace: \'on-first-retry\', (sau \'retain-on-failure\'). Îl deschizi cu npx playwright show-trace.',
        detail_en: 'In use: { ... } record the trace only on the first retry: trace: \'on-first-retry\', (or \'retain-on-failure\'). You open it with npx playwright show-trace.',
      },
      {
        file: 'playwright.config.ts',
        title: '4. Dovezi la eșec: screenshot: \'only-on-failure\' și video: \'retain-on-failure\'',
        title_en: '4. Evidence on failure: screenshot: \'only-on-failure\' and video: \'retain-on-failure\'',
        detail: 'În use: { ... } păstrează dovezi doar pentru testele care pică: screenshot: \'only-on-failure\', video: \'retain-on-failure\',',
        detail_en: 'In use: { ... } keep evidence only for failing tests: screenshot: \'only-on-failure\', video: \'retain-on-failure\',',
      },
      {
        file: 'playwright.config.ts',
        title: '5. Rapoarte: reporter: [[\'list\'], [\'html\', { open: \'never\' }]]',
        title_en: '5. Reports: reporter: [[\'list\'], [\'html\', { open: \'never\' }]]',
        detail: 'Folosește doi reporteri: unul pentru consolă și raportul HTML, care pe CI nu se deschide singur: reporter: [[\'list\'], [\'html\', { open: \'never\' }]],',
        detail_en: 'Use two reporters: one for the console and the HTML report, which must not open by itself on CI: reporter: [[\'list\'], [\'html\', { open: \'never\' }]],',
      },
      {
        file: 'task-tracker-debug.spec.ts',
        title: '6. Importă test și expect din @playwright/test',
        title_en: '6. Import test and expect from @playwright/test',
        detail: 'Importă import { test, expect } from \'@playwright/test\';',
        detail_en: 'Import import { test, expect } from \'@playwright/test\';',
      },
      {
        file: 'task-tracker-debug.spec.ts',
        title: '7. Pop-up-ul promo închis automat în test.beforeEach (addLocatorHandler), fără goto în beforeEach',
        title_en: '7. The promo pop-up closed automatically in test.beforeEach (addLocatorHandler), no goto in beforeEach',
        detail: 'În test.beforeEach închide automat pop-up-ul: await page.addLocatorHandler(page.getByRole(\'button\', { name: \'Nu, mulțumesc\' }), async (buton) => { await buton.click(); }); – fără page.goto aici: testul instabil își pune ruta înainte să deschidă pagina.',
        detail_en: 'In test.beforeEach close the pop-up automatically: await page.addLocatorHandler(page.getByRole(\'button\', { name: \'Nu, mulțumesc\' }), async (button) => { await button.click(); }); – no page.goto here: the flaky test sets up its route before opening the page.',
      },
      {
        file: 'task-tracker-debug.spec.ts',
        title: '8. Pași numiți în raport: cel puțin 3 await test.step(\'...\') în testul de adăugare',
        title_en: '8. Named steps in the report: at least 3 await test.step(\'...\') in the add test',
        detail: 'Împarte testul de adăugare în cel puțin 3 pași numiți, în același test: await test.step(\'Deschide aplicația\', async () => { ... }); – adaugă, verifică. Pașii apar în raportul HTML și în Trace Viewer.',
        detail_en: 'Split the add test into at least 3 named steps, in the same test: await test.step(\'Open the app\', async () => { ... }); – add, check. The steps show in the HTML report and in Trace Viewer.',
      },
      {
        file: 'task-tracker-debug.spec.ts',
        title: '9. Verificări care se explică: cel puțin 2 expect(..., \'mesaj\')',
        title_en: '9. Self-explaining checks: at least 2 expect(..., \'message\')',
        detail: 'Dă un mesaj cel puțin la 2 verificări, ca al doilea argument: await expect(rand, \'task-ul nou apare în listă\').toBeVisible(); – în raport vezi direct ce a picat.',
        detail_en: 'Give at least 2 checks a message, as the second argument: await expect(row, \'the new task appears in the list\').toBeVisible(); – in the report you see straight away what failed.',
      },
      {
        file: 'task-tracker-debug.spec.ts',
        title: '10. Captură atașată la raport: await testInfo.attach(\'...\', { body: await page.screenshot(), contentType: \'image/png\' })',
        title_en: '10. Screenshot attached to the report: await testInfo.attach(\'...\', { body: await page.screenshot(), contentType: \'image/png\' })',
        detail: 'În testul de adăugare atașează o captură la raport: await testInfo.attach(\'lista după adăugare\', { body: await page.screenshot(), contentType: \'image/png\' }); – testInfo e al doilea parametru: async ({ page }, testInfo) => { ... }',
        detail_en: 'In the add test attach a screenshot to the report: await testInfo.attach(\'list after adding\', { body: await page.screenshot(), contentType: \'image/png\' }); – testInfo is the second parameter: async ({ page }, testInfo) => { ... }',
      },
      {
        file: 'task-tracker-debug.spec.ts',
        title: '11. Retry-uri doar pentru grupul instabil: test.describe.configure({ retries: 2 }) în test.describe',
        title_en: '11. Retries only for the flaky group: test.describe.configure({ retries: 2 }) inside test.describe',
        detail: 'Dă reîncercări doar testelor din grupul instabil: în test.describe(\'Lista – eroare temporară de server ...\', () => { ... }) scrie primul test.describe.configure({ retries: 2 });',
        detail_en: 'Give retries only to the tests in the flaky group: inside test.describe(\'List – temporary server error ...\', () => { ... }) write first test.describe.configure({ retries: 2 });',
      },
      {
        file: 'task-tracker-debug.spec.ts',
        title: '12. Testul instabil marcat: tag: \'@flaky\' și annotation: { type: \'issue\', description: \'...\' }',
        title_en: '12. The flaky test marked: tag: \'@flaky\' and annotation: { type: \'issue\', description: \'...\' }',
        detail: 'Marchează testul instabil, ca să-l găsești în raport: test(\'...\', { tag: \'@flaky\', annotation: { type: \'issue\', description: \'Serverul răspunde uneori cu 500\' } }, async ({ page }, testInfo) => { ... }); – îl rulezi separat cu npx playwright test --grep @flaky',
        detail_en: 'Mark the flaky test so you find it in the report: test(\'...\', { tag: \'@flaky\', annotation: { type: \'issue\', description: \'The server sometimes answers with 500\' } }, async ({ page }, testInfo) => { ... }); – you run it on its own with npx playwright test --grep @flaky',
      },
      {
        file: 'task-tracker-debug.spec.ts',
        title: '13. Test instabil construit: 500 la prima încercare (testInfo.retry), date simulate la reîncercare, lista verificată',
        title_en: '13. Flaky test built on purpose: 500 on the first attempt (testInfo.retry), mocked data on retry, list checked',
        detail: 'În testul instabil, ruta listei răspunde cu 500 doar la prima încercare: await page.route(\'**/todos?_limit=5\', async (route) => { if (testInfo.retry === 0) { await route.fulfill({ status: 500 }); } else { await route.fulfill({ json: TASKURI_SIMULATE }); } }); apoi await page.goto(\'/\'); și await expect(page.getByRole(\'listitem\'), \'...\').toHaveCount(3);',
        detail_en: 'In the flaky test the list route answers 500 only on the first attempt: await page.route(\'**/todos?_limit=5\', async (route) => { if (testInfo.retry === 0) { await route.fulfill({ status: 500 }); } else { await route.fulfill({ json: MOCK_TASKS }); } }); then await page.goto(\'/\'); and await expect(page.getByRole(\'listitem\'), \'...\').toHaveCount(3);',
      },
      {
        file: 'task-tracker-debug.spec.ts',
        title: '14. Fără pauze fixe, pause(), .only, teste sărite (skip/fixme/fail) sau verificări „fotografie”',
        title_en: '14. No hard waits, pause(), .only, skipped tests (skip/fixme/fail) or snapshot checks',
        detail: 'Elimină waitForTimeout(), pause(), { force: true }, .only, test.skip / test.fixme / test.fail, verificările care nu se reîncearcă și retry-urile peste 3.',
        detail_en: 'Remove waitForTimeout(), pause(), { force: true }, .only, test.skip / test.fixme / test.fail, the non-retrying checks and retries above 3.',
      },
    ],
  },
  18: {
    businessTask:
      'Pune suita ta Playwright pe pilot automat. În playwright.yml (în repo: .github/workflows/playwright.yml) scrii pipeline-ul GitHub Actions care rulează testele la fiecare push și pull request pe main și la cerere: drepturi minime, Linux cu limită de timp, Node.js cu cache, instalare exactă (npm ci), Chromium, parola din GitHub Secrets și raportul HTML salvat ca artefact. În .gitignore alegi ce nu intră în Git (dependențe, rezultate, sesiunea de login, .env) fără să ascunzi ce are nevoie pipeline-ul. Evaluare statică: 15 reguli, iar prima citește YAML-ul la fel ca GitHub.',
    businessTask_en:
      'Put your Playwright suite on autopilot. In playwright.yml (in the repo: .github/workflows/playwright.yml) you write the GitHub Actions pipeline that runs the tests on every push and pull request to main and on demand: least privilege, Linux with a time limit, Node.js with a cache, an exact install (npm ci), Chromium, the password from GitHub Secrets and the HTML report saved as an artifact. In .gitignore you choose what stays out of Git (dependencies, results, the login session, .env) without hiding what the pipeline needs. Static grading: 15 rules, and the first one reads the YAML the way GitHub does.',
    notes:
      'Platforma nu rulează workflow-ul: îl citește ca YAML (regula 1 îți arată linia și coloana unei greșeli de indentare) și verifică regulile. Indentarea se face doar cu spații, 2 pe nivel, iar fiecare pas începe cu „- ”. Comentariile (#) nu contează la evaluare. În proiectul tău: pune fișierul în .github/workflows/playwright.yml, creează secretul TT_PASSWORD (Settings → Secrets and variables → Actions → New repository secret), urmărește rularea în tab-ul Actions și descarcă raportul din Artifacts. Șterge toate TODO-urile înainte de Submit.',
    notes_en:
      'The platform does not run the workflow: it reads it as YAML (rule 1 shows you the line and column of an indentation mistake) and checks the rules. Indent with spaces only, 2 per level, and start every step with "- ". Comments (#) do not count in grading. In your project: put the file in .github/workflows/playwright.yml, create the TT_PASSWORD secret (Settings → Secrets and variables → Actions → New repository secret), follow the run in the Actions tab and download the report from Artifacts. Delete all TODO comments before Submit.',
    criteria: [
      {
        file: 'playwright.yml',
        title: '1. YAML valid: name, on și jobs la primul nivel, job-uri cu runs-on și o listă de pași',
        title_en: '1. Valid YAML: name, on and jobs at the top level, jobs with runs-on and a list of steps',
        detail: 'Fișierul trebuie să fie YAML valid, cu name:, on: și jobs: la primul nivel; fiecare job are runs-on: și steps: (o listă, fiecare pas începe cu „- ”).',
        detail_en: 'The file must be valid YAML with name:, on: and jobs: at the top level; every job has runs-on: and steps: (a list, every step starts with "- ").',
      },
      {
        file: 'playwright.yml',
        title: '2. Declanșatori: push și pull_request, doar pe branch-ul main',
        title_en: '2. Triggers: push and pull_request, on the main branch only',
        detail: 'Sub on: scrie push: și pull_request:, fiecare cu branches: [main] (indentat sub el).',
        detail_en: 'Under on: write push: and pull_request:, each with branches: [main] (indented under it).',
      },
      {
        file: 'playwright.yml',
        title: '3. Pornire manuală: workflow_dispatch sub on:',
        title_en: '3. Manual start: workflow_dispatch under on:',
        detail: 'Adaugă sub on: declanșatorul workflow_dispatch: – îți dă butonul „Run workflow” în tab-ul Actions.',
        detail_en: 'Add the workflow_dispatch: trigger under on: – it gives you the "Run workflow" button in the Actions tab.',
      },
      {
        file: 'playwright.yml',
        title: '4. Drepturi minime: permissions: contents: read',
        title_en: '4. Least privilege: permissions: contents: read',
        detail: 'Dă token-ului workflow-ului doar drept de citire: permissions: (la primul nivel sau în job), cu contents: read indentat sub el.',
        detail_en: 'Give the workflow token read access only: permissions: (at the top level or in the job), with contents: read indented under it.',
      },
      {
        file: 'playwright.yml',
        title: '5. Job pe ubuntu-latest, cu timeout-minutes de cel mult 60',
        title_en: '5. A job on ubuntu-latest, with timeout-minutes of at most 60',
        detail: 'În job scrie runs-on: ubuntu-latest și o limită de timp: timeout-minutes: 30 (cel mult 60).',
        detail_en: 'In the job write runs-on: ubuntu-latest and a time limit: timeout-minutes: 30 (at most 60).',
      },
      {
        file: 'playwright.yml',
        title: '6. Codul descărcat cu actions/checkout, versiune fixă (v4 sau mai nouă)',
        title_en: '6. The code checked out with actions/checkout, a fixed version (v4 or newer)',
        detail: 'Primul pas descarcă codul repo-ului: - uses: actions/checkout@v7 (fără el, runner-ul pornește gol).',
        detail_en: 'The first step checks out the repo: - uses: actions/checkout@v7 (without it the runner starts empty).',
      },
      {
        file: 'playwright.yml',
        title: '7. Node.js 22+ cu cache npm: actions/setup-node, node-version și cache: npm',
        title_en: '7. Node.js 22+ with the npm cache: actions/setup-node, node-version and cache: npm',
        detail: 'Instalează Node.js: - uses: actions/setup-node@v7, cu with: node-version: 22 și cache: npm.',
        detail_en: 'Install Node.js: - uses: actions/setup-node@v7, with the with: key containing node-version: 22 and cache: npm.',
      },
      {
        file: 'playwright.yml',
        title: '8. Instalare reproductibilă: npm ci și npx playwright install --with-deps',
        title_en: '8. Reproducible install: npm ci and npx playwright install --with-deps',
        detail: 'Instalează dependențele exacte cu run: npm ci, apoi browserul cu bibliotecile de sistem: run: npx playwright install --with-deps chromium.',
        detail_en: 'Install the exact dependencies with run: npm ci, then the browser with its system libraries: run: npx playwright install --with-deps chromium.',
      },
      {
        file: 'playwright.yml',
        title: '9. Testele rulează: npx playwright test',
        title_en: '9. The tests run: npx playwright test',
        detail: 'Adaugă pasul care rulează testele: - name: Rulează testele, cu run: npx playwright test.',
        detail_en: 'Add the step that runs the tests: - name: Run the tests, with run: npx playwright test.',
      },
      {
        file: 'playwright.yml',
        title: '10. Parola din GitHub Secrets, dată testelor prin env:',
        title_en: '10. The password from GitHub Secrets, passed to the tests through env:',
        detail: 'Dă testelor parola contului de test dintr-un secret, prin env: (la pasul de teste sau la job): TT_PASSWORD: ${{ secrets.TT_PASSWORD }}. În auth.setup.ts o citești cu process.env.TT_PASSWORD.',
        detail_en: 'Pass the test account password to the tests from a secret, through env: (on the test step or the job): TT_PASSWORD: ${{ secrets.TT_PASSWORD }}. In auth.setup.ts you read it with process.env.TT_PASSWORD.',
      },
      {
        file: 'playwright.yml',
        title: '11. Raportul HTML salvat: upload-artifact, if: ${{ !cancelled() }}, path: playwright-report/ și retention-days',
        title_en: '11. The HTML report saved: upload-artifact, if: ${{ !cancelled() }}, path: playwright-report/ and retention-days',
        detail: 'Ultimul pas salvează raportul: - uses: actions/upload-artifact@v7, cu if: ${{ !cancelled() }} și with: name: playwright-report, path: playwright-report/, retention-days: 14.',
        detail_en: 'The last step saves the report: - uses: actions/upload-artifact@v7, with if: ${{ !cancelled() }} and with: name: playwright-report, path: playwright-report/, retention-days: 14.',
      },
      {
        file: 'playwright.yml',
        title: '12. Fără parole în fișier, erori ascunse, pași dezactivați sau drepturi în plus',
        title_en: '12. No passwords in the file, hidden failures, disabled steps or extra permissions',
        detail: 'Elimină parolele scrise în fișier, continue-on-error / || true, pașii cu if: false, drepturile de scriere, acțiunile @main și rularea --headed / --ui / --debug.',
        detail_en: 'Remove passwords written in the file, continue-on-error / || true, steps with if: false, write permissions, @main actions and --headed / --ui / --debug runs.',
      },
      {
        file: '.gitignore',
        title: '13. Ignoră node_modules/, test-results/ și playwright-report/',
        title_en: '13. Ignore node_modules/, test-results/ and playwright-report/',
        detail: 'Scrie câte o linie pentru ce se refă la fiecare instalare sau rulare: node_modules/, /test-results/ și /playwright-report/.',
        detail_en: 'Write one line for each thing that is rebuilt on every install or run: node_modules/, /test-results/ and /playwright-report/.',
      },
      {
        file: '.gitignore',
        title: '14. Ignoră sesiunea salvată (playwright/.auth/) și fișierul .env',
        title_en: '14. Ignore the saved session (playwright/.auth/) and the .env file',
        detail: 'Ignoră sesiunea salvată de auth.setup.ts în Sesiunea 15 (/playwright/.auth/) și fișierul cu variabile locale (.env).',
        detail_en: 'Ignore the session auth.setup.ts saved in Session 15 (/playwright/.auth/) and the local variables file (.env).',
      },
      {
        file: '.gitignore',
        title: '15. Nu ignoră ce are nevoie CI-ul: package-lock.json, testele, configurația și .github/',
        title_en: '15. Do not ignore what CI needs: package-lock.json, the tests, the config and .github/',
        detail: 'Șterge liniile care ignoră package-lock.json / package.json, testele, playwright.config.ts, .github/ sau totul (*).',
        detail_en: 'Delete the lines that ignore package-lock.json / package.json, the tests, playwright.config.ts, .github/ or everything (*).',
      },
    ],
  },
  19: {
    businessTask:
      'Pune pipeline-ul din Sesiunea 18 la lucru în etape. În playwright.yml: un push nou oprește rularea veche (concurrency), job-ul smoke rulează întâi testele @smoke, apoi job-ul test împarte suita pe shard-uri, în containerul oficial Playwright, iar merge-reports unește rapoartele blob într-un singur raport HTML. În task-tracker-ci.spec.ts scrii testele pe care le rulează pipeline-ul: independente (în paralel), cu pop-up-ul închis automat și etichetate @smoke / @regression. Evaluare în două etape: 18 reguli statice pe cele 2 fișiere, apoi testele rulează în Chromium headless (minimum 3 teste trecute).',
    businessTask_en:
      'Put the Session 18 pipeline to work in stages. In playwright.yml: a new push stops the old run (concurrency), the smoke job runs the @smoke tests first, then the test job splits the suite across shards, in the official Playwright container, and merge-reports merges the blob reports into one HTML report. In task-tracker-ci.spec.ts you write the tests the pipeline runs: independent (in parallel), with the pop-up closed automatically and tagged @smoke / @regression. Two-stage grading: 18 static rules on the 2 files, then the tests run in headless Chromium (at least 3 passing tests).',
    notes:
      'Platforma nu rulează workflow-ul: îl citește ca YAML și verifică regulile (job-urile au nume fixe: smoke, test, merge-reports). Testele din task-tracker-ci.spec.ts rulează în Chromium cu configurația platformei. În proiectul tău: imaginea containerului are aceeași versiune ca @playwright/test din package-lock.json (ex. v1.66.1-noble), iar după rulare descarci raportul unit din Artifacts (playwright-report). Comentariile (#, //) nu contează la evaluare. Șterge toate TODO-urile înainte de Submit.',
    notes_en:
      'The platform does not run the workflow: it reads it as YAML and checks the rules (the jobs have fixed names: smoke, test, merge-reports). The tests in task-tracker-ci.spec.ts run in Chromium with the platform configuration. In your project: the container image has the same version as @playwright/test in package-lock.json (e.g. v1.66.1-noble), and after the run you download the merged report from Artifacts (playwright-report). Comments (#, //) do not count in grading. Delete all TODO comments before Submit.',
    criteria: [
      {
        file: 'playwright.yml',
        title: '1. YAML valid: name, on și jobs la primul nivel, job-uri cu runs-on și o listă de pași',
        title_en: '1. Valid YAML: name, on and jobs at the top level, jobs with runs-on and a list of steps',
        detail: 'Fișierul trebuie să fie YAML valid, cu name:, on: și jobs: la primul nivel; fiecare job are runs-on: și steps: (o listă, fiecare pas începe cu „- ”).',
        detail_en: 'The file must be valid YAML with name:, on: and jobs: at the top level; every job has runs-on: and steps: (a list, every step starts with "- ").',
      },
      {
        file: 'playwright.yml',
        title: '2. Declanșatori: push și pull_request, doar pe branch-ul main',
        title_en: '2. Triggers: push and pull_request, on the main branch only',
        detail: 'Sub on: scrie push: și pull_request:, fiecare cu branches: [main] (indentat sub el).',
        detail_en: 'Under on: write push: and pull_request:, each with branches: [main] (indented under it).',
      },
      {
        file: 'playwright.yml',
        title: '3. Drepturi minime: permissions: contents: read',
        title_en: '3. Least privilege: permissions: contents: read',
        detail: 'Dă token-ului workflow-ului doar drept de citire: permissions: (la primul nivel sau în job), cu contents: read indentat sub el.',
        detail_en: 'Give the workflow token read access only: permissions: (at the top level or in the job), with contents: read indented under it.',
      },
      {
        file: 'playwright.yml',
        title: '4. Un push nou oprește rularea veche: concurrency cu group pe branch și cancel-in-progress: true',
        title_en: '4. A new push stops the old run: concurrency with a per-branch group and cancel-in-progress: true',
        detail: 'La primul nivel (fără spații în față) adaugă concurrency:, cu group: ${{ github.workflow }}-${{ github.ref }} și cancel-in-progress: true indentate sub el.',
        detail_en: 'At the top level (no leading spaces) add concurrency:, with group: ${{ github.workflow }}-${{ github.ref }} and cancel-in-progress: true indented under it.',
      },
      {
        file: 'playwright.yml',
        title: '5. Etapa smoke: job-ul smoke rulează doar testele @smoke (--grep @smoke)',
        title_en: '5. The smoke stage: the smoke job runs only the @smoke tests (--grep @smoke)',
        detail: 'Sub jobs: adaugă job-ul smoke: (cu runs-on, container și pașii de pregătire), al cărui pas de teste rulează run: npx playwright test --grep @smoke.',
        detail_en: 'Under jobs: add the smoke: job (with runs-on, container and the setup steps), whose test step runs run: npx playwright test --grep @smoke.',
      },
      {
        file: 'playwright.yml',
        title: '6. Containerul oficial Playwright, cu versiune fixă, pentru job-urile smoke și test',
        title_en: '6. The official Playwright container, with a fixed version, for the smoke and test jobs',
        detail: 'În job-urile smoke și test adaugă container: cu image: mcr.microsoft.com/playwright:v1.66.1-noble (aceeași versiune ca @playwright/test din package-lock.json).',
        detail_en: 'In the smoke and test jobs add container: with image: mcr.microsoft.com/playwright:v1.66.1-noble (the same version as @playwright/test in package-lock.json).',
      },
      {
        file: 'playwright.yml',
        title: '7. Fiecare job își pregătește proiectul: checkout v4+, setup-node v4+ cu Node.js 22+ și npm ci',
        title_en: '7. Every job prepares the project: checkout v4+, setup-node v4+ with Node.js 22+ and npm ci',
        detail: 'Fiecare job pornește pe o mașină goală: în smoke, test și merge-reports pune pașii - uses: actions/checkout@v7, - uses: actions/setup-node@v7 (with: node-version: 22) și - run: npm ci.',
        detail_en: 'Every job starts on an empty machine: in smoke, test and merge-reports add the steps - uses: actions/checkout@v7, - uses: actions/setup-node@v7 (with: node-version: 22) and - run: npm ci.',
      },
      {
        file: 'playwright.yml',
        title: '8. Etapa de teste: job-ul test pornește după smoke, cu matrice de shard-uri și fail-fast: false',
        title_en: '8. The test stage: the test job starts after smoke, with a shard matrix and fail-fast: false',
        detail: 'În job-ul test scrie needs: smoke și strategy: cu fail-fast: false și matrix: shardIndex: [1, 2, 3, 4], shardTotal: [4] (între 2 și 8 shard-uri; shardIndex numără de la 1 până la shardTotal).',
        detail_en: 'In the test job write needs: smoke and strategy: with fail-fast: false and matrix: shardIndex: [1, 2, 3, 4], shardTotal: [4] (between 2 and 8 shards; shardIndex counts from 1 up to shardTotal).',
      },
      {
        file: 'playwright.yml',
        title: '9. Fiecare shard rulează partea lui: --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }} --reporter=blob',
        title_en: '9. Every shard runs its own part: --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }} --reporter=blob',
        detail: 'În job-ul test, pasul de teste: run: npx playwright test --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }} --reporter=blob',
        detail_en: 'In the test job, the test step: run: npx playwright test --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }} --reporter=blob',
      },
      {
        file: 'playwright.yml',
        title: '10. Raportul blob al fiecărui shard salvat: upload-artifact, if: ${{ !cancelled() }}, nume unic blob-report-${{ matrix.shardIndex }}',
        title_en: '10. Every shard\'s blob report saved: upload-artifact, if: ${{ !cancelled() }}, a unique name blob-report-${{ matrix.shardIndex }}',
        detail: 'Ultimul pas din job-ul test: - uses: actions/upload-artifact@v7, cu if: ${{ !cancelled() }} și with: name: blob-report-${{ matrix.shardIndex }}, path: blob-report/, retention-days: 1.',
        detail_en: 'The last step of the test job: - uses: actions/upload-artifact@v7, with if: ${{ !cancelled() }} and with: name: blob-report-${{ matrix.shardIndex }}, path: blob-report/, retention-days: 1.',
      },
      {
        file: 'playwright.yml',
        title: '11. Etapa de raport: merge-reports așteaptă test (needs, if: !cancelled()) și descarcă toate blob-report-*',
        title_en: '11. The report stage: merge-reports waits for test (needs, if: !cancelled()) and downloads every blob-report-*',
        detail: 'Adaugă job-ul merge-reports: cu needs: test, if: ${{ !cancelled() }} și pasul - uses: actions/download-artifact@v8, cu with: path: all-blob-reports, pattern: blob-report-* și merge-multiple: true.',
        detail_en: 'Add the merge-reports: job with needs: test, if: ${{ !cancelled() }} and the step - uses: actions/download-artifact@v8, with the with: key containing path: all-blob-reports, pattern: blob-report-* and merge-multiple: true.',
      },
      {
        file: 'playwright.yml',
        title: '12. Un singur raport HTML: npx playwright merge-reports --reporter html, salvat ca artefact playwright-report',
        title_en: '12. One HTML report: npx playwright merge-reports --reporter html, saved as the playwright-report artifact',
        detail: 'În merge-reports: run: npx playwright merge-reports --reporter html ./all-blob-reports, apoi - uses: actions/upload-artifact@v7 cu name: playwright-report, path: playwright-report/ și retention-days: 14.',
        detail_en: 'In merge-reports: run: npx playwright merge-reports --reporter html ./all-blob-reports, then - uses: actions/upload-artifact@v7 with name: playwright-report, path: playwright-report/ and retention-days: 14.',
      },
      {
        file: 'playwright.yml',
        title: '13. Fără erori ascunse, parole în fișier, shard-uri oprite la primul eșec, imagini fără versiune sau drepturi în plus',
        title_en: '13. No hidden failures, passwords in the file, shards stopped at the first failure, unversioned images or extra permissions',
        detail: 'Elimină continue-on-error / || true, parolele scrise în fișier, if: false, fail-fast: true, cancel-in-progress: false, imaginea fără versiune, runs-on Windows/macOS, --only-changed / --last-failed, drepturile de scriere și acțiunile @main.',
        detail_en: 'Remove continue-on-error / || true, passwords written in the file, if: false, fail-fast: true, cancel-in-progress: false, the unversioned image, Windows/macOS runs-on, --only-changed / --last-failed, write permissions and @main actions.',
      },
      {
        file: 'task-tracker-ci.spec.ts',
        title: '14. Teste independente: importă test și expect, iar fișierul rulează în paralel (mode: \'parallel\')',
        title_en: '14. Independent tests: import test and expect, and the file runs in parallel (mode: \'parallel\')',
        detail: 'Importă import { test, expect } from \'@playwright/test\'; și scrie sub importuri test.describe.configure({ mode: \'parallel\' }); – așa Playwright poate împărți testele din acest fișier pe shard-uri.',
        detail_en: 'Import import { test, expect } from \'@playwright/test\'; and write below the imports test.describe.configure({ mode: \'parallel\' }); – this lets Playwright split the tests in this file across shards.',
      },
      {
        file: 'task-tracker-ci.spec.ts',
        title: '15. Fiecare test pornește singur: test.beforeEach închide pop-up-ul promo (addLocatorHandler) și deschide pagina',
        title_en: '15. Every test starts on its own: test.beforeEach closes the promo pop-up (addLocatorHandler) and opens the page',
        detail: 'În test.beforeEach înregistrează handler-ul pentru pop-up (await page.addLocatorHandler(page.getByRole(\'button\', { name: \'Nu, mulțumesc\' }), ...)) și apoi await page.goto(\'/\').',
        detail_en: 'In test.beforeEach register the pop-up handler (await page.addLocatorHandler(page.getByRole(\'button\', { name: \'Nu, mulțumesc\' }), ...)) and then await page.goto(\'/\').',
      },
      {
        file: 'task-tracker-ci.spec.ts',
        title: '16. Etichete pentru pipeline: cel puțin 2 teste @smoke și cel puțin 1 test @regression',
        title_en: '16. Tags for the pipeline: at least 2 @smoke tests and at least 1 @regression test',
        detail: 'Marchează testele cu tag-uri: test(\'lista inițială are 5 task-uri\', { tag: \'@smoke\' }, async ({ page }) => { ... }); – două teste @smoke și cel puțin unul { tag: \'@regression\' }.',
        detail_en: 'Tag the tests: test(\'the initial list has 5 tasks\', { tag: \'@smoke\' }, async ({ page }) => { ... }); – two @smoke tests and at least one { tag: \'@regression\' }.',
      },
      {
        file: 'task-tracker-ci.spec.ts',
        title: '17. Scenariile: lista inițială (5 task-uri), un task adăugat și un task șters (4 rămase)',
        title_en: '17. The scenarios: the initial list (5 tasks), an added task and a deleted task (4 left)',
        detail: 'Scrie cele trei scenarii: lista are 5 task-uri (toHaveCount(5)); adaugi un task (fill + Salvează) și îl vezi în listă; ștergi primul task (delete-btn-1 / „Șterge”) și rămân 4.',
        detail_en: 'Write the three scenarios: the list has 5 tasks (toHaveCount(5)); you add a task (fill + Salvează) and see it in the list; you delete the first task (delete-btn-1 / "Șterge") and 4 are left.',
      },
      {
        file: 'task-tracker-ci.spec.ts',
        title: '18. Gata de CI: fără .only, pauze fixe, pause(), teste sărite, mod serial, headless: false sau verificări „fotografie”',
        title_en: '18. CI-ready: no .only, fixed pauses, pause(), skipped tests, serial mode, headless: false or "snapshot" checks',
        detail: 'Elimină .only, waitForTimeout / setTimeout, pause(), test.skip / fixme / fail, mode: \'serial\' / beforeAll, headless: false, retries și verificările „fotografie”.',
        detail_en: 'Remove .only, waitForTimeout / setTimeout, pause(), test.skip / fixme / fail, mode: \'serial\' / beforeAll, headless: false, retries and the "snapshot" checks.',
      },
    ],
  },
  20: {
    businessTask:
      'Demo Day: proiectul final, construit pe tot ce ai învățat. TaskTrackerPage.ts (clasa din Sesiunile 13–14) și fixtures.ts (fixture-ul tracker) sunt framework-ul; task-tracker-final.spec.ts este suita finală: lista inițială, adăugarea în pași numiți, ștergerea și o ștergere eșuată cu serverul simulat, cu teste independente și etichetate pentru pipeline. README.md este prima pagină a repo-ului tău: titlu, badge-ul pipeline-ului, cum rulezi testele și structura proiectului. Evaluare în două etape: 20 de reguli statice pe cele 4 fișiere, apoi suita rulează în Chromium headless (minimum 4 teste trecute).',
    businessTask_en:
      'Demo Day: the final project, built on everything you have learned. TaskTrackerPage.ts (the class from Sessions 13–14) and fixtures.ts (the tracker fixture) are the framework; task-tracker-final.spec.ts is the final suite: the initial list, adding in named steps, deleting and a failed delete with a mocked server, with independent tests tagged for the pipeline. README.md is your repo\'s front page: title, the pipeline badge, how to run the tests and the project structure. Two-stage grading: 20 static rules on the 4 files, then the suite runs in headless Chromium (at least 4 passing tests).',
    notes:
      'Pornește de la fișierele tale din Sesiunile 14 și 19: clasa și fixture-ul se lipesc aproape neschimbate, iar suita le folosește doar prin tracker (testele primesc și { page } doar pentru page.route și alertă). README.md nu rulează: se citește ca text, comentariile HTML nu contează. În repo-ul tău, badge-ul folosește numele tău de GitHub și numele repo-ului, iar pipeline-ul din Sesiunea 19 rulează exact această suită. La Demo Day prezinți repo-ul: README-ul, codul și ultimul run verde din Actions. Comentariile (//, <!-- -->) nu contează la evaluare. Șterge toate TODO-urile înainte de Submit.',
    notes_en:
      'Start from your files from Sessions 14 and 19: the class and the fixture are pasted almost unchanged, and the suite uses them only through tracker (tests also receive { page } only for page.route and the alert). README.md does not run: it is read as text, HTML comments do not count. In your repo, the badge uses your GitHub user name and repo name, and the Session 19 pipeline runs exactly this suite. At Demo Day you present the repo: the README, the code and the last green run in Actions. Comments (//, <!-- -->) do not count in grading. Delete all TODO comments before Submit.',
    criteria: [
      {
        file: 'TaskTrackerPage.ts',
        title: '1. Clasa din Sesiunile 13–14: importă Page și Locator, exportă TaskTrackerPage, constructor(page: Page) și cel puțin 4 câmpuri readonly Locator',
        title_en: '1. The class from Sessions 13–14: import Page and Locator, export TaskTrackerPage, constructor(page: Page) and at least 4 readonly Locator fields',
        detail: 'Pornește de la clasa ta din Sesiunea 14: import { type Page, type Locator } from \'@playwright/test\'; export class TaskTrackerPage { readonly saveButton: Locator; ... constructor(page: Page) { ... } } – cel puțin 4 câmpuri readonly cu tipul Locator.',
        detail_en: 'Start from your Session 14 class: import { type Page, type Locator } from \'@playwright/test\'; export class TaskTrackerPage { readonly saveButton: Locator; ... constructor(page: Page) { ... } } – at least 4 readonly fields typed Locator.',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '2. Locatori semantici creați în constructor: câmpul de text, prioritatea, butonul Salvează și rândurile',
        title_en: '2. Semantic locators built in the constructor: text field, priority, the Salvează button and the rows',
        detail: 'În constructor atribuie locatorii semantici din M11: this.x = page.getByPlaceholder(...) (sau getByRole(\'textbox\')), page.getByLabel(\'Prioritate\') (sau getByRole(\'combobox\')), page.getByRole(\'button\', { name: \'Salvează\' }) și page.getByRole(\'listitem\').',
        detail_en: 'In the constructor, assign the M11 semantic locators: this.x = page.getByPlaceholder(...) (or getByRole(\'textbox\')), page.getByLabel(\'Prioritate\') (or getByRole(\'combobox\')), page.getByRole(\'button\', { name: \'Salvează\' }) and page.getByRole(\'listitem\').',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '3. Metoda goto(): addLocatorHandler pentru pop-up, goto(\'/\') și așteptarea spinner-ului ascuns',
        title_en: '3. The goto() method: addLocatorHandler for the pop-up, goto(\'/\') and waiting for the hidden spinner',
        detail: 'Adaugă async goto() care înregistrează this.page.addLocatorHandler(...) pentru pop-up, navighează cu await this.page.goto(\'/\') și așteaptă spinner-ul: await this.spinner.waitFor({ state: \'hidden\' }).',
        detail_en: 'Add async goto() that registers this.page.addLocatorHandler(...) for the pop-up, navigates with await this.page.goto(\'/\') and waits for the spinner: await this.spinner.waitFor({ state: \'hidden\' }).',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '4. Acțiunile pe care le folosește suita: addTask(name), taskRow(name) cu filter({ hasText }) și deleteTask(name) construit pe taskRow',
        title_en: '4. The actions the suite uses: addTask(name), taskRow(name) with filter({ hasText }) and deleteTask(name) built on taskRow',
        detail: 'Clasa are async addTask(name: string, ...) care completează câmpul (fill) și apasă Salvează (click), taskRow(name: string): Locator { return this.rows.filter({ hasText: name }); } și async deleteTask(name: string) cu this.taskRow(name).getByRole(\'button\', { name: \'Șterge\' }).click().',
        detail_en: 'The class has async addTask(name: string, ...) that fills the field (fill) and clicks Salvează (click), taskRow(name: string): Locator { return this.rows.filter({ hasText: name }); } and async deleteTask(name: string) with this.taskRow(name).getByRole(\'button\', { name: \'Șterge\' }).click().',
      },
      {
        file: 'TaskTrackerPage.ts',
        title: '5. Clasa descrie pagina: fără asertări, teste, selectori fragili, pauze fixe sau URL absolut',
        title_en: '5. The class describes the page: no assertions, tests, fragile selectors, fixed pauses or absolute URL',
        detail: 'Clasa de pagină descrie pagina, nu o verifică: fără expect(...) și fără test(...). Sunt interzise și aici selectorii fragili (XPath, CSS în locator(), nth(), getByTestId pe formular/listă), waitForTimeout(), pause(), { force: true } și URL-ul absolut în goto().',
        detail_en: 'The page class describes the page, it does not check it: no expect(...) and no test(...). Fragile selectors (XPath, CSS in locator(), nth(), getByTestId on the form/list), waitForTimeout(), pause(), { force: true } and absolute URLs in goto() are also banned here.',
      },
      {
        file: 'fixtures.ts',
        title: '6. Importă test (ca base) și TaskTrackerPage, apoi export const test = base.extend<{ tracker: TaskTrackerPage }>(...)',
        title_en: '6. Import test (as base) and TaskTrackerPage, then export const test = base.extend<{ tracker: TaskTrackerPage }>(...)',
        detail: 'Scrie import { test as base, expect } from \'@playwright/test\'; import { TaskTrackerPage } from \'./TaskTrackerPage\'; și export const test = base.extend<{ tracker: TaskTrackerPage }>({ ... }) (sau cu un tip separat: type TrackerFixtures = { tracker: TaskTrackerPage }).',
        detail_en: 'Write import { test as base, expect } from \'@playwright/test\'; import { TaskTrackerPage } from \'./TaskTrackerPage\'; and export const test = base.extend<{ tracker: TaskTrackerPage }>({ ... }) (or with a separate type: type TrackerFixtures = { tracker: TaskTrackerPage }).',
      },
      {
        file: 'fixtures.ts',
        title: '7. Fixture-ul tracker: new TaskTrackerPage(page), await goto(), await use(...); exportă și expect, fără teste sau pauze',
        title_en: '7. The tracker fixture: new TaskTrackerPage(page), await goto(), await use(...); also export expect, no tests or pauses',
        detail: 'tracker: async ({ page }, use) => { const tracker = new TaskTrackerPage(page); await tracker.goto(); await use(tracker); }, apoi export { expect }; fixtures.ts nu declară teste și nu are waitForTimeout() / pause().',
        detail_en: 'tracker: async ({ page }, use) => { const tracker = new TaskTrackerPage(page); await tracker.goto(); await use(tracker); }, then export { expect }; fixtures.ts declares no tests and has no waitForTimeout() / pause().',
      },
      {
        file: 'task-tracker-final.spec.ts',
        title: '8. Importă test și expect din \'./fixtures\', iar testele rulează în paralel (mode: \'parallel\')',
        title_en: '8. Import test and expect from \'./fixtures\', and the tests run in parallel (mode: \'parallel\')',
        detail: 'Scrie import { test, expect } from \'./fixtures\'; (nu din \'@playwright/test\') și sub importuri test.describe.configure({ mode: \'parallel\' }); – fiecare test pornește singur, cu fixture-ul tracker.',
        detail_en: 'Write import { test, expect } from \'./fixtures\'; (not from \'@playwright/test\') and below the imports test.describe.configure({ mode: \'parallel\' }); – every test starts on its own, with the tracker fixture.',
      },
      {
        file: 'task-tracker-final.spec.ts',
        title: '9. Etichete pentru pipeline: cel puțin 2 teste @smoke și cel puțin 1 test @regression',
        title_en: '9. Tags for the pipeline: at least 2 @smoke tests and at least 1 @regression test',
        detail: 'Marchează testele cu tag-uri, ca în Sesiunea 19: test(\'lista inițială are 5 task-uri\', { tag: \'@smoke\' }, async ({ tracker }) => { ... }); – două teste @smoke și cel puțin unul { tag: \'@regression\' }.',
        detail_en: 'Tag the tests, as in Session 19: test(\'the initial list has 5 tasks\', { tag: \'@smoke\' }, async ({ tracker }) => { ... }); – two @smoke tests and at least one { tag: \'@regression\' }.',
      },
      {
        file: 'task-tracker-final.spec.ts',
        title: '10. Scenariul 1: testele primesc { tracker } din fixture, iar lista inițială are 5 task-uri',
        title_en: '10. Scenario 1: the tests receive { tracker } from the fixture, and the initial list has 5 tasks',
        detail: 'Testele primesc fixture-ul: async ({ tracker }) => { ... }, iar un test verifică lista inițială: await expect(tracker.rows, \'serverul trimite 5 task-uri\').toHaveCount(5);',
        detail_en: 'The tests receive the fixture: async ({ tracker }) => { ... }, and one test checks the initial list: await expect(tracker.rows, \'the server sends 5 tasks\').toHaveCount(5);',
      },
      {
        file: 'task-tracker-final.spec.ts',
        title: '11. Scenariul 2: adăugarea unui task în pași numiți – cel puțin 2 await test.step(...), tracker.addTask(...) și task-ul nou în listă',
        title_en: '11. Scenario 2: adding a task in named steps – at least 2 await test.step(...), tracker.addTask(...) and the new task in the list',
        detail: 'În același test: await test.step(\'Adaug task-ul\', async () => { await tracker.addTask(nume, \'high\'); }); apoi await test.step(\'Verific lista\', async () => { await expect(tracker.taskRow(nume)).toBeVisible(); });',
        detail_en: 'In the same test: await test.step(\'Add the task\', async () => { await tracker.addTask(name, \'high\'); }); then await test.step(\'Check the list\', async () => { await expect(tracker.taskRow(name)).toBeVisible(); });',
      },
      {
        file: 'task-tracker-final.spec.ts',
        title: '12. Scenariul 3: ștergerea unui task – tracker.deleteTask(...) și verificarea că a dispărut (4 rămase)',
        title_en: '12. Scenario 3: deleting a task – tracker.deleteTask(...) and the check that it is gone (4 left)',
        detail: 'Într-un test: await tracker.deleteTask(\'delectus aut autem\'); apoi await expect(tracker.rows).toHaveCount(4); (sau rândul șters: toHaveCount(0) / toBeHidden()).',
        detail_en: 'In one test: await tracker.deleteTask(\'delectus aut autem\'); then await expect(tracker.rows).toHaveCount(4); (or the deleted row: toHaveCount(0) / toBeHidden()).',
      },
      {
        file: 'task-tracker-final.spec.ts',
        title: '13. Scenariul 4: ștergere eșuată – DELETE simulat cu eroare, alerta prinsă și verificată, iar rândul rămâne',
        title_en: '13. Scenario 4: a failed delete – DELETE mocked with an error, the alert caught and checked, and the row stays',
        detail: 'Într-un test: await page.route(\'**/todos/*\', (route) => route.fulfill({ status: 500 })); const alerta = page.waitForEvent(\'dialog\'); await tracker.deleteTask(nume); const dialog = await alerta; expect(dialog.message()).toBe(\'Eroare de rețea la ștergere!\'); await dialog.accept(); await expect(tracker.taskRow(nume)).toBeVisible();',
        detail_en: 'In one test: await page.route(\'**/todos/*\', (route) => route.fulfill({ status: 500 })); const dialogPromise = page.waitForEvent(\'dialog\'); await tracker.deleteTask(name); const dialog = await dialogPromise; expect(dialog.message()).toBe(\'Eroare de rețea la ștergere!\'); await dialog.accept(); await expect(tracker.taskRow(name)).toBeVisible();',
      },
      {
        file: 'task-tracker-final.spec.ts',
        title: '14. Verificări care se explică singure: cel puțin 2 expect(..., \'mesaj\')',
        title_en: '14. Self-explaining checks: at least 2 expect(..., \'message\')',
        detail: 'Dă un mesaj cel puțin la 2 verificări, ca al doilea argument: await expect(rand, \'task-ul nou apare în listă\').toBeVisible(); – în raport vezi direct ce a picat.',
        detail_en: 'Give at least 2 checks a message, as the second argument: await expect(row, \'the new task appears in the list\').toBeVisible(); – in the report you see straight away what failed.',
      },
      {
        file: 'task-tracker-final.spec.ts',
        title: '15. Testele vorbesc cu pagina doar prin tracker: fără locatori, navigare sau click-uri scrise direct în test',
        title_en: '15. The tests talk to the page only through tracker: no locators, navigation or clicks written in the test',
        detail: 'Locatorii și acțiunile stau în TaskTrackerPage, setup-ul în fixture. Elimină din test page.getBy...(), .getBy...(), locator(), goto(), new TaskTrackerPage, nth(), fill() / click() / check(). În test rămân doar page.route(...) și page.waitForEvent(\'dialog\').',
        detail_en: 'Locators and actions live in TaskTrackerPage, the setup in the fixture. Remove from the test page.getBy...(), .getBy...(), locator(), goto(), new TaskTrackerPage, nth(), fill() / click() / check(). Only page.route(...) and page.waitForEvent(\'dialog\') stay in the test.',
      },
      {
        file: 'task-tracker-final.spec.ts',
        title: '16. Gata de CI: fără .only, pauze fixe, pause(), teste sărite, mod serial, headless: false, retry-uri sau verificări „fotografie”',
        title_en: '16. CI-ready: no .only, fixed pauses, pause(), skipped tests, serial mode, headless: false, retries or "snapshot" checks',
        detail: 'Elimină .only, waitForTimeout / setTimeout, pause(), test.skip / fixme / fail, mode: \'serial\' / beforeAll, headless: false, retries și verificările „fotografie”.',
        detail_en: 'Remove .only, waitForTimeout / setTimeout, pause(), test.skip / fixme / fail, mode: \'serial\' / beforeAll, headless: false, retries and the "snapshot" checks.',
      },
      {
        file: 'README.md',
        title: '17. Titlul proiectului: un titlu de nivel 1 (# ...)',
        title_en: '17. The project title: a level-1 heading (# ...)',
        detail: 'Începe README-ul cu titlul proiectului, pe o linie care pornește cu # și un spațiu: # Task Tracker – teste E2E cu Playwright și TypeScript',
        detail_en: 'Start the README with the project title, on a line that starts with # and a space: # Task Tracker – E2E tests with Playwright and TypeScript',
      },
      {
        file: 'README.md',
        title: '18. Badge-ul pipeline-ului: imaginea GitHub Actions pentru playwright.yml, cu numele tău și al repo-ului',
        title_en: '18. The pipeline badge: the GitHub Actions image for playwright.yml, with your user and repo names',
        detail: 'Sub titlu, afișează starea pipeline-ului: ![Playwright Tests](https://github.com/<user>/<repo>/actions/workflows/playwright.yml/badge.svg) – înlocuiește <user> și <repo> cu numele din adresa repo-ului tău.',
        detail_en: 'Below the title, show the pipeline status: ![Playwright Tests](https://github.com/<user>/<repo>/actions/workflows/playwright.yml/badge.svg) – replace <user> and <repo> with the names in your repo\'s address.',
      },
      {
        file: 'README.md',
        title: '19. Cum rulezi testele: npm ci, npx playwright install și npx playwright test',
        title_en: '19. How to run the tests: npm ci, npx playwright install and npx playwright test',
        detail: 'Adaugă o secțiune ## Cum rulezi testele, cu comenzile, în ordine: npm ci, npx playwright install --with-deps chromium și npx playwright test (într-un bloc de cod ```bash).',
        detail_en: 'Add a ## How to run the tests section with the commands, in order: npm ci, npx playwright install --with-deps chromium and npx playwright test (in a ```bash code block).',
      },
      {
        file: 'README.md',
        title: '20. Structura proiectului: TaskTrackerPage.ts, fixtures.ts, task-tracker-final.spec.ts și .github/workflows/playwright.yml',
        title_en: '20. The project structure: TaskTrackerPage.ts, fixtures.ts, task-tracker-final.spec.ts and .github/workflows/playwright.yml',
        detail: 'Adaugă o secțiune ## Structura proiectului care arată unde stă fiecare parte: clasa de pagină (TaskTrackerPage.ts), fixture-ul (fixtures.ts), suita (task-tracker-final.spec.ts) și pipeline-ul (.github/workflows/playwright.yml).',
        detail_en: 'Add a ## Project structure section that shows where each part lives: the page class (TaskTrackerPage.ts), the fixture (fixtures.ts), the suite (task-tracker-final.spec.ts) and the pipeline (.github/workflows/playwright.yml).',
      },
    ],
  },
};

export function getAssignmentCurriculumTask(
  assignment: AssignmentData,
  locale: string = 'ro'
): {
  businessTask: string;
  notes?: string;
  criteria: Array<{ file: string; title: string; detail?: string }>;
} {
  const isEn = locale === 'en';
  const predefined = CURRICULUM_TASKS[assignment.module];
  if (predefined) {
    return {
      businessTask: (isEn && predefined.businessTask_en) ? predefined.businessTask_en : predefined.businessTask,
      notes: (isEn && predefined.notes_en) ? predefined.notes_en : predefined.notes,
      criteria: predefined.criteria.map((c) => ({
        file: c.file,
        title: (isEn && c.title_en) ? c.title_en : c.title,
        detail: (isEn && c.detail_en) ? c.detail_en : c.detail,
      })),
    };
  }

  // Fallback: parse assignment.validationRules if available
  let parsedCriteria: CurriculumCriterion[] = [];
  if (assignment.validationRules) {
    try {
      const rules = JSON.parse(assignment.validationRules);
      if (Array.isArray(rules)) {
        parsedCriteria = rules.map((r: Record<string, string | undefined>) => {
          const file = r.file || (r.target === 'css' ? 'style.css' : r.target === 'ts' ? 'app.ts' : r.target === 'js' ? 'app.js' : 'index.html');
          const title = stripFilePrefix(
            (isEn && r.name_en)
              ? r.name_en
              : (r.name || r.title || r.message || r.selector || 'Assertion Check'),
            file
          );
          const detail = (isEn && r.message_en)
            ? r.message_en
            : (r.message || (r.selector ? `Selector: ${r.selector}` : undefined));
          return { file, title, detail };
        });
      }
    } catch {
      // ignore JSON parse errors
    }
  }

  if (parsedCriteria.length === 0) {
    parsedCriteria = [
      {
        file: 'index.html',
        title: isEn ? 'Module implementation requirements' : 'Implementare conform cerințelor modulului',
        detail: isEn
          ? 'Write the required code in the editor and click Submit for automated evaluation.'
          : 'Scrie codul corespunzător în editor și apasă Submit pentru evaluare automată.',
      },
    ];
  }

  return {
    businessTask: assignment.description,
    criteria: parsedCriteria,
  };
}

export const getWorkspaceTranslations = (locale: string) => {
  const isRo = locale === 'ro';
  return {
    backToDashboard: isRo ? '← Dashboard' : '← Dashboard',
    leaderboard: isRo ? 'Clasament' : 'Leaderboard',
    godMode: isRo ? 'Panou trainer' : 'Trainer dashboard',
    signOut: isRo ? 'Deconectare' : 'Sign Out',
    signIn: isRo ? 'Autentificare' : 'Sign In',
    signInWithGithub: isRo ? 'Autentificare cu GitHub' : 'Sign In with GitHub',
    signInToSubmit: isRo ? 'Autentifică-te cu GitHub pentru a trimite' : 'Sign In with GitHub to Submit',
    moduleBadge: (mod: number) => (isRo ? `Sesiunea ${mod}` : `Session ${mod}`),
    staticValidation: isRo ? 'Verificare structură cod' : 'Code structure check',
    dynamicValidation: isRo ? 'Rulare în browser real' : 'Run in a real browser',
    moduleCompleted: isRo ? 'Modul Finalizat' : 'Module Completed',
    submissions: isRo ? 'Trimiteri' : 'Submissions',
    attemptsCount: (count: number) =>
      isRo
        ? `${count} ${count === 1 ? 'Încercare' : 'Încercări'}`
        : `${count} ${count === 1 ? 'Attempt' : 'Attempts'}`,
    attemptNumber: (num: number) => (isRo ? `Încercarea #${num}` : `Attempt #${num}`),
    role: isRo ? 'Rol' : 'Role',
    guest: isRo ? 'Vizitator' : 'Guest',
    trainerRole: isRo ? 'INSTRUCTOR' : 'TRAINER',
    studentRole: isRo ? 'CURSANT' : 'STUDENT',
    assignmentPassed: isRo ? 'Modul Promovat!' : 'Assignment Passed!',
    assignmentPassedDesc: isRo
      ? 'Editorul este blocat pentru a preveni modificările accidentale. Apasă "Editează / Retrimite Codul" pentru a-ți actualiza soluția.'
      : 'The editor is read-only to prevent accidental overwrites. Click "Edit / Resubmit Code" to modify your solution.',
    editResubmit: isRo ? 'Editează / Retrimite Codul' : 'Edit / Resubmit Code',
    checkFile: (file: string) => (isRo ? `Verifică ${file}` : `Check ${file}`),
    checkingFile: (file: string) => (isRo ? `Se verifică ${file}...` : `Checking ${file}...`),
    resetCode: isRo ? 'Resetează Codul' : 'Reset Code',
    livePreview: isRo ? 'Previzualizare Live' : 'Live Preview',
    hidePreview: isRo ? 'Ascunde Preview' : 'Hide Preview',
    editingLabel: isRo ? 'Editare:' : 'Editing:',
    projectFiles: (count: number) =>
      isRo
        ? `${count} ${count === 1 ? 'fișier în proiect' : 'fișiere în proiect'}`
        : `${count} ${count === 1 ? 'project file' : 'project files'}`,
    lines: (count: number) =>
      isRo
        ? `${count} ${count === 1 ? 'linie' : 'linii'}`
        : `${count} ${count === 1 ? 'line' : 'lines'}`,
    activeLabel: isRo ? 'Activ:' : 'Active:',
    totalFilesLabel: isRo ? 'Total Fișiere:' : 'Total Files:',
    validatingProject: isRo ? '⚙️ Se validează proiectul...' : '⚙️ Validating Project...',
    pleaseWait: (sec: number) => (isRo ? `⏳ Așteaptă ${sec}s` : `⏳ Please wait ${sec}s`),
    submitProject: isRo ? 'Trimite Proiectul spre Validare' : 'Submit Project for Validation',
    submitCode: isRo ? 'Trimite Codul' : 'Submit Code',
    syncToGitHub: isRo ? 'Sincronizează pe GitHub' : 'Sync to GitHub',
    syncFileToGitHub: (file: string) => (isRo ? `Sincronizează ${file} pe GitHub` : `Sync ${file} to GitHub`),
    syncFileShort: (file: string) => (isRo ? `Sincronizează ${file}` : `Sync ${file}`),
    syncing: isRo ? 'Se sincronizează...' : 'Syncing...',
    syncingFile: (file: string) => (isRo ? `Se sincronizează ${file}...` : `Syncing ${file}...`),
    unlockEditor: isRo ? 'Deblochează Editorul' : 'Unlock Editor',
    submissionAlert: isRo ? 'Alertă Validare' : 'Submission Alert',
    submissionHistory: isRo ? 'Istoric Trimiteri' : 'Submission History Log',
    gitHistoryDesc: isRo ? 'Istoricul trimiterilor pentru acest modul' : 'Submission history for this module',
    noSubmissions: isRo ? 'Nicio trimitere înregistrată încă pentru acest modul.' : 'No submissions recorded yet for this module.',
    activeCode: isRo ? 'Cod Activ' : 'Active Code',
    loadCode: isRo ? 'Încarcă Cod' : 'Load Code',
    greenWallTitle: isRo ? 'Panou Evaluare & Criterii' : 'Feedback & criteria',
    responseOk: isRo ? 'Răspuns 200 OK' : 'Response 200 OK',
    domAssertions: isRo ? 'Aserțiuni automate DOM & JS' : 'Automated DOM Assertions',
    tsOopEngine: isRo ? 'Analiză statică TypeScript / OOP' : 'TypeScript / OOP Static Analysis',
    playwrightEngine: isRo ? 'Analiză motor Playwright' : 'Playwright Engine Analysis',
    tabCriteria: isRo ? 'Cerințe & Ghid' : 'Requirements & Guide',
    tabResults: isRo ? 'Rezultate Validare' : 'Validation Results',
    guideHeader: isRo ? 'Ghid de Rezolvare & Criterii de Validare' : 'Implementation Guide & Validation Criteria',
    guideSubhead: isRo
      ? 'Implementează cerințele de mai jos, apoi apasă Trimite pentru validare automată.'
      : 'Implement the requirements below, then click Submit for automated validation.',
    businessTask: isRo ? 'Sarcina ta de Business' : 'Your Business Task',
    note: isRo ? 'Notă:' : 'Note:',
    technicalCriteria: isRo ? 'Cerințe Tehnice (Acceptance Criteria)' : 'Technical Acceptance Criteria',
    requirementsCount: (count: number) =>
      isRo
        ? `${count} ${count === 1 ? 'cerință' : 'cerințe'}`
        : `${count} ${count === 1 ? 'requirement' : 'requirements'}`,
    bottomTip: isRo
      ? 'Verifică codul fiecărui fișier cu butonul "Verifică [fișier]" din editor, sau apasă "Trimite Proiectul spre Validare" când proiectul este gata.'
      : 'Test individual files using the "Check [file]" button in the editor, or click "Submit Project for Validation" when your project is ready.',
    parsingTitle: isRo ? 'Se analizează și se evaluează codul' : 'Parsing AST & Evaluating',
    checkingFileSub: (file: string) =>
      isRo ? `Se rulează aserțiunile pentru ${file}...` : `Running targeted assertions for ${file}...`,
    evaluatingSub: isRo ? 'Se rulează verificările automate...' : 'Running automated code inspectors...',
    statusPass: isRo ? 'STATUS: TRECUT' : 'STATUS: PASS',
    statusFail: isRo ? 'STATUS: PICAT' : 'STATUS: FAIL',
    partialCheckBadge: (file: string) => (isRo ? `VERIFICARE PARȚIALĂ: ${file}` : `PARTIAL CHECK: ${file}`),
    partialPassTitle: (file: string) =>
      isRo ? `Toate verificările au trecut pentru ${file}!` : `All checks passed for ${file}!`,
    partialFailTitle: (file: string) =>
      isRo ? `Probleme găsite în ${file}` : `Issues found in ${file}`,
    allChecksPassed: isRo ? 'Toate Aserțiunile au Trecut!' : 'All Checks Passed!',
    validationFailed: isRo ? 'Validare Eșuată' : 'Validation Failed',
    score: isRo ? 'Scor' : 'Score',
    partialNoticePrefix: isRo ? 'Verificare parțială pentru' : 'Partial check for',
    partialNoticeSuffix: isRo
      ? 'Când ești gata, trimite întregul proiect cu butonul "Trimite Proiectul spre Validare".'
      : 'When ready, submit the full project using "Submit Project for Validation".',
    modulePassedCongrats: isRo ? '🎉 Modul Promovat!' : '🎉 Module Passed!',
    dashboardBtn: isRo ? 'Dashboard →' : 'Dashboard →',
    assertionResults: isRo ? 'REZULTATE ASERȚIUNI' : 'ASSERTION RESULTS',
    passedCountBadge: (passed: number, total: number) =>
      isRo ? `${passed}/${total} Trecute` : `${passed}/${total} Passed`,
    activeEditor: isRo ? '✓ Editor Activ' : '✓ Active Editor',
    openFile: (file: string) => (isRo ? `Deschide ${file} →` : `Open ${file} →`),
    evaluatedAcross: (count: number) =>
      isRo
        ? `Evaluate pe ${count} ${count === 1 ? 'fișier' : 'fișiere'}`
        : `Evaluated across ${count} ${count === 1 ? 'file' : 'files'}`,
    noResultsYetTitle: isRo ? 'Niciun rezultat încă' : 'No validation results yet',
    noResultsYetDesc: isRo
      ? 'Scrie codul în editorul din stânga și apasă "Trimite Proiectul spre Validare" pentru a rula testele.'
      : 'Write code in the left editor and click "Submit Project for Validation" to run tests.',
    switchToCriteriaBtn: isRo ? 'Vezi Cerințele Modulului →' : 'View Module Requirements →',
  };
};

// ==========================================
// 1. STARTER TEMPLATES (Challenge Scaffolds)
// ==========================================

const STARTER_HTML_S1 = `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <title>Task Tracker</title>
</head>
<body>
  <header>
    <!-- Cerința: Creează bara de navigație cu tag-uri semantice și test-id -->
    <nav>
      <h1>Task Tracker</h1>
      <button data-testid="btn-login">Log In</button>
    </nav>
  </header>

  <main>
    <section id="add-task-section">
      <!-- Cerința: Adaugă formularul de adăugare task -->
      <form>
        <input type="text" id="task-input" placeholder="Nume Task">
        <button type="submit" data-testid="submit-btn">Adaugă Task</button>
      </form>
    </section>
  </main>
</body>
</html>`;

const STARTER_HTML_S2 = `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <title>Task Tracker</title>
  <!-- Cerința 1: Conectează fișierul extern style.css aici -->
</head>
<body>
  <header>
    <!-- Cerința 2: Navbar flexibil cu clasa navbar, id logo și data-testid btn-login -->
    <nav>
      <div>Task Tracker</div>
      <button data-testid="btn-login">Log In</button>
    </nav>
  </header>

  <main>
    <div class="login-container">
      <form>
        <input type="email" id="login-email" data-testid="input-email" placeholder="Email">
        <input type="password" id="login-password" data-testid="input-password" placeholder="Parolă">
        <button data-testid="btn-submit-login">Log In</button>
      </form>
    </div>

    <section class="task-input-section">
      <form id="add-task-form">
        <input type="text" id="task-name" placeholder="Nume Task">
        <!-- Cerința 4: Adaugă atributul disabled pentru butonul de salvare -->
        <button type="submit" data-testid="submit-task-btn">Salvează Task</button>
      </form>
    </section>

    <section class="task-history-section">
      <table id="history-table">
        <tbody>
          <tr>
            <td>#1001</td>
            <td>Task 1</td>
          </tr>
          <tr>
            <td>#1002</td>
            <td>Task 2</td>
          </tr>
          <!-- Cerința 3: Adaugă al 3-lea rând cu clasa delete-row pe butonul de ștergere -->
          <tr>
            <td>#1003</td>
            <td>
              <button>Șterge</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

const STARTER_CSS_S2 = `/* ============================================================
 * Sesiunea 2: CSS & DOM Selectors
 * ============================================================
 * Completează fișierul cu regulile CSS conform cerințelor:
 * 1. Meniu Flexibil: Stilizare pentru clasa .navbar (Flexbox) și #logo
 * 2. Stări Dinamice: Selectori pentru :hover (butoane active) și :disabled (butoane inactive)
 * 3. Selectori Structurali: Stilizare pentru al 3-lea rând (tr:nth-child(3)) și .delete-row
 * ============================================================ */

/* Scrie regulile CSS aici: */
`;

const STARTER_JS_S3 = `// ============================================================
// Sesiunea 3: JavaScript Basics (Business Logic & Validare)
// ============================================================
// Cerințe Tehnice (Acceptance Criteria):
// 1. Array de Obiecte: Declară constanta listaTaskuri cu cele 2 task-uri inițiale (id, nume, completat).
// 2. Funcție Săgeată (Arrow Function): proceseazaTaskNou(taskObj) cu validare strictă if/else.
//    - Dacă numele lipsește ("") sau este undefined: afișează mesaj de eroare în consolă.
//    - Dacă datele sunt valide: adaugă noul task în array (push) și afișează mesaj de succes.
// 3. Buclă de Raportare: Parcurge listaTaskuri cu o buclă for și afișează numele fiecărui task.
// ============================================================

// 1. Baza temporară de date (Array de Obiecte)


// 2. Funcția de Validare (Arrow Function)


// 3. Testează funcția apelând-o cu un task invalid și unul valid


// 4. Bucla for pentru raportarea task-urilor din memorie

`;

const STARTER_JS_S4 = `// ============================================================
// Sesiunea 4: JS DOM Manipulation (Task Tracker)
// ============================================================
// Cerințe Tehnice:
// 1. Selectare elemente DOM: formular (#add-task-form), input (#task-name), tbody.
// 2. Ascultător de eveniment 'submit' pe formular cu preventDefault().
// 3. Creare dinamică rând nou (document.createElement('tr')).
// 4. Structura rândului: celule <td> cu numele task-ului și buton cu clasa 'delete-row'.
// 5. Inserare în DOM folosind appendChild() sau append().
// 6. Resetare valoare câmp input (input.value = '').
// 7. Ștergere dinamică din DOM cu .remove() la click pe butonul 'delete-row'.
// ============================================================

// 1. Selectare elemente DOM


// 2. Ascultător eveniment 'submit' și adăugare dinamică în tabel


// 3. Ștergere dinamică din DOM (Event Delegation pe document sau click pe buton)

`;

const STARTER_JS_S5 = `// ============================================================
// Sesiunea 5: JS Asincron (Fetch API & Task-uri Active)
// ============================================================
// Cerințe Tehnice:
// 1. Declară o Arrow Function asincronă:
//    const incarcaTaskuriInitiale = async () => { ... };
// 2. În interiorul funcției, apelează:
//    const response = await fetch('https://jsonplaceholder.typicode.com/todos?_limit=5');
// 3. Despachetează răspunsul: const taskuri = await response.json();
// 4. Selectează lista din HTML: const activeTasksList = document.querySelector('#active-tasks-list');
// 5. Iterează prin taskuri (cu forEach sau for):
//    - Creează dinamic un element <li> (document.createElement('li')).
//    - Setează textul cu titlul task-ului (li.textContent = task.title).
//    - Adaugă elementul în listă (activeTasksList.appendChild(li)).
// 6. Apelează funcția la finalul fișierului: incarcaTaskuriInitiale();
// ============================================================

// Adaugă aici funcția asincronă incarcaTaskuriInitiale și apelarea ei:

`;

const STARTER_HTML_S3 = `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <title>Task Tracker</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header>
    <nav class="navbar">
      <h1 id="logo">Task Tracker</h1>
      <button data-testid="btn-login">Log In</button>
    </nav>
  </header>

  <main>
    <div class="login-container">
      <form>
        <input type="email" id="login-email" data-testid="input-email" placeholder="Email">
        <input type="password" id="login-password" data-testid="input-password" placeholder="Parolă">
        <button data-testid="btn-submit-login">Log In</button>
      </form>
    </div>

    <section class="task-input-section">
      <form id="add-task-form">
        <input type="text" id="task-name" placeholder="Nume Task">
        <button type="submit" data-testid="submit-task-btn" disabled>Salvează Task</button>
      </form>
    </section>

    <section class="task-history-section">
      <table id="history-table">
        <tbody>
          <tr>
            <td>#1001</td>
            <td>Task 1</td>
          </tr>
          <tr>
            <td>#1002</td>
            <td>Task 2</td>
          </tr>
          <tr>
            <td>#1003</td>
            <td>
              <button class="delete-row">Șterge</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

const STARTER_CSS_S3 = `/* ============================================================
 * Task Tracker - Stiluri CSS validate (Sesiunea 2)
 * ============================================================ */

/* 1. Meniu Flexibil (Flexbox) */
.navbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: #18181b;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid #27272a;
}

#logo {
  font-size: 1.25rem;
  font-weight: 700;
  color: #10b981;
}

/* 2. Selectori Structurali */
tr:nth-child(3) {
  background-color: #27272a;
  font-weight: 600;
}

.delete-row {
  color: #f43f5e;
  border: 1px solid #e11d48;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  background: transparent;
}

/* 3. Stări Dinamice */
button:not(:disabled):hover {
  background-color: #059669;
  cursor: pointer;
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
`;

const STARTER_HTML_S6 = `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>QA Task Tracker Pro</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <!-- Antetul Aplicației -->
  <header class="navbar">
    <h1 id="logo">QA Task Tracker</h1>
    <div class="user-controls">
      <span id="network-status" class="status-indicator online">API Online</span>
    </div>
  </header>

  <!-- Containerul principal -->
  <main class="container">
    <!-- Secțiunea de adăugare task -->
    <section class="card input-section">
      <h2>Adaugă un Scenariu Nou</h2>
      <form id="add-task-form">
        <div class="input-group">
          <!-- TODO Task 3 (Auditul QA): Adaugă atributul de test pe input: input-task-name -->
          <input type="text" id="task-name" placeholder="ex: Testare validare login...">
          <!-- TODO Task 3 (Auditul QA): Adaugă atributul submit-task-btn și dezactivează butonul nativ (disabled) -->
          <button type="submit" id="submit-task-btn">Salvează</button>
        </div>
        <!-- TODO Task 3 (Auditul QA): Adaugă atributul error-message -->
        <small id="error-msg" class="error-text" style="display: none;">Numele task-ului nu poate fi gol!</small>
      </form>
    </section>

    <!-- Secțiunea de listare task-uri -->
    <section class="card list-section">
      <h2>Scenarii de Testare (Live)</h2>
      <!-- Element vizual pentru latență asincronă -->
      <div id="loading-spinner" class="spinner">Se încarcă datele de la server...</div>
      <!-- TODO Task 3 (Auditul QA): Adaugă atributul task-list pe elementul <ul> -->
      <ul id="task-list" class="task-list">
        <!-- Rândurile (<li>) vor fi injectate dinamic de JavaScript -->
      </ul>
    </section>
  </main>

  <script src="app.js"></script>
</body>
</html>`;

const STARTER_CSS_S6 = `/* ============================================================
 * Task Tracker Pro - Stiluri Capstone (Sesiunea 6)
 * ============================================================ */

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}

body {
  background-color: #f4f6f8;
  color: #333;
}

.navbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: #2c3e50;
  color: white;
  padding: 1rem 2rem;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

#logo {
  font-size: 1.5rem;
  font-weight: bold;
}

.status-indicator {
  padding: 0.25rem 0.75rem;
  border-radius: 20px;
  font-size: 0.85rem;
  font-weight: bold;
}

.status-indicator.online {
  background-color: #2ecc71;
  color: white;
}

.container {
  max-width: 800px;
  margin: 2rem auto;
  padding: 0 1rem;
}

.card {
  background: white;
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 2rem;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05);
}

.card h2 {
  margin-bottom: 1rem;
  color: #2c3e50;
}

.input-group {
  display: flex;
  gap: 10px;
}

#task-name {
  flex: 1;
  padding: 0.75rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 1rem;
}

button {
  padding: 0.75rem 1.5rem;
  background-color: #3498db;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 1rem;
  transition: background-color 0.2s;
}

button:hover:not(:disabled) {
  background-color: #2980b9;
}

button:disabled {
  background-color: #bdc3c7;
  cursor: not-allowed;
  opacity: 0.6;
}

.error-text {
  color: #e74c3c;
  margin-top: 0.5rem;
  display: block;
}

.spinner {
  padding: 1rem;
  background-color: #fcf3cf;
  color: #7d6608;
  border-radius: 4px;
  text-align: center;
  margin-bottom: 1rem;
  font-weight: bold;
}

.task-list {
  list-style: none;
}

.task-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #eee;
  transition: background-color 0.2s;
}

.task-item:hover {
  background-color: #f9f9f9;
}

.task-title {
  cursor: pointer;
}

.btn-delete {
  background-color: #e74c3c;
  padding: 0.4rem 0.8rem;
  font-size: 0.85rem;
}

.btn-delete:hover:not(:disabled) {
  background-color: #c0392b;
}

/* ============================================================
 * Cerința Task 2: Stil pentru Task-uri Finalizate (.completed)
 * Adaugă stilul pentru clasa .completed cu tăierea textului (efect line-through)
 * ============================================================ */
/* TODO Task 2: Scrie regula pentru clasa de finalizare aici */

/* ============================================================
 * Modul Chaos: Overlay & Pop-up Promoțional
 * ============================================================ */
.overlay-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.7);
  z-index: 9999;
  display: flex;
  justify-content: center;
  align-items: center;
  backdrop-filter: blur(3px);
}

.promo-box {
  background: white;
  padding: 30px;
  border-radius: 10px;
  text-align: center;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5);
  max-width: 400px;
}

.promo-box h3 {
  color: #e74c3c;
  margin-bottom: 15px;
  font-size: 22px;
}

.promo-box p {
  margin-bottom: 20px;
  font-size: 15px;
}

.btn-close-promo {
  background-color: #2c3e50;
  color: white;
  width: 100%;
}

.btn-close-promo:hover:not(:disabled) {
  background-color: #1a252f;
}
`;

const STARTER_JS_S6 = `// ============================================================
// Sesiunea 6: Livrarea Proiectului "Task Tracker" (Capstone)
// ============================================================
// Cerințe Tehnice (Acceptance Criteria):
// Task 1: Integrarea completă a codului (GET 5 task-uri & ascunde spinner, POST la salvare, DELETE la ștergere, Modul Chaos)
// Task 2: Funcționalitatea Nouă (Marcare ca Finalizat la click pe .task-title prin toggle pe clasa 'completed')
// Task 3: Auditul de Testabilitate (Verifică atributele data-testid pe input, submit-btn, error-msg, task-list, delete-btn-ID, close-promo-btn)
// ============================================================

// 1. SELECTOARE (Prindem elementele din HTML)
const form = document.querySelector('#add-task-form');
const inputNode = document.querySelector('#task-name');
const submitBtn = document.querySelector('#submit-task-btn');
const errorMsg = document.querySelector('#error-msg');
const taskList = document.querySelector('#task-list');
const spinner = document.querySelector('#loading-spinner');

// API-ul public pentru testare
const API_URL = 'https://jsonplaceholder.typicode.com/todos';

// 2. FUNCȚIE: Desenarea unui rând HTML în listă
const deseneazaTaskInDOM = (id, titlu) => {
  const li = document.createElement('li');
  li.className = 'task-item';

  // TODO Task 3: Adaugă atributul dinamic de test pe butonul de ștergere
  li.innerHTML = \`
    <span class="task-title">\${titlu}</span>
    <button class="btn-delete">Șterge</button>
  \`;

  taskList.appendChild(li);
};

// 3. GET: Aducerea celor 5 task-uri inițiale de la Server și ascunderea spinner-ului
const incarcaDateServer = async () => {
  try {
    const response = await fetch(\`\${API_URL}?_limit=5\`);
    if (!response.ok) throw new Error('A picat serverul!');
    const data = await response.json();

    // TODO Task 1: Ascunde indicatorul de latență (spinner.style.display = 'none')

    // Desenăm fiecare task primit
    data.forEach((task) => {
      deseneazaTaskInDOM(task.id, task.title);
    });
  } catch (error) {
    if (spinner) {
      spinner.textContent = 'Eroare la aducerea datelor!';
      spinner.style.backgroundColor = '#f8d7da';
    }
    console.error(error);
  }
};

incarcaDateServer();

// 4. POST: Adăugarea unui task nou pe rețea
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const taskTitle = inputNode.value.trim();
  if (!taskTitle) return;

  // TODO Task 1: Trimite noul task la server prin fetch cu method: "POST", headers JSON și body { title, completed: false, userId: 1 }
  // Adaugă-l în DOM cu deseneazaTaskInDOM doar după ce primești status 201 de la server.
  deseneazaTaskInDOM(Date.now(), taskTitle);
  inputNode.value = '';
});

// 5. VALIDARE LIVE: Evenimentul 'input' pentru deblocarea butonului și afișarea erorii
inputNode.addEventListener('input', () => {
  if (inputNode.value.trim().length > 0) {
    submitBtn.disabled = false;
    errorMsg.style.display = 'none';
  } else {
    submitBtn.disabled = true;
    errorMsg.style.display = 'block';
  }
});

// 6. EVENT DELEGATION pe lista <ul> (Ștergere pe rețea + Task 2: Marcare ca Finalizat)
taskList.addEventListener('click', async (e) => {
  // TODO Task 2: Dacă dăm click pe titlul task-ului (.task-title), adăugăm/eliminăm clasa .completed (e.target.classList.toggle('completed'))

  // TODO Task 1: Trimite cererea fetch pe rețea cu method: "DELETE" înainte de a elimina rândul din DOM (.remove())
  if (e.target.classList.contains('btn-delete')) {
    const deleteBtn = e.target;
    const randTask = deleteBtn.closest('.task-item');
    randTask.remove();
  }
});

// 7. MODUL CHAOS: Pop-up promoțional aleatoriu cu buton de închidere
const initChaosMode = () => {
  const randomDelay = Math.floor(Math.random() * 4000) + 2000;

  setTimeout(() => {
    // TODO Task 1 & 3: Creează pop-up-ul overlay-modal având un buton de închidere (close-promo-btn)
    // și ascultător de click pentru închiderea pop-up-ului (modal.remove()).
  }, randomDelay);
};

initChaosMode();
`;

const STARTER_TS_S7 = `/**
 * ==============================================================
 * Sesiunea 7: Trecerea la TypeScript (Task Tracker Refactoring)
 * ==============================================================
 * Obiectiv: Migrează scriptul aplicației din JavaScript în TypeScript.
 * Adaugă adnotări de tipuri explicite, elimină orice apariție a lui 'any'
 * și securizează modelele de date înainte de testele automate Playwright!
 */

// 1. Tipizarea Primitivelor & Variabilelor de Configurare
// Cerință: Declară explicit tipurile: apiUrl: string, maxTasksLimit: number, isAppReady: boolean
const apiUrl = 'https://jsonplaceholder.typicode.com/todos';
const maxTasksLimit = 5;
let isAppReady = false;

// 2. Tipul de Uniune (Union Type) pentru Statusul Task-ului
// Cerință: Definește un Type Alias numit TaskStatus ('todo' | 'in-progress' | 'completed')
// TODO: Definește type TaskStatus


// 3. Modelul de Date Tipizat (Type Alias TaskItem)
// Cerință: id: number, title: string, status: TaskStatus, completed: boolean, priority?: 'low' | 'medium' | 'high'
// TODO: Definește type TaskItem


// Declară array-ul principal tipizat explicit ca TaskItem[] (sau Array<TaskItem>)
// let listaTaskuri: TaskItem[] = [];


// 4. Semnăturile Funcțiilor & Eliminarea lui any (Zero Any Policy)
// Cerință: proceseazaTaskNou primește (taskObj: TaskItem) și returnează explicit : boolean
// TODO: Implementează proceseazaTaskNou


// Cerință: afiseazaTask primește (id: number) și returnează explicit : void
// TODO: Implementează afiseazaTask


// 5. Funcție Asincronă Tipizată (Fetch API & Promise)
// Cerință: async (): Promise<void> și asertare date primite cu as TaskItem[]
// const incarcaTaskuriInitiale = async (): Promise<void> => {
//   ...
// };
`;

export function transpileTsForPreview(code: string): string {
  if (!code) return '';
  let clean = code;
  clean = clean.replace(/^\s*(import|export)\s+.*?;?\s*$/gm, '');
  clean = clean.replace(/type\s+[A-Za-z0-9_]+\s*=\s*\{[\s\S]*?\};?/g, '');
  clean = clean.replace(/type\s+[A-Za-z0-9_]+\s*=\s*[^;]+;/g, '');
  clean = clean.replace(/interface\s+[A-Za-z0-9_]+[\s\S]*?\}/g, '');
  clean = clean.replace(/\s+as\s+[A-Za-z0-9_<>[\]| &]+(?=[;,\)\n=]|$)|\bas\b\s+[^;,\)\n]+/g, '');
  clean = clean.replace(/\)\s*:\s*[A-Za-z0-9_<>[\]| &]+\s*(=>|\{)/g, ') $1');
  clean = clean.replace(/:\s*(?:string|number|boolean|void|any|unknown|never|symbol|bigint|object|[A-Z][A-Za-z0-9_<>]*)(?:\[\])?\s*(?=[=,\)\n;]|$)/g, ' ');
  return clean;
}

const STARTER_TS_S8 = `/**
 * ==============================================================
 * Sesiunea 8: Structuri Avansate în TS & OOP (Page Object Model)
 * Proiect: QA-Commerce (E-Commerce POM Architecture)
 * ==============================================================
 * Cerințe Tehnice (Acceptance Criteria):
 * 1. Interfața Produs (id: number, nume: string, pret: number, inStoc: boolean)
 * 2. Tipul utilitar ProdusTest care elimină 'id' folosind Omit
 * 3. Clasa abstractă BasePage cu:
 *    - constructor(protected page: any)
 *    - metoda comună public navigeazaLa(url: string): void
 *    - metoda abstractă obligatorie valideazaIncarcarea(): void
 * 4. Clasa HomePage extends BasePage:
 *    - selector privat pentru bara de căutare (#search-bar)
 *    - implementarea metodei valideazaIncarcarea()
 * 5. Clasa ProductPage extends BasePage:
 *    - selector privat pentru butonul Adaugă în coș (.add-to-cart-btn)
 *    - implementarea metodei valideazaIncarcarea()
 *    - metoda publică adaugaInCos(produs: ProdusTest) care loghează produs.nume
 * Bonus (opțional): metoda generică extrageDateDinPagina<T>(selector: string, dateSimulate: T): T în BasePage
 */

// --- 1. MATRIȚELE DE DATE (Interface & Omit) ---


// --- 2. CLASA DE BAZĂ (Abstractizare & Moștenire) ---


// --- 3. CLASELE DE PAGINĂ (Încapsulare & Polimorfism) ---

`;

const STARTER_PW_CONFIG_S9 = `import { defineConfig } from '@playwright/test';

/**
 * TODO 1: importă și devices din @playwright/test
 * TODO 2: setează testDir către folderul ./tests
 * TODO 3: timeout de 30 de secunde pentru un test + fullyParallel
 * TODO 4: blocul use: baseURL, testIdAttribute, trace
 * TODO 5: proiectul chromium (Desktop Chrome)
 */
export default defineConfig({

});`;

const STARTER_PW_SPEC_S9 = `// 🎬 Cod brut înregistrat cu Playwright Codegen pe aplicația Task Tracker.
// Misiunea ta: transformă-l într-un smoke test curat (cerințele 6–11 din material).
import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  await page.goto('https://tasktracker.qualiadept.eu/');
  await page.waitForTimeout(3000);
  await page.getByTestId('close-promo-btn').click();
  await page.getByTestId('input-task-name').click();
  await page.getByTestId('input-task-name').fill('Primul meu test');
  await page.getByTestId('submit-task-btn').click({ force: true });
});`;

const STARTER_PW_SPEC_S10 = `// Modulul 10 – Primul tău test E2E scris manual (fără Codegen!)
// Completează TODO-urile în ordine. Cerințele sunt în Capitolul 6 al materialului.
import { test, expect } from '@playwright/test';

// TODO 2: grupează toate testele într-un test.describe cu un titlu descriptiv.

// TODO 3: adaugă un test.beforeEach care:
//   - înregistrează handler-ul pentru butonul close-promo-btn;
//   - navighează relativ la pagina principală.

test('test', async ({ page }) => {
  await page.goto('/');
  await page.pause(); // TODO 10: pauza de debug trebuie ștearsă înainte de Submit

  // TODO 4: verifică faptul că submit-task-btn pornește dezactivat.
  // TODO 5: completează input-task-name și alege prioritatea high din select-task-priority.
  // TODO 4 + 6: verifică butonul activ, salvează, apoi verifică lista și câmpul golit.
});

// TODO 7: un test pentru checkbox-task-1 (bifare și debifare, cu verificarea stării).
// TODO 8: un test pentru ștergerea task-ului 1 (delete-btn-1) și dispariția lui.
// TODO 9: minimum 3 teste, fiecare cu un titlu descriptiv (nu 'test').`;

const STARTER_PW_SPEC_S11 = `// Modulul 11 – Filosofia Localizatorilor (refactorizare din selectoare fragile)
// Completează TODO-urile 1–10. Șterge toate comentariile TODO înainte de Submit!
import { test, expect } from '@playwright/test';

// TODO 2: grupează toate testele într-un test.describe cu un titlu descriptiv.

// TODO 3: mută setup-ul într-un test.beforeEach care:
//   - înregistrează page.addLocatorHandler pentru butonul de închidere promo;
//   - navighează relativ cu await page.goto('/');
//   - așteaptă determinist cele 5 rânduri inițiale cu getByRole('listitem').

test('test', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1000); // TODO 10: elimină hard wait-ul

  // TODO 4 + 5: getByPlaceholder, getByLabel / combobox și getByRole('button').
  await page.locator('//input[@id="task-name"]').fill('Audit locatori semantici');
  await page.locator('#task-priority').selectOption('high');
  await page.locator('.input-group button').click();

  // TODO 6: rândul nou cu getByRole('listitem').filter({ hasText: ... }),
  //         fără .locator('.task-item') și fără .nth().
  const randNou = page.locator('.task-item').nth(5);
  await expect(randNou).toBeVisible();
});

// TODO 7: un test de finalizare cu getByRole('checkbox')
//         (direct cu { name } sau prin chaining pe rândul filtrat).
// TODO 8: un test care creează un task nou (cu ID dinamic Date.now())
//         și îl șterge prin chaining: rândul filtrat +
//         .getByRole('button', { name: 'Șterge' }).click().
// TODO 9: minimum 3 teste izolate, cu titluri descriptive (minimum 8 caractere).`;

const STARTER_PW_SPEC_S12 = `// Modulul 12 – Web-First Assertions: din „fotografii” în asertări
// Completează TODO-urile 2–11. Șterge toate TODO-urile înainte de Submit!
import { test, expect } from '@playwright/test';

test.describe('Task Tracker – Locatori semantici și filtrare (M11)', () => {
  test.beforeEach(async ({ page }) => {
    const promo = page.getByRole('button', { name: 'Nu, mulțumesc' });
    await page.addLocatorHandler(promo, async (buton) => {
      await buton.click();
    });
    await page.goto('/');
    // TODO 2: spinner ascuns și 5 rânduri, cu asertări care se reîncearcă
    expect(await page.getByRole('listitem').count()).toBe(5);
  });

  test('creează un task urgent cu locatori semantici', async ({ page }) => {
    const input = page.getByPlaceholder('ex: Testare validare login...');
    const prioritate = page.getByLabel('Prioritate', { exact: true });
    const salveaza = page.getByRole('button', {
      name: 'Salvează',
      exact: true,
    });

    // TODO 3: starea butonului și mesajul de eroare (text exact)
    expect(await salveaza.isDisabled()).toBe(true);
    await input.fill('Audit locatori semantici');
    await prioritate.selectOption('high');
    await salveaza.click();

    // TODO 4: rândul nou, eticheta Ridicată, formularul resetat, 6 rânduri
    const randNou = page
      .getByRole('listitem')
      .filter({ hasText: 'Audit locatori semantici' });
    expect(await randNou.isVisible()).toBe(true);
    expect(await input.inputValue()).toBe('');
  });

  test('bifează și debifează un task prin checkbox', async ({ page }) => {
    const rand = page
      .getByRole('listitem')
      .filter({ hasText: 'delectus aut autem' });
    const bifa = rand.getByRole('checkbox');

    // TODO 5: checkbox-ul și clasa completed pe titlu, în ambele sensuri
    await bifa.check();
    expect(await bifa.isChecked()).toBe(true);
    await bifa.uncheck();
    expect(await bifa.isChecked()).toBe(false);
  });

  // TODO 6: un test cu cel puțin două asertări soft și un mesaj personalizat
  // TODO 7: salvare fără rețea (context.setOffline) și alerta nativă
  // TODO 8: ghidul din iframe (Ghid rapid): Am înțeles și mesajul de stare
  // TODO 9: linkul Raport deschide un tab nou: adresa, titlul, Total: 5
  // TODO 10: minimum 5 teste cu titluri descriptive
  // TODO 11: nicio verificare care nu se reîncearcă (vezi politica din 1.3)
});`;

const STARTER_POM_PAGE_S13 = `// Modulul 13 – Page Object Model: clasa paginii Task Tracker
// Completează TODO-urile 1–7. Șterge toate TODO-urile înainte de Submit!

// TODO 1: importă tipurile Page și Locator din Playwright și exportă clasa.
// TODO 5: definește tipul Priority cu valorile 'low', 'medium' și 'high'.

class TaskTrackerPage {
  // TODO 2: câmpurile readonly cu tipul Locator (câmpul de text, prioritatea,
  //         butonul Salvează, mesajul de eroare, rândurile, spinner-ul, pop-up-ul).

  // TODO 2: constructorul primește pagina și o păstrează în this.page.
  // TODO 3: tot aici creezi locatorii semantici din M11 (placeholder, etichetă, rol).

  // TODO 4: goto() – tratează pop-up-ul, navighează relativ și așteaptă
  //         ca spinner-ul să dispară (waitFor cu starea hidden).

  // TODO 5: addTask(name, priority) – completează, alege prioritatea, salvează.

  // TODO 6: taskRow(name) – rândul care conține textul (filter cu hasText),
  //         completeTask(name) și deleteTask(name) construite pe taskRow.

  // TODO 7: clasa doar descrie pagina – asertările rămân în fișierul de teste.
}`;

const STARTER_POM_SPEC_S13 = `// Modulul 13 – Page Object Model: suita M12 refactorizată
// Completează TODO-urile 8–13. Șterge toate TODO-urile înainte de Submit!
import { test, expect } from '@playwright/test';
// TODO 8: importă clasa TaskTrackerPage din fișierul ei.

test.describe('Task Tracker – suita din M12', () => {
  test.beforeEach(async ({ page }) => {
    // TODO 9: creează clasa de pagină și apelează goto() din ea.
    const promo = page.getByRole('button', { name: 'Nu, mulțumesc' });
    await page.addLocatorHandler(promo, async (buton) => {
      await buton.click();
    });
    await page.goto('/');
    await expect(page.getByText('Se încarcă datele de la server...')).toBeHidden();
    await expect(page.getByRole('listitem')).toHaveCount(5);
  });

  test('creează un task urgent', async ({ page }) => {
    const nume = 'Refactorizare în Page Object';
    await page.getByPlaceholder('ex: Testare validare login...').fill(nume);
    await page.getByLabel('Prioritate', { exact: true }).selectOption('high');
    await page.getByRole('button', { name: 'Salvează', exact: true }).click();

    const rand = page.getByRole('listitem').filter({ hasText: nume });
    await expect(rand).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveCount(6);
  });

  test('finalizează un task existent', async ({ page }) => {
    const rand = page.getByRole('listitem').filter({ hasText: 'delectus aut autem' });
    await rand.getByRole('checkbox').check();
    await expect(rand.getByRole('checkbox')).toBeChecked();
  });

  // TODO 10: scenariile folosesc acțiunile clasei (addTask, taskRow, completeTask, deleteTask).
  // TODO 11: asertări pe locatorii clasei: rândul nou, 6 rânduri, clasa completed, rândul șters.
  // TODO 12: minimum 4 teste cu titluri descriptive.
  // TODO 13: niciun locator sau acțiune direct pe pagină în teste.
});`;

const STARTER_PAGE_S14 = `// Modulul 14 – clasa ta TaskTrackerPage din Sesiunea 13
// Platforma o completează automat cu clasa din Sesiunea 13 trecută de tine.
// Dacă fișierul este gol, lipește aici clasa ta din proiectul local (pages/TaskTrackerPage.ts).`;

const STARTER_FIXTURES_S14 = `// Modulul 14 – Custom Fixtures: setup-ul testelor, scris o singură dată
// Completează TODO-urile 2–6. Șterge toate TODO-urile înainte de Submit!
import { test as base } from '@playwright/test';

// TODO 2: importă clasa TaskTrackerPage din fișierul ei.

// TODO 3: descrie tipul fixture-urilor: { tracker: TaskTrackerPage }
//         și creează testul extins: export const test = base.extend<...>({ ... }).

// TODO 4: fixture-ul tracker primește { page } și use: creează clasa,
//         deschide pagina cu goto() și o predă testului cu await use(...).

// TODO 5: exportă și expect, ca testele să importe totul din './fixtures'.

// TODO 6: fixture-ul pregătește pagina – nu declară teste și nu are pauze fixe.`;

const STARTER_TASKS_JSON_S14 = `[
  { "name": "Testare login cu date valide", "priority": "high", "label": "Ridicată" }
]`;

const STARTER_DATA_SPEC_S14 = `// Modulul 14 – Data-Driven: același test, rulat pentru fiecare rând din tasks.json
// Completează TODO-urile 8–12. Șterge toate TODO-urile înainte de Submit!
import { test, expect } from '@playwright/test';
// TODO 8: importă test și expect din './fixtures', iar datele din './tasks.json'.
// TODO 9: descrie forma unui rând (name, priority: Priority, label) și tipizează datele.

test.describe('Task Tracker – un singur task, scris de mână', () => {
  test.beforeEach(async ({ page }) => {
    const promo = page.getByRole('button', { name: 'Nu, mulțumesc' });
    await page.addLocatorHandler(promo, async (buton) => {
      await buton.click();
    });
    await page.goto('/');
  });

  test('creează un task urgent', async ({ page }) => {
    await page.getByPlaceholder('ex: Testare validare login...').fill('Testare login cu date valide');
    await page.getByLabel('Prioritate', { exact: true }).selectOption('high');
    await page.getByRole('button', { name: 'Salvează', exact: true }).click();
    await expect(page.getByRole('listitem')).toHaveCount(6);
  });

  // TODO 10: un test generat pentru fiecare task din date (titlul conține numele task-ului).
  // TODO 11: în fiecare test: addTask, rândul vizibil, eticheta priorității, 6 rânduri.
  // TODO 12: testele primesc { tracker } din fixture – fără setup sau date scrise de mână.
});`;

const STARTER_WORKFLOW_S18 = `# Sesiunea 18 – Git & GitHub Actions: pipeline-ul CI al proiectului tău Playwright.
# În repo, fișierul stă în .github/workflows/playwright.yml – GitHub îl găsește singur acolo.
# YAML: indentarea se face DOAR cu spații (2 pe nivel), niciodată cu Tab. După „:” urmează un spațiu.
# Completează TODO-urile 1–12. Șterge toate TODO-urile înainte de Submit!

# TODO 1: dă un nume workflow-ului (apare în tab-ul Actions): name: ...

on: push
# TODO 2: forma lungă – push și pull_request, fiecare doar pe branch-ul main (branches: [main])
# TODO 3: permite și pornirea manuală, din tab-ul Actions

# TODO 4: GITHUB_TOKEN primește doar drept de citire (permissions)

jobs:
  test:
    runs-on: windows-latest
    # TODO 5: mașina Linux ubuntu-latest și o limită de timp de cel mult 60 de minute
    steps:
      # TODO 6: descarcă codul repo-ului (actions/checkout, cu versiune fixă)
      # TODO 7: Node.js 22 cu cache pentru npm (actions/setup-node)
      - name: Instalează dependențele
        run: npm install
      # TODO 8: dependențele exacte din package-lock.json, apoi Chromium cu bibliotecile de sistem
      # TODO 9: rulează testele Playwright
      # TODO 10: parola contului de test vine dintr-un secret, prin env: (TT_PASSWORD)
      # TODO 11: salvează raportul HTML ca artefact, și atunci când testele pică
      # TODO 12: fără parole în fișier, erori ascunse (continue-on-error, || true) sau drepturi în plus`;

const STARTER_WORKFLOW_S19 = `# Sesiunea 19 – CI/CD: pipeline-ul care rulează suita în etape, în containere Ubuntu headless.
# Pornești de la workflow-ul din Sesiunea 18. Job-urile au nume fixe: smoke, test și merge-reports.
# YAML: indentarea se face DOAR cu spații (2 pe nivel). Comentariile (#) nu contează la evaluare.
# Declanșatorii și drepturile (1–3) vin din Sesiunea 18. Completează TODO-urile 4–13. Șterge toate TODO-urile înainte de Submit!

name: Playwright CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

# TODO 4: un push nou pe același branch oprește rularea veche (concurrency, la primul nivel)

jobs:
  # TODO 5: job-ul smoke – rulează doar testele @smoke, înaintea celorlalte
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    # TODO 6: containerul oficial Playwright, cu versiune fixă (și în smoke)
    # TODO 8: pornește după smoke; matrice cu 4 shard-uri; un shard picat nu le oprește pe celelalte
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - run: npm ci
      # TODO 9: fiecare shard rulează partea lui și scrie un raport blob
      - run: npx playwright test
      # TODO 10: salvează raportul blob al fiecărui shard, cu nume unic, și când testele pică

  # TODO 11: job-ul merge-reports – după test, și când un shard a picat; descarcă toate rapoartele blob
  # TODO 12: le unește într-un singur raport HTML și îl salvează ca artefact
  # TODO 7: fiecare job are checkout, setup-node (Node.js 22) și npm ci
  # TODO 13: fără erori ascunse, imagini fără versiune sau shard-uri oprite la primul eșec`;

const STARTER_CI_SPEC_S19 = `// Sesiunea 19 – CI/CD: suita pe care pipeline-ul o rulează în etape (@smoke, apoi totul pe shard-uri).
// Testele rulează în Chromium headless, ca pe runner-ul CI. Completează TODO-urile 14–18.
// Șterge toate TODO-urile înainte de Submit!
import { test, expect } from '@playwright/test';

// TODO 14: testele din fișier sunt independente – rulează-le în paralel (test.describe.configure)

// TODO 15: în test.beforeEach închide automat pop-up-ul promo (addLocatorHandler, „Nu, mulțumesc”) și deschide pagina

// TODO 16: marchează testele: două cu { tag: '@smoke' }, cel puțin unul cu { tag: '@regression' }
test('lista inițială are 5 task-uri', async ({ page }) => {
  await page.goto('/');
  // TODO 17: verifică cele 5 task-uri
});

// TODO 17: un test care adaugă un task și îl vede în listă
// TODO 17: un test care șterge primul task (delete-btn-1) și verifică cele 4 rămase

// TODO 18: fără .only, pauze fixe, pause(), test.skip, mode: 'serial' sau verificări „fotografie”`;

const STARTER_PAGE_S20 = `// Sesiunea 20 – Demo Day: clasa paginii din proiectul tău (Sesiunile 13–14)
// Lipește aici clasa TaskTrackerPage din Sesiunea 14 și verific-o cu TODO-urile 1–5.
// Șterge toate TODO-urile înainte de Submit!
import { type Page } from '@playwright/test';

class TaskTrackerPage {
  // TODO 1: exportă clasa; importă și tipul Locator; constructor(page: Page) și cel puțin 4 câmpuri readonly ...: Locator
  // TODO 2: în constructor, locatorii semantici: câmpul de text, prioritatea, butonul Salvează, rândurile listei
  // TODO 3: goto() – addLocatorHandler pentru pop-up, goto('/') și așteaptă spinner-ul ascuns (waitFor)
  // TODO 4: addTask(name), taskRow(name) cu filter({ hasText }) și deleteTask(name) construit pe taskRow
  // TODO 5: clasa doar descrie pagina: fără expect, teste, selectori fragili sau pauze fixe
  constructor(page: Page) {}
}`;

const STARTER_FIXTURES_S20 = `// Sesiunea 20 – Demo Day: fixture-ul tracker din Sesiunea 14
// Completează TODO-urile 6–7. Șterge toate TODO-urile înainte de Submit!
import { test as base } from '@playwright/test';

// TODO 6: importă TaskTrackerPage din './TaskTrackerPage' și
//         export const test = base.extend<{ tracker: TaskTrackerPage }>({ ... })

// TODO 7: tracker: new TaskTrackerPage(page), await goto(), await use(tracker);
//         exportă și expect – fără teste sau pauze fixe în acest fișier`;

const STARTER_FINAL_SPEC_S20 = `// Sesiunea 20 – Demo Day: suita finală, construită pe clasa de pagină și pe fixture.
// Testele rulează în Chromium headless (minimum 4 teste trecute). Completează TODO-urile 8–16.
// Șterge toate TODO-urile înainte de Submit!
import { test, expect } from '@playwright/test';

// TODO 8: importă test și expect din './fixtures' și rulează testele în paralel (test.describe.configure)
// TODO 9: etichete: două teste { tag: '@smoke' }, cel puțin unul { tag: '@regression' }

test('lista inițială are 5 task-uri', async ({ page }) => {
  // TODO 10: primește { tracker } și verifică cele 5 rânduri (toHaveCount)
});

// TODO 11: adaugă un task în cel puțin 2 pași numiți (await test.step) și verifică rândul nou
// TODO 12: șterge un task (tracker.deleteTask) și verifică cele 4 rânduri rămase
// TODO 13: ștergere eșuată: page.route cu status 500, alerta prinsă (dialog), mesajul verificat, rândul rămâne
// TODO 14: cel puțin 2 verificări cu mesaj: expect(..., 'mesaj')
// TODO 15: niciun locator, goto sau click scris direct în test – doar prin tracker
// TODO 16: fără .only, pauze fixe, pause(), teste sărite, mod serial sau verificări „fotografie”`;

const STARTER_README_S20 = `<!-- Sesiunea 20 – Demo Day: README.md, prima pagină a repo-ului tău pe GitHub. -->
<!-- Completează TODO-urile 17–20. Comentariile HTML nu contează la evaluare. Șterge toate TODO-urile înainte de Submit! -->

<!-- TODO 17: titlul proiectului, pe o linie care începe cu # și un spațiu -->

<!-- TODO 18: badge-ul pipeline-ului: ![Playwright Tests](https://github.com/<user>/<repo>/actions/workflows/playwright.yml/badge.svg) -->

Proiectul meu final: teste E2E pentru Task Tracker.

## Cum rulezi testele
<!-- TODO 19: comenzile npm ci, npx playwright install --with-deps chromium și npx playwright test, într-un bloc \`\`\`bash -->

## Structura proiectului
<!-- TODO 20: unde stau TaskTrackerPage.ts, fixtures.ts, task-tracker-final.spec.ts și .github/workflows/playwright.yml -->`;

const STARTER_GITIGNORE_S18 = `# Sesiunea 18 – ce NU intră în Git (.gitignore, în rădăcina proiectului).
# Un șablon pe linie: folder/ = tot folderul, /x = doar din rădăcină, # = comentariu.
# Completează TODO-urile 13–15. Șterge toate TODO-urile înainte de Submit!

# TODO 13: dependențele instalate și cele două foldere cu rezultatele rulărilor

# TODO 14: sesiunea salvată în Sesiunea 15 și fișierul cu variabile locale

# TODO 15: NU ignora package-lock.json, testele, configurația sau .github/ – pipeline-ul are nevoie de ele
package-lock.json`;

const STARTER_PW_CONFIG_S17 = `// Sesiunea 17 – Raportare & Debugging: configurația proiectului tău (playwright.config.ts).
// Platforma verifică acest fișier doar static; testele rulează cu configurația platformei.
// Completează TODO-urile 1–5. Șterge toate TODO-urile înainte de Submit!

// TODO 1: importă defineConfig și devices din '@playwright/test' și exportă configurația cu defineConfig({ ... })
export default {
  testDir: './tests',
  // TODO 2: retry-uri doar pe CI (2), local 0 – folosește variabila de mediu CI
  retries: 0,
  // TODO 5: un reporter pentru consolă + raportul HTML, care nu se deschide singur
  reporter: 'html',
  use: {
    baseURL: 'https://tasktracker.qualiadept.eu',
    testIdAttribute: 'data-testid',
    // TODO 3: trace înregistrat doar la prima reîncercare
    // TODO 4: captură de ecran doar la eșec, video păstrat doar la eșec
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
};`;

const STARTER_DEBUG_SPEC_S17 = `// Sesiunea 17 – Raportare & Debugging: teste care se explică singure în raport și în Trace Viewer.
// Completează TODO-urile 6–14. Șterge toate TODO-urile înainte de Submit!

// TODO 6: importă test și expect din '@playwright/test'

// Datele trimise în locul serverului la reîncercare (aceeași formă ca la jsonplaceholder)
const TASKURI_SIMULATE = [
  { userId: 1, id: 1, title: 'Task simulat: verificare login', completed: false },
  { userId: 1, id: 2, title: 'Task simulat: raport de bug', completed: false },
  { userId: 1, id: 3, title: 'Task simulat: test de regresie', completed: false },
];

// TODO 7: în test.beforeEach închide automat pop-up-ul promo (addLocatorHandler, butonul „Nu, mulțumesc”).
//         Fără goto aici: testul instabil își pune ruta înainte să deschidă pagina.

test('adăugarea unui task, pas cu pas', async ({ page }, testInfo) => {
  // TODO 8: împarte testul în 3 pași cu await test.step('...', async () => { ... }):
  //         deschide aplicația, adaugă un task cu prioritatea high, verifică task-ul nou
  // TODO 9: dă un mesaj verificărilor: expect(rand, 'task-ul nou apare în listă').toBeVisible()
  // TODO 10: atașează o captură de ecran la raport (testInfo.attach, contentType 'image/png')
});

test.describe('Lista – eroare temporară de server (flaky intenționat)', () => {
  // TODO 11: dă testelor din acest grup 2 reîncercări (test.describe.configure)

  // TODO 12: marchează testul cu tag-ul '@flaky' și o adnotare { type: 'issue', description: '...' }
  test('lista se încarcă după o eroare temporară', async ({ page }, testInfo) => {
    // TODO 13: la prima încercare (testInfo.retry === 0) lista primește 500, la reîncercare TASKURI_SIMULATE;
    //          deschide pagina și verifică cele 3 rânduri simulate
  });
});

// TODO 14: fără pauze fixe, pause(), .only, test.skip / test.fixme sau verificări „fotografie”`;

const STARTER_MOCKING_SPEC_S16 = `// Sesiunea 16 – API Mocking: testezi interfața izolată de backend.
// page.route() interceptează cererile spre https://jsonplaceholder.typicode.com/todos înainte să plece
// din browser: le poți răspunde tu, le poți modifica sau poți simula o eroare de server.
// Completează TODO-urile 1–12. Șterge toate TODO-urile înainte de Submit!

// TODO 1: importă test și expect din '@playwright/test'

// Datele pe care le trimitem noi în locul serverului (aceeași formă ca la jsonplaceholder)
const TASKURI_SIMULATE = [
  { userId: 1, id: 1, title: 'Task simulat: verificare login', completed: false },
  { userId: 1, id: 2, title: 'Task simulat: raport de bug', completed: false },
  { userId: 1, id: 3, title: 'Task simulat: test de regresie', completed: false },
];

test.describe('Task Tracker – API Mocking (M16)', () => {
  // TODO 2: în test.beforeEach închide automat pop-up-ul promo (addLocatorHandler, butonul „Nu, mulțumesc”).
  //         Fără goto aici: fiecare test își pune întâi rutele, apoi deschide pagina.

  test('lista afișează datele simulate, nu pe cele de pe server', async ({ page }) => {
    // TODO 3: interceptează cererea listei (adresa se termină cu todos?_limit=5) și răspunde cu
    //         TASKURI_SIMULATE (json); deschide pagina și verifică numărul de rânduri și un titlu simulat
  });

  test('eroarea 500 afișează mesajul de eroare', async ({ page }) => {
    // TODO 4: răspunde la cererea listei cu status 500
    // TODO 5: verifică mesajul „Eroare la aducerea datelor!” și că lista e goală
  });

  test('răspunsul real, modificat în timp real', async ({ page }) => {
    // TODO 6: ia răspunsul real (route.fetch), schimbă titlul primului task și trimite-l mai departe
  });

  test('POST interceptat: cererea trimisă și răspunsul simulat', async ({ page }) => {
    // TODO 7: citește corpul cererii POST (postDataJSON) și răspunde cu 201 Created;
    //         adaugă un task cu prioritatea high și verifică rândul nou și datele trimise
  });

  test('ștergerea eșuată: alerta apare și rândul rămâne', async ({ page }) => {
    // TODO 8: lista simulată + ștergerea eșuată (500 pe cererile spre todos/<id>); prinde alerta nativă,
    //         verifică mesajul și închide-o
    // TODO 9: verifică că rândul a rămas în listă
  });
});

// TODO 10: rutele pentru listă se pun ÎNAINTE de page.goto
// TODO 11: await pe page.route și pe route.fulfill / route.fetch
// TODO 12: fără pauze fixe, pause(), .only sau verificări „fotografie”`;

const STARTER_AUTH_SETUP_S15 = `// Sesiunea 15 – Global Setup: te autentifici O SINGURĂ DATĂ și salvezi sesiunea.
// Fișierul rulează înaintea testelor (proiectul „setup” din configurație).
// Completează TODO-urile 1–8. Șterge toate TODO-urile înainte de Submit!

// TODO 1: importă test (cu aliasul setup) și expect din '@playwright/test'

// TODO 2: calea fișierului de sesiune – exact playwright/.auth/user.json
const authFile = '';

setup('autentificare o singură dată și salvarea sesiunii', async ({ page }) => {
  // TODO 3: deschide pagina de login (adresă relativă)
  // TODO 4: completează contul demo afișat pe pagină (etichetele Email și Parolă)
  // TODO 5: trimite formularul (butonul Autentificare)
  // TODO 6: așteaptă să ajungi pe cont.html ÎNAINTE să salvezi sesiunea
  // TODO 7: salvează sesiunea în authFile
});

// TODO 8: fără pauze fixe, pause() sau verificări „fotografie”`;

const STARTER_AUTH_SPEC_S15 = `// Sesiunea 15 – testele pornesc deja autentificate, din sesiunea salvată de auth.setup.ts.
// Aici nu te mai autentifici: auth.setup.ts rulează o singură dată, înaintea testelor.
// Completează TODO-urile 9–14. Șterge toate TODO-urile înainte de Submit!

// TODO 9: importă test și expect din '@playwright/test' (nu din auth.setup.ts)

test.describe('Contul meu – sesiune salvată (M15)', () => {
  // TODO 10: încarcă sesiunea salvată (storageState) pentru testele din acest grup

  test('contul se deschide direct, fără login', async ({ page }) => {
    // TODO 11: deschide /cont.html și verifică titlul „Contul meu” și emailul contului demo
  });

  test('deconectarea afectează doar testul curent', async ({ page }) => {
    // TODO 12: apasă „Deconectare” și verifică că ajungi pe pagina de login
  });
});

test.describe('Contul meu – fără sesiune (M15)', () => {
  // TODO 13: pornește FĂRĂ sesiune (storageState gol)

  test('pagina protejată cere autentificare', async ({ page }) => {
    // TODO 13: deschide /cont.html și verifică trimiterea la pagina de login
  });
});

// TODO 14: în acest fișier nu există login, pauze fixe sau verificări „fotografie”`;

const STARTER_PLAYWRIGHT = `import { test, expect } from '@playwright/test';

test('QualiAdept Task Tracker E2E Test', async ({ page }) => {
  // 1. Deschide aplicația
  await page.goto('https://qualiadept.eu');

  // 2. Localizează elementele și interacționează cu interfața

  // 3. Verifică starea cu aserțiuni web-first (expect)

});`;

// English copies of the Session 0–9 starters for learners on /en: the same files line for line, with the
// comments, TODOs and the Codegen sample text in English. Everything a Stage 1 rule reads stays exactly as in the
// Romanian starter: the HTML markup and the page text (the Task Tracker the learner builds keeps its Romanian UI),
// every JS/TS string and every identifier (listaTaskuri, nume, completat, proceseazaTaskNou, Produs, pret, inStoc, …).
// After comment stripping both copies are the same code (checked in tests/unit/components/english-starters.test.ts).
// STARTER_HTML_S3 has no comments, so it needs no English copy.
const STARTER_HTML_S1_EN = `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <title>Task Tracker</title>
</head>
<body>
  <header>
    <!-- Requirement: Create the navigation bar with semantic tags and a test id -->
    <nav>
      <h1>Task Tracker</h1>
      <button data-testid="btn-login">Log In</button>
    </nav>
  </header>

  <main>
    <section id="add-task-section">
      <!-- Requirement: Add the form for adding a task -->
      <form>
        <input type="text" id="task-input" placeholder="Nume Task">
        <button type="submit" data-testid="submit-btn">Adaugă Task</button>
      </form>
    </section>
  </main>
</body>
</html>`;

const STARTER_HTML_S2_EN = `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <title>Task Tracker</title>
  <!-- Requirement 1: Link the external style.css file here -->
</head>
<body>
  <header>
    <!-- Requirement 2: A flexible navbar with the navbar class, the logo id and data-testid btn-login -->
    <nav>
      <div>Task Tracker</div>
      <button data-testid="btn-login">Log In</button>
    </nav>
  </header>

  <main>
    <div class="login-container">
      <form>
        <input type="email" id="login-email" data-testid="input-email" placeholder="Email">
        <input type="password" id="login-password" data-testid="input-password" placeholder="Parolă">
        <button data-testid="btn-submit-login">Log In</button>
      </form>
    </div>

    <section class="task-input-section">
      <form id="add-task-form">
        <input type="text" id="task-name" placeholder="Nume Task">
        <!-- Requirement 4: Add the disabled attribute to the save button -->
        <button type="submit" data-testid="submit-task-btn">Salvează Task</button>
      </form>
    </section>

    <section class="task-history-section">
      <table id="history-table">
        <tbody>
          <tr>
            <td>#1001</td>
            <td>Task 1</td>
          </tr>
          <tr>
            <td>#1002</td>
            <td>Task 2</td>
          </tr>
          <!-- Requirement 3: Add the 3rd row, with the delete-row class on its delete button -->
          <tr>
            <td>#1003</td>
            <td>
              <button>Șterge</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`;

const STARTER_CSS_S2_EN = `/* ============================================================
 * Session 2: CSS & DOM Selectors
 * ============================================================
 * Fill in the file with the CSS rules the requirements ask for:
 * 1. Flexible Menu: styling for the .navbar class (Flexbox) and #logo
 * 2. Dynamic States: selectors for :hover (active buttons) and :disabled (inactive buttons)
 * 3. Structural Selectors: styling for the 3rd row (tr:nth-child(3)) and .delete-row
 * ============================================================ */

/* Write the CSS rules here: */
`;

const STARTER_JS_S3_EN = `// ============================================================
// Session 3: JavaScript Basics (Business Logic & Validation)
// ============================================================
// Technical Requirements (Acceptance Criteria):
// 1. Array of Objects: Declare the constant listaTaskuri with the 2 initial tasks (id, nume, completat).
// 2. Arrow Function: proceseazaTaskNou(taskObj) with a strict if/else validation.
//    - If the name is missing ("") or undefined: log an error message to the console.
//    - If the data is valid: add the new task to the array (push) and log a success message.
// 3. Reporting Loop: Go through listaTaskuri with a for loop and log the name of every task.
// ============================================================

// 1. The temporary database (Array of Objects)


// 2. The Validation Function (Arrow Function)


// 3. Test the function by calling it with an invalid task and a valid one


// 4. The for loop that reports the tasks held in memory

`;

const STARTER_JS_S4_EN = `// ============================================================
// Session 4: JS DOM Manipulation (Task Tracker)
// ============================================================
// Technical Requirements:
// 1. Select the DOM elements: form (#add-task-form), input (#task-name), tbody.
// 2. A 'submit' event listener on the form, with preventDefault().
// 3. Create a new row dynamically (document.createElement('tr')).
// 4. Row structure: <td> cells with the task name and a button with the 'delete-row' class.
// 5. Insert it into the DOM with appendChild() or append().
// 6. Reset the value of the input field (input.value = '').
// 7. Remove the row from the DOM with .remove() on a click on the 'delete-row' button.
// ============================================================

// 1. Select the DOM elements


// 2. The 'submit' event listener, adding rows to the table dynamically


// 3. Removing rows from the DOM (Event Delegation on document, or a click on the button)

`;

const STARTER_JS_S5_EN = `// ============================================================
// Session 5: Asynchronous JS (Fetch API & Active Tasks)
// ============================================================
// Technical Requirements:
// 1. Declare an asynchronous Arrow Function:
//    const incarcaTaskuriInitiale = async () => { ... };
// 2. Inside the function, call:
//    const response = await fetch('https://jsonplaceholder.typicode.com/todos?_limit=5');
// 3. Unpack the response: const tasks = await response.json();
// 4. Select the list in the HTML: const activeTasksList = document.querySelector('#active-tasks-list');
// 5. Iterate through tasks (with forEach or for):
//    - Create an <li> element dynamically (document.createElement('li')).
//    - Set its text to the task title (li.textContent = task.title).
//    - Add the element to the list (activeTasksList.appendChild(li)).
// 6. Call the function at the end of the file: incarcaTaskuriInitiale();
// ============================================================

// Add the async function incarcaTaskuriInitiale and its call here:

`;

const STARTER_CSS_S3_EN = `/* ============================================================
 * Task Tracker - validated CSS styles (Session 2)
 * ============================================================ */

/* 1. Flexible Menu (Flexbox) */
.navbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: #18181b;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid #27272a;
}

#logo {
  font-size: 1.25rem;
  font-weight: 700;
  color: #10b981;
}

/* 2. Structural Selectors */
tr:nth-child(3) {
  background-color: #27272a;
  font-weight: 600;
}

.delete-row {
  color: #f43f5e;
  border: 1px solid #e11d48;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  background: transparent;
}

/* 3. Dynamic States */
button:not(:disabled):hover {
  background-color: #059669;
  cursor: pointer;
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
`;

const STARTER_HTML_S6_EN = `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>QA Task Tracker Pro</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <!-- The App Header -->
  <header class="navbar">
    <h1 id="logo">QA Task Tracker</h1>
    <div class="user-controls">
      <span id="network-status" class="status-indicator online">API Online</span>
    </div>
  </header>

  <!-- The main container -->
  <main class="container">
    <!-- The add-task section -->
    <section class="card input-section">
      <h2>Adaugă un Scenariu Nou</h2>
      <form id="add-task-form">
        <div class="input-group">
          <!-- TODO Task 3 (QA Audit): Add the test attribute on the input: input-task-name -->
          <input type="text" id="task-name" placeholder="ex: Testare validare login...">
          <!-- TODO Task 3 (QA Audit): Add the submit-task-btn attribute and disable the button natively (disabled) -->
          <button type="submit" id="submit-task-btn">Salvează</button>
        </div>
        <!-- TODO Task 3 (QA Audit): Add the error-message attribute -->
        <small id="error-msg" class="error-text" style="display: none;">Numele task-ului nu poate fi gol!</small>
      </form>
    </section>

    <!-- The task list section -->
    <section class="card list-section">
      <h2>Scenarii de Testare (Live)</h2>
      <!-- Visual element for the asynchronous latency -->
      <div id="loading-spinner" class="spinner">Se încarcă datele de la server...</div>
      <!-- TODO Task 3 (QA Audit): Add the task-list attribute on the <ul> element -->
      <ul id="task-list" class="task-list">
        <!-- The rows (<li>) will be injected dynamically by JavaScript -->
      </ul>
    </section>
  </main>

  <script src="app.js"></script>
</body>
</html>`;

const STARTER_CSS_S6_EN = `/* ============================================================
 * Task Tracker Pro - Capstone Styles (Session 6)
 * ============================================================ */

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}

body {
  background-color: #f4f6f8;
  color: #333;
}

.navbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: #2c3e50;
  color: white;
  padding: 1rem 2rem;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

#logo {
  font-size: 1.5rem;
  font-weight: bold;
}

.status-indicator {
  padding: 0.25rem 0.75rem;
  border-radius: 20px;
  font-size: 0.85rem;
  font-weight: bold;
}

.status-indicator.online {
  background-color: #2ecc71;
  color: white;
}

.container {
  max-width: 800px;
  margin: 2rem auto;
  padding: 0 1rem;
}

.card {
  background: white;
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 2rem;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05);
}

.card h2 {
  margin-bottom: 1rem;
  color: #2c3e50;
}

.input-group {
  display: flex;
  gap: 10px;
}

#task-name {
  flex: 1;
  padding: 0.75rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 1rem;
}

button {
  padding: 0.75rem 1.5rem;
  background-color: #3498db;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 1rem;
  transition: background-color 0.2s;
}

button:hover:not(:disabled) {
  background-color: #2980b9;
}

button:disabled {
  background-color: #bdc3c7;
  cursor: not-allowed;
  opacity: 0.6;
}

.error-text {
  color: #e74c3c;
  margin-top: 0.5rem;
  display: block;
}

.spinner {
  padding: 1rem;
  background-color: #fcf3cf;
  color: #7d6608;
  border-radius: 4px;
  text-align: center;
  margin-bottom: 1rem;
  font-weight: bold;
}

.task-list {
  list-style: none;
}

.task-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #eee;
  transition: background-color 0.2s;
}

.task-item:hover {
  background-color: #f9f9f9;
}

.task-title {
  cursor: pointer;
}

.btn-delete {
  background-color: #e74c3c;
  padding: 0.4rem 0.8rem;
  font-size: 0.85rem;
}

.btn-delete:hover:not(:disabled) {
  background-color: #c0392b;
}

/* ============================================================
 * Task 2 requirement: a style for Completed Tasks (.completed)
 * Add the style for the .completed class that strikes the text through (line-through effect)
 * ============================================================ */
/* TODO Task 2: Write the rule for the completed class here */

/* ============================================================
 * Chaos Mode: Overlay & Promotional Pop-up
 * ============================================================ */
.overlay-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.7);
  z-index: 9999;
  display: flex;
  justify-content: center;
  align-items: center;
  backdrop-filter: blur(3px);
}

.promo-box {
  background: white;
  padding: 30px;
  border-radius: 10px;
  text-align: center;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5);
  max-width: 400px;
}

.promo-box h3 {
  color: #e74c3c;
  margin-bottom: 15px;
  font-size: 22px;
}

.promo-box p {
  margin-bottom: 20px;
  font-size: 15px;
}

.btn-close-promo {
  background-color: #2c3e50;
  color: white;
  width: 100%;
}

.btn-close-promo:hover:not(:disabled) {
  background-color: #1a252f;
}
`;

const STARTER_JS_S6_EN = `// ============================================================
// Session 6: Delivering the "Task Tracker" Project (Capstone)
// ============================================================
// Technical Requirements (Acceptance Criteria):
// Task 1: Full integration of the code (GET 5 tasks & hide the spinner, POST on save, DELETE on delete, Chaos Mode)
// Task 2: The New Feature (Mark as Done on a click on .task-title, by toggling the 'completed' class)
// Task 3: The Testability Audit (Check the data-testid attributes on input, submit-btn, error-msg, task-list, delete-btn-ID, close-promo-btn)
// ============================================================

// 1. SELECTORS (We grab the elements from the HTML)
const form = document.querySelector('#add-task-form');
const inputNode = document.querySelector('#task-name');
const submitBtn = document.querySelector('#submit-task-btn');
const errorMsg = document.querySelector('#error-msg');
const taskList = document.querySelector('#task-list');
const spinner = document.querySelector('#loading-spinner');

// The public API for testing
const API_URL = 'https://jsonplaceholder.typicode.com/todos';

// 2. FUNCTION: Drawing an HTML row in the list
const deseneazaTaskInDOM = (id, titlu) => {
  const li = document.createElement('li');
  li.className = 'task-item';

  // TODO Task 3: Add the dynamic test attribute on the delete button
  li.innerHTML = \`
    <span class="task-title">\${titlu}</span>
    <button class="btn-delete">Șterge</button>
  \`;

  taskList.appendChild(li);
};

// 3. GET: Fetching the 5 initial tasks from the Server and hiding the spinner
const incarcaDateServer = async () => {
  try {
    const response = await fetch(\`\${API_URL}?_limit=5\`);
    if (!response.ok) throw new Error('A picat serverul!');
    const data = await response.json();

    // TODO Task 1: Hide the latency indicator (spinner.style.display = 'none')

    // We draw every task we received
    data.forEach((task) => {
      deseneazaTaskInDOM(task.id, task.title);
    });
  } catch (error) {
    if (spinner) {
      spinner.textContent = 'Eroare la aducerea datelor!';
      spinner.style.backgroundColor = '#f8d7da';
    }
    console.error(error);
  }
};

incarcaDateServer();

// 4. POST: Adding a new task over the network
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const taskTitle = inputNode.value.trim();
  if (!taskTitle) return;

  // TODO Task 1: Send the new task to the server with fetch, method: "POST", JSON headers and body { title, completed: false, userId: 1 }
  // Add it to the DOM with deseneazaTaskInDOM only after the server answers with status 201.
  deseneazaTaskInDOM(Date.now(), taskTitle);
  inputNode.value = '';
});

// 5. LIVE VALIDATION: The 'input' event that unlocks the button and shows the error
inputNode.addEventListener('input', () => {
  if (inputNode.value.trim().length > 0) {
    submitBtn.disabled = false;
    errorMsg.style.display = 'none';
  } else {
    submitBtn.disabled = true;
    errorMsg.style.display = 'block';
  }
});

// 6. EVENT DELEGATION on the <ul> list (Delete over the network + Task 2: Mark as Done)
taskList.addEventListener('click', async (e) => {
  // TODO Task 2: On a click on the task title (.task-title), add/remove the .completed class (e.target.classList.toggle('completed'))

  // TODO Task 1: Send the fetch request over the network with method: "DELETE" before removing the row from the DOM (.remove())
  if (e.target.classList.contains('btn-delete')) {
    const deleteBtn = e.target;
    const randTask = deleteBtn.closest('.task-item');
    randTask.remove();
  }
});

// 7. CHAOS MODE: A random promotional pop-up with a close button
const initChaosMode = () => {
  const randomDelay = Math.floor(Math.random() * 4000) + 2000;

  setTimeout(() => {
    // TODO Task 1 & 3: Create the overlay-modal pop-up with a close button (close-promo-btn)
    // and a click listener that closes the pop-up (modal.remove()).
  }, randomDelay);
};

initChaosMode();
`;

const STARTER_TS_S7_EN = `/**
 * ==============================================================
 * Session 7: Moving to TypeScript (Task Tracker Refactoring)
 * ==============================================================
 * Goal: Migrate the app script from JavaScript to TypeScript.
 * Add explicit type annotations, remove every use of 'any'
 * and secure the data models before the automated Playwright tests!
 */

// 1. Typing the Primitives & the Configuration Variables
// Requirement: Declare the types explicitly: apiUrl: string, maxTasksLimit: number, isAppReady: boolean
const apiUrl = 'https://jsonplaceholder.typicode.com/todos';
const maxTasksLimit = 5;
let isAppReady = false;

// 2. The Union Type for the Task Status
// Requirement: Define a Type Alias named TaskStatus ('todo' | 'in-progress' | 'completed')
// TODO: Define type TaskStatus


// 3. The Typed Data Model (Type Alias TaskItem)
// Requirement: id: number, title: string, status: TaskStatus, completed: boolean, priority?: 'low' | 'medium' | 'high'
// TODO: Define type TaskItem


// Declare the main array, typed explicitly as TaskItem[] (or Array<TaskItem>)
// let listaTaskuri: TaskItem[] = [];


// 4. Function Signatures & Removing any (Zero Any Policy)
// Requirement: proceseazaTaskNou takes (taskObj: TaskItem) and explicitly returns : boolean
// TODO: Implement proceseazaTaskNou


// Requirement: afiseazaTask takes (id: number) and explicitly returns : void
// TODO: Implement afiseazaTask


// 5. A Typed Async Function (Fetch API & Promise)
// Requirement: async (): Promise<void> and assert the received data with as TaskItem[]
// const incarcaTaskuriInitiale = async (): Promise<void> => {
//   ...
// };
`;

const STARTER_TS_S8_EN = `/**
 * ==============================================================
 * Session 8: Advanced Structures in TS & OOP (Page Object Model)
 * Project: QA-Commerce (E-Commerce POM Architecture)
 * ==============================================================
 * Technical Requirements (Acceptance Criteria):
 * 1. The interface Produs (id: number, nume: string, pret: number, inStoc: boolean)
 * 2. The utility type ProdusTest, which removes 'id' with Omit
 * 3. The abstract class BasePage with:
 *    - constructor(protected page: any)
 *    - the common method public navigeazaLa(url: string): void
 *    - the mandatory abstract method valideazaIncarcarea(): void
 * 4. The class HomePage extends BasePage:
 *    - a private selector for the search bar (#search-bar)
 *    - the implementation of the valideazaIncarcarea() method
 * 5. The class ProductPage extends BasePage:
 *    - a private selector for the Add to cart button (.add-to-cart-btn)
 *    - the implementation of the valideazaIncarcarea() method
 *    - the public method adaugaInCos(produs: ProdusTest), which logs produs.nume
 * Bonus (optional): the generic method extrageDateDinPagina<T>(selector: string, dateSimulate: T): T in BasePage
 */

// --- 1. THE DATA TEMPLATES (Interface & Omit) ---


// --- 2. THE BASE CLASS (Abstraction & Inheritance) ---


// --- 3. THE PAGE CLASSES (Encapsulation & Polymorphism) ---

`;

const STARTER_PW_CONFIG_S9_EN = `import { defineConfig } from '@playwright/test';

/**
 * TODO 1: also import devices from @playwright/test
 * TODO 2: set testDir to the ./tests folder
 * TODO 3: a 30-second timeout for one test + fullyParallel
 * TODO 4: the use block: baseURL, testIdAttribute, trace
 * TODO 5: the chromium project (Desktop Chrome)
 */
export default defineConfig({

});`;

const STARTER_PW_SPEC_S9_EN = `// 🎬 Raw code recorded with Playwright Codegen on the Task Tracker app.
// Your mission: turn it into a clean smoke test (requirements 6–11 in the material).
import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  await page.goto('https://tasktracker.qualiadept.eu/');
  await page.waitForTimeout(3000);
  await page.getByTestId('close-promo-btn').click();
  await page.getByTestId('input-task-name').click();
  await page.getByTestId('input-task-name').fill('My first test');
  await page.getByTestId('submit-task-btn').click({ force: true });
});`;

const STARTER_PLAYWRIGHT_EN = `import { test, expect } from '@playwright/test';

test('QualiAdept Task Tracker E2E Test', async ({ page }) => {
  // 1. Open the app
  await page.goto('https://qualiadept.eu');

  // 2. Locate the elements and interact with the UI

  // 3. Check the state with web-first assertions (expect)

});`;

// English copies of the Session 10–20 starters for learners on /en: the same code line for line, with the
// comments, TODOs, test titles, sample data and the starter's own names in English (button, row, newRow,
// checkbox, priority, saveButton, taskName, MOCK_TASKS). The Task Tracker's own Romanian UI labels stay,
// because the tests must match them. Every Stage 1 rule gives the same result on both copies (checked in
// the encrypted module tests and in tests/unit/components/english-starters.test.ts).
const STARTER_PW_SPEC_S10_EN = `// Module 10 – Your first E2E test, written by hand (no Codegen!)
// Complete the TODOs in order. The requirements are in Chapter 6 of the course material.
import { test, expect } from '@playwright/test';

// TODO 2: group all tests in a test.describe with a descriptive title.

// TODO 3: add a test.beforeEach that:
//   - registers the handler for the close-promo-btn button;
//   - navigates relatively to the main page.

test('test', async ({ page }) => {
  await page.goto('/');
  await page.pause(); // TODO 10: the debug pause must be removed before Submit

  // TODO 4: check that submit-task-btn starts disabled.
  // TODO 5: fill in input-task-name and choose the high priority in select-task-priority.
  // TODO 4 + 6: check the enabled button, save, then check the list and the cleared field.
});

// TODO 7: a test for checkbox-task-1 (check and uncheck, verifying the state).
// TODO 8: a test for deleting task 1 (delete-btn-1) and checking that it is gone.
// TODO 9: at least 3 tests, each with a descriptive title (not 'test').`;

const STARTER_PW_SPEC_S11_EN = `// Module 11 – The Locator Philosophy (refactoring away from fragile selectors)
// Complete TODOs 1–10. Delete all TODO comments before Submit!
import { test, expect } from '@playwright/test';

// TODO 2: group all tests in a test.describe with a descriptive title.

// TODO 3: move the setup into a test.beforeEach that:
//   - registers page.addLocatorHandler for the promo close button;
//   - navigates relatively with await page.goto('/');
//   - waits deterministically for the 5 initial rows with getByRole('listitem').

test('test', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1000); // TODO 10: remove the hard wait

  // TODO 4 + 5: getByPlaceholder, getByLabel / combobox and getByRole('button').
  await page.locator('//input[@id="task-name"]').fill('Semantic locators audit');
  await page.locator('#task-priority').selectOption('high');
  await page.locator('.input-group button').click();

  // TODO 6: the new row with getByRole('listitem').filter({ hasText: ... }),
  //         without .locator('.task-item') and without .nth().
  const newRow = page.locator('.task-item').nth(5);
  await expect(newRow).toBeVisible();
});

// TODO 7: a completion test with getByRole('checkbox')
//         (directly with { name } or by chaining on the filtered row).
// TODO 8: a test that creates a new task (with a dynamic ID, Date.now())
//         and deletes it by chaining: the filtered row +
//         .getByRole('button', { name: 'Șterge' }).click().
// TODO 9: at least 3 isolated tests, with descriptive titles (at least 8 characters).`;

const STARTER_PW_SPEC_S12_EN = `// Module 12 – Web-First Assertions: from “snapshots” to assertions
// Complete TODOs 2–11. Delete all TODOs before Submit!
import { test, expect } from '@playwright/test';

test.describe('Task Tracker – Semantic locators and filtering (M11)', () => {
  test.beforeEach(async ({ page }) => {
    const promo = page.getByRole('button', { name: 'Nu, mulțumesc' });
    await page.addLocatorHandler(promo, async (button) => {
      await button.click();
    });
    await page.goto('/');
    // TODO 2: spinner hidden and 5 rows, with assertions that retry
    expect(await page.getByRole('listitem').count()).toBe(5);
  });

  test('creates an urgent task with semantic locators', async ({ page }) => {
    const input = page.getByPlaceholder('ex: Testare validare login...');
    const priority = page.getByLabel('Prioritate', { exact: true });
    const saveButton = page.getByRole('button', {
      name: 'Salvează',
      exact: true,
    });

    // TODO 3: the button state and the error message (exact text)
    expect(await saveButton.isDisabled()).toBe(true);
    await input.fill('Semantic locators audit');
    await priority.selectOption('high');
    await saveButton.click();

    // TODO 4: the new row, the Ridicată label, the form reset, 6 rows
    const newRow = page
      .getByRole('listitem')
      .filter({ hasText: 'Semantic locators audit' });
    expect(await newRow.isVisible()).toBe(true);
    expect(await input.inputValue()).toBe('');
  });

  test('checks and unchecks a task with its checkbox', async ({ page }) => {
    const row = page
      .getByRole('listitem')
      .filter({ hasText: 'delectus aut autem' });
    const checkbox = row.getByRole('checkbox');

    // TODO 5: the checkbox and the completed class on the title, both ways
    await checkbox.check();
    expect(await checkbox.isChecked()).toBe(true);
    await checkbox.uncheck();
    expect(await checkbox.isChecked()).toBe(false);
  });

  // TODO 6: a test with at least two soft assertions and a custom message
  // TODO 7: saving offline (context.setOffline) and the native alert
  // TODO 8: the guide in the iframe (Ghid rapid): Am înțeles and the status message
  // TODO 9: the Raport link opens a new tab: the address, the title, Total: 5
  // TODO 10: at least 5 tests with descriptive titles
  // TODO 11: no check that does not retry (see the policy in 1.3)
});`;

const STARTER_POM_PAGE_S13_EN = `// Module 13 – Page Object Model: the Task Tracker page class
// Complete TODOs 1–7. Delete all TODOs before Submit!

// TODO 1: import the Page and Locator types from Playwright and export the class.
// TODO 5: define the Priority type with the values 'low', 'medium' and 'high'.

class TaskTrackerPage {
  // TODO 2: the readonly fields with the Locator type (the text field, the priority,
  //         the Salvează button, the error message, the rows, the spinner, the pop-up).

  // TODO 2: the constructor receives the page and keeps it in this.page.
  // TODO 3: here you also create the semantic locators from M11 (placeholder, label, role).

  // TODO 4: goto() – handles the pop-up, navigates relatively and waits
  //         for the spinner to disappear (waitFor with the hidden state).

  // TODO 5: addTask(name, priority) – fills in, chooses the priority, saves.

  // TODO 6: taskRow(name) – the row that contains the text (filter with hasText),
  //         completeTask(name) and deleteTask(name) built on taskRow.

  // TODO 7: the class only describes the page – the assertions stay in the test file.
}`;

const STARTER_POM_SPEC_S13_EN = `// Module 13 – Page Object Model: the M12 suite, refactored
// Complete TODOs 8–13. Delete all TODOs before Submit!
import { test, expect } from '@playwright/test';
// TODO 8: import the TaskTrackerPage class from its file.

test.describe('Task Tracker – the suite from M12', () => {
  test.beforeEach(async ({ page }) => {
    // TODO 9: create the page class and call goto() from it.
    const promo = page.getByRole('button', { name: 'Nu, mulțumesc' });
    await page.addLocatorHandler(promo, async (button) => {
      await button.click();
    });
    await page.goto('/');
    await expect(page.getByText('Se încarcă datele de la server...')).toBeHidden();
    await expect(page.getByRole('listitem')).toHaveCount(5);
  });

  test('creates an urgent task', async ({ page }) => {
    const taskName = 'Refactor into a Page Object';
    await page.getByPlaceholder('ex: Testare validare login...').fill(taskName);
    await page.getByLabel('Prioritate', { exact: true }).selectOption('high');
    await page.getByRole('button', { name: 'Salvează', exact: true }).click();

    const row = page.getByRole('listitem').filter({ hasText: taskName });
    await expect(row).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveCount(6);
  });

  test('completes an existing task', async ({ page }) => {
    const row = page.getByRole('listitem').filter({ hasText: 'delectus aut autem' });
    await row.getByRole('checkbox').check();
    await expect(row.getByRole('checkbox')).toBeChecked();
  });

  // TODO 10: the scenarios use the actions of the class (addTask, taskRow, completeTask, deleteTask).
  // TODO 11: assertions on the locators of the class: the new row, 6 rows, the completed class, the deleted row.
  // TODO 12: at least 4 tests with descriptive titles.
  // TODO 13: no locator or action directly on the page in the tests.
});`;

const STARTER_PAGE_S14_EN = `// Module 14 – your TaskTrackerPage class from Session 13
// The platform fills it in automatically with the Session 13 class you passed.
// If the file is empty, paste your class from your local project here (pages/TaskTrackerPage.ts).`;

const STARTER_FIXTURES_S14_EN = `// Module 14 – Custom Fixtures: the test setup, written only once
// Complete TODOs 2–6. Delete all TODOs before Submit!
import { test as base } from '@playwright/test';

// TODO 2: import the TaskTrackerPage class from its file.

// TODO 3: describe the type of the fixtures: { tracker: TaskTrackerPage }
//         and create the extended test: export const test = base.extend<...>({ ... }).

// TODO 4: the tracker fixture receives { page } and use: it creates the class,
//         opens the page with goto() and hands it to the test with await use(...).

// TODO 5: also export expect, so the tests import everything from './fixtures'.

// TODO 6: the fixture prepares the page – it declares no tests and has no fixed pauses.`;

const STARTER_TASKS_JSON_S14_EN = `[
  { "name": "Login test with valid data", "priority": "high", "label": "Ridicată" }
]`;

const STARTER_DATA_SPEC_S14_EN = `// Module 14 – Data-Driven: the same test, run for every row in tasks.json
// Complete TODOs 8–12. Delete all TODOs before Submit!
import { test, expect } from '@playwright/test';
// TODO 8: import test and expect from './fixtures', and the data from './tasks.json'.
// TODO 9: describe the shape of a row (name, priority: Priority, label) and type the data.

test.describe('Task Tracker – a single task, written by hand', () => {
  test.beforeEach(async ({ page }) => {
    const promo = page.getByRole('button', { name: 'Nu, mulțumesc' });
    await page.addLocatorHandler(promo, async (button) => {
      await button.click();
    });
    await page.goto('/');
  });

  test('creates an urgent task', async ({ page }) => {
    await page.getByPlaceholder('ex: Testare validare login...').fill('Login test with valid data');
    await page.getByLabel('Prioritate', { exact: true }).selectOption('high');
    await page.getByRole('button', { name: 'Salvează', exact: true }).click();
    await expect(page.getByRole('listitem')).toHaveCount(6);
  });

  // TODO 10: one test generated for every task in the data (the title contains the name of the task).
  // TODO 11: in every test: addTask, the row visible, the priority label, 6 rows.
  // TODO 12: the tests receive { tracker } from the fixture – no setup or data written by hand.
});`;

const STARTER_AUTH_SETUP_S15_EN = `// Session 15 – Global Setup: you sign in ONLY ONCE and save the session.
// The file runs before the tests (the “setup” project in the configuration).
// Complete TODOs 1–8. Delete all TODOs before Submit!

// TODO 1: import test (with the alias setup) and expect from '@playwright/test'

// TODO 2: the path of the session file – exactly playwright/.auth/user.json
const authFile = '';

setup('signs in once and saves the session', async ({ page }) => {
  // TODO 3: open the login page (relative address)
  // TODO 4: fill in the demo account shown on the page (the Email and Parolă labels)
  // TODO 5: submit the form (the Autentificare button)
  // TODO 6: wait until you are on cont.html BEFORE you save the session
  // TODO 7: save the session in authFile
});

// TODO 8: no fixed pauses, pause() or “snapshot” checks`;

const STARTER_AUTH_SPEC_S15_EN = `// Session 15 – the tests start already signed in, from the session saved by auth.setup.ts.
// You do not sign in here any more: auth.setup.ts runs only once, before the tests.
// Complete TODOs 9–14. Delete all TODOs before Submit!

// TODO 9: import test and expect from '@playwright/test' (not from auth.setup.ts)

test.describe('My account – saved session (M15)', () => {
  // TODO 10: load the saved session (storageState) for the tests in this group

  test('the account opens directly, without login', async ({ page }) => {
    // TODO 11: open /cont.html and check the “Contul meu” heading and the email of the demo account
  });

  test('signing out affects only the current test', async ({ page }) => {
    // TODO 12: press “Deconectare” and check that you land on the login page
  });
});

test.describe('My account – without a session (M15)', () => {
  // TODO 13: start WITHOUT a session (empty storageState)

  test('the protected page asks you to sign in', async ({ page }) => {
    // TODO 13: open /cont.html and check the redirect to the login page
  });
});

// TODO 14: this file has no login, fixed pauses or “snapshot” checks`;

const STARTER_MOCKING_SPEC_S16_EN = `// Session 16 – API Mocking: you test the UI isolated from the backend.
// page.route() intercepts the requests to https://jsonplaceholder.typicode.com/todos before they leave
// the browser: you can answer them yourself, change them or simulate a server error.
// Complete TODOs 1–12. Delete all TODOs before Submit!

// TODO 1: import test and expect from '@playwright/test'

// The data we send instead of the server (the same shape as jsonplaceholder)
const MOCK_TASKS = [
  { userId: 1, id: 1, title: 'Mocked task: login check', completed: false },
  { userId: 1, id: 2, title: 'Mocked task: bug report', completed: false },
  { userId: 1, id: 3, title: 'Mocked task: regression test', completed: false },
];

test.describe('Task Tracker – API Mocking (M16)', () => {
  // TODO 2: in test.beforeEach close the promo pop-up automatically (addLocatorHandler, the “Nu, mulțumesc” button).
  //         No goto here: every test sets up its routes first, then opens the page.

  test('the list shows the mocked data, not the data from the server', async ({ page }) => {
    // TODO 3: intercept the list request (the address ends with todos?_limit=5) and answer with
    //         MOCK_TASKS (json); open the page and check the number of rows and one mocked title
  });

  test('the 500 error shows the error message', async ({ page }) => {
    // TODO 4: answer the list request with status 500
    // TODO 5: check the “Eroare la aducerea datelor!” message and that the list is empty
  });

  test('the real response, changed on the fly', async ({ page }) => {
    // TODO 6: take the real response (route.fetch), change the title of the first task and pass it on
  });

  test('intercepted POST: the request sent and the mocked response', async ({ page }) => {
    // TODO 7: read the body of the POST request (postDataJSON) and answer with 201 Created;
    //         add a task with the high priority and check the new row and the data sent
  });

  test('failed delete: the alert appears and the row stays', async ({ page }) => {
    // TODO 8: the mocked list + the failed delete (500 on the requests to todos/<id>); catch the native alert,
    //         check its message and close it
    // TODO 9: check that the row is still in the list
  });
});

// TODO 10: the routes for the list go BEFORE page.goto
// TODO 11: await on page.route and on route.fulfill / route.fetch
// TODO 12: no fixed pauses, pause(), .only or “snapshot” checks`;

const STARTER_PW_CONFIG_S17_EN = `// Session 17 – Reporting & Debugging: the configuration of your project (playwright.config.ts).
// The platform checks this file only statically; the tests run with the configuration of the platform.
// Complete TODOs 1–5. Delete all TODOs before Submit!

// TODO 1: import defineConfig and devices from '@playwright/test' and export the configuration with defineConfig({ ... })
export default {
  testDir: './tests',
  // TODO 2: retries only on CI (2), 0 locally – use the CI environment variable
  retries: 0,
  // TODO 5: a reporter for the console + the HTML report, which does not open by itself
  reporter: 'html',
  use: {
    baseURL: 'https://tasktracker.qualiadept.eu',
    testIdAttribute: 'data-testid',
    // TODO 3: trace recorded only on the first retry
    // TODO 4: screenshot only on failure, video kept only on failure
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
};`;

const STARTER_DEBUG_SPEC_S17_EN = `// Session 17 – Reporting & Debugging: tests that explain themselves in the report and in Trace Viewer.
// Complete TODOs 6–14. Delete all TODOs before Submit!

// TODO 6: import test and expect from '@playwright/test'

// The data sent instead of the server on the retry (the same shape as jsonplaceholder)
const MOCK_TASKS = [
  { userId: 1, id: 1, title: 'Mocked task: login check', completed: false },
  { userId: 1, id: 2, title: 'Mocked task: bug report', completed: false },
  { userId: 1, id: 3, title: 'Mocked task: regression test', completed: false },
];

// TODO 7: in test.beforeEach close the promo pop-up automatically (addLocatorHandler, the “Nu, mulțumesc” button).
//         No goto here: the flaky test sets up its route before it opens the page.

test('adding a task, step by step', async ({ page }, testInfo) => {
  // TODO 8: split the test into 3 steps with await test.step('...', async () => { ... }):
  //         open the app, add a task with the high priority, check the new task
  // TODO 9: give the checks a message: expect(row, 'the new task appears in the list').toBeVisible()
  // TODO 10: attach a screenshot to the report (testInfo.attach, contentType 'image/png')
});

test.describe('List – temporary server error (flaky on purpose)', () => {
  // TODO 11: give the tests in this group 2 retries (test.describe.configure)

  // TODO 12: tag the test with '@flaky' and an annotation { type: 'issue', description: '...' }
  test('the list loads after a temporary error', async ({ page }, testInfo) => {
    // TODO 13: on the first attempt (testInfo.retry === 0) the list gets 500, on the retry MOCK_TASKS;
    //          open the page and check the 3 mocked rows
  });
});

// TODO 14: no fixed pauses, pause(), .only, test.skip / test.fixme or “snapshot” checks`;

const STARTER_WORKFLOW_S18_EN = `# Session 18 – Git & GitHub Actions: the CI pipeline of your Playwright project.
# In the repo, the file lives in .github/workflows/playwright.yml – GitHub finds it there by itself.
# YAML: indent ONLY with spaces (2 per level), never with Tab. A space follows every “:”.
# Complete TODOs 1–12. Delete all TODOs before Submit!

# TODO 1: give the workflow a name (it appears in the Actions tab): name: ...

on: push
# TODO 2: the long form – push and pull_request, each only on the main branch (branches: [main])
# TODO 3: also allow starting it manually, from the Actions tab

# TODO 4: GITHUB_TOKEN gets read access only (permissions)

jobs:
  test:
    runs-on: windows-latest
    # TODO 5: the Linux machine ubuntu-latest and a time limit of at most 60 minutes
    steps:
      # TODO 6: download the code of the repo (actions/checkout, with a fixed version)
      # TODO 7: Node.js 22 with the npm cache (actions/setup-node)
      - name: Install the dependencies
        run: npm install
      # TODO 8: the exact dependencies from package-lock.json, then Chromium with the system libraries
      # TODO 9: run the Playwright tests
      # TODO 10: the password of the test account comes from a secret, through env: (TT_PASSWORD)
      # TODO 11: save the HTML report as an artifact, also when the tests fail
      # TODO 12: no passwords in the file, hidden errors (continue-on-error, || true) or extra permissions`;

const STARTER_GITIGNORE_S18_EN = `# Session 18 – what does NOT go into Git (.gitignore, in the root of the project).
# One pattern per line: folder/ = the whole folder, /x = only from the root, # = comment.
# Complete TODOs 13–15. Delete all TODOs before Submit!

# TODO 13: the installed dependencies and the two folders with the results of the runs

# TODO 14: the session saved in Session 15 and the file with the local variables

# TODO 15: do NOT ignore package-lock.json, the tests, the configuration or .github/ – the pipeline needs them
package-lock.json`;

const STARTER_WORKFLOW_S19_EN = `# Session 19 – CI/CD: the pipeline that runs the suite in stages, in headless Ubuntu containers.
# You start from the workflow of Session 18. The jobs have fixed names: smoke, test and merge-reports.
# YAML: indent ONLY with spaces (2 per level). Comments (#) do not count in the grading.
# The triggers and the permissions (1–3) come from Session 18. Complete TODOs 4–13. Delete all TODOs before Submit!

name: Playwright CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

# TODO 4: a new push on the same branch stops the old run (concurrency, at the top level)

jobs:
  # TODO 5: the smoke job – runs only the @smoke tests, before the others
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    # TODO 6: the official Playwright container, with a fixed version (in smoke too)
    # TODO 8: starts after smoke; a matrix with 4 shards; a failed shard does not stop the others
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - run: npm ci
      # TODO 9: every shard runs its part and writes a blob report
      - run: npx playwright test
      # TODO 10: save the blob report of every shard, with a unique name, also when the tests fail

  # TODO 11: the merge-reports job – after test, also when a shard failed; it downloads all the blob reports
  # TODO 12: it merges them into a single HTML report and saves it as an artifact
  # TODO 7: every job has checkout, setup-node (Node.js 22) and npm ci
  # TODO 13: no hidden errors, images without a version or shards stopped at the first failure`;

const STARTER_CI_SPEC_S19_EN = `// Session 19 – CI/CD: the suite that the pipeline runs in stages (@smoke, then everything on shards).
// The tests run in headless Chromium, as on the CI runner. Complete TODOs 14–18.
// Delete all TODOs before Submit!
import { test, expect } from '@playwright/test';

// TODO 14: the tests in the file are independent – run them in parallel (test.describe.configure)

// TODO 15: in test.beforeEach close the promo pop-up automatically (addLocatorHandler, “Nu, mulțumesc”) and open the page

// TODO 16: tag the tests: two with { tag: '@smoke' }, at least one with { tag: '@regression' }
test('the initial list has 5 tasks', async ({ page }) => {
  await page.goto('/');
  // TODO 17: check the 5 tasks
});

// TODO 17: a test that adds a task and sees it in the list
// TODO 17: a test that deletes the first task (delete-btn-1) and checks the 4 that remain

// TODO 18: no .only, fixed pauses, pause(), test.skip, mode: 'serial' or “snapshot” checks`;

const STARTER_PAGE_S20_EN = `// Session 20 – Demo Day: the page class from your project (Sessions 13–14)
// Paste your TaskTrackerPage class from Session 14 here and check it with TODOs 1–5.
// Delete all TODOs before Submit!
import { type Page } from '@playwright/test';

class TaskTrackerPage {
  // TODO 1: export the class; also import the Locator type; constructor(page: Page) and at least 4 readonly ...: Locator fields
  // TODO 2: in the constructor, the semantic locators: the text field, the priority, the Salvează button, the list rows
  // TODO 3: goto() – addLocatorHandler for the pop-up, goto('/') and wait for the hidden spinner (waitFor)
  // TODO 4: addTask(name), taskRow(name) with filter({ hasText }) and deleteTask(name) built on taskRow
  // TODO 5: the class only describes the page: no expect, tests, fragile selectors or fixed pauses
  constructor(page: Page) {}
}`;

const STARTER_FIXTURES_S20_EN = `// Session 20 – Demo Day: the tracker fixture from Session 14
// Complete TODOs 6–7. Delete all TODOs before Submit!
import { test as base } from '@playwright/test';

// TODO 6: import TaskTrackerPage from './TaskTrackerPage' and
//         export const test = base.extend<{ tracker: TaskTrackerPage }>({ ... })

// TODO 7: tracker: new TaskTrackerPage(page), await goto(), await use(tracker);
//         also export expect – no tests or fixed pauses in this file`;

const STARTER_FINAL_SPEC_S20_EN = `// Session 20 – Demo Day: the final suite, built on the page class and on the fixture.
// The tests run in headless Chromium (at least 4 passing tests). Complete TODOs 8–16.
// Delete all TODOs before Submit!
import { test, expect } from '@playwright/test';

// TODO 8: import test and expect from './fixtures' and run the tests in parallel (test.describe.configure)
// TODO 9: tags: two tests { tag: '@smoke' }, at least one { tag: '@regression' }

test('the initial list has 5 tasks', async ({ page }) => {
  // TODO 10: receive { tracker } and check the 5 rows (toHaveCount)
});

// TODO 11: add a task in at least 2 named steps (await test.step) and check the new row
// TODO 12: delete a task (tracker.deleteTask) and check the 4 rows that remain
// TODO 13: failed delete: page.route with status 500, the alert caught (dialog), the message checked, the row stays
// TODO 14: at least 2 checks with a message: expect(..., 'message')
// TODO 15: no locator, goto or click written directly in the test – only through tracker
// TODO 16: no .only, fixed pauses, pause(), skipped tests, serial mode or “snapshot” checks`;

const STARTER_README_S20_EN = `<!-- Session 20 – Demo Day: README.md, the front page of your repo on GitHub. -->
<!-- Complete TODOs 17–20. HTML comments do not count in the grading. Delete all TODOs before Submit! -->

<!-- TODO 17: the title of the project, on a line that starts with # and a space -->

<!-- TODO 18: the badge of the pipeline: ![Playwright Tests](https://github.com/<user>/<repo>/actions/workflows/playwright.yml/badge.svg) -->

My final project: E2E tests for the Task Tracker.

## How to run the tests
<!-- TODO 19: the commands npm ci, npx playwright install --with-deps chromium and npx playwright test, in a \`\`\`bash block -->

## Project structure
<!-- TODO 20: where TaskTrackerPage.ts, fixtures.ts, task-tracker-final.spec.ts and .github/workflows/playwright.yml are -->`;

const ENGLISH_STARTERS = new Map<string, string>([
  [STARTER_HTML_S1, STARTER_HTML_S1_EN],
  [STARTER_HTML_S2, STARTER_HTML_S2_EN],
  [STARTER_CSS_S2, STARTER_CSS_S2_EN],
  [STARTER_JS_S3, STARTER_JS_S3_EN],
  [STARTER_JS_S4, STARTER_JS_S4_EN],
  [STARTER_JS_S5, STARTER_JS_S5_EN],
  [STARTER_CSS_S3, STARTER_CSS_S3_EN],
  [STARTER_HTML_S6, STARTER_HTML_S6_EN],
  [STARTER_CSS_S6, STARTER_CSS_S6_EN],
  [STARTER_JS_S6, STARTER_JS_S6_EN],
  [STARTER_TS_S7, STARTER_TS_S7_EN],
  [STARTER_TS_S8, STARTER_TS_S8_EN],
  [STARTER_PW_CONFIG_S9, STARTER_PW_CONFIG_S9_EN],
  [STARTER_PW_SPEC_S9, STARTER_PW_SPEC_S9_EN],
  [STARTER_PLAYWRIGHT, STARTER_PLAYWRIGHT_EN],
  [STARTER_PW_SPEC_S10, STARTER_PW_SPEC_S10_EN],
  [STARTER_PW_SPEC_S11, STARTER_PW_SPEC_S11_EN],
  [STARTER_PW_SPEC_S12, STARTER_PW_SPEC_S12_EN],
  [STARTER_POM_PAGE_S13, STARTER_POM_PAGE_S13_EN],
  [STARTER_POM_SPEC_S13, STARTER_POM_SPEC_S13_EN],
  [STARTER_PAGE_S14, STARTER_PAGE_S14_EN],
  [STARTER_FIXTURES_S14, STARTER_FIXTURES_S14_EN],
  [STARTER_TASKS_JSON_S14, STARTER_TASKS_JSON_S14_EN],
  [STARTER_DATA_SPEC_S14, STARTER_DATA_SPEC_S14_EN],
  [STARTER_AUTH_SETUP_S15, STARTER_AUTH_SETUP_S15_EN],
  [STARTER_AUTH_SPEC_S15, STARTER_AUTH_SPEC_S15_EN],
  [STARTER_MOCKING_SPEC_S16, STARTER_MOCKING_SPEC_S16_EN],
  [STARTER_PW_CONFIG_S17, STARTER_PW_CONFIG_S17_EN],
  [STARTER_DEBUG_SPEC_S17, STARTER_DEBUG_SPEC_S17_EN],
  [STARTER_WORKFLOW_S18, STARTER_WORKFLOW_S18_EN],
  [STARTER_GITIGNORE_S18, STARTER_GITIGNORE_S18_EN],
  [STARTER_WORKFLOW_S19, STARTER_WORKFLOW_S19_EN],
  [STARTER_CI_SPEC_S19, STARTER_CI_SPEC_S19_EN],
  [STARTER_PAGE_S20, STARTER_PAGE_S20_EN],
  [STARTER_FIXTURES_S20, STARTER_FIXTURES_S20_EN],
  [STARTER_FINAL_SPEC_S20, STARTER_FINAL_SPEC_S20_EN],
  [STARTER_README_S20, STARTER_README_S20_EN],
]);

/** The starter in the learner's language: the English copy on /en, the Romanian starter otherwise. */
function starterFor(starter: string, locale?: string): string {
  return locale?.toLowerCase() === 'en' ? (ENGLISH_STARTERS.get(starter) ?? starter) : starter;
}

/** True when `code` is the given starter in either language, i.e. the learner saved it untouched. */
function isUntouchedStarter(code: string, starter: string): boolean {
  const trimmed = code.trim();
  return trimmed === starter.trim() || trimmed === (ENGLISH_STARTERS.get(starter) ?? starter).trim();
}

export function parseInitialFiles(
  codePayload: string | null | undefined,
  moduleNum: number,
  validationType: string,
  sampleToForce?: string | null,
  previousPassedPayload?: string | null,
  locale?: string
): Record<string, string> {
  const defaultFiles = getModuleFiles(moduleNum, validationType);
  const initial: Record<string, string> = {};

  // 1. Populate starter scaffolds based on module number
  for (const f of defaultFiles) {
    if (f.name === 'index.html') {
      initial['index.html'] =
        moduleNum <= 1
          ? STARTER_HTML_S1
          : moduleNum === 2
            ? STARTER_HTML_S2
            : moduleNum <= 5
              ? STARTER_HTML_S3
              : STARTER_HTML_S6;
    } else if (f.name === 'style.css') {
      initial['style.css'] =
        moduleNum <= 2
          ? STARTER_CSS_S2
          : moduleNum <= 5
            ? STARTER_CSS_S3
            : STARTER_CSS_S6;
    } else if (f.name === 'app.js') {
      initial['app.js'] =
        moduleNum <= 3
          ? STARTER_JS_S3
          : moduleNum === 4
            ? STARTER_JS_S4
            : moduleNum === 5
              ? STARTER_JS_S5
              : STARTER_JS_S6;
    } else if (f.name === 'app.ts') {
      initial['app.ts'] = STARTER_TS_S7;
    } else if (f.name === 'pom.ts') {
      initial['pom.ts'] = STARTER_TS_S8;
    } else if (f.name === 'playwright.config.ts') {
      initial['playwright.config.ts'] = moduleNum === 17 ? STARTER_PW_CONFIG_S17 : STARTER_PW_CONFIG_S9;
    } else if (f.name === 'task-tracker.spec.ts') {
      initial['task-tracker.spec.ts'] = STARTER_PW_SPEC_S9;
    } else if (f.name === 'task-tracker-e2e.spec.ts') {
      initial['task-tracker-e2e.spec.ts'] = STARTER_PW_SPEC_S10;
    } else if (f.name === 'task-tracker-locators.spec.ts') {
      initial['task-tracker-locators.spec.ts'] = STARTER_PW_SPEC_S11;
    } else if (f.name === 'task-tracker-assertions.spec.ts') {
      initial['task-tracker-assertions.spec.ts'] = STARTER_PW_SPEC_S12;
    } else if (f.name === 'TaskTrackerPage.ts') {
      initial['TaskTrackerPage.ts'] =
        moduleNum === 20 ? STARTER_PAGE_S20 : moduleNum === 14 ? STARTER_PAGE_S14 : STARTER_POM_PAGE_S13;
    } else if (f.name === 'fixtures.ts') {
      initial['fixtures.ts'] = moduleNum === 20 ? STARTER_FIXTURES_S20 : STARTER_FIXTURES_S14;
    } else if (f.name === 'tasks.json') {
      initial['tasks.json'] = STARTER_TASKS_JSON_S14;
    } else if (f.name === 'task-tracker-data.spec.ts') {
      initial['task-tracker-data.spec.ts'] = STARTER_DATA_SPEC_S14;
    } else if (f.name === 'task-tracker-pom.spec.ts') {
      initial['task-tracker-pom.spec.ts'] = STARTER_POM_SPEC_S13;
    } else if (f.name === 'playwright.yml') {
      initial['playwright.yml'] = moduleNum === 19 ? STARTER_WORKFLOW_S19 : STARTER_WORKFLOW_S18;
    } else if (f.name === '.gitignore') {
      initial['.gitignore'] = STARTER_GITIGNORE_S18;
    } else if (f.name === 'task-tracker-ci.spec.ts') {
      initial['task-tracker-ci.spec.ts'] = STARTER_CI_SPEC_S19;
    } else if (f.name === 'task-tracker-final.spec.ts') {
      initial['task-tracker-final.spec.ts'] = STARTER_FINAL_SPEC_S20;
    } else if (f.name === 'README.md') {
      initial['README.md'] = STARTER_README_S20;
    } else if (f.name === 'task-tracker-debug.spec.ts') {
      initial['task-tracker-debug.spec.ts'] = STARTER_DEBUG_SPEC_S17;
    } else if (f.name === 'task-tracker-mocking.spec.ts') {
      initial['task-tracker-mocking.spec.ts'] = STARTER_MOCKING_SPEC_S16;
    } else if (f.name === 'auth.setup.ts') {
      initial['auth.setup.ts'] = STARTER_AUTH_SETUP_S15;
    } else if (f.name === 'task-tracker-auth.spec.ts') {
      initial['task-tracker-auth.spec.ts'] = STARTER_AUTH_SPEC_S15;
    } else if (f.name === 'e2e.spec.ts') {
      initial['e2e.spec.ts'] = STARTER_PLAYWRIGHT;
    }
  }

  // 1.3 English learners get the English copy of an unchanged Session 0–20 starter (see ENGLISH_STARTERS)
  const isEnglish = locale?.toLowerCase() === 'en';
  if (isEnglish) {
    for (const name of Object.keys(initial)) {
      initial[name] = ENGLISH_STARTERS.get(initial[name]) ?? initial[name];
    }
  }

  // 1.4 Module 14 reuses the student's own page class from their passed Module 13 submission
  if (moduleNum === 14 && previousPassedPayload && previousPassedPayload.trim().length > 0) {
    try {
      const parsedPrev = JSON.parse(previousPassedPayload);
      const prevPage = parsedPrev?.files?.['TaskTrackerPage.ts'];
      if (typeof prevPage === 'string' && /class\s+TaskTrackerPage\b/.test(prevPage)) {
        initial['TaskTrackerPage.ts'] = prevPage;
      }
    } catch {
      // Ignore malformed previous payloads; the starter stays in place
    }
  }

  // 1.5 Progressive Inheritance: Inherit student's validated Task Tracker web app files (Modules 2–7 only).
  //     The starter parts added on top of the inherited code are in the learner's language (starterFor).
  if (moduleNum <= 7 && previousPassedPayload && previousPassedPayload.trim().length > 0) {
    try {
      const parsedPrev = JSON.parse(previousPassedPayload);
      if (parsedPrev && typeof parsedPrev.files === 'object' && !Array.isArray(parsedPrev.files)) {
        if (parsedPrev.files['index.html']) {
          let inheritedHtml = parsedPrev.files['index.html'];
          if (moduleNum >= 3 && !inheritedHtml.includes('app.js')) {
            inheritedHtml = inheritedHtml.replace('</body>', '  <script src="app.js"></script>\n</body>');
          }
          if (moduleNum >= 5 && !inheritedHtml.includes('active-tasks-list')) {
            if (inheritedHtml.includes('<section class="task-history-section">')) {
              inheritedHtml = inheritedHtml.replace(
                '<section class="task-history-section">',
                '<section class="active-tasks-section">\n      <h2>Task-uri Active (Server)</h2>\n      <ul id="active-tasks-list"></ul>\n    </section>\n\n    <section class="task-history-section">'
              );
            } else if (inheritedHtml.includes('</main>')) {
              inheritedHtml = inheritedHtml.replace(
                '</main>',
                '  <section class="active-tasks-section">\n      <h2>Task-uri Active (Server)</h2>\n      <ul id="active-tasks-list"></ul>\n    </section>\n  </main>'
              );
            }
          }
          if (moduleNum === 6) {
            // For Module 6 Capstone, ensure the inherited HTML has the error-msg, loading-spinner, and task-list containers
            if (!inheritedHtml.includes('loading-spinner') && !inheritedHtml.includes('spinner')) {
              inheritedHtml = inheritedHtml.replace(
                /(<ul id=["'](?:active-tasks-list|task-list)["'].*?>)/i,
                '<div id="loading-spinner" class="spinner">Se încarcă datele de la server...</div>\n      $1'
              );
            }
            if (!inheritedHtml.includes('error-msg') && inheritedHtml.includes('</form>')) {
              inheritedHtml = inheritedHtml.replace(
                '</form>',
                '  <small id="error-msg" class="error-text" style="display: none;">Numele task-ului nu poate fi gol!</small>\n      </form>'
              );
            }
            if (inheritedHtml.includes('id="active-tasks-list"') && !inheritedHtml.includes('id="task-list"')) {
              inheritedHtml = inheritedHtml.replace('id="active-tasks-list"', 'id="task-list"');
            }
          }
          if (moduleNum === 7) {
            if (inheritedHtml.includes('<script src="app.js"></script>')) {
              inheritedHtml = inheritedHtml.replace('<script src="app.js"></script>', '<script src="app.ts"></script>');
            } else if (!inheritedHtml.includes('app.ts') && inheritedHtml.includes('</body>')) {
              inheritedHtml = inheritedHtml.replace('</body>', '  <script src="app.ts"></script>\n</body>');
            }
          }
          initial['index.html'] = inheritedHtml;
        }

        if (parsedPrev.files['style.css']) {
          if (moduleNum === 6) {
            initial['style.css'] = `${parsedPrev.files['style.css'].trim()}\n\n${starterFor(STARTER_CSS_S6, locale)}`;
          } else {
            initial['style.css'] = parsedPrev.files['style.css'];
          }
        }

        if (parsedPrev.files['app.js'] && parsedPrev.files['app.js'].trim().length > 0) {
          const prevJs = parsedPrev.files['app.js'];
          if (moduleNum === 6) {
            if (
              !prevJs.includes('Sesiunea 6: Livrarea Proiectului') &&
              !prevJs.includes('Session 6: Delivering the "Task Tracker" Project')
            ) {
              initial['app.js'] = isEnglish
                ? `${prevJs.trim()}\n\n// ============================================================\n// Session 6: Delivering the "Task Tracker" Project (Capstone)\n// Requirements to complete on top of your Session 5 code:\n// 1. Hide the spinner (#loading-spinner) once the data has arrived through GET.\n// 2. Intercept the form and send the new task over the network with fetch POST.\n// 3. Add the data-testid="delete-btn-\${id}" attribute to the delete button.\n// 4. Implement marking as done (toggle the 'completed' class on .task-title).\n// 5. Send a fetch DELETE request over the network before removing the row from the DOM.\n// 6. Add the Chaos Mode promotional pop-up with the data-testid="close-promo-btn" button.\n// ============================================================\n`
                : `${prevJs.trim()}\n\n// ============================================================\n// Sesiunea 6: Livrarea Proiectului "Task Tracker" (Capstone)\n// Cerințe de completat peste codul din Sesiunea 5:\n// 1. Ascunde spinner-ul (#loading-spinner) odată ce au sosit datele prin GET.\n// 2. Interceptează formularul și trimite noul task pe rețea prin fetch POST.\n// 3. Adaugă pe butonul de ștergere atributul data-testid="delete-btn-\${id}".\n// 4. Implementează marcare ca finalizat (toggle clasa 'completed' pe .task-title).\n// 5. Trimite cerere fetch DELETE pe rețea înainte de a elimina rândul din DOM.\n// 6. Adaugă pop-up-ul promoțional Chaos Mode cu butonul data-testid="close-promo-btn".\n// ============================================================\n`;
            } else {
              initial['app.js'] = prevJs;
            }
          } else if (moduleNum === 5 && !prevJs.includes('incarcaTaskuriInitiale')) {
            initial['app.js'] = `${prevJs.trim()}\n\n${starterFor(STARTER_JS_S5, locale)}`;
          } else if (
            moduleNum === 4 &&
            !prevJs.includes('Sesiunea 4: JS DOM Manipulation') &&
            !prevJs.includes('Session 4: JS DOM Manipulation')
          ) {
            initial['app.js'] = `${prevJs.trim()}\n\n${starterFor(STARTER_JS_S4, locale)}`;
          } else {
            initial['app.js'] = prevJs;
          }
        }

        if (moduleNum === 7) {
          if (parsedPrev.files['app.ts'] && parsedPrev.files['app.ts'].trim().length > 0) {
            initial['app.ts'] = parsedPrev.files['app.ts'];
          } else {
            initial['app.ts'] = starterFor(STARTER_TS_S7, locale);
          }
        }
      }
    } catch {
      // Ignore parse errors on legacy single file
    }
  }

  // 2. If a saved submission or sample override is provided, parse and apply it over starters
  const rawSource = codePayload || sampleToForce;
  if (rawSource && rawSource.trim().length > 0) {
    try {
      const parsed = JSON.parse(rawSource);
      if (parsed && typeof parsed.files === 'object' && !Array.isArray(parsed.files)) {
        const merged = { ...initial, ...parsed.files };
        // Self-healing check: If index.html was corrupted with CSS comments/rules, recover HTML starter
        if (
          merged['index.html'] &&
          merged['style.css'] &&
          (merged['index.html'].trim().startsWith('/*') || !merged['index.html'].includes('<'))
        ) {
          merged['index.html'] = starterFor(
            moduleNum <= 1
              ? STARTER_HTML_S1
              : moduleNum === 2
                ? STARTER_HTML_S2
                : moduleNum <= 5
                  ? STARTER_HTML_S3
                  : STARTER_HTML_S6,
            locale
          );
        }
        // If app.js in the saved submission was just the untouched starter template (either language), prefer inherited previous code
        if (
          moduleNum === 6 &&
          merged['app.js'] &&
          isUntouchedStarter(merged['app.js'], STARTER_JS_S6) &&
          initial['app.js'] &&
          !isUntouchedStarter(initial['app.js'], STARTER_JS_S6)
        ) {
          merged['app.js'] = initial['app.js'];
        } else if (
          moduleNum === 5 &&
          merged['app.js'] &&
          isUntouchedStarter(merged['app.js'], STARTER_JS_S5) &&
          initial['app.js'] &&
          !isUntouchedStarter(initial['app.js'], STARTER_JS_S5)
        ) {
          merged['app.js'] = initial['app.js'];
        } else if (
          moduleNum === 4 &&
          merged['app.js'] &&
          isUntouchedStarter(merged['app.js'], STARTER_JS_S4) &&
          initial['app.js'] &&
          !isUntouchedStarter(initial['app.js'], STARTER_JS_S4)
        ) {
          merged['app.js'] = initial['app.js'];
        }
        // Ensure only files belonging to the current module are preserved (prevents legacy app.js leaking into module 7)
        const allowedFileNames = new Set(defaultFiles.map((f) => f.name));
        const filteredMerged: Record<string, string> = {};
        for (const [k, v] of Object.entries(merged)) {
          if (allowedFileNames.has(k)) {
            filteredMerged[k] = typeof v === 'string' ? v : String(v);
          }
        }
        return filteredMerged;
      }
    } catch {
      // Raw string source (legacy single file)
    }
    const primaryName = defaultFiles[0].name;
    // Self-healing check: if raw single file is CSS but primary is HTML, place it into style.css
    if (
      primaryName === 'index.html' &&
      (rawSource.trim().startsWith('/*') || !rawSource.includes('<')) &&
      defaultFiles.some((f) => f.name === 'style.css')
    ) {
      initial['style.css'] = rawSource;
    } else {
      initial[primaryName] = rawSource;
    }
  }

  // Ensure only files belonging to the current module are preserved
  const allowedFileNames = new Set(defaultFiles.map((f) => f.name));
  const filteredInitial: Record<string, string> = {};
  for (const [k, v] of Object.entries(initial)) {
    if (allowedFileNames.has(k)) {
      filteredInitial[k] = typeof v === 'string' ? v : String(v);
    }
  }
  return filteredInitial;
}

export default function AssignmentWorkspace({
  assignment,
  initialSubmissions = [],
  initialTotalSubmissions,
  previousPassedPayload = null,
  nextModule,
  cspNonce = null,
  githubSyncLockedNotice = null,
}: AssignmentWorkspaceProps) {
  const { data: session, status: authStatus } = useSession();
  const locale = useLocale();

  const [submissions, setSubmissions] = useState<SubmissionRecord[]>(initialSubmissions);
  const [totalSubmissions, setTotalSubmissions] = useState<number>(
    typeof initialTotalSubmissions === 'number'
      ? Math.max(initialTotalSubmissions, initialSubmissions.length)
      : initialSubmissions.length
  );
  const [isLoadingOlderSubmissions, setIsLoadingOlderSubmissions] = useState(false);

  const handleLoadOlderSubmissions = async () => {
    if (isLoadingOlderSubmissions || submissions.length >= totalSubmissions) return;
    setIsLoadingOlderSubmissions(true);
    try {
      const res = await fetch(
        `/api/submissions?assignmentId=${encodeURIComponent(assignment.id)}&skip=${submissions.length}&take=10`
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.submissions)) {
          setSubmissions((prev) => {
            const seen = new Set(prev.map((s) => s.id));
            const appended = data.submissions.filter((s: SubmissionRecord) => !seen.has(s.id));
            return [...prev, ...appended];
          });
        }
        if (typeof data.totalCount === 'number') {
          setTotalSubmissions(data.totalCount);
        }
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setIsLoadingOlderSubmissions(false);
    }
  };

  const mostRecent = submissions.length > 0 ? submissions[0] : null;
  const isMostRecentPassed = mostRecent?.status === 'PASS';

  const availableFiles = useMemo(
    () => getModuleFiles(assignment.module, assignment.validationType),
    [assignment.module, assignment.validationType]
  );
  const [activeFile, setActiveFile] = useState<string>(availableFiles[0].name);
  const activeFileRef = useRef<string>(activeFile);
  useEffect(() => {
    activeFileRef.current = activeFile;
  }, [activeFile]);

  // Keep references to mounted Monaco editor and monaco instance
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const monacoRef = useRef<Parameters<OnMount>[1] | null>(null);

  // Multi-file state dictionary
  const [files, setFiles] = useState<Record<string, string>>(() =>
    parseInitialFiles(
      mostRecent?.codePayload,
      assignment.module,
      assignment.validationType,
      assignment.passingSample,
      previousPassedPayload,
      locale
    )
  );

  // Always synchronized ref to current in-memory file contents
  const filesRef = useRef<Record<string, string>>(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  // Snapshot the freshest code directly from Monaco editor and models
  const getLatestFilesSnapshot = (): Record<string, string> => {
    const snapshot: Record<string, string> = { ...filesRef.current };

    // 1. Pull active editor value directly from Monaco instance if available
    if (editorRef.current && activeFileRef.current) {
      try {
        const currentVal = editorRef.current.getValue();
        if (typeof currentVal === 'string') {
          snapshot[activeFileRef.current] = currentVal;
        }
      } catch {
        // Ignore editor inspection errors
      }
    }

    // 2. Query all known Monaco models in memory to capture any modified tabs
    if (monacoRef.current?.editor) {
      try {
        const models = monacoRef.current.editor.getModels();
        for (const model of models) {
          const rawPath = model.uri?.path?.replace(/^\//, '');
          if (rawPath && (snapshot[rawPath] !== undefined || availableFiles.some((f) => f.name === rawPath))) {
            snapshot[rawPath] = model.getValue();
          }
        }
      } catch {
        // Ignore model query errors
      }
    }

    return snapshot;
  };

  const [showLivePreview, setShowLivePreview] = useState<boolean>(false);
  const [previewKey, setPreviewKey] = useState<number>(0);

  // Editor lock state for passed modules
  const [isUnlockedForEdit, setIsUnlockedForEdit] = useState<boolean>(!isMostRecentPassed);

  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [isValidatingFile, setIsValidatingFile] = useState<string | null>(null);
  const tSync = useTranslations('GitHubSync');
  const [cooldown, setCooldown] = useState<number>(0);
  const [validationResult, setValidationResult] = useState<ValidationResponse | null>(null);
  const wt = getWorkspaceTranslations(locale);
  const [activeRightTab, setActiveRightTab] = useState<'criteria' | 'results'>(
    mostRecent?.feedbackJSON ? 'results' : 'criteria'
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(mostRecent?.id || null);

  const [isSyncingGitHub, setIsSyncingGitHub] = useState<boolean>(false);
  const [syncingTargetFile, setSyncingTargetFile] = useState<string | null>(null);
  const [githubSyncResult, setGithubSyncResult] = useState<{
    success: boolean;
    upToDate?: boolean;
    repoUrl?: string;
    commitUrl?: string;
    filePath?: string;
    syncedFiles?: string[];
    message?: string;
    error?: string;
  } | null>(null);

  const [pendingSubmissionId, setPendingSubmissionId] = useState<string | null>(() =>
    mostRecent?.status === 'PENDING' ? mostRecent.id : null
  );
  const [pendingElapsedSec, setPendingElapsedSec] = useState<number>(0);
  const [pendingPollWarning, setPendingPollWarning] = useState<'slow' | 'error' | 'timeout' | null>(null);
  const [isRefreshingPending, setIsRefreshingPending] = useState<boolean>(false);

  // Local draft helpers (declared before the callbacks below that use them)
  const saveDraftLocally = (payload: Record<string, string> | string) => {
    if (typeof window === 'undefined') return;
    const str = typeof payload === 'string' ? payload : JSON.stringify(payload);
    try {
      localStorage.setItem(`qualiadept_draft_mf_${assignment.id}`, str);
      localStorage.setItem(`qualiadept_draft_mf_mod_${assignment.module}`, str);
    } catch {
      // Ignore quota errors if any
    }
  };

  const removeDraftLocally = () => {
    if (typeof window === 'undefined') return;
    const candidateKeys = [
      `qualiadept_draft_mf_${assignment.id}`,
      `qualiadept_draft_mf_mod_${assignment.module}`,
      `qualiadept_draft_${assignment.id}`,
      `qualiadept_draft_mod_${assignment.module}`,
    ];
    for (const key of candidateKeys) {
      try {
        localStorage.removeItem(key);
      } catch {
        // Ignore errors
      }
    }
  };

  const applyResolvedSubmission = (submissionId: string, data: ValidationResponse) => {
    setValidationResult(data);
    setPendingSubmissionId(null);
    setPendingPollWarning(null);
    setSubmissions((prev) =>
      prev.map((item) =>
        item.id === submissionId
          ? {
              ...item,
              status: data.status.toUpperCase(),
              score: data.score,
              feedbackJSON: JSON.stringify(data),
            }
          : item
      )
    );
    if (data.status === 'pass') {
      setIsUnlockedForEdit(false);
      removeDraftLocally();
    }
  };

  const handleManualRefreshPending = async () => {
    const targetId = pendingSubmissionId || validationResult?.submissionId;
    if (!targetId || isRefreshingPending) return;
    setIsRefreshingPending(true);
    try {
      const res = await fetch(`/api/submissions/${encodeURIComponent(targetId)}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        setPendingPollWarning('error');
        return;
      }
      const data = (await res.json()) as ValidationResponse;
      if (data.status === 'pass' || data.status === 'fail') {
        applyResolvedSubmission(targetId, data);
      } else {
        setPendingPollWarning(pendingElapsedSec >= 90 ? 'slow' : null);
      }
    } catch {
      setPendingPollWarning('error');
    } finally {
      setIsRefreshingPending(false);
    }
  };

  // Poll GET /api/submissions/[id] while a Stage 2 GitHub Actions Playwright run is PENDING
  /* eslint-disable react-hooks/set-state-in-effect -- clears the warning when nothing is pending; kept as is (no behaviour change) */
  useEffect(() => {
    if (!pendingSubmissionId) {
      setPendingPollWarning(null);
      return;
    }

    let cancelled = false;
    let consecutiveFailures = 0;
    const startedAtMs = Date.now();
    const MAX_POLL_DURATION_MS = 210_000; // 3.5 minutes client-side guard

    const timerHandle = window.setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - startedAtMs) / 1000);
      setPendingElapsedSec(elapsedSec);
      if (elapsedSec >= 210) {
        setPendingPollWarning('timeout');
      } else if (elapsedSec >= 90) {
        setPendingPollWarning((prev) => (prev === 'error' ? prev : 'slow'));
      }
    }, 1000);

    const pollTimer: { id?: number } = {};

    const pollOnce = async () => {
      if (cancelled) return;
      if (Date.now() - startedAtMs >= MAX_POLL_DURATION_MS) {
        setPendingPollWarning('timeout');
        if (pollTimer.id !== undefined) window.clearInterval(pollTimer.id);
        return;
      }
      try {
        const res = await fetch(`/api/submissions/${encodeURIComponent(pendingSubmissionId)}`, {
          cache: 'no-store',
        });
        if (cancelled) return;
        if (!res.ok) {
          consecutiveFailures += 1;
          if (consecutiveFailures >= 3) {
            setPendingPollWarning('error');
          }
          return;
        }
        consecutiveFailures = 0;
        const data = (await res.json()) as ValidationResponse & { submittedAt?: string };
        if (cancelled) return;

        if (data.status === 'pass' || data.status === 'fail') {
          applyResolvedSubmission(pendingSubmissionId, data);
        }
      } catch {
        consecutiveFailures += 1;
        if (!cancelled && consecutiveFailures >= 3) {
          setPendingPollWarning('error');
        }
      }
    };

    pollTimer.id = window.setInterval(pollOnce, 2500);
    // Initial quick check in case runner finished right before reload
    const initialHandle = window.setTimeout(pollOnce, 1200);

    return () => {
      cancelled = true;
      window.clearInterval(timerHandle);
      if (pollTimer.id !== undefined) window.clearInterval(pollTimer.id);
      window.clearTimeout(initialHandle);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- applyResolvedSubmission is a new function every render; adding it would restart the poll on each render
  }, [pendingSubmissionId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // 1. Initial mount: restore saved draft from localStorage ONCE (unless assignment is already passed)
  const hasRestoredDraftRef = useRef<boolean>(false);
  /* eslint-disable react-hooks/set-state-in-effect -- restores the localStorage draft after mount (not readable during server render) */
  useEffect(() => {
    if (hasRestoredDraftRef.current) return;
    if (typeof window !== 'undefined' && !isMostRecentPassed) {
      hasRestoredDraftRef.current = true;
      const candidateKeys = [
        `qualiadept_draft_mf_${assignment.id}`,
        `qualiadept_draft_mf_mod_${assignment.module}`,
        `qualiadept_draft_${assignment.id}`,
        `qualiadept_draft_mod_${assignment.module}`,
      ];

      let savedDraft: string | null = null;
      for (const key of candidateKeys) {
        const val = localStorage.getItem(key);
        if (val && val.trim().length > 0) {
          savedDraft = val;
          break;
        }
      }

      if (savedDraft && savedDraft.trim().length > 0) {
        try {
          const parsed = JSON.parse(savedDraft);
          if (parsed && typeof parsed === 'object') {
            const draftFiles = parsed.files && typeof parsed.files === 'object' ? parsed.files : parsed;
            const merged = { ...draftFiles };
            if (
              merged['index.html'] &&
              merged['style.css'] &&
              (merged['index.html'].trim().startsWith('/*') || !merged['index.html'].includes('<'))
            ) {
              merged['index.html'] = starterFor(
                assignment.module <= 1
                  ? STARTER_HTML_S1
                  : assignment.module === 2
                    ? STARTER_HTML_S2
                    : assignment.module <= 5
                      ? STARTER_HTML_S3
                      : STARTER_HTML_S6,
                locale
              );
            }
            // Auto-heal empty or rule-less style.css draft (Modules 3–7 web app)
            if (
              assignment.module >= 3 &&
              assignment.module <= 7 &&
              merged['style.css'] &&
              !merged['style.css'].includes('{')
            ) {
              merged['style.css'] = starterFor(assignment.module >= 6 ? STARTER_CSS_S6 : STARTER_CSS_S3, locale);
            }
            // Ensure script src="app.js" is present in Module 3–6 index.html (not Module 7 app.ts or Module 8+)
            if (
              assignment.module >= 3 &&
              assignment.module <= 6 &&
              merged['index.html'] &&
              !merged['index.html'].includes('app.js')
            ) {
              merged['index.html'] = merged['index.html'].replace(
                '</body>',
                '  <script src="app.js"></script>\n</body>'
              );
            }
            const allowedDraftNames = new Set(availableFiles.map((f) => f.name));
            const filteredDraft: Record<string, string> = {};
            for (const [k, v] of Object.entries(merged)) {
              if (allowedDraftNames.has(k) && typeof v === 'string') {
                filteredDraft[k] = v;
              }
            }
            if (Object.keys(filteredDraft).length > 0) {
              filesRef.current = { ...filesRef.current, ...filteredDraft };
              setFiles((prev) => ({ ...prev, ...filteredDraft }));
            }
            return;
          }
        } catch {
          if (!savedDraft.trim().startsWith('/*')) {
            const fallback = { [availableFiles[0].name]: savedDraft };
            filesRef.current = { ...filesRef.current, ...fallback };
            setFiles((prev) => ({ ...prev, ...fallback }));
          }
        }
      }
    }
  }, [assignment.id, assignment.module, isMostRecentPassed, availableFiles, locale]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // 2. Debounced Autosave editor code state changes to localStorage (500ms debounce)
  useEffect(() => {
    if (typeof window !== 'undefined' && Object.keys(files).length > 0 && !isMostRecentPassed) {
      const handler = setTimeout(() => {
        saveDraftLocally(files);
      }, 500);
      return () => clearTimeout(handler);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- saveDraftLocally is a new function every render; adding it would reset the 500 ms autosave timer on each render
  }, [files, isMostRecentPassed, assignment.id, assignment.module]);

  // 3. Cooldown timer for anti-spam (10s countdown)
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // 4. Sync initial most recent submission result to Green Wall
  /* eslint-disable react-hooks/set-state-in-effect -- shows the latest stored result when it changes; kept as is (no behaviour change) */
  useEffect(() => {
    if (mostRecent?.feedbackJSON) {
      try {
        const parsed: ValidationResponse = JSON.parse(mostRecent.feedbackJSON);
        setValidationResult(parsed);
        setActiveRightTab('results');
      } catch {
        // Fallback if parsing fails
      }
    }
  }, [mostRecent]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleActiveFileChange = (newVal: string, targetFileName?: string) => {
    const fileToUpdate = targetFileName || activeFileRef.current;
    filesRef.current[fileToUpdate] = newVal;
    setFiles((prev) => {
      if (prev[fileToUpdate] === newVal) return prev;
      return {
        ...prev,
        [fileToUpdate]: newVal,
      };
    });
  };

  const handleValidation = async () => {
    if (!session?.user) {
      setSubmitError(
        locale === 'ro'
          ? 'Autentificare necesară: conectează-te cu GitHub înainte de a trimite codul.'
          : 'Authentication Required: Please sign in with GitHub before submitting code.'
      );
      return;
    }

    setIsValidating(true);
    setSubmitError(null);

    // Snapshot latest code directly from Monaco editor and models
    const latestFiles = getLatestFilesSnapshot();
    filesRef.current = latestFiles;
    setFiles(latestFiles);
    saveDraftLocally(latestFiles);

    const payloadString = JSON.stringify({ files: latestFiles });
    const htmlCode = latestFiles['index.html'] || latestFiles['sandbox.html'] || latestFiles[activeFile] || '';

    try {
      const endpoint =
        assignment.validationType === 'DYNAMIC'
          ? '/api/validate/dynamic'
          : '/api/validate/static';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          assignmentId: assignment.id,
          codePayload: payloadString,
          files: latestFiles,
          htmlCode,
          locale,
        }),
      });

      if (res.status === 401) {
        saveDraftLocally(payloadString);
        setSubmitError(
          locale === 'ro'
            ? 'Sesiunea ta a expirat. Codul a fost salvat local. Te rugăm să dai refresh și să te reautentifici.'
            : 'Your session has expired. Your code was saved locally. Please refresh the page and sign in again.'
        );
        return;
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(
          errJson.error ||
            (locale === 'ro'
              ? `Serverul de validare a răspuns cu codul de eroare ${res.status}`
              : `Validation server returned error code ${res.status}`)
        );
      }

      const result: ValidationResponse = await res.json();
      setValidationResult(result);
      setActiveRightTab('results');

      const recordId = result.submissionId || `submission-${Date.now()}`;

      // Prepend newly created submission record to history state
      const newRecord: SubmissionRecord = {
        id: recordId,
        codePayload: payloadString,
        status: result.status.toUpperCase(),
        score: result.score,
        feedbackJSON: JSON.stringify(result),
        submittedAt: new Date().toISOString(),
      };

      setSubmissions((prev) => [newRecord, ...prev]);
      setTotalSubmissions((prev) => prev + 1);
      setSelectedHistoryId(newRecord.id);

      if (result.status === 'pending' && result.submissionId) {
        setPendingSubmissionId(result.submissionId);
        setPendingElapsedSec(0);
      } else {
        setPendingSubmissionId(null);
      }

      if (result.status === 'pass') {
        setIsUnlockedForEdit(false);
        removeDraftLocally();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error
          ? err.message
          : locale === 'ro'
            ? 'Eroare de rețea la trimiterea codului.'
            : 'Network error occurred while submitting code.';
      setSubmitError(msg);
    } finally {
      setIsValidating(false);
      setCooldown(2);
    }
  };

  const handleValidateFile = async (targetFile: string) => {
    if (!session?.user) {
      setSubmitError(
        locale === 'ro'
          ? 'Autentificare necesară: conectează-te cu GitHub înainte de a verifica codul.'
          : 'Authentication Required: Please sign in with GitHub before checking code.'
      );
      return;
    }

    setIsValidatingFile(targetFile);
    setSubmitError(null);

    // Snapshot latest code directly from Monaco editor and models
    const latestFiles = getLatestFilesSnapshot();
    filesRef.current = latestFiles;
    setFiles(latestFiles);
    saveDraftLocally(latestFiles);

    const payloadString = JSON.stringify({ files: latestFiles });
    const htmlCode = latestFiles['index.html'] || latestFiles['sandbox.html'] || latestFiles[activeFile] || '';

    try {
      const endpoint =
        assignment.validationType === 'DYNAMIC'
          ? '/api/validate/dynamic'
          : '/api/validate/static';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          assignmentId: assignment.id,
          codePayload: payloadString,
          files: latestFiles,
          htmlCode,
          targetFile,
          locale,
        }),
      });

      if (res.status === 401) {
        saveDraftLocally(payloadString);
        setSubmitError(
          locale === 'ro'
            ? 'Sesiunea ta a expirat. Codul a fost salvat local. Te rugăm să dai refresh și să te reautentifici.'
            : 'Your session has expired. Your code was saved locally. Please refresh the page and sign in again.'
        );
        return;
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(
          errJson.error ||
            (locale === 'ro'
              ? `Serverul de validare a răspuns cu codul de eroare ${res.status}`
              : `Validation server returned error code ${res.status}`)
        );
      }

      const result: ValidationResponse = await res.json();
      setValidationResult(result);
      setActiveRightTab('results');
    } catch (err: unknown) {
      const msg = err instanceof Error
          ? err.message
          : locale === 'ro'
            ? 'Eroare de rețea la verificarea fișierului.'
            : 'Network error occurred while checking file.';
      setSubmitError(msg);
    } finally {
      setIsValidatingFile(null);
    }
  };

  const triggerGitHubSync = async (codeToSync?: string, targetFile?: string) => {
    if (isSyncingGitHub) return;
    setIsSyncingGitHub(true);
    setSyncingTargetFile(targetFile || null);

    const payload = codeToSync || JSON.stringify({ files });
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch('/api/github/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignmentId: assignment.id,
          codePayload: payload,
          targetFile,
          locale,
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setGithubSyncResult({
          success: false,
          error: data.code || (res.status === 504 ? 'SYNC_TIMEOUT' : 'SYNC_FAILED'),
          message:
            (data.code === 'SCOPE_INSUFFICIENT' ? tSync('writeAccessRequired') : '') ||
            data.error ||
            (res.status === 504
              ? locale === 'ro'
                ? 'Sincronizarea cu GitHub a depășit limita de timp. Te rugăm să reîncerci.'
                : 'GitHub sync timed out. Please try again.'
              : tSync('reauthRequired')),
        });
      } else {
        const syncedFiles: string[] = Array.isArray(data.syncedFiles)
          ? data.syncedFiles
          : data.filePath
            ? [data.filePath]
            : [];
        const isUpToDate = Boolean(data.upToDate);
        setGithubSyncResult({
          success: true,
          upToDate: isUpToDate,
          repoUrl: data.repoUrl,
          commitUrl: data.commitUrl,
          filePath: data.filePath,
          syncedFiles,
          message: isUpToDate
            ? locale === 'ro'
              ? '✓ Codul este deja sincronizat pe GitHub — nicio modificare nouă (niciun commit creat).'
              : '✓ Code is already up to date on GitHub — no changes detected (no new commit created).'
            : targetFile
              ? locale === 'ro'
                ? `✓ Fișierul ${targetFile} a fost sincronizat cu succes pe GitHub!`
                : `✓ File ${targetFile} was successfully synced to GitHub!`
              : syncedFiles.length > 1
                ? locale === 'ro'
                  ? `✓ Toate cele ${syncedFiles.length} fișiere au fost sincronizate într-un singur commit atomic pe GitHub!`
                  : `✓ All ${syncedFiles.length} files were synced in a single atomic GitHub commit!`
                : tSync('success'),
        });
      }
    } catch (err: unknown) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      setGithubSyncResult({
        success: false,
        error: isTimeout ? 'SYNC_TIMEOUT' : 'NETWORK_ERROR',
        message: isTimeout
          ? locale === 'ro'
            ? 'Sincronizarea cu GitHub a depășit limita de timp (12s). Te rugăm să reîncerci.'
            : 'GitHub sync timed out after 12s. Please try again.'
          : err instanceof Error
            ? err.message
            : locale === 'ro'
              ? 'Eroare de rețea la sincronizarea cu GitHub.'
              : 'Network error syncing with GitHub.',
      });
    } finally {
      window.clearTimeout(timeoutId);
      setIsSyncingGitHub(false);
      setSyncingTargetFile(null);
    }
  };

  const loadHistorySubmission = (record: SubmissionRecord) => {
    setSelectedHistoryId(record.id);
    const restored = parseInitialFiles(
      record.codePayload,
      assignment.module,
      assignment.validationType,
      null,
      previousPassedPayload,
      locale
    );
    filesRef.current = restored;
    setFiles(restored);

    if (editorRef.current && activeFileRef.current && restored[activeFileRef.current] !== undefined) {
      try {
        editorRef.current.setValue(restored[activeFileRef.current]);
      } catch {
        // Ignore editor setValue error
      }
    }

    try {
      const parsed: ValidationResponse = JSON.parse(record.feedbackJSON);
      setValidationResult(parsed);
    } catch {
      // Ignore parse error
    }
  };

  const currentFileObj = availableFiles.find((f) => f.name === activeFile) || availableFiles[0];
  const activeCode = files[activeFile] || '';

  // Generate complete HTML document for Live Preview sandbox
  const previewScript = files['app.ts']
    ? transpileTsForPreview(files['app.ts'])
    : (files['app.js'] || '');

  const cleanedHtml = (files['index.html'] || files['sandbox.html'] || '')
    .replace(/<!DOCTYPE.*?>/i, '')
    .replace(/<html.*?>/i, '')
    .replace(/<\/html>/i, '')
    .replace(/<head[\s\S]*?<\/head>/i, '')
    .replace(/<body.*?>/i, '')
    .replace(/<\/body>/i, '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');

  const livePreviewHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style${previewNonceAttribute(documentNonce(cspNonce))}>
    ${files['style.css'] || ''}
  </style>
</head>
<body>
  ${previewStyleNonces(cleanedHtml, documentNonce(cspNonce))}
  <script${previewNonceAttribute(documentNonce(cspNonce))}>
    try {
      ${previewScript}
    } catch (err) {
      console.error('QualiAdept sandbox runtime error:', err);
    }
  </script>
</body>
</html>`;

  const isTrainer = session?.user?.role === 'TRAINER';
  // Every "Sync to GitHub" button checks this; /api/github/sync refuses learners before the date anyway.
  const canSyncToGitHub = !githubSyncLockedNotice;
  const localizedFeedback = useMemo(
    () =>
      validationResult
        ? localizeFeedbackItems(validationResult.feedback, assignment.validationRules, locale)
        : [],
    [validationResult, assignment.validationRules, locale]
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-emerald-500 selection:text-zinc-950 flex flex-col">
      {/* Top Header / Brand & Auth Bar */}
      <header className="border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md sticky top-0 z-40 px-4 py-3 sm:px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 text-xs font-mono text-zinc-400 hover:text-emerald-400 transition-colors mr-2">
              <span>{wt.backToDashboard}</span>
            </Link>
            <div className="h-6 w-px bg-zinc-800 hidden sm:block"></div>
            <Link href="/" className="flex items-center gap-2 group hover:opacity-90 transition-opacity">
              <div className="h-8 w-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold text-base shadow-[0_0_15px_rgba(16,185,129,0.2)] group-hover:border-emerald-400/60 transition-colors">
                Q
              </div>
              <span className="font-semibold text-zinc-100 tracking-wide text-sm hidden sm:inline group-hover:text-white transition-colors">QualiAdept</span>
            </Link>
          </div>

          {/* User Profile / Auth Status */}
          <div className="flex items-center gap-3">
            {authStatus === 'loading' ? (
              <div className="h-8 w-32 bg-zinc-900 rounded-full animate-pulse border border-zinc-800"></div>
            ) : session?.user ? (
              <div className="flex items-center gap-3">
                <Link
                  href="/leaderboard"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-900 hover:bg-zinc-800 text-amber-300 border border-amber-800/60 text-xs font-mono font-bold transition-all"
                >
                  <span>{wt.leaderboard}</span>
                </Link>
                {isTrainer && (
                  <Link
                    href="/trainer"
                    className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-950 hover:bg-purple-900 text-purple-200 border border-purple-700 text-xs font-mono font-bold transition-all"
                  >
                    <span>{wt.godMode}</span>
                  </Link>
                )}
                <div className="flex items-center gap-2.5 bg-zinc-900/80 px-3 py-1.5 rounded-full border border-zinc-800">
                  {session.user.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={session.user.image}
                      alt={session.user.name || 'User Avatar'}
                      className="h-6 w-6 rounded-full border border-zinc-700 object-cover"
                    />
                  ) : (
                    <div className="h-6 w-6 rounded-full bg-emerald-600 flex items-center justify-center text-[10px] font-bold text-white">
                      {(session.user.name || 'U').charAt(0)}
                    </div>
                  )}
                  <div className="hidden sm:flex flex-col text-left">
                    <span className="text-xs font-medium text-zinc-200 leading-tight">
                      {session.user.name || 'Student'}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono leading-tight">
                      {session.user.role === 'TRAINER' ? wt.trainerRole : wt.studentRole}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => signOut()}
                  className="text-xs text-zinc-400 hover:text-rose-400 font-mono px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 hover:border-rose-900 transition-colors cursor-pointer"
                >
                  {wt.signOut}
                </button>
              </div>
            ) : (
              <button
                onClick={() => signIn('github')}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs transition-all shadow-md cursor-pointer font-mono"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                </svg>
                {wt.signInWithGithub}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace Container */}
      <main className="max-w-7xl mx-auto w-full flex-1 px-4 py-6 sm:px-8 sm:py-8 flex flex-col gap-6">
        {/* Assignment Hero Header */}
        <section className="bg-zinc-900/60 rounded-2xl border border-zinc-800 p-5 sm:p-6 backdrop-blur-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/5 rounded-full filter blur-3xl pointer-events-none -mr-20 -mt-20"></div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-zinc-800 text-cyan-400 border border-zinc-700">
                  {wt.moduleBadge(assignment.module)}
                </span>
                <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-purple-950/60 text-purple-300 border border-purple-800/60 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-pulse"></span>
                  {assignment.validationType === 'DYNAMIC' ? wt.dynamicValidation : wt.staticValidation}
                </span>
                {isMostRecentPassed && (
                  <span className="text-xs font-mono px-2.5 py-1 rounded-md bg-emerald-950/80 text-emerald-400 border border-emerald-800 flex items-center gap-1 font-semibold">
                    ✓ {wt.moduleCompleted}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-zinc-50 tracking-tight">
                {assignment.title}
              </h1>
              <div
                className="text-zinc-400 text-sm mt-1 max-w-3xl leading-relaxed"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(assignment.description),
                }}
              />
            </div>

            {/* User Session Quick Card */}
            <div className="flex items-center gap-4 bg-zinc-950/70 p-3.5 rounded-xl border border-zinc-800/80 text-xs font-mono self-start md:self-auto">
              <div>
                <span className="text-zinc-400 block text-[10px] uppercase tracking-wider">{wt.submissions}</span>
                <span className="text-emerald-400 font-bold block">{wt.attemptsCount(totalSubmissions)}</span>
              </div>
              <div className="h-8 w-px bg-zinc-800"></div>
              <div>
                <span className="text-zinc-400 block text-[10px] uppercase tracking-wider">{wt.role}</span>
                <span className="text-emerald-400 font-semibold uppercase block">
                  {session?.user?.role === 'TRAINER'
                    ? wt.trainerRole
                    : session?.user?.role
                      ? wt.studentRole
                      : wt.guest}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Passed Status & Resubmit Banner */}
        {isMostRecentPassed && !isUnlockedForEdit && (
          <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-lg">
                ✓
              </div>
              <div>
                <h3 className="text-sm font-bold text-emerald-200">{wt.assignmentPassed}</h3>
                <p className="text-xs text-emerald-400/90 mt-0.5">
                  {wt.assignmentPassedDesc}
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsUnlockedForEdit(true)}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs font-mono transition-all shadow-md cursor-pointer whitespace-nowrap self-stretch sm:self-auto text-center"
            >
              🔓 {wt.editResubmit}
            </button>
          </div>
        )}

        {/* 2-Column Interactive Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Code Editor & Submission History (7 cols) */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {/* Code Editor Window */}
            <div className="bg-zinc-900 rounded-2xl border border-zinc-800 overflow-hidden shadow-2xl flex flex-col">
              {/* Window Bar / Tab Controls */}
              <div className="bg-zinc-950 px-3 py-2.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 overflow-x-auto py-0.5">
                  <div className="flex items-center gap-1.5 mr-2 shrink-0">
                    <span className="h-3 w-3 rounded-full bg-rose-500/80 inline-block"></span>
                    <span className="h-3 w-3 rounded-full bg-amber-500/80 inline-block"></span>
                    <span className="h-3 w-3 rounded-full bg-emerald-500/80 inline-block"></span>
                  </div>

                  {/* Multi-File Tab List */}
                  <div className="flex items-center gap-1 bg-zinc-950 p-0.5 rounded-lg border border-zinc-850">
                    {availableFiles.map((f) => {
                      const isActive = activeFile === f.name;
                      return (
                        <button
                          key={f.name}
                          type="button"
                          onClick={() => setActiveFile(f.name)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono transition-all cursor-pointer ${isActive
                              ? 'bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-sm font-semibold'
                              : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60'
                            }`}
                        >
                          <span>{f.icon}</span>
                          <span>{f.name}</span>
                          {files[f.name] && files[f.name].trim().length > 0 && (
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80 inline-block ml-0.5"></span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Controls: Quick File Check, Reset Code & Live Preview Toggle */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleValidateFile(activeFile)}
                    disabled={isValidating || Boolean(isValidatingFile) || !isUnlockedForEdit}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-bold transition-all cursor-pointer bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-500/50 hover:border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.2)] disabled:opacity-50 disabled:cursor-not-allowed"
                    title={wt.checkFile(activeFile)}
                  >
                    {isValidatingFile === activeFile ? (
                      <>
                        <svg className="animate-spin h-3.5 w-3.5 text-emerald-300" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>{wt.checkingFile(activeFile)}</span>
                      </>
                    ) : (
                      <>
                        <span>⚡ {wt.checkFile(activeFile)}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const fresh = parseInitialFiles(
                        null,
                        assignment.module,
                        assignment.validationType,
                        null,
                        previousPassedPayload,
                        locale
                      );
                      filesRef.current = fresh;
                      setFiles(fresh);
                      if (editorRef.current && activeFileRef.current && fresh[activeFileRef.current] !== undefined) {
                        try {
                          editorRef.current.setValue(fresh[activeFileRef.current]);
                        } catch {
                          // Ignore
                        }
                      }
                      removeDraftLocally();
                      setIsUnlockedForEdit(true);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold transition-all cursor-pointer bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                    title={
                      assignment.module <= 7 && previousPassedPayload
                        ? (locale === 'ro'
                            ? `Resetează și preia codul validat din Sesiunea ${assignment.module - 1}`
                            : `Reset and inherit validated code from Session ${assignment.module - 1}`)
                        : (locale === 'ro'
                            ? 'Resetează fișierele la codul inițial de pornire'
                            : 'Reset files to starter code')
                    }
                  >
                    <span>🔄 {wt.resetCode}</span>
                  </button>

                  {assignment.validationType !== 'DYNAMIC' && availableFiles.some((f) => f.name === 'index.html') && (
                    <button
                      type="button"
                      onClick={() => setShowLivePreview((prev) => !prev)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold transition-all cursor-pointer border ${showLivePreview
                          ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60 shadow-[0_0_12px_rgba(16,185,129,0.25)]'
                          : 'bg-zinc-900 text-zinc-300 hover:text-zinc-100 border-zinc-800 hover:bg-zinc-800'
                        }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${showLivePreview ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'}`}></span>
                      <span>{showLivePreview ? wt.hidePreview : `👁️ ${wt.livePreview}`}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Active Tab Subheader Banner */}
              <div className="bg-zinc-950/60 px-4 py-1.5 border-b border-zinc-800/80 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500">{wt.editingLabel}</span>
                  <span className="text-emerald-400 font-bold">{activeFile}</span>
                  <span className="text-zinc-600">({currentFileObj.language})</span>
                </div>
                <div className="flex items-center gap-3">
                  <span>{wt.projectFiles(availableFiles.length)}</span>
                  <span className="text-zinc-600">•</span>
                  <span>{wt.lines(activeCode.split('\n').length)}</span>
                </div>
              </div>

              {/* VS Code Monaco Editor Window */}
              <div className="relative bg-zinc-950 p-2 sm:p-3 font-mono text-sm w-full max-w-full overflow-hidden border-b border-zinc-800">
                <Editor
                  key={activeFile}
                  path={activeFile}
                  height="460px"
                  language={currentFileObj.language}
                  theme="vs-dark"
                  value={activeCode}
                  onMount={(editor, monaco) => {
                    editorRef.current = editor;
                    monacoRef.current = monaco;
                  }}
                  onChange={(value) => handleActiveFileChange(value || '', activeFile)}
                  loading={
                    <div className="h-[460px] w-full flex flex-col items-center justify-center gap-3 bg-zinc-950 text-zinc-400 font-mono text-xs border border-zinc-800 rounded-xl">
                      <div className="w-8 h-8 rounded-full border-2 border-emerald-500/20 border-t-emerald-400 animate-spin"></div>
                      <span>{locale === 'ro' ? 'Se încarcă editorul VS Code...' : 'Loading VS Code engine...'}</span>
                    </div>
                  }
                  options={{
                    readOnly: !isUnlockedForEdit,
                    minimap: { enabled: false },
                    fontSize: 13,
                    lineNumbers: 'on',
                    scrollBeyondLastLine: false,
                    wordWrap: 'on',
                    automaticLayout: true,
                    tabSize: 2,
                    formatOnPaste: true,
                    contextmenu: true,
                  }}
                />
              </div>

              {/* Sandboxed Live Preview Drawer */}
              {showLivePreview && assignment.validationType !== 'DYNAMIC' && availableFiles.some((f) => f.name === 'index.html') && (
                <div className="bg-zinc-950 border-b border-zinc-800 flex flex-col transition-all">
                  <div className="bg-zinc-900/90 px-4 py-2 border-b border-zinc-800 flex items-center justify-between text-xs font-mono">
                    <div className="flex items-center gap-2 text-zinc-300">
                      <span className="h-2 w-2 rounded-full bg-emerald-400"></span>
                      <span className="font-semibold text-zinc-200">
                        {locale === 'ro' ? 'Previzualizare live a aplicației' : 'Live Application Sandbox Preview'}
                      </span>
                      <span className="text-[10px] text-zinc-500 bg-zinc-950 px-2 py-0.5 rounded border border-zinc-800">
                        {locale === 'ro' ? 'Iframe izolat (HTML + CSS + JS)' : 'Sandboxed Iframe (HTML + CSS + JS)'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewKey((k) => k + 1)}
                      className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-emerald-400 transition-colors cursor-pointer px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800"
                      title={locale === 'ro' ? 'Reîncarcă previzualizarea' : 'Reload sandbox preview'}
                    >
                      <span>{locale === 'ro' ? '🔄 Reîncarcă previzualizarea' : '🔄 Reload Preview'}</span>
                    </button>
                  </div>

                  <div className="p-3 bg-zinc-950">
                    <div className="w-full h-[320px] rounded-xl overflow-hidden border border-zinc-800 bg-white shadow-inner">
                      <iframe
                        key={previewKey}
                        title={locale === 'ro' ? 'Previzualizare aplicație QualiAdept (sandbox)' : 'QualiAdept App Preview Sandbox'}
                        srcDoc={livePreviewHtml}
                        sandbox="allow-scripts allow-forms"
                        className="w-full h-full border-0 bg-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Editor Footer / Submit CTA Bar */}
              <div className="bg-zinc-950/90 px-4 py-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs font-mono text-zinc-400">
                  <span>{wt.activeLabel} <strong className="text-zinc-200">{activeFile}</strong></span>
                  <span>{wt.totalFilesLabel} <strong className="text-emerald-400">{Object.keys(files).length}</strong></span>
                </div>

                {session?.user ? (
                  isUnlockedForEdit ? (
                    <button
                      type="button"
                      onClick={handleValidation}
                      disabled={isValidating || cooldown > 0}
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-zinc-950 font-bold text-sm shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_25px_rgba(16,185,129,0.5)] hover:scale-[1.01] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isValidating ? (
                        <>
                          <svg className="animate-spin h-4 w-4 text-zinc-950" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          <span>{wt.validatingProject}</span>
                        </>
                      ) : cooldown > 0 ? (
                        <span>{wt.pleaseWait(cooldown)}</span>
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span>{wt.submitProject}</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                      {canSyncToGitHub ? (
                        <button
                          type="button"
                          onClick={() => triggerGitHubSync()}
                          disabled={isSyncingGitHub}
                          className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 active:scale-95 text-cyan-300 border border-zinc-700 font-bold text-xs font-mono transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                          title={tSync('syncButton')}
                        >
                          {isSyncingGitHub ? (
                            <>
                              <svg className="animate-spin h-3.5 w-3.5 text-cyan-400" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                              <span>{tSync('syncing')}</span>
                            </>
                          ) : (
                            <>
                              <svg className="w-4 h-4 text-cyan-400" fill="currentColor" viewBox="0 0 24 24">
                                <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                              </svg>
                              <span>{tSync('syncButton')}</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <p
                          role="note"
                          data-testid="github-sync-locked"
                          className="w-full sm:max-w-md text-[11px] leading-relaxed font-mono text-zinc-300"
                        >
                          🔒 {githubSyncLockedNotice}
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsUnlockedForEdit(true)}
                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 active:scale-95 text-emerald-300 border border-zinc-700 font-bold text-xs font-mono transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>🔓 {wt.unlockEditor}</span>
                      </button>
                    </div>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => signIn('github')}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 active:scale-95 text-zinc-100 font-bold text-xs font-mono transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{wt.signInToSubmit}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Live GitHub Sync Progress Card (BUG-10) */}
            {isSyncingGitHub && (
              <div className="p-4 rounded-xl border border-cyan-800/70 bg-cyan-950/30 text-xs font-mono flex items-center gap-3 transition-all animate-pulse">
                <svg className="animate-spin h-5 w-5 text-cyan-400 shrink-0" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-cyan-200">
                    {syncingTargetFile
                      ? wt.syncingFile(syncingTargetFile)
                      : locale === 'ro'
                        ? 'Se creează commit-ul atomic pe GitHub...'
                        : 'Creating atomic commit on GitHub...'}
                  </div>
                  <p className="text-[11px] text-cyan-300/80 mt-0.5">
                    {syncingTargetFile
                      ? locale === 'ro'
                        ? `Sincronizare țintită pentru ${syncingTargetFile}...`
                        : `Targeted sync for ${syncingTargetFile}...`
                      : locale === 'ro'
                        ? `Se împachetează ${Object.keys(files).length} ${Object.keys(files).length === 1 ? 'fișier' : 'fișiere'} într-un singur commit GitHub...`
                        : `Bundling ${Object.keys(files).length} ${Object.keys(files).length === 1 ? 'file' : 'files'} into a single GitHub commit...`}
                  </p>
                </div>
              </div>
            )}

            {/* GitHub Sync Status Card */}
            {!isSyncingGitHub && githubSyncResult && (
              <div
                className={`p-4 rounded-xl border text-xs font-mono flex items-start gap-3 transition-all ${githubSyncResult.success
                    ? githubSyncResult.upToDate
                      ? 'bg-cyan-950/30 border-cyan-800/70 text-cyan-200'
                      : 'bg-emerald-950/40 border-emerald-800/80 text-emerald-200'
                    : 'bg-amber-950/40 border-amber-800/80 text-amber-200'
                  }`}
              >
                <div className="shrink-0 mt-0.5">
                  <svg className="w-5 h-5 text-current" fill="currentColor" viewBox="0 0 24 24">
                    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                  </svg>
                </div>
                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="font-semibold text-zinc-100 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span>
                        {githubSyncResult.success
                          ? locale === 'ro' ? 'Sincronizare automată GitHub' : 'GitHub Auto-Sync'
                          : locale === 'ro' ? 'Notificare sincronizare GitHub' : 'GitHub Sync Notice'}
                      </span>
                      {githubSyncResult.upToDate && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-700/70 font-semibold">
                          {locale === 'ro' ? 'Deja Sincronizat' : 'Up to Date'}
                        </span>
                      )}
                    </span>
                    {(() => {
                      const filesBadgeList =
                        githubSyncResult.syncedFiles && githubSyncResult.syncedFiles.length > 0
                          ? githubSyncResult.syncedFiles
                          : githubSyncResult.filePath
                            ? [githubSyncResult.filePath]
                            : [];
                      if (filesBadgeList.length === 0) return null;
                      return (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {filesBadgeList.map((fPath) => (
                            <span
                              key={fPath}
                              className="text-[10px] text-zinc-300 bg-zinc-900 px-2 py-0.5 rounded border border-zinc-800"
                            >
                              {getWorkspaceFileIcon(fPath.split('/').pop() || fPath)} {fPath}
                            </span>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                  <p className="text-zinc-300 text-[11px] leading-relaxed">
                    {githubSyncResult.message}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {githubSyncResult.commitUrl && (
                      <a
                        href={githubSyncResult.commitUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 underline underline-offset-4 text-[11px]"
                      >
                        <span>🔗 {tSync('viewCommit')}</span>
                        <span>↗</span>
                      </a>
                    )}
                    {githubSyncResult.repoUrl && (
                      <a
                        href={githubSyncResult.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 underline underline-offset-4 text-[11px]"
                      >
                        <span>📁 {tSync('viewRepo')}</span>
                        <span>↗</span>
                      </a>
                    )}
                    {!githubSyncResult.success &&
                      canSyncToGitHub &&
                      githubSyncResult.error !== 'SYNC_NOT_YET_AVAILABLE' &&
                      (githubSyncResult.error === 'SYNC_TIMEOUT' || githubSyncResult.error === 'NETWORK_ERROR' ? (
                        <button
                          type="button"
                          onClick={() => triggerGitHubSync()}
                          className="px-3 py-1 bg-cyan-900/80 hover:bg-cyan-800 text-cyan-100 rounded text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          {locale === 'ro' ? '🔄 Reîncearcă Sincronizarea' : '🔄 Retry Sync'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            // Write access only here, when the learner chooses to sync (sign-in asks for profile + e-mail).
                            signIn('github', { callbackUrl: window.location.href }, { scope: GITHUB_SYNC_SCOPE })
                          }
                          className="px-3 py-1 bg-amber-900/80 hover:bg-amber-800 text-amber-100 rounded text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          {tSync('reauthButton')}
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {/* Validation Error Alert */}
            {submitError && (
              <div className="bg-rose-950/80 border border-rose-800 p-4 rounded-xl text-rose-200 text-sm flex items-start gap-3">
                <svg className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div className="flex-1">
                  <h4 className="font-semibold text-rose-100">{wt.submissionAlert}</h4>
                  <p className="text-xs text-rose-300 mt-1">{submitError}</p>
                </div>
                {(!session?.user || submitError.includes('expirat')) && (
                  <button
                    onClick={() => signIn('github')}
                    className="px-3 py-1 bg-rose-900 hover:bg-rose-800 text-rose-100 rounded text-xs font-mono transition-colors shrink-0"
                  >
                    {wt.signIn}
                  </button>
                )}
              </div>
            )}

            {/* Submission History Section ("Git Commit Log") */}
            <div className="bg-zinc-900 rounded-2xl border border-zinc-800 p-5 shadow-xl flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-md bg-zinc-800 border border-zinc-700 flex items-center justify-center text-cyan-400 text-xs font-mono font-bold">
                    ⌥
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-zinc-100">{wt.submissionHistory}</h3>
                    <p className="text-[11px] text-zinc-400 font-mono">{wt.gitHistoryDesc}</p>
                  </div>
                </div>

                <span className="text-xs font-mono text-zinc-400 bg-zinc-950 px-2.5 py-1 rounded border border-zinc-800">
                  {totalSubmissions > submissions.length
                    ? (locale === 'en'
                        ? `Showing last ${submissions.length} of ${totalSubmissions}`
                        : `Ultimele ${submissions.length} din ${totalSubmissions}`)
                    : wt.attemptsCount(totalSubmissions)}
                </span>
              </div>

              {submissions.length === 0 ? (
                <div className="p-6 text-center border border-dashed border-zinc-800 rounded-xl bg-zinc-950/40 text-xs text-zinc-500 font-mono">
                  {wt.noSubmissions}
                </div>
              ) : (
                <div className="space-y-2">
                  {submissions.map((sub, idx) => {
                    const isSelected = selectedHistoryId === sub.id;
                    const isPass = sub.status === 'PASS';
                    const dateFormatted = new Date(sub.submittedAt).toLocaleString(locale === 'ro' ? 'ro-RO' : 'en-GB', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    });

                    return (
                      <div
                        key={sub.id || idx}
                        onClick={() => loadHistorySubmission(sub)}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all cursor-pointer font-mono text-xs ${isSelected
                            ? 'bg-zinc-800/90 border-cyan-500/60 shadow-[0_0_15px_rgba(6,182,212,0.15)]'
                            : 'bg-zinc-950/60 border-zinc-800/80 hover:bg-zinc-900 hover:border-zinc-700'
                          }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Git Commit Dot Status */}
                          <div
                            className={`h-3 w-3 rounded-full flex-shrink-0 ${isPass ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.6)]' : 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]'
                              }`}
                          ></div>

                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-zinc-200 truncate">
                                {wt.attemptNumber(Math.max(1, totalSubmissions - idx))}
                              </span>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded font-bold ${isPass
                                    ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                    : 'bg-rose-950 text-rose-300 border border-rose-800'
                                  }`}
                              >
                                {sub.status}
                              </span>
                            </div>
                            <span className="text-[11px] text-zinc-400 truncate mt-0.5">
                              {dateFormatted}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 flex-shrink-0">
                          <span className="text-xs font-bold text-zinc-300 bg-zinc-900 px-2 py-1 rounded border border-zinc-800">
                            {sub.score}%
                          </span>
                          <button
                            type="button"
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${isSelected
                                ? 'bg-cyan-500 text-zinc-950'
                                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                              }`}
                          >
                            {isSelected ? wt.activeCode : wt.loadCode}
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {submissions.length < totalSubmissions && (
                    <button
                      type="button"
                      onClick={handleLoadOlderSubmissions}
                      disabled={isLoadingOlderSubmissions}
                      className="w-full mt-2 py-2 px-3 rounded-xl border border-zinc-800 bg-zinc-950/70 hover:bg-zinc-800/80 text-zinc-300 hover:text-zinc-100 text-xs font-mono transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isLoadingOlderSubmissions
                        ? (locale === 'en' ? 'Loading older attempts...' : 'Se încarcă încercările mai vechi...')
                        : (locale === 'en'
                            ? `Load older attempts (${totalSubmissions - submissions.length} more)`
                            : `Încarcă încercări mai vechi (${totalSubmissions - submissions.length} rămase)`)}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Feedback & Requirements UI (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="bg-zinc-900 rounded-2xl border border-zinc-800 p-5 sm:p-6 shadow-xl flex flex-col gap-5 min-h-[500px]">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400"></span>
                    {wt.greenWallTitle}
                  </h2>
                  <p className="text-xs text-zinc-400 font-mono mt-0.5">
                    {assignment.validationType === 'DYNAMIC' || assignment.module >= 9
                      ? wt.playwrightEngine
                      : assignment.module === 7 || assignment.module === 8
                        ? wt.tsOopEngine
                        : wt.domAssertions}
                  </p>
                </div>
                {validationResult && (
                  <span className="text-xs font-mono text-zinc-400 bg-zinc-950 px-2.5 py-1 rounded border border-zinc-800">
                    {wt.responseOk}
                  </span>
                )}
              </div>

              {/* Tab Navigation: [ 📋 Cerințe & Ghid ] | [ ✓ Rezultate Validare ] */}
              <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
                <button
                  type="button"
                  onClick={() => setActiveRightTab('criteria')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeRightTab === 'criteria'
                      ? 'bg-zinc-800 text-emerald-400 border border-emerald-500/40 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                  }`}
                >
                  <span>📋</span>
                  <span>{wt.tabCriteria}</span>
                </button>

                {validationResult && (
                  <button
                    type="button"
                    onClick={() => setActiveRightTab('results')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                      activeRightTab === 'results'
                        ? validationResult.status === 'pass'
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/50 shadow-sm'
                          : 'bg-rose-950/60 text-rose-300 border border-rose-500/50 shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50 border border-transparent'
                    }`}
                  >
                    <span>{validationResult.status === 'pass' ? '✓' : '✕'}</span>
                    <span>
                      {wt.tabResults} ({validationResult.score}%)
                    </span>
                  </button>
                )}
              </div>

              {/* View 1: Cerințe & Ghid (Always accessible!) */}
              {!isValidating && !isValidatingFile && activeRightTab === 'criteria' && (() => {
                const curriculumInfo = getAssignmentCurriculumTask(assignment, locale);
                const grouped = curriculumInfo.criteria.reduce((acc, item) => {
                  if (!acc[item.file]) acc[item.file] = [];
                  acc[item.file].push(item);
                  return acc;
                }, {} as Record<string, typeof curriculumInfo.criteria>);

                // Group latest localized feedback by file to display live pass/fail markers (BUG-14)
                const feedbackByFile = localizedFeedback.reduce((acc, item) => {
                  let fileKey = item.file;
                  if (!fileKey) {
                    if (item.check.includes('[style.css]') || item.check.toLowerCase().includes('style.css')) {
                      fileKey = 'style.css';
                    } else if (item.check.includes('[app.js]') || item.check.toLowerCase().includes('app.js')) {
                      fileKey = 'app.js';
                    } else if (item.check.includes('[app.ts]')) {
                      fileKey = 'app.ts';
                    } else if (item.check.includes('[pom.ts]')) {
                      fileKey = 'pom.ts';
                    } else if (item.check.includes('[playwright.config.ts]')) {
                      fileKey = 'playwright.config.ts';
                    } else if (item.check.includes('[task-tracker.spec.ts]')) {
                      fileKey = 'task-tracker.spec.ts';
                    } else if (item.check.includes('[task-tracker-e2e.spec.ts]')) {
                      fileKey = 'task-tracker-e2e.spec.ts';
                    } else if (item.check.includes('[task-tracker-locators.spec.ts]')) {
                      fileKey = 'task-tracker-locators.spec.ts';
                    } else if (item.check.includes('[task-tracker-assertions.spec.ts]')) {
                      fileKey = 'task-tracker-assertions.spec.ts';
                    } else if (item.check.includes('[TaskTrackerPage.ts]')) {
                      fileKey = 'TaskTrackerPage.ts';
                    } else if (item.check.includes('[task-tracker-pom.spec.ts]')) {
                      fileKey = 'task-tracker-pom.spec.ts';
                    } else if (item.check.includes('[fixtures.ts]')) {
                      fileKey = 'fixtures.ts';
                    } else if (item.check.includes('[tasks.json]')) {
                      fileKey = 'tasks.json';
                    } else if (item.check.includes('[task-tracker-data.spec.ts]')) {
                      fileKey = 'task-tracker-data.spec.ts';
                    } else {
                      fileKey = 'index.html';
                    }
                  }
                  if (!acc[fileKey]) acc[fileKey] = [];
                  acc[fileKey].push(item);
                  return acc;
                }, {} as Record<string, FeedbackItem[]>);

                return (
                  <div className="flex-1 flex flex-col text-left p-4 sm:p-5 border border-zinc-800 rounded-xl bg-zinc-950/40 gap-4 overflow-y-auto max-h-[750px]">
                    {/* Header */}
                    <div className="flex items-center gap-3 pb-3 border-b border-zinc-800/80">
                      <div className="h-9 w-9 rounded-lg bg-zinc-800/80 border border-zinc-700 flex items-center justify-center text-zinc-300 shrink-0">
                        <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-200">{wt.guideHeader}</h3>
                        <p className="text-[11px] text-zinc-400 font-mono">
                          {wt.guideSubhead}
                        </p>
                      </div>
                    </div>

                    {/* Business Task Card */}
                    <div className="bg-zinc-900/70 border border-zinc-800 p-3.5 rounded-lg">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 font-mono uppercase tracking-wider mb-1.5">
                        <span>🎯</span>
                        <span>{wt.businessTask}</span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {curriculumInfo.businessTask}
                      </p>
                      {curriculumInfo.notes && (
                        <div className="mt-2 pt-2 border-t border-zinc-800/80 text-[11px] text-zinc-400 leading-relaxed">
                          <span className="text-amber-400 font-semibold font-mono">💡 {wt.note} </span>
                          {curriculumInfo.notes}
                        </div>
                      )}
                    </div>

                    {/* Acceptance Criteria Checklist (Grouped by file) */}
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                          <span>📋</span>
                          <span>{wt.technicalCriteria}</span>
                        </span>
                        <span className="text-[11px] font-mono text-zinc-400 bg-zinc-900 px-2 py-0.5 rounded border border-zinc-800">
                          {wt.requirementsCount(curriculumInfo.criteria.length)}
                        </span>
                      </div>

                      {Object.entries(grouped).map(([file, items]) => {
                        const fileFeedback = feedbackByFile[file];
                        return (
                          <div key={file} className="bg-zinc-900/60 border border-zinc-800/90 rounded-lg p-3 flex flex-col gap-2">
                            <div className="flex items-center gap-2 pb-1.5 border-b border-zinc-800 text-xs font-mono font-bold text-zinc-300">
                              <span>{getWorkspaceFileIcon(file)}</span>
                              <span className="text-zinc-100">{file}</span>
                              <span className="text-[10px] text-zinc-400 font-normal">({wt.requirementsCount(items.length)})</span>
                            </div>
                            <ul className="space-y-2 text-xs">
                              {items.map((criterion, idx) => {
                                const normalizedTitle = stripFilePrefix(criterion.title, file).toLowerCase();
                                const matchedFeedback =
                                  fileFeedback?.find(
                                    (f) => stripFilePrefix(f.check, file).toLowerCase() === normalizedTitle
                                  ) ?? (fileFeedback && fileFeedback.length === items.length ? fileFeedback[idx] : undefined);

                                const statusMarker = matchedFeedback
                                  ? matchedFeedback.passed
                                    ? { symbol: '✓', className: 'text-emerald-400 font-bold', titleClass: 'text-emerald-200', title: 'PASS' }
                                    : { symbol: '✕', className: 'text-rose-400 font-bold', titleClass: 'text-rose-200', title: 'FAIL' }
                                  : { symbol: '○', className: 'text-zinc-500', titleClass: 'text-zinc-200', title: undefined };

                                return (
                                  <li key={idx} className="flex items-start gap-2 text-zinc-300">
                                    <span
                                      className={`${statusMarker.className} font-mono text-sm leading-none mt-0.5`}
                                      title={statusMarker.title}
                                    >
                                      {statusMarker.symbol}
                                    </span>
                                    <div className="flex-1 text-[11px] leading-snug">
                                      <strong className={statusMarker.titleClass}>{criterion.title}</strong>
                                      {criterion.detail && (
                                        <div className="text-zinc-400 font-mono text-[10px] mt-0.5">{criterion.detail}</div>
                                      )}
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        );
                      })}
                    </div>

                    {/* Bottom Helper Hint */}
                    <div className="text-[11px] text-zinc-400 font-mono bg-zinc-900/40 p-2.5 rounded border border-zinc-800/60 flex items-center gap-2 mt-auto">
                      <span>⚡</span>
                      <span>{wt.bottomTip}</span>
                    </div>
                  </div>
                );
              })()}

              {/* State 2: Validating Loader */}
              {(isValidating || Boolean(isValidatingFile)) && (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 border border-zinc-800 rounded-xl bg-zinc-950/60">
                  <div className="relative mb-4">
                    <div className="w-14 h-14 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin"></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="h-3 w-3 rounded-full bg-emerald-400 animate-ping"></span>
                    </div>
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-200">
                    {isValidatingFile ? wt.checkingFile(isValidatingFile) : wt.parsingTitle}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1 font-mono">
                    {isValidatingFile ? wt.checkingFileSub(isValidatingFile) : wt.evaluatingSub}
                  </p>
                </div>
              )}

              {/* State 3: Rendered Results ("Green Wall") */}
              {activeRightTab === 'results' && validationResult && !isValidating && !isValidatingFile && (() => {
                const groupedFeedback = localizedFeedback.reduce((acc, item) => {
                  let fileKey = item.check.startsWith('[Playwright E2E]')
                    ? 'Playwright E2E (Chromium)'
                    : item.file;
                  if (!fileKey) {
                    if (item.check.includes('[style.css]') || item.check.toLowerCase().includes('style.css') || item.check.toLowerCase().includes('stilizare')) {
                      fileKey = 'style.css';
                    } else if (item.check.includes('[app.js]') || item.check.toLowerCase().includes('app.js') || item.check.toLowerCase().includes('javascript')) {
                      fileKey = 'app.js';
                    } else if (item.check.includes('[app.ts]')) {
                      fileKey = 'app.ts';
                    } else if (item.check.includes('[pom.ts]')) {
                      fileKey = 'pom.ts';
                    } else if (item.check.includes('[playwright.config.ts]')) {
                      fileKey = 'playwright.config.ts';
                    } else if (item.check.includes('[task-tracker.spec.ts]')) {
                      fileKey = 'task-tracker.spec.ts';
                    } else if (item.check.includes('[task-tracker-e2e.spec.ts]')) {
                      fileKey = 'task-tracker-e2e.spec.ts';
                    } else if (item.check.includes('[task-tracker-locators.spec.ts]')) {
                      fileKey = 'task-tracker-locators.spec.ts';
                    } else if (item.check.includes('[task-tracker-assertions.spec.ts]')) {
                      fileKey = 'task-tracker-assertions.spec.ts';
                    } else if (item.check.includes('[TaskTrackerPage.ts]')) {
                      fileKey = 'TaskTrackerPage.ts';
                    } else if (item.check.includes('[task-tracker-pom.spec.ts]')) {
                      fileKey = 'task-tracker-pom.spec.ts';
                    } else if (item.check.includes('[fixtures.ts]')) {
                      fileKey = 'fixtures.ts';
                    } else if (item.check.includes('[tasks.json]')) {
                      fileKey = 'tasks.json';
                    } else if (item.check.includes('[task-tracker-data.spec.ts]')) {
                      fileKey = 'task-tracker-data.spec.ts';
                    } else {
                      fileKey = 'index.html';
                    }
                  }
                  if (!acc[fileKey]) {
                    acc[fileKey] = [];
                  }
                  acc[fileKey].push(item);
                  return acc;
                }, {} as Record<string, FeedbackItem[]>);

                const totalPassed = localizedFeedback.filter((f) => f.passed).length;
                const realFileCount = Object.keys(groupedFeedback).filter((k) => !isVirtualFeedbackGroup(k)).length;
                const evaluatedFileCount = realFileCount > 0 ? realFileCount : Object.keys(groupedFeedback).length;

                return (
                <div className="flex flex-col gap-5">
                  {/* Overall Status Banner */}
                  <div
                    className={`rounded-xl p-5 border shadow-lg transition-all ${validationResult.status === 'pass'
                        ? 'bg-emerald-950/40 border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.15)]'
                        : validationResult.status === 'pending'
                          ? 'bg-amber-950/35 border-amber-500/50 shadow-[0_0_30px_rgba(245,158,11,0.15)]'
                          : 'bg-rose-950/40 border-rose-500/50 shadow-[0_0_30px_rgba(244,63,94,0.15)]'
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className={`h-12 w-12 rounded-xl flex items-center justify-center font-black text-2xl ${validationResult.status === 'pass'
                              ? 'bg-emerald-500 text-zinc-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                              : validationResult.status === 'pending'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'bg-rose-500 text-white shadow-[0_0_15px_rgba(244,63,94,0.4)]'
                            }`}
                        >
                          {validationResult.status === 'pass' ? (
                            '✓'
                          ) : validationResult.status === 'pending' ? (
                            <span className="h-6 w-6 rounded-full border-2 border-amber-400/30 border-t-amber-300 animate-spin" />
                          ) : (
                            '✕'
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-xs font-mono font-bold tracking-wider uppercase px-2 py-0.5 rounded ${validationResult.status === 'pass'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : validationResult.status === 'pending'
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse'
                                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                }`}
                            >
                              {validationResult.isPartial && validationResult.targetFile
                                ? wt.partialCheckBadge(validationResult.targetFile)
                                : validationResult.status === 'pass'
                                  ? wt.statusPass
                                  : validationResult.status === 'pending'
                                    ? (locale === 'en' ? 'STAGE 2 · RUNNING IN CLOUD' : 'ETAPA 2 · RULEAZĂ ÎN CLOUD')
                                    : wt.statusFail}
                            </span>
                          </div>
                          <h3 className="text-xl font-bold text-zinc-50 mt-1">
                            {validationResult.isPartial && validationResult.targetFile
                              ? validationResult.status === 'pass'
                                ? wt.partialPassTitle(validationResult.targetFile)
                                : wt.partialFailTitle(validationResult.targetFile)
                              : validationResult.status === 'pass'
                                ? wt.allChecksPassed
                                : validationResult.status === 'pending'
                                  ? (locale === 'en'
                                      ? `Stage 1 Passed ✓ · Executing Playwright in Chromium (${pendingElapsedSec}s)...`
                                      : `Etapa 1 Trecută ✓ · Rulează Playwright în Chromium (${pendingElapsedSec}s)...`)
                                  : wt.validationFailed}
                          </h3>
                        </div>
                      </div>

                      {/* Score Badge Gauge */}
                      <div className="flex flex-col items-end">
                        <span className="text-3xl font-black font-mono tracking-tight text-zinc-50">
                          {validationResult.status === 'pending' ? '⏳' : `${validationResult.score}%`}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono">
                          {validationResult.status === 'pending'
                            ? (locale === 'en' ? 'Cloud E2E' : 'E2E Cloud')
                            : wt.score}
                        </span>
                      </div>
                    </div>

                    {/* Progress Score Bar */}
                    <div className="mt-4 w-full bg-zinc-950 h-2 rounded-full overflow-hidden p-0.5 border border-zinc-800">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${validationResult.status === 'pass' ? 'bg-emerald-400' : 'bg-rose-500'
                          }`}
                        style={{ width: `${validationResult.score}%` }}
                      ></div>
                    </div>

                    {validationResult.status === 'pending' && (pendingPollWarning || pendingElapsedSec >= 30) && (
                      <div className="mt-3 pt-3 border-t border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-amber-200/90">
                          {pendingPollWarning === 'timeout'
                            ? (locale === 'en'
                                ? 'Automatic polling paused after 3.5 min. Click Refresh to check the final result.'
                                : 'Verificarea automată s-a oprit după 3,5 min. Apasă Reîmprospătează pentru rezultatul final.')
                            : pendingPollWarning === 'error'
                              ? (locale === 'en'
                                  ? 'Temporary connection hiccup while checking cloud status. Still retrying...'
                                  : 'Eroare temporară de conexiune la verificarea statusului. Se reîncearcă...')
                              : pendingPollWarning === 'slow'
                                ? (locale === 'en'
                                    ? 'Still waiting for the Chromium cloud runner (usually finishes in 60–90s)...'
                                    : 'Încă așteptăm runner-ul Chromium din cloud (de obicei durează 60–90s)...')
                                : (locale === 'en'
                                    ? 'Polling cloud runner every 2.5s...'
                                    : 'Verificăm runner-ul din cloud la fiecare 2,5s...')}
                        </span>
                        <button
                          type="button"
                          onClick={handleManualRefreshPending}
                          disabled={isRefreshingPending}
                          className="px-2.5 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 font-semibold transition-colors cursor-pointer disabled:opacity-50 self-end sm:self-auto shrink-0"
                        >
                          {isRefreshingPending
                            ? (locale === 'en' ? 'Checking...' : 'Se verifică...')
                            : (locale === 'en' ? '↻ Refresh status' : '↻ Reîmprospătează statusul')}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Partial Check Notice & Per-File GitHub Sync Banner */}
                  {validationResult.isPartial && (
                    <div className="bg-zinc-950/80 border border-zinc-800 p-3.5 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono text-zinc-400">
                      <div className="flex items-center gap-2">
                        <span className="text-base">⚡</span>
                        <span>
                          {wt.partialNoticePrefix} <strong className="text-zinc-200">{validationResult.targetFile}</strong>. {wt.partialNoticeSuffix}
                        </span>
                      </div>

                      {canSyncToGitHub && validationResult.status === 'pass' && validationResult.targetFile && (
                        <button
                          type="button"
                          onClick={() => triggerGitHubSync(undefined, validationResult.targetFile)}
                          disabled={isSyncingGitHub}
                          className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-cyan-300 border border-cyan-800/60 font-semibold text-xs transition-all font-mono flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 self-end sm:self-auto shadow-sm"
                          title={wt.syncFileToGitHub(validationResult.targetFile)}
                        >
                          {isSyncingGitHub && syncingTargetFile === validationResult.targetFile ? (
                            <>
                              <svg className="animate-spin h-3.5 w-3.5 text-cyan-400" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                              <span>{wt.syncingFile(validationResult.targetFile)}</span>
                            </>
                          ) : (
                            <>
                              <svg className="w-3.5 h-3.5 text-cyan-400" fill="currentColor" viewBox="0 0 24 24">
                                <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                              </svg>
                              <span>🐙 {wt.syncFileToGitHub(validationResult.targetFile)}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Module Unlocked CTA Banner (Only on full submissions) */}
                  {!validationResult.isPartial && validationResult.status === 'pass' && (
                    <div className="bg-emerald-950/60 border border-emerald-500/40 p-4 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                          <span>{wt.modulePassedCongrats}</span>
                        </div>
                        <p className="text-[11px] text-emerald-400/90 mt-0.5">
                          {getNextModuleBannerMessage(nextModule, isTrainer, locale)}
                        </p>
                        {!canSyncToGitHub && (
                          <p role="note" data-testid="github-sync-locked" className="text-[11px] text-emerald-100 mt-1.5">
                            🔒 {githubSyncLockedNotice}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-auto">
                        {canSyncToGitHub && (
                          <button
                            type="button"
                            onClick={() => triggerGitHubSync()}
                            disabled={isSyncingGitHub}
                            className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-cyan-300 border border-cyan-800/60 font-semibold text-xs transition-all font-mono flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            title={wt.syncToGitHub}
                          >
                            {isSyncingGitHub ? (
                              <>
                                <svg className="animate-spin h-3.5 w-3.5 text-cyan-400" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                <span>{wt.syncing}</span>
                              </>
                            ) : (
                              <>
                                <svg className="w-3.5 h-3.5 text-cyan-400" fill="currentColor" viewBox="0 0 24 24">
                                  <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                                </svg>
                                <span>🐙 {wt.syncToGitHub}</span>
                              </>
                            )}
                          </button>
                        )}
                        <Link
                          href="/"
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-semibold text-xs hover:bg-emerald-400 transition-all font-mono shadow-md whitespace-nowrap"
                        >
                          {wt.dashboardBtn}
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* Assertion Breakdown Checklist (Grouped by File) */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between px-1">
                      <h4 className="text-xs font-mono uppercase tracking-wider text-zinc-400 font-semibold">
                        {wt.assertionResults} ({totalPassed}/{localizedFeedback.length})
                      </h4>
                      <span className="text-[11px] font-mono text-zinc-500">
                        {wt.evaluatedAcross(evaluatedFileCount)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-4">
                      {Object.entries(groupedFeedback).map(([fileName, items]) => {
                        const passedCount = items.filter((f) => f.passed).length;
                        const isAllPass = passedCount === items.length;
                        const fileIcon = getWorkspaceFileIcon(fileName);

                        return (
                          <div
                            key={fileName}
                            className="bg-zinc-950/70 border border-zinc-800/90 rounded-xl p-3.5 flex flex-col gap-2.5 shadow-md"
                          >
                            <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
                              <div className="flex items-center gap-2">
                                <span className="text-base">{fileIcon}</span>
                                <span className="font-mono text-xs font-bold text-zinc-200">{fileName}</span>
                                <span
                                  className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${isAllPass
                                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                      : 'bg-amber-950 text-amber-300 border border-amber-800'
                                    }`}
                                >
                                  {wt.passedCountBadge(passedCount, items.length)}
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                {canSyncToGitHub && isAllPass && validationResult.status === 'pass' && !isVirtualFeedbackGroup(fileName) && (
                                  <button
                                    type="button"
                                    onClick={() => triggerGitHubSync(undefined, fileName)}
                                    disabled={isSyncingGitHub}
                                    className="text-[11px] font-mono px-2.5 py-1 rounded transition-all flex items-center gap-1 cursor-pointer bg-zinc-900 hover:bg-zinc-800 text-cyan-300 border border-cyan-800/60 font-semibold disabled:opacity-50"
                                    title={wt.syncFileToGitHub(fileName)}
                                  >
                                    {isSyncingGitHub && syncingTargetFile === fileName ? (
                                      <>
                                        <svg className="animate-spin h-3 w-3 text-cyan-400" fill="none" viewBox="0 0 24 24">
                                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                        </svg>
                                        <span>{wt.syncing}</span>
                                      </>
                                    ) : (
                                      <>
                                        <span>🐙 {wt.syncFileShort(fileName)}</span>
                                      </>
                                    )}
                                  </button>
                                )}

                                {availableFiles.some((f) => f.name === fileName) && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveFile(fileName)}
                                    className={`text-[11px] font-mono px-2.5 py-1 rounded transition-colors flex items-center gap-1 cursor-pointer ${activeFile === fileName
                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold'
                                        : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                                      }`}
                                  >
                                    <span>{activeFile === fileName ? wt.activeEditor : wt.openFile(fileName)}</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="space-y-2">
                              {items.map((item, idx) => (
                                <div
                                  key={idx}
                                  className={`p-3 rounded-lg border flex items-start gap-2.5 transition-all ${item.passed
                                      ? 'bg-emerald-950/20 border-emerald-800/40 text-emerald-100'
                                      : 'bg-rose-950/20 border-rose-800/40 text-rose-100'
                                    }`}
                                >
                                  <div
                                    className={`h-5 w-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 text-[10px] font-bold ${item.passed
                                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                        : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                                      }`}
                                  >
                                    {item.passed ? '✓' : '✕'}
                                  </div>

                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-2">
                                      <h5 className="text-xs font-semibold text-zinc-100 leading-snug">
                                        {stripFilePrefix(item.check, fileName)}
                                      </h5>
                                      <span
                                        className={`text-[9px] font-mono font-medium px-1.5 py-0.5 rounded shrink-0 ${item.passed
                                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                            : 'bg-rose-950 text-rose-300 border border-rose-800'
                                          }`}
                                      >
                                        {item.passed ? 'PASS' : 'FAIL'}
                                      </span>
                                    </div>
                                    {!item.passed && isVirtualFeedbackGroup(fileName) ? (
                                      <pre className="text-[11px] font-mono whitespace-pre-wrap break-words mt-1.5 p-2.5 rounded-md bg-zinc-950/90 border border-rose-900/50 text-rose-200 leading-relaxed overflow-x-auto">
                                        {item.message}
                                      </pre>
                                    ) : (
                                      <p className="text-[11px] mt-1 leading-relaxed text-zinc-300">{item.message}</p>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Collapsible Playwright Execution Logs (Stage 2 Cloud Runner) */}
                  {validationResult.executionLogs && (
                    <details className="bg-zinc-950/70 border border-cyan-900/50 rounded-xl p-3.5 group">
                      <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-mono text-cyan-300 font-semibold">
                        <span>
                          🎭 {locale === 'en' ? 'Playwright Browser Execution Logs' : 'Loguri Execuție Browser Playwright'}
                        </span>
                        <span className="text-[10px] text-zinc-400 group-open:hidden">
                          {locale === 'en' ? 'Expand ▾' : 'Extinde ▾'}
                        </span>
                        <span className="text-[10px] text-zinc-400 hidden group-open:inline">
                          {locale === 'en' ? 'Collapse ▴' : 'Restrânge ▴'}
                        </span>
                      </summary>
                      <pre className="mt-3 bg-zinc-900/90 border border-zinc-800 rounded-lg p-3 text-[11px] font-mono text-zinc-200 leading-relaxed overflow-x-auto max-h-72 whitespace-pre-wrap">
                        <code>{validationResult.executionLogs}</code>
                      </pre>
                    </details>
                  )}
                </div>
                );
              })()}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
