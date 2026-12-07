import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '@/app/api/validate/static/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    assignment: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    submission: {
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/webhook', () => ({
  sendDiscordTriumphNotification: vi.fn().mockResolvedValue(undefined),
}));

const module11Rules = JSON.stringify([
  {
    file: 'task-tracker-locators.spec.ts',
    name: '[task-tracker-locators.spec.ts] 1. Importă test și expect din @playwright/test',
    name_en: '[task-tracker-locators.spec.ts] 1. Import test and expect from @playwright/test',
    check: 'regex',
    pattern: String.raw`import\s*\{(?=[^}]*\btest\b)(?=[^}]*\bexpect\b)[^}]*\}\s*from\s*['"]@playwright\/test['"]`,
    message: 'Cerința 1 eșuată: Importă test și expect din @playwright/test.',
    message_en: 'Requirement 1 failed: Import test and expect from @playwright/test.',
    successMessage: 'test și expect sunt importate corect din @playwright/test.',
    successMessage_en: 'test and expect are correctly imported from @playwright/test.',
    diagnostics: [
      {
        pattern: String.raw`import\s*\{[^}]*\btest\b[^}]*\}\s*from\s*['"]@playwright\/test['"]`,
        message: "Ai importat test, dar lipsește expect din '@playwright/test' (import { test, expect } from '@playwright/test').",
        message_en: "You imported test, but expect is missing from '@playwright/test' (import { test, expect } from '@playwright/test').",
      },
    ],
  },
  {
    file: 'task-tracker-locators.spec.ts',
    name: "[task-tracker-locators.spec.ts] 2. Grupează testele într-un test.describe('<titlu descriptiv>', () => { ... })",
    name_en: "[task-tracker-locators.spec.ts] 2. Group all tests inside test.describe('<descriptive title>', () => { ... })",
    check: 'regex',
    pattern: String.raw`\btest\.describe\(\s*(['"\x60])[^'"\x60]{3,}\1\s*,\s*(?:\{[^}]*\}\s*,\s*)?\(\s*\)\s*=>\s*\{`,
    message: "Cerința 2 eșuată: Grupează toate testele într-un test.describe('<titlu descriptiv>', () => { ... }) cu un titlu de minimum 3 caractere.",
    message_en: "Requirement 2 failed: Group all tests inside test.describe('<descriptive title>', () => { ... }) with a title of at least 3 characters.",
    successMessage: 'Suita este grupată corect într-un bloc test.describe cu titlu descriptiv.',
    successMessage_en: 'The suite is properly grouped inside a test.describe block with a descriptive title.',
  },
  {
    file: 'task-tracker-locators.spec.ts',
    name: "[task-tracker-locators.spec.ts] 3. test.beforeEach cu addLocatorHandler, goto('/') și getByRole('listitem')",
    name_en: "[task-tracker-locators.spec.ts] 3. test.beforeEach with addLocatorHandler, goto('/'), and getByRole('listitem')",
    check: 'regex',
    pattern: String.raw`test\.beforeEach\(\s*async\s*\(\s*\{[^}]*\bpage\b[^}]*\}\s*\)\s*=>\s*\{(?=(?:(?!\btest\()[\s\S])*?\baddLocatorHandler\s*\()(?=(?:(?!\btest\()[\s\S])*?await\s+page\.goto\(\s*['"\x60]\/['"\x60]\s*\))(?=(?:(?!\btest\()[\s\S])*?getByRole\(\s*['"]listitem['"]\s*\))`,
    message: "Cerința 3 eșuată: Adaugă un test.beforeEach(async ({ page }) => { ... }) care înregistrează page.addLocatorHandler(...), navighează relativ cu await page.goto('/') și confirmă cele 5 rânduri inițiale cu page.getByRole('listitem').",
    message_en: "Requirement 3 failed: Add a test.beforeEach(async ({ page }) => { ... }) that registers page.addLocatorHandler(...), navigates relatively with await page.goto('/'), and confirms the 5 initial rows with page.getByRole('listitem').",
    successMessage: "Hook-ul test.beforeEach înregistrează addLocatorHandler, navighează cu await page.goto('/') și așteaptă rândurile cu getByRole('listitem').",
    successMessage_en: "The test.beforeEach hook registers addLocatorHandler, navigates via await page.goto('/'), and waits for rows using getByRole('listitem').",
    diagnostics: [
      {
        pattern: String.raw`test\.beforeEach\([\s\S]*?page\.goto\(\s*['"\x60]https?:\/\/`,
        message: "Ai folosit un URL absolut în test.beforeEach — înlocuiește-l cu navigare relativă await page.goto('/').",
        message_en: "An absolute URL was used inside test.beforeEach — replace it with relative navigation await page.goto('/').",
      },
      {
        pattern: String.raw`test\.beforeEach\(\s*async\s*\(\s*\{[^}]*\bpage\b[^}]*\}\s*\)\s*=>\s*\{(?=(?:(?!\btest\()[\s\S])*?\baddLocatorHandler\s*\()(?=(?:(?!\btest\()[\s\S])*?await\s+page\.goto\(\s*['"\x60]\/['"\x60]\s*\))`,
        message: "Hook-ul test.beforeEach are addLocatorHandler și goto('/'), dar lipsește așteptarea deterministă a celor 5 rânduri cu page.getByRole('listitem').",
        message_en: "test.beforeEach has addLocatorHandler and goto('/'), but is missing deterministic waiting for the 5 rows using page.getByRole('listitem').",
      },
    ],
  },
  {
    file: 'task-tracker-locators.spec.ts',
    name: "[task-tracker-locators.spec.ts] 4. Locatori semantici pentru formular (getByPlaceholder / textbox și getByLabel('Prioritate') / combobox)",
    name_en: "[task-tracker-locators.spec.ts] 4. Semantic form locators (getByPlaceholder / textbox and getByLabel('Prioritate') / combobox)",
    check: 'regex',
    pattern: String.raw`^(?![\s\S]*getByTestId\(\s*['"](?:input-task-name|select-task-priority|submit-task-btn)['"]\s*\))(?=[\s\S]*(?:getByPlaceholder\(|getByRole\(\s*['"]textbox['"]))(?=[\s\S]*(?:getByLabel\(\s*['"\x60]Prioritate['"\x60]|getByRole\(\s*['"]combobox['"]))`,
    message: "Cerința 4 eșuată: Folosește getByPlaceholder(...) (sau getByRole('textbox')) pentru numele task-ului și getByLabel('Prioritate') (sau getByRole('combobox')) pentru select-ul de prioritate.",
    message_en: "Requirement 4 failed: Use getByPlaceholder(...) (or getByRole('textbox')) for the task name and getByLabel('Prioritate') (or getByRole('combobox')) for the priority dropdown.",
    successMessage: 'Locatorii semantici pentru câmpul de text și select-ul de prioritate sunt implementați corect.',
    successMessage_en: 'Semantic locators for the task input and priority dropdown are properly implemented.',
    diagnostics: [
      {
        pattern: String.raw`getByTestId\(\s*['"](?:input-task-name|select-task-priority|submit-task-btn)['"]\s*\)`,
        message: "Ai folosit getByTestId pentru formular — în Modulul 11 trebuie să folosești locatori semantici orientați spre utilizator: getByPlaceholder(...) și getByLabel('Prioritate', { exact: true }).",
        message_en: "You used getByTestId for the form — in Module 11 you must use user-facing semantic locators: getByPlaceholder(...) and getByLabel('Prioritate', { exact: true }).",
      },
    ],
  },
  {
    file: 'task-tracker-locators.spec.ts',
    name: "[task-tracker-locators.spec.ts] 5. Buton Salvează cu getByRole('button') + toBeDisabled() și toBeEnabled()",
    name_en: "[task-tracker-locators.spec.ts] 5. Save button with getByRole('button') + toBeDisabled() and toBeEnabled()",
    check: 'regex',
    pattern: String.raw`^(?=[\s\S]*getByRole\(\s*['"]button['"]\s*,\s*\{[^}]*name\s*:\s*(?:['"\x60]Salveaz[aă]['"\x60]|\/Salveaz[aă]\/i?)[^}]*\})(?=[\s\S]*\.toBeDisabled\(\s*\))(?=[\s\S]*\.toBeEnabled\(\s*\))`,
    message: "Cerința 5 eșuată: Localizează butonul de salvare cu getByRole('button', { name: 'Salvează', exact: true }) (sau /Salvează/i) și verifică stările .toBeDisabled() și .toBeEnabled().",
    message_en: "Requirement 5 failed: Locate the save button using getByRole('button', { name: 'Salvează', exact: true }) (or /Salvează/i) and assert .toBeDisabled() and .toBeEnabled().",
    successMessage: "Butonul Salvează este localizat semantic cu getByRole('button') și verificat cu toBeDisabled() / toBeEnabled().",
    successMessage_en: "The Salvează button is semantically located via getByRole('button') and asserted with toBeDisabled() / toBeEnabled().",
  },
  {
    file: 'task-tracker-locators.spec.ts',
    name: "[task-tracker-locators.spec.ts] 6. Filtrare semantică cu getByRole('listitem').filter({ hasText }) și verificare prioritate 'Ridicată'",
    name_en: "[task-tracker-locators.spec.ts] 6. Semantic row filtering with getByRole('listitem').filter({ hasText }) and 'Ridicată' priority check",
    check: 'regex',
    pattern: String.raw`^(?=[\s\S]*getByRole\(\s*['"]listitem['"]\s*\)[\s\S]*?\.filter\(\s*\{[^}]*\bhasText\b)(?=[\s\S]*(?:getByText\(\s*(?:['"\x60]Ridicat[aă]['"\x60]|\/Ridicat[aă]\/i?)|toContainText\(\s*['"\x60]Ridicat[aă]['"\x60]))`,
    message: "Cerința 6 eșuată: Localizează rândul cu page.getByRole('listitem').filter({ hasText: ... }) și verifică eticheta de prioritate ('Ridicată') cu getByText(...) sau toContainText(...).",
    message_en: "Requirement 6 failed: Locate the row with page.getByRole('listitem').filter({ hasText: ... }) and verify the 'Ridicată' priority badge via getByText(...) or toContainText(...).",
    successMessage: "Filtrarea semantică .filter({ hasText }) pe getByRole('listitem') și verificarea etichetei 'Ridicată' sunt implementate corect.",
    successMessage_en: "Semantic .filter({ hasText }) on getByRole('listitem') and 'Ridicată' badge verification are properly implemented.",
  },
  {
    file: 'task-tracker-locators.spec.ts',
    name: "[task-tracker-locators.spec.ts] 7. Checkbox semantic cu getByRole('checkbox'): check() + toBeChecked(), apoi uncheck() + not.toBeChecked()",
    name_en: "[task-tracker-locators.spec.ts] 7. Semantic checkbox with getByRole('checkbox'): check() + toBeChecked(), then uncheck() + not.toBeChecked()",
    check: 'regex',
    pattern: String.raw`^(?=[\s\S]*getByRole\(\s*['"]checkbox['"])(?=[\s\S]*\.(?:check\(\s*\)|setChecked\(\s*true\s*\)))(?=[\s\S]*\.toBeChecked\(\s*\))(?=[\s\S]*\.(?:uncheck\(\s*\)|setChecked\(\s*false\s*\)))(?=[\s\S]*(?:\.not\.toBeChecked\(\s*\)|\.toBeChecked\(\s*\{\s*checked\s*:\s*false\s*\}\s*\)))`,
    message: "Cerința 7 eșuată: Folosește getByRole('checkbox', ...) cu .check() + .toBeChecked(), apoi .uncheck() + .not.toBeChecked().",
    message_en: "Requirement 7 failed: Use getByRole('checkbox', ...) with .check() + .toBeChecked(), then .uncheck() + .not.toBeChecked().",
    successMessage: "Checkbox-ul semantic getByRole('checkbox') și ciclul complet check()/uncheck() sunt implementate corect.",
    successMessage_en: "Semantic getByRole('checkbox') and the full check()/uncheck() cycle are properly implemented.",
    diagnostics: [
      {
        pattern: String.raw`getByTestId\(\s*['"\x60]checkbox-task-`,
        message: "Ai folosit getByTestId('checkbox-task-...') — în Modulul 11 trebuie să folosești getByRole('checkbox') (direct cu { name } sau prin chaining pe rândul filtrat).",
        message_en: "You used getByTestId('checkbox-task-...') — in Module 11 you must use getByRole('checkbox') (directly with { name } or chained on the filtered row).",
      },
    ],
  },
  {
    file: 'task-tracker-locators.spec.ts',
    name: "[task-tracker-locators.spec.ts] 8. Ștergere task dinamic prin chaining (.filter({ hasText }) + getByRole('button', { name: 'Șterge' }))",
    name_en: "[task-tracker-locators.spec.ts] 8. Dynamic task deletion via chaining (.filter({ hasText }) + getByRole('button', { name: 'Șterge' }))",
    check: 'regex',
    pattern: String.raw`^(?=[\s\S]*getByRole\(\s*['"]listitem['"]\s*\)[\s\S]*?\.filter\(\s*\{[^}]*\bhasText\b)(?=[\s\S]*\.getByRole\(\s*['"]button['"]\s*,\s*\{[^}]*name\s*:\s*(?:['"\x60][ȘŞ]terge['"\x60]|\/[ȘŞ]terge\/i?)[^}]*\}[\s\S]*?\.click\()(?=[\s\S]*(?:\.toHaveCount\(\s*0\s*\)|\.not\.toBeAttached\(|\.toBeHidden\(|\.not\.toBeVisible\())`,
    message: "Cerința 8 eșuată: Izolează rândul task-ului creat cu getByRole('listitem').filter({ hasText: ... }), apasă .getByRole('button', { name: 'Șterge' }).click() prin chaining și confirmă dispariția (toHaveCount(0), not.toBeAttached(), toBeHidden() sau not.toBeVisible()).",
    message_en: "Requirement 8 failed: Isolate the created task row with getByRole('listitem').filter({ hasText: ... }), click .getByRole('button', { name: 'Șterge' }).click() via chaining, and verify removal (toHaveCount(0), not.toBeAttached(), toBeHidden(), or not.toBeVisible()).",
    successMessage: "Ștergerea dinamică prin chaining pe rândul filtrat și asertarea eliminării sunt implementate corect.",
    successMessage_en: "Dynamic deletion via chaining on the filtered row and removal assertion are properly implemented.",
  },
  {
    file: 'task-tracker-locators.spec.ts',
    name: '[task-tracker-locators.spec.ts] 9. Minimum 3 teste izolate cu titluri descriptive și fixture-ul { page }',
    name_en: '[task-tracker-locators.spec.ts] 9. At least 3 isolated tests with descriptive titles and the { page } fixture',
    check: 'regex',
    pattern: String.raw`(?:[\s\S]*?\btest\(\s*(['"\x60])(?!test\1)[^'"\x60]{8,}\1\s*,\s*(?:\{[^}]*\}\s*,\s*)?async\s*\(\s*\{[^}]*\bpage\b[^}]*\}\s*\)\s*=>){3}`,
    message: "Cerința 9 eșuată: Suita trebuie să conțină cel puțin 3 teste test('...', async ({ page }) => { ... }) cu titluri descriptive de minim 8 caractere (nu 'test').",
    message_en: "Requirement 9 failed: The suite must contain at least 3 tests test('...', async ({ page }) => { ... }) with descriptive titles of at least 8 characters (not 'test').",
    successMessage: 'Suita are cel puțin 3 teste izolate cu titluri descriptive și fixture-ul { page }.',
    successMessage_en: 'The suite defines at least 3 isolated tests with descriptive titles and the { page } fixture.',
  },
  {
    file: 'task-tracker-locators.spec.ts',
    name: '[task-tracker-locators.spec.ts] 10. Zero Fragile Selectors & Clean Code Policy (fără XPath, CSS .locator, .nth(), waitForTimeout, pause, force, URL absolut, expect(await))',
    name_en: '[task-tracker-locators.spec.ts] 10. Zero Fragile Selectors & Clean Code Policy (no XPath, CSS .locator, .nth(), waitForTimeout, pause, force, absolute URL, expect(await))',
    check: 'regexInverted',
    includeComments: true,
    collectAllDiagnostics: true,
    pattern: String.raw`\.locator\(\s*['"\x60]\/\/|\bxpath=|\bcss=|\.locator\(\s*['"\x60][.#]|\.locator\(\s*['"\x60](?:div|ul|li|span|button|input)\b|\.nth\(|getByTestId\(\s*['"](?:input-task-name|select-task-priority|submit-task-btn|checkbox-task-|delete-btn-|task-list)|\bpage\.pause\s*\(|\.pause\s*\(\s*\)|\bwaitForTimeout\s*\(|\bforce\s*:\s*true\b|\.goto\(\s*['"\x60]https?:\/\/|expect\(\s*await\b`,
    message: 'Cerința 10 eșuată (Zero Fragile Selectors & Clean Code): Elimină oriunde din fișier (inclusiv din comentarii TODO) selectoarele XPath/CSS în .locator(), .nth(), waitForTimeout(), page.pause(), { force: true }, URL-urile absolute în goto() și expect(await ...).',
    message_en: 'Requirement 10 failed (Zero Fragile Selectors & Clean Code): Remove everywhere in the file (including TODO comments) XPath/CSS .locator() selectors, .nth(), waitForTimeout(), page.pause(), { force: true }, absolute URLs in goto(), and expect(await ...).',
    successMessage: 'Politica Zero Fragile Selectors & Clean Code este respectată integral.',
    successMessage_en: 'Zero Fragile Selectors & Clean Code Policy fully respected.',
    diagnostics: [
      {
        pattern: String.raw`\.locator\(\s*['"\x60]\/\/|\bxpath=|\bcss=`,
        message: 'Selector XPath/CSS explicit detectat (.locator("//...") / xpath= / css=) — șterge-l complet (inclusiv din comentarii) și folosește locatori semantici.',
        message_en: 'XPath or explicit CSS selector detected (.locator("//...") / xpath= / css=) — remove it completely (including from comments) and use semantic locators.',
      },
      {
        pattern: String.raw`\.locator\(\s*['"\x60][.#]|\.locator\(\s*['"\x60](?:div|ul|li|span|button|input)\b`,
        message: 'Selector CSS fragil detectat în .locator(...) — înlocuiește clasele/ID-urile/tag-urile HTML cu getByRole, getByPlaceholder, getByLabel sau getByText.',
        message_en: 'Fragile CSS selector detected in .locator(...) — replace classes/IDs/HTML tags with getByRole, getByPlaceholder, getByLabel, or getByText.',
      },
      {
        pattern: String.raw`\.nth\(`,
        message: 'Index pozițional .nth() detectat — înlocuiește-l cu filtrare semantică .filter({ hasText: ... }).',
        message_en: 'Positional .nth() index detected — replace it with semantic filtering .filter({ hasText: ... }).',
      },
      {
        pattern: String.raw`getByTestId\(\s*['"](?:input-task-name|select-task-priority|submit-task-btn|checkbox-task-|delete-btn-|task-list)`,
        message: 'Ai folosit getByTestId pentru formular, listă, checkbox sau buton de ștergere — folosește locatori semantici (getByPlaceholder, getByLabel, getByRole).',
        message_en: 'getByTestId used for form, list, checkbox, or delete button — use semantic locators (getByPlaceholder, getByLabel, getByRole).',
      },
      {
        pattern: String.raw`\bwaitForTimeout\s*\(`,
        message: 'Zero Hard-Wait Policy încălcată: elimină waitForTimeout() și bazează-te pe auto-waiting + web-first assertions.',
        message_en: 'Zero Hard-Wait Policy violated: remove waitForTimeout() and rely on built-in auto-waiting and web-first assertions.',
      },
    ],
  },
]);

const validSolutionSpec = `import { test, expect } from '@playwright/test';

test.describe('Task Tracker – Locatori semantici și filtrare (M11)', () => {
  test.beforeEach(async ({ page }) => {
    const promo = page.getByRole('button', { name: 'Nu, mulțumesc' });
    await page.addLocatorHandler(promo, async (buton) => {
      await buton.click();
    });
    await page.goto('/');
    await expect(page.getByRole('listitem')).toHaveCount(5);
  });

  test('creează un task urgent cu locatori semantici', async ({ page }) => {
    const input = page.getByPlaceholder('ex: Testare validare login...');
    const prioritate = page.getByLabel('Prioritate', { exact: true });
    const salveaza = page.getByRole('button', {
      name: 'Salvează',
      exact: true,
    });

    await expect(salveaza).toBeDisabled();
    await input.fill('Audit locatori semantici');
    await prioritate.selectOption('high');
    await expect(salveaza).toBeEnabled();
    await salveaza.click();

    const randNou = page.getByRole('listitem')
      .filter({ hasText: 'Audit locatori semantici' });
    await expect(randNou).toBeVisible();
    await expect(randNou.getByText('Ridicată')).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveCount(6);
  });

  test('bifează și debifează un task prin checkbox', async ({ page }) => {
    const rand = page.getByRole('listitem')
      .filter({ hasText: 'delectus aut autem' });
    const bifa = rand.getByRole('checkbox');

    await bifa.check();
    await expect(bifa).toBeChecked();
    await bifa.uncheck();
    await expect(bifa).not.toBeChecked();
  });

  test('creează și șterge un task cu ID dinamic', async ({ page }) => {
    const numeTask = 'Task temporar de șters';
    await page.getByPlaceholder('ex: Testare validare login...').fill(numeTask);
    await page.getByRole('button', { name: 'Salvează', exact: true }).click();

    const rand = page.getByRole('listitem').filter({ hasText: numeTask });
    await expect(rand).toBeVisible();

    await rand.getByRole('button', { name: 'Șterge' }).click();
    await expect(rand).toHaveCount(0);
    await expect(page.getByRole('listitem')).toHaveCount(5);
  });
});
`;

function createValidateRequest(files: Record<string, string>, locale = 'ro') {
  return new NextRequest('http://localhost:3000/api/validate/static', {
    method: 'POST',
    body: JSON.stringify({
      assignmentId: 'assignment-m11-id',
      files,
      locale,
    }),
  });
}

describe('Module 11 Validation Rules (Locator Philosophy)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getAuthSession as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { id: 'student-1', email: 'student@qualiadept.eu', name: 'Student QA' },
    });
    (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'student-1',
      isEnrolled: true,
      role: 'STUDENT',
    });
    (prisma.submission.findMany as ReturnType<typeof vi.fn>) = vi.fn().mockResolvedValue([
      { assignment: { module: 10 } },
    ]);
    (prisma.assignment.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'assignment-m11-id',
      module: 11,
      title: 'Sesiunea 11: Filosofia Localizatorilor',
      validationType: 'STATIC',
      validationRules: module11Rules,
    });
    (prisma.submission.create as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'sub-m11-1',
      status: 'PASS',
      score: 100,
    });
  });

  it('passes 100% for the official S11 reference solution', async () => {
    const res = await POST(createValidateRequest({ 'task-tracker-locators.spec.ts': validSolutionSpec }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.status).toBe('pass');
    expect(data.score).toBe(100);
    expect(data.feedback).toHaveLength(10);
    expect(data.feedback.every((f: { passed: boolean }) => f.passed)).toBe(true);
  });

  it('flags XPath, CSS selectors, .nth(), waitForTimeout, and generic test title in starter code (DEF-07)', async () => {
    const starterSpec = `import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1000);
  await page.locator('//input[@id="task-name"]').fill('Audit locatori semantici');
  await page.locator('#task-priority').selectOption('high');
  await page.locator('.input-group button').click();
  const randNou = page.locator('.task-item').nth(5);
  await expect(randNou).toBeVisible();
});`;

    const res = await POST(createValidateRequest({ 'task-tracker-locators.spec.ts': starterSpec }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.status).toBe('fail');
    expect(data.score).toBeLessThan(100);
    const rule10 = data.feedback.find((f: { ruleIndex: number }) => f.ruleIndex === 9);
    expect(rule10.passed).toBe(false);
    expect(rule10.message).toContain('XPath');
    expect(rule10.message).toContain('Selector CSS fragil');
    expect(rule10.message).toContain('.nth()');
    expect(rule10.message).toContain('waitForTimeout()');
  });

  it('flags forgotten TODO comments containing forbidden .locator() or .nth() patterns', async () => {
    const specWithTodoComment = `${validSolutionSpec}
// TODO 6: fără .locator('.task-item') și fără .nth().
`;
    const res = await POST(createValidateRequest({ 'task-tracker-locators.spec.ts': specWithTodoComment }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.status).toBe('fail');
    expect(data.score).toBe(90);
    const rule10 = data.feedback.find((f: { ruleIndex: number }) => f.ruleIndex === 9);
    expect(rule10.passed).toBe(false);
    expect(rule10.message).toContain('Selector CSS fragil');
  });

  it('flags getByTestId usage even in a single test while other tests use getByPlaceholder (DEF-02)', async () => {
    const testIdInTest1Only = validSolutionSpec
      .replace("const input = page.getByPlaceholder('ex: Testare validare login...');", "const input = page.getByTestId('input-task-name');")
      .replace("rand.getByRole('checkbox')", "page.getByTestId('checkbox-task-1')");

    const res = await POST(createValidateRequest({ 'task-tracker-locators.spec.ts': testIdInTest1Only }));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.status).toBe('fail');
    const rule4 = data.feedback.find((f: { ruleIndex: number }) => f.ruleIndex === 3);
    const rule7 = data.feedback.find((f: { ruleIndex: number }) => f.ruleIndex === 6);
    expect(rule4.passed).toBe(false);
    expect(rule4.message).toContain('getByTestId');
    expect(rule7.passed).toBe(false);
    expect(rule7.message).toContain('checkbox-task-');
  });

  it('returns localized English feedback when locale is en', async () => {
    const res = await POST(createValidateRequest({ 'task-tracker-locators.spec.ts': validSolutionSpec }, 'en'));
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.status).toBe('pass');
    expect(data.score).toBe(100);
    expect(data.feedback[0].check).toContain('Import test and expect from @playwright/test');
    expect(data.feedback[9].message).toContain('Zero Fragile Selectors & Clean Code Policy fully respected.');
  });
});
