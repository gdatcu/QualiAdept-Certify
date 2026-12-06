import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface CurriculumItem {
  moduleNumber: number;
  title: string;
  description: string;
  validationType: 'STATIC' | 'DYNAMIC';
  isPublished: boolean;
  unlockDate: Date;
  validationRules: string;
}

const curriculum: CurriculumItem[] = [
  {
    moduleNumber: 0,
    title: 'Sesiunea 0: Pregătire & Practică Platformă (Sandbox)',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-08-01T00:00:00Z'),
    description:
      'Modul de acomodare cu platforma QualiAdept. Testează editorul Monaco, verifică aserțiunile automate în timp real și trimite primul tău layout HTML pentru a te familiariza cu fluxul de validare înainte de începerea cursului.',
    validationRules: JSON.stringify([
      { type: 'tag', value: 'main', message: 'Tag-ul semantic <main> este prezent.' },
      { type: 'attr', value: 'id="practice-section"', message: 'Elementul cu id="practice-section" este prezent.' },
      { type: 'attr', value: 'data-testid="submit-btn"', message: 'Butonul cu data-testid="submit-btn" este prezent.' },
    ]),
  },
  {
    moduleNumber: 1,
    title: 'Sesiunea 1: HTML & Structura DOM',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-09-17T00:00:00Z'),
    description:
      'Construiește structura HTML (Boilerplate) cu tag-uri semantice și atribute data-testid pentru Task Tracker.',
    validationRules: JSON.stringify([
      { type: 'tag', value: 'form', message: 'Form tag is missing' },
      { type: 'attr', value: 'data-testid', message: 'Test IDs are missing' },
    ]),
  },
  {
    moduleNumber: 2,
    title: 'Sesiunea 2: CSS & DOM Selectors',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-09-24T00:00:00Z'),
    description:
      'Transformă scheletul Task Tracker-ului într-o aplicație structurată cu fișier CSS extern, navbar flexibil, rânduri tabel structurate și butoane dinamice cu stare disabled.',
    validationRules: JSON.stringify([
      {
        file: 'index.html',
        name: '[index.html] Conectare style.css în <head>',
        selector: "head link[rel='stylesheet'], link[rel='stylesheet']",
        check: 'attributeRegex',
        attrName: 'href',
        pattern: '^(?:\\.\\/)?style\\.css$',
        message: 'Cerința 1 eșuată: Nu am găsit fișierul CSS extern conectat corect în <head> (ex: <link rel="stylesheet" href="style.css">).',
      },
      {
        file: 'index.html',
        name: '[index.html] Clasa navbar pe elementul <nav>',
        selector: 'header nav',
        check: 'hasClass',
        expected: 'navbar',
        message: "Cerința 2 eșuată: Tag-ul <nav> din <header> nu are clasa 'navbar'.",
      },
      {
        file: 'index.html',
        name: '[index.html] Element logo (#logo) în navbar',
        selector: 'header nav #logo, nav #logo',
        check: 'exists',
        message: "Cerința 2 eșuată: Nu am găsit un element cu id-ul 'logo' în interiorul barei de navigație.",
      },
      {
        file: 'index.html',
        name: '[index.html] Buton login cu data-testid="btn-login"',
        selector: "header nav [data-testid='btn-login'], nav [data-testid='btn-login']",
        check: 'exists',
        message: "Cerința 2 eșuată: Lipsește butonul de login cu data-testid='btn-login' din bara de navigație.",
      },
      {
        file: 'index.html',
        name: '[index.html] Buton cu clasa delete-row în rândul 3',
        selector: 'table tbody tr:nth-child(3) button',
        check: 'hasClass',
        expected: 'delete-row',
        message: "Cerința 3 eșuată: Al treilea rând din corpul tabelului nu conține un buton cu clasa 'delete-row'.",
      },
      {
        file: 'index.html',
        name: '[index.html] Buton submit cu atributul disabled',
        selector: "button[data-testid='submit-task-btn'], [data-testid='submit-task-btn']",
        check: 'hasAttribute',
        attrName: 'disabled',
        message: "Cerința 4 eșuată: Butonul de submit (data-testid='submit-task-btn') nu are atributul 'disabled' aplicat nativ.",
      },
      {
        file: 'style.css',
        name: '[style.css] Stilizare Flexbox pentru .navbar',
        check: 'regex',
        pattern: '\\.navbar\\s*\\{[^}]*display\\s*:\\s*flex',
        message: "Cerința 2 CSS eșuată: Clasa '.navbar' din style.css trebuie să folosească 'display: flex'.",
      },
      {
        file: 'style.css',
        name: '[style.css] Selector structural tr:nth-child(3)',
        check: 'regex',
        pattern: 'tr:nth-child\\(3\\)\\s*\\{[^}]*[a-zA-Z\\-]+\\s*:',
        message: "Cerința 3 CSS eșuată: În style.css trebuie definit selectorul structural 'tr:nth-child(3)' cu reguli de stilizare.",
      },
      {
        file: 'style.css',
        name: '[style.css] Stare hover pentru butoane (:hover)',
        check: 'regex',
        pattern: '(?:button:not\\(:disabled\\):hover|button:hover)\\s*\\{[^}]*[a-zA-Z\\-]+\\s*:',
        message: "Cerința 4 CSS eșuată: În style.css trebuie definită starea de hover pentru butoane (ex: button:not(:disabled):hover) cu proprietăți de stil.",
      },
      {
        file: 'style.css',
        name: '[style.css] Stare disabled pentru butoane (:disabled)',
        check: 'regex',
        pattern: '(?:button:disabled|:disabled)\\s*\\{[^}]*[a-zA-Z\\-]+\\s*:',
        message: "Cerința 4 CSS eșuată: În style.css trebuie definită starea pentru butoane dezactivate (ex: button:disabled) cu proprietăți de stil.",
      },
    ]),
  },
  {
    moduleNumber: 3,
    title: 'Sesiunea 3: JavaScript Basics',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-10-08T00:00:00Z'),
    description:
      'Construiește logica de bază (Business Logic) a Task Tracker-ului: Array-ul de obiecte listaTaskuri, validarea strictă cu Arrow Function (proceseazaTaskNou), adăugarea prin push() și raportarea dinamică a task-urilor folosind o buclă for.',
    validationRules: JSON.stringify([
      {
        file: 'index.html',
        name: '[index.html] Conectare app.js prin tag-ul <script>',
        selector: "body script[src*='app.js'], script[src*='app.js'], script[src='app.js']",
        check: 'attributeRegex',
        attrName: 'src',
        pattern: '^(?:\\.?\\/)?app\\.js$',
        message:
          'Cerință eșuată: Fișierul app.js nu este conectat în index.html (ex: <script src="app.js"></script> înainte de </body>).',
      },
      {
        file: 'app.js',
        name: '[app.js] Declarare Array listaTaskuri cu obiecte structurate',
        check: 'regex',
        pattern: '(?:const|let|var)\\s+listaTaskuri\\s*=\\s*\\[(?=[\\s\\S]*?id\\s*:)(?=[\\s\\S]*?nume\\s*:)(?=[\\s\\S]*?completat\\s*:)[\\s\\S]*?\\]',
        message:
          'Cerința 1 eșuată: Declară constanta listaTaskuri ca Array ce conține task-uri cu proprietățile id (Number), nume (String) și completat (Boolean).',
      },
      {
        file: 'app.js',
        name: '[app.js] Arrow Function proceseazaTaskNou',
        check: 'regex',
        pattern: '(?:const|let|var)\\s+proceseazaTaskNou\\s*=\\s*\\(?\\s*[a-zA-Z0-9_$]+\\s*\\)?\\s*=>',
        message:
          'Cerința 2 eșuată: Definește funcția săgeată (Arrow Function) const proceseazaTaskNou = (taskObj) => { ... }.',
      },
      {
        file: 'app.js',
        name: '[app.js] Validare condițională if/else pentru nume lipsă sau invalid',
        check: 'regex',
        pattern: 'if\\s*\\([\\s\\S]*?(?:\\.nume|\\[[\'"]nume[\'"]\\])[\\s\\S]*?(?:===|==|!|trim|undefined|[\'"][\'"]|typeof)[\\s\\S]*?\\)',
        message:
          'Cerința 2 eșuată: Verifică în blocul if/else dacă numele task-ului lipsește ("") sau este undefined.',
      },
      {
        file: 'app.js',
        name: '[app.js] Logare mesaj de eroare pentru task invalid',
        check: 'regex',
        pattern: 'console\\.log\\s*\\(\\s*["\'`]Eroare:\\s*Task-?ul\\s+trebuie\\s+s[aă]\\s+aib[aă]\\s+un\\s+nume!?["\'`]\\s*\\)',
        message:
          'Cerința 2 eșuată: În caz de date invalide, apelează console.log("Eroare: Task-ul trebuie să aibă un nume!").',
      },
      {
        file: 'app.js',
        name: '[app.js] Adăugare în Array prin push() și mesaj de succes',
        check: 'regex',
        pattern: '(?=[\\s\\S]*?listaTaskuri\\.push\\s*\\()(?=[\\s\\S]*?console\\.log\\s*\\(\\s*["\'`]Task\\s+ad[aă]ugat\\s+cu\\s+succes!?["\'`]\\s*\\))',
        message:
          'Cerința 2 eșuată: Adaugă noul task în Array cu listaTaskuri.push(...) și afișează console.log("Task adăugat cu succes!").',
      },
      {
        file: 'app.js',
        name: '[app.js] Buclă for de parcurgere și raportare în consolă',
        check: 'regex',
        pattern: '(?:for\\s*\\(\\s*(?:let|var)\\s+[a-zA-Z0-9_$]+\\s*=\\s*0;[\\s\\S]*?listaTaskuri\\.length[\\s\\S]*?\\)|for\\s*\\(\\s*(?:const|let|var)\\s+[a-zA-Z0-9_$]+\\s+of\\s+listaTaskuri\\s*\\))[\\s\\S]*?console\\.log\\s*\\([^\\)]*?\\.nume',
        message:
          'Cerința 3 eșuată: Scrie o buclă for care parcurge array-ul listaTaskuri și afișează numele task-urilor în consolă cu console.log.',
      },
    ]),
  },
  {
    moduleNumber: 4,
    title: 'Sesiunea 4: JS DOM Manipulation',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-10-15T00:00:00Z'),
    description:
      'Interceptează formularul de adăugare și injectează noile task-uri direct ca rânduri noi în tabelul HTML, fiecare venind la pachet cu propriul buton funcțional de ștergere.',
    validationRules: JSON.stringify([
      {
        file: 'index.html',
        name: '[index.html] Conectare app.js prin tag-ul <script>',
        name_en: '[index.html] Connect app.js via <script> tag',
        selector: "body script[src*='app.js'], script[src*='app.js'], script[src='app.js']",
        check: 'attributeRegex',
        attrName: 'src',
        pattern: '^(?:\\.?\\/)?app\\.js$',
        message:
          'Cerință eșuată: Fișierul app.js nu este conectat în index.html (ex: <script src="app.js"></script> înainte de </body>).',
        message_en:
          'Requirement failed: app.js is not connected in index.html (e.g. <script src="app.js"></script> before </body>).',
        successMessage: 'Fișierul app.js este conectat corect în index.html.',
        successMessage_en: 'app.js is correctly connected in index.html.',
      },
      {
        file: 'app.js',
        name: '[app.js] Selectare elemente DOM (formular și input)',
        name_en: '[app.js] DOM Element Selection (form and input)',
        check: 'regex',
        pattern: '(?=[\\s\\S]*?(?:querySelector|getElementById)\\s*\\([\'"`]#?add-task-form[\'"`])(?=[\\s\\S]*?(?:querySelector|getElementById)\\s*\\([\'"`]#?task-name[\'"`])',
        message:
          'Cerința 1 eșuată: Selectează formularul (#add-task-form) și câmpul de text (#task-name) folosind document.querySelector(...) sau document.getElementById(...).',
        message_en:
          'Requirement 1 failed: Select the form (#add-task-form) and text input (#task-name) using document.querySelector(...) or document.getElementById(...).',
        successMessage: 'Elementele DOM (#add-task-form și #task-name) sunt selectate corect.',
        successMessage_en: 'DOM elements (#add-task-form and #task-name) are selected correctly.',
      },
      {
        file: 'app.js',
        name: '[app.js] Ascultător pentru evenimentul submit pe formular',
        name_en: '[app.js] Submit Event Listener on form',
        check: 'regex',
        pattern: '[a-zA-Z0-9_$.]+\\.addEventListener\\s*\\(\\s*[\'"`]submit[\'"`]',
        message:
          'Cerința 2 eșuată: Adaugă un ascultător de eveniment pe formular folosind addEventListener("submit", ...).',
        message_en:
          'Requirement 2 failed: Add a submit event listener to the form using addEventListener("submit", ...).',
        successMessage: 'Ascultătorul pentru evenimentul "submit" este atașat formularului.',
        successMessage_en: 'Submit event listener is attached to the form.',
      },
      {
        file: 'app.js',
        name: '[app.js] Prevenirea reîncărcării paginii cu preventDefault()',
        name_en: '[app.js] Prevent page reload with preventDefault()',
        check: 'regex',
        pattern: '(?:e|event|evt)\\.preventDefault\\s*\\(\\s*\\)',
        message:
          'Cerința 3 eșuată: Apelează e.preventDefault() în interiorul ascultătorului pentru a opri reîncărcarea nativă a paginii.',
        message_en:
          'Requirement 3 failed: Call e.preventDefault() inside the event listener to prevent native page reload.',
        successMessage: 'e.preventDefault() este apelat pentru a opri reîncărcarea paginii.',
        successMessage_en: 'e.preventDefault() is called to prevent page reload.',
      },
      {
        file: 'app.js',
        name: '[app.js] Creare dinamică a elementului de rând tr',
        name_en: '[app.js] Dynamic creation of tr row element',
        check: 'regex',
        pattern: 'document\\.createElement\\s*\\(\\s*[\'"`]tr[\'"`]\\s*\\)',
        message:
          'Cerința 4 eșuată: Creează dinamic un nou element de rând folosind document.createElement("tr").',
        message_en:
          'Requirement 4 failed: Dynamically create a new row element using document.createElement("tr").',
        successMessage: 'Elementul <tr> este creat dinamic folosind document.createElement("tr").',
        successMessage_en: 'The <tr> element is created dynamically using document.createElement("tr").',
      },
      {
        file: 'app.js',
        name: '[app.js] Structură rând cu celule și buton cu clasa delete-row',
        name_en: '[app.js] Row structure with cells and delete-row button',
        check: 'regex',
        pattern: '(?=[\\s\\S]*?\\.value)(?=[\\s\\S]*?(?:class\\s*=\\s*[\'"`][^\'"`]*\\bdelete-row\\b|classList\\.add\\s*\\(\\s*[\'"`]delete-row[\'"`]|className\\s*=\\s*[\'"`][^\'"`]*\\bdelete-row\\b))',
        message:
          'Cerința 5 eșuată: Asigură-te că rândul conține valoarea din input și include un buton cu clasa "delete-row" (ex: <button class="delete-row">Șterge</button>).',
        message_en:
          'Requirement 5 failed: Ensure the created row contains the input value and includes a delete button with class "delete-row" (e.g. <button class="delete-row">Delete</button>).',
        successMessage: 'Structura noului rând conține valoarea task-ului și butonul .delete-row.',
        successMessage_en: 'Row structure contains task text and .delete-row button.',
      },
      {
        file: 'app.js',
        name: '[app.js] Inserare rând în corpul tabelului (appendChild / append)',
        name_en: '[app.js] Insert row into table body (appendChild / append)',
        check: 'regex',
        pattern: '[a-zA-Z0-9_$.]+\\.(?:appendChild|append)\\s*\\(',
        message:
          'Cerința 6 eșuată: Adaugă noul rând generat în corpul tabelului folosind .appendChild(tr) sau .append(tr).',
        message_en:
          'Requirement 6 failed: Append the newly generated row into table body using .appendChild(tr) or .append(tr).',
        successMessage: 'Rândul nou este inserat în tabel folosind appendChild() sau append().',
        successMessage_en: 'New row is appended to the table body using appendChild() or append().',
      },
      {
        file: 'app.js',
        name: '[app.js] Resetare valoare input după salvare',
        name_en: '[app.js] Reset input value after saving',
        check: 'regex',
        pattern: '[a-zA-Z0-9_$.]+\\.value\\s*=\\s*[\'"`][\'"`]|\\.reset\\s*\\(\\s*\\)',
        message:
          'Cerința 7 eșuată: Resetează valoarea câmpului de input la un string gol (input.value = "") după salvarea task-ului.',
        message_en:
          'Requirement 7 failed: Reset the input field to an empty string (input.value = "") after saving the task.',
        successMessage: 'Câmpul de input este resetat la string gol după salvarea task-ului.',
        successMessage_en: 'Input field is reset to an empty string after saving the task.',
      },
      {
        file: 'app.js',
        name: '[app.js] Ștergere dinamică din DOM la click folosind .remove()',
        name_en: '[app.js] Dynamic DOM removal on click using .remove()',
        check: 'regex',
        pattern: '(?=[\\s\\S]*?addEventListener\\s*\\(\\s*[\'"`]click[\'"`])(?=[\\s\\S]*?(?:closest\\([\'"`]tr[\'"`]\\)|tr|rand|row|parentElement|parentNode)\\.remove\\s*\\(\\s*\\))',
        message:
          'Cerința 8 eșuată: Implementează ștergerea rândului din DOM la evenimentul de "click" apelând .remove() pe elementul părinte de tip <tr> (ex: e.target.closest("tr").remove()).',
        message_en:
          'Requirement 8 failed: Implement row removal on "click" event by calling .remove() on parent <tr> element (e.g. e.target.closest("tr").remove()).',
        successMessage: 'Ștergerea dinamică din DOM cu .remove() este implementată corect pe evenimentul de click.',
        successMessage_en: 'Dynamic DOM removal using .remove() is properly implemented on the click event.',
      },
    ]),
  },
  {
    moduleNumber: 5,
    title: 'Sesiunea 5: JS Asincron (Promises & Fetch)',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-10-22T00:00:00Z'),
    description:
      'Descarcă 5 task-uri de test de la un API public (JSONPlaceholder) folosind o Arrow Function asincronă cu await fetch, despachetează răspunsul cu .json() și injectează dinamic elementele <li> în lista activă (#active-tasks-list).',
    validationRules: JSON.stringify([
      {
        file: 'index.html',
        name: '[index.html] Elementul listă #active-tasks-list',
        name_en: '[index.html] Main list element #active-tasks-list',
        selector: '#active-tasks-list, ul#active-tasks-list, ol#active-tasks-list',
        check: 'exists',
        message:
          'Cerința eșuată: Nu am găsit lista principală în index.html (ex: <ul id="active-tasks-list"></ul>).',
        message_en:
          'Requirement failed: Main list element was not found in index.html (e.g. <ul id="active-tasks-list"></ul>).',
        successMessage: 'Lista #active-tasks-list este prezentă în index.html.',
        successMessage_en: 'The #active-tasks-list element is present in index.html.',
      },
      {
        file: 'app.js',
        name: '[app.js] Declarare Arrow Function asincronă incarcaTaskuriInitiale',
        name_en: '[app.js] Async Arrow Function declaration incarcaTaskuriInitiale',
        check: 'regex',
        pattern: '(?:const|let|var)?\\s*incarcaTaskuriInitiale\\s*=\\s*async\\s*\\(?\\s*\\)?\\s*=>',
        message:
          'Cerința 1 eșuată: Declară o Arrow Function asincronă numită incarcaTaskuriInitiale = async () => { ... }.',
        message_en:
          'Requirement 1 failed: Declare an asynchronous arrow function named incarcaTaskuriInitiale = async () => { ... }.',
        successMessage: 'Funcția asincronă incarcaTaskuriInitiale este definită corect ca Arrow Function.',
        successMessage_en: 'Asynchronous function incarcaTaskuriInitiale is correctly defined as an Arrow Function.',
      },
      {
        file: 'app.js',
        name: '[app.js] Apel Fetch API către JSONPlaceholder (_limit=5)',
        name_en: '[app.js] Fetch API call to JSONPlaceholder (_limit=5)',
        check: 'regex',
        pattern: 'await\\s+fetch\\s*\\(\\s*[\'"`]https:\\/\\/jsonplaceholder\\.typicode\\.com\\/todos\\?_limit=5[\'"`]\\s*\\)',
        message:
          'Cerința 2 eșuată: Folosește await fetch(\'https://jsonplaceholder.typicode.com/todos?_limit=5\') pentru a descărca cele 5 task-uri de test.',
        message_en:
          'Requirement 2 failed: Use await fetch(\'https://jsonplaceholder.typicode.com/todos?_limit=5\') to download the 5 test tasks.',
        successMessage: 'Apelul fetch cu limită de 5 task-uri este configurat corect cu await.',
        successMessage_en: 'Fetch call with limit=5 is correctly configured with await.',
      },
      {
        file: 'app.js',
        name: '[app.js] Despachetare răspuns JSON cu await .json()',
        name_en: '[app.js] JSON response unpacking with await .json()',
        check: 'regex',
        pattern: 'await\\s+[a-zA-Z0-9_$.]+\\.json\\s*\\(\\s*\\)',
        message:
          'Cerința 3 eșuată: Despachetează răspunsul primit apelând await response.json().',
        message_en:
          'Requirement 3 failed: Unpack received response by calling await response.json().',
        successMessage: 'Răspunsul este despachetat corect folosind await .json().',
        successMessage_en: 'Response is correctly unpacked using await .json().',
      },
      {
        file: 'app.js',
        name: '[app.js] Selectare listă #active-tasks-list din DOM',
        name_en: '[app.js] DOM selection of #active-tasks-list',
        check: 'regex',
        pattern: '(?:querySelector|getElementById)\\s*\\(\\s*[\'"`]#?active-tasks-list[\'"`]\\s*\\)',
        message:
          'Cerința 4 eșuată: Selectează lista din HTML folosind document.querySelector(\'#active-tasks-list\') sau document.getElementById(\'active-tasks-list\').',
        message_en:
          'Requirement 4 failed: Select list from HTML using document.querySelector(\'#active-tasks-list\') or document.getElementById(\'active-tasks-list\').',
        successMessage: 'Elementul #active-tasks-list este selectat corect din DOM.',
        successMessage_en: 'Element #active-tasks-list is correctly selected from DOM.',
      },
      {
        file: 'app.js',
        name: '[app.js] Parcurgere listă task-uri primite',
        name_en: '[app.js] Iterate through received tasks array',
        check: 'regex',
        pattern: '\\.(?:forEach|map)\\s*\\(|for\\s*\\(',
        message:
          'Cerința 4 eșuată: Parcurge array-ul de task-uri primit de la server folosind o buclă for sau .forEach().',
        message_en:
          'Requirement 4 failed: Iterate through the received task array using a for loop or .forEach().',
        successMessage: 'Array-ul de task-uri este parcurs corect.',
        successMessage_en: 'Task array is properly iterated.',
      },
      {
        file: 'app.js',
        name: '[app.js] Creare dinamică a elementului de listă li',
        name_en: '[app.js] Dynamic creation of li element',
        check: 'regex',
        pattern: 'document\\.createElement\\s*\\(\\s*[\'"`]li[\'"`]\\s*\\)',
        message:
          'Cerința 4 eșuată: Creează dinamic un element de listă pentru fiecare task folosind document.createElement(\'li\').',
        message_en:
          'Requirement 4 failed: Dynamically create a list item for each task using document.createElement(\'li\').',
        successMessage: 'Elementul <li> este creat dinamic folosind document.createElement(\'li\').',
        successMessage_en: 'Element <li> is dynamically created using document.createElement(\'li\').',
      },
      {
        file: 'app.js',
        name: '[app.js] Atribuire titlu task (proprietatea .title)',
        name_en: '[app.js] Set task title text (.title property)',
        check: 'regex',
        pattern: '(?=[\\s\\S]*?\\.title)(?=[\\s\\S]*?(?:\\.textContent|\\.innerText|\\.innerHTML))',
        message:
          'Cerința 4 eșuată: Setează textul elementului <li> folosind proprietatea .title a obiectului JSON primit.',
        message_en:
          'Requirement 4 failed: Set text of <li> using the .title property of the received JSON object.',
        successMessage: 'Textul elementului <li> conține proprietatea .title a task-ului.',
        successMessage_en: 'Text of <li> properly contains the .title property.',
      },
      {
        file: 'app.js',
        name: '[app.js] Inserare li în listă (appendChild / append)',
        name_en: '[app.js] Append li to active-tasks-list',
        check: 'regex',
        pattern: '[a-zA-Z0-9_$.]+\\.(?:appendChild|append)\\s*\\(\\s*(?:li|[a-zA-Z0-9_$]+)\\s*\\)',
        message:
          'Cerința 4 eșuată: Adaugă elementul <li> generat în lista #active-tasks-list folosind .appendChild(li) sau .append(li).',
        message_en:
          'Requirement 4 failed: Append the generated <li> element into #active-tasks-list using .appendChild(li) or .append(li).',
        successMessage: 'Elementul <li> este inserat în lista din DOM.',
        successMessage_en: 'Element <li> is appended into the DOM list.',
      },
      {
        file: 'app.js',
        name: '[app.js] Apelare funcție la încărcare: incarcaTaskuriInitiale()',
        name_en: '[app.js] Automatic function call: incarcaTaskuriInitiale()',
        check: 'regex',
        pattern: '(?<!function\\s+|const\\s+|let\\s+|var\\s+)incarcaTaskuriInitiale\\s*\\(\\s*\\)',
        message:
          'Cerința 5 eșuată: Apelează funcția incarcaTaskuriInitiale(); la finalul fișierului app.js pentru a o declanșa automat.',
        message_en:
          'Requirement 5 failed: Call the function incarcaTaskuriInitiale(); at the end of app.js to trigger it automatically.',
        successMessage: 'Funcția incarcaTaskuriInitiale() este apelată automat la încărcarea paginii.',
        successMessage_en: 'Function incarcaTaskuriInitiale() is called automatically on load.',
      },
    ]),
  },
  {
    moduleNumber: 6,
    title: 'Sesiunea 6: Livrarea Proiectului "Task Tracker" (Capstone)',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-10-29T00:00:00Z'),
    description:
      'Evaluarea finală a Modulului 2: Asamblează aplicația completă Task Tracker (HTML5, CSS3, JS Asincron CRUD, Modul Chaos, Marcare ca Finalizat și atributele complete de testare data-testid).',
    validationRules: JSON.stringify([
      {
        file: 'index.html',
        name: '[index.html] Câmpul de text cu data-testid="input-task-name"',
        name_en: '[index.html] Text input with data-testid="input-task-name"',
        selector: "input[data-testid='input-task-name'], [data-testid='input-task-name']",
        check: 'exists',
        message: 'Cerința QA eșuată: Câmpul de text nu are atributul data-testid="input-task-name".',
        message_en: 'QA requirement failed: Text input field is missing data-testid="input-task-name".',
        successMessage: 'Câmpul de input conține atributul data-testid="input-task-name".',
        successMessage_en: 'Input field correctly contains data-testid="input-task-name".',
      },
      {
        file: 'index.html',
        name: '[index.html] Buton salvare dezactivat inițial cu data-testid="submit-task-btn"',
        name_en: '[index.html] Save button initially disabled with data-testid="submit-task-btn"',
        selector: "button[data-testid='submit-task-btn'][disabled], [data-testid='submit-task-btn'][disabled]",
        check: 'exists',
        message:
          'Cerința QA eșuată: Butonul de salvare trebuie să aibă data-testid="submit-task-btn" și atributul disabled setat nativ.',
        message_en:
          'QA requirement failed: Save button must have data-testid="submit-task-btn" and disabled attribute set natively.',
        successMessage: 'Butonul de salvare are data-testid="submit-task-btn" și este dezactivat inițial.',
        successMessage_en: 'Save button has data-testid="submit-task-btn" and is disabled initially.',
      },
      {
        file: 'index.html',
        name: '[index.html] Mesaj eroare cu data-testid="error-message"',
        name_en: '[index.html] Error message with data-testid="error-message"',
        selector: "[data-testid='error-message']",
        check: 'exists',
        message: 'Cerința QA eșuată: Elementul pentru mesajul de eroare nu are atributul data-testid="error-message".',
        message_en: 'QA requirement failed: Error message element is missing data-testid="error-message".',
        successMessage: 'Elementul mesajului de eroare conține data-testid="error-message".',
        successMessage_en: 'Error message element correctly contains data-testid="error-message".',
      },
      {
        file: 'index.html',
        name: '[index.html] Lista <ul> cu data-testid="task-list"',
        name_en: '[index.html] Task list <ul> with data-testid="task-list"',
        selector: "ul[data-testid='task-list'], [data-testid='task-list']",
        check: 'exists',
        message: 'Cerința QA eșuată: Lista principală <ul> nu are atributul data-testid="task-list".',
        message_en: 'QA requirement failed: Task list <ul> is missing data-testid="task-list".',
        successMessage: 'Lista <ul> conține atributul data-testid="task-list".',
        successMessage_en: 'Task list <ul> correctly contains data-testid="task-list".',
      },
      {
        file: 'style.css',
        name: '[style.css] Stilizare pentru task finalizat (.completed cu line-through)',
        name_en: '[style.css] Completed task styling (.completed with line-through)',
        check: 'regex',
        pattern: '\\.completed\\s*\\{[^}]*text-decoration\\s*:\\s*line-through',
        message:
          'Cerința Task 2 eșuată: În style.css trebuie definită clasa .completed cu proprietatea text-decoration: line-through.',
        message_en:
          'Task 2 failed: Define .completed class with text-decoration: line-through in style.css.',
        successMessage: 'Clasa .completed este definită corect cu text-decoration: line-through.',
        successMessage_en: '.completed class is properly styled with text-decoration: line-through.',
      },
      {
        file: 'app.js',
        name: '[app.js] Aducere 5 task-uri inițiale (GET) și ascundere spinner',
        name_en: '[app.js] Initial 5 tasks retrieval (GET) and spinner hide',
        check: 'regex',
        pattern:
          '(?=[\\s\\S]*?fetch\\s*\\([\\s\\S]*?(?:_limit=5|todos))(?=[\\s\\S]*?\\.json\\s*\\()(?=[\\s\\S]*?(?:spinner|loading)[\\s\\S]{0,100}?(?:style\\.display\\s*=\\s*[\'"]none[\'"]|\\.remove\\s*\\(\\s*\\)|classList\\.(?:add|toggle)\\s*\\([\'"][^\'"]*(?:hidden|d-none)[\'"]\\)|hidden\\s*=\\s*true))',
        message:
          'Cerința Task 1 eșuată: Aplicația trebuie să aducă primele 5 task-uri prin fetch și să ascundă indicatorul de latență (spinner).',
        message_en: 'Task 1 failed: App must fetch first 5 tasks and hide the loading spinner.',
        successMessage: 'Aducerea inițială a celor 5 task-uri și ascunderea spinner-ului sunt implementate corect.',
        successMessage_en: 'Initial fetch of 5 tasks and spinner hiding are properly implemented.',
      },
      {
        file: 'app.js',
        name: '[app.js] Salvare task nou pe rețea (POST fetch)',
        name_en: '[app.js] Save new task via network (POST fetch)',
        check: 'regex',
        pattern: 'fetch\\s*\\([\\s\\S]*?method\\s*:\\s*[\'"`]POST[\'"`]',
        message:
          'Cerința Task 1 eșuată: Adăugarea unui nou task trebuie trimisă la server prin fetch cu method: "POST".',
        message_en: 'Task 1 failed: New task must be saved to server via fetch with method: "POST".',
        successMessage: 'Trimiterea pe rețea a noului task folosește metoda POST.',
        successMessage_en: 'Network submission for new task properly uses POST method.',
      },
      {
        file: 'app.js',
        name: '[app.js] Buton de ștergere dinamic cu data-testid="delete-btn-ID"',
        name_en: '[app.js] Dynamic delete button with data-testid="delete-btn-ID"',
        check: 'regex',
        pattern:
          '(?:data-testid\\s*=\\s*[\'"`]delete-btn-(?:\\$\\{[a-zA-Z0-9_$.]+\\}|[a-zA-Z0-9_$]+|\\$\\{task\\.id\\})[\'"`]|setAttribute\\s*\\(\\s*[\'"`]data-testid[\'"`]\\s*,\\s*[`\'"]delete-btn-(?:\\$\\{[a-zA-Z0-9_$.]+\\}|[a-zA-Z0-9_$]+|\\$\\{task\\.id\\}|[^`\'"]+)[`\'"]\\s*\\)|dataset\\.testid\\s*=\\s*[`\'"]delete-btn-(?:\\$\\{[a-zA-Z0-9_$.]+\\}|[a-zA-Z0-9_$]+|\\$\\{task\\.id\\}|[^`\'"]+)[`\'"])',
        message:
          'Cerința QA eșuată: Butoanele de ștergere generate dinamic trebuie să aibă atributul data-testid="delete-btn-${id}".',
        message_en:
          'QA requirement failed: Dynamically generated delete buttons must have data-testid="delete-btn-${id}".',
        successMessage: 'Atributul data-testid="delete-btn-${id}" este generat dinamic pe fiecare buton de ștergere.',
        successMessage_en: 'data-testid="delete-btn-${id}" attribute is dynamically generated on delete buttons.',
      },
      {
        file: 'app.js',
        name: '[app.js] Marcare task ca finalizat la click pe .task-title (.completed)',
        name_en: '[app.js] Mark task completed on click on .task-title (.completed)',
        check: 'regex',
        pattern:
          '(?=[\\s\\S]*?(?:classList\\.(?:toggle|add)\\s*\\(\\s*[\'"`]completed[\'"`]|className\\s*\\+?=\\s*[\'"`][^\'"`]*completed|style\\.textDecoration))(?=[\\s\\S]*?(?:task-title|\\.task-title))',
        message:
          'Cerința Task 2 eșuată: Adaugă în Event Delegation logica pentru click pe .task-title care aplică clasa .completed (ex: e.target.classList.toggle("completed")).',
        message_en:
          'Task 2 failed: Implement click on .task-title in event delegation to toggle "completed" class.',
        successMessage:
          'Funcționalitatea de marcare ca finalizat este implementată prin Event Delegation pe .task-title.',
        successMessage_en:
          'Completion toggle functionality is correctly implemented via event delegation on .task-title.',
      },
      {
        file: 'app.js',
        name: '[app.js] Ștergere pe rețea (DELETE) și eliminare rând din DOM (.remove())',
        name_en: '[app.js] Network deletion (DELETE) and DOM removal (.remove())',
        check: 'regex',
        pattern: '(?=[\\s\\S]*?fetch\\s*\\([\\s\\S]*?method\\s*:\\s*[\'"`]DELETE[\'"`])(?=[\\s\\S]*?\\.remove\\s*\\(\\s*\\))',
        message:
          'Cerința Task 1 eșuată: Ștergerea trebuie să apeleze fetch cu method: "DELETE" și să elimine rândul din DOM cu .remove().',
        message_en:
          'Task 1 failed: Deletion must trigger fetch with method: "DELETE" and remove row from DOM using .remove().',
        successMessage: 'Ștergerea trimite cererea HTTP DELETE și elimină elementul din DOM cu .remove().',
        successMessage_en: 'Deletion issues HTTP DELETE request and removes the element with .remove().',
      },
      {
        file: 'app.js',
        name: '[app.js] Modul Chaos: Pop-up promoțional cu data-testid="close-promo-btn"',
        name_en: '[app.js] Chaos Mode: Promotional pop-up with data-testid="close-promo-btn"',
        check: 'regex',
        pattern:
          '(?=[\\s\\S]*?data-testid\\s*=\\s*[\'"`]close-promo-btn[\'"`])(?=[\\s\\S]*?(?:addEventListener\\s*\\(\\s*[\'"`]click[\'"`]|onclick))',
        message:
          'Cerința QA eșuată: Butonul de închidere din pop-up-ul Chaos Mode trebuie să aibă data-testid="close-promo-btn" și să permită închiderea.',
        message_en:
          'QA requirement failed: Close button in Chaos Mode pop-up must have data-testid="close-promo-btn" and allow closing.',
        successMessage: 'Pop-up-ul Chaos Mode conține data-testid="close-promo-btn" și handler de închidere.',
        successMessage_en: 'Chaos Mode pop-up includes data-testid="close-promo-btn" and closing handler.',
      },
    ]),
  },
  {
    moduleNumber: 7,
    title: 'Sesiunea 7: Trecerea la TypeScript (Refactorizare Task Tracker)',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-11-05T00:00:00Z'),
    description:
      'Refactorizarea aplicației "Task Tracker" prin adăugarea primului strat de tipizare statică TypeScript: securizarea variabilelor de configurare, modele de date (Type Aliases & Union Types), funcții tipizate, Fetch API asincron tipizat și eliminarea strictă a lui any (Zero Any Policy).',
    validationRules: JSON.stringify([
      {
        file: 'index.html',
        name: '[index.html] Conectare script app.ts',
        name_en: '[index.html] Connect script app.ts',
        check: 'regex',
        pattern: '<script[^>]*src=["\']app\\.(ts|js)["\'][^>]*>',
        message: 'Cerința QA eșuată: Conectează fișierul script în index.html folosind <script src="app.ts"></script>.',
        message_en: 'QA requirement failed: Connect script file in index.html using <script src="app.ts"></script>.',
        successMessage: 'Scriptul app.ts (sau app.js) este corect conectat în index.html.',
        successMessage_en: 'Script app.ts (or app.js) is correctly linked in index.html.',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Tipizare primitivă apiUrl: string',
        name_en: '[app.ts] Primitive type apiUrl: string',
        check: 'regex',
        pattern: '\\bapiUrl\\s*:\\s*string\\b',
        message: 'Cerința QA eșuată: Variabila apiUrl trebuie să aibă tipul explicit : string.',
        message_en: 'QA requirement failed: Variable apiUrl must have explicit type : string.',
        successMessage: 'Variabila apiUrl este strict tipizată ca string.',
        successMessage_en: 'Variable apiUrl is strictly typed as string.',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Tipizare primitivă maxTasksLimit: number',
        name_en: '[app.ts] Primitive type maxTasksLimit: number',
        check: 'regex',
        pattern: '\\bmaxTasksLimit\\s*:\\s*number\\b',
        message: 'Cerința QA eșuată: Variabila maxTasksLimit trebuie să aibă tipul explicit : number.',
        message_en: 'QA requirement failed: Variable maxTasksLimit must have explicit type : number.',
        successMessage: 'Variabila maxTasksLimit este strict tipizată ca number.',
        successMessage_en: 'Variable maxTasksLimit is strictly typed as number.',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Tipizare primitivă isAppReady: boolean',
        name_en: '[app.ts] Primitive type isAppReady: boolean',
        check: 'regex',
        pattern: '\\bisAppReady\\s*:\\s*boolean\\b',
        message: 'Cerința QA eșuată: Variabila isAppReady trebuie să aibă tipul explicit : boolean.',
        message_en: 'QA requirement failed: Variable isAppReady must have explicit type : boolean.',
        successMessage: 'Variabila isAppReady este strict tipizată ca boolean.',
        successMessage_en: 'Variable isAppReady is strictly typed as boolean.',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Union Type TaskStatus',
        name_en: '[app.ts] Union Type TaskStatus',
        check: 'regex',
        pattern: 'type\\s+TaskStatus\\s*=\\s*[\'"]todo[\'"]\\s*\\|\\s*[\'"]in-progress[\'"]\\s*\\|\\s*[\'"]completed[\'"]',
        message: 'Cerința QA eșuată: Definește type TaskStatus = \'todo\' | \'in-progress\' | \'completed\'.',
        message_en: 'QA requirement failed: Define type TaskStatus = \'todo\' | \'in-progress\' | \'completed\'.',
        successMessage: 'Type Alias TaskStatus este definit corect cu cele 3 stări literale.',
        successMessage_en: 'Type Alias TaskStatus is correctly defined with all 3 literal states.',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Model de date tipizat TaskItem',
        name_en: '[app.ts] Typed data model TaskItem',
        check: 'regex',
        pattern: 'type\\s+TaskItem\\s*=\\s*\\{[\\s\\S]*?id\\s*:\\s*number[\\s\\S]*?title\\s*:\\s*string[\\s\\S]*?status\\s*:\\s*TaskStatus[\\s\\S]*?completed\\s*:\\s*boolean[\\s\\S]*?priority\\?\\s*:\\s*[\'"]low[\'"]\\s*\\|\\s*[\'"]medium[\'"]\\s*\\|\\s*[\'"]high[\'"][\\s\\S]*?\\}',
        message: 'Cerința QA eșuată: Modelul TaskItem trebuie să conțină id: number, title: string, status: TaskStatus, completed: boolean și opțional priority?: \'low\' | \'medium\' | \'high\'.',
        message_en: 'QA requirement failed: TaskItem model must contain id: number, title: string, status: TaskStatus, completed: boolean, and optional priority?: \'low\' | \'medium\' | \'high\'.',
        successMessage: 'Modelul TaskItem conține proprietățile cerute și câmpul opțional priority?.',
        successMessage_en: 'TaskItem model contains required properties and optional priority? field.',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Colecție tipizată listaTaskuri',
        name_en: '[app.ts] Typed collection listaTaskuri',
        check: 'regex',
        pattern: 'listaTaskuri\\s*:\\s*(TaskItem\\[\\]|Array<TaskItem>)',
        message: 'Cerința QA eșuată: Variabila listaTaskuri trebuie să fie tipizată ca TaskItem[] sau Array<TaskItem>.',
        message_en: 'QA requirement failed: Variable listaTaskuri must be typed as TaskItem[] or Array<TaskItem>.',
        successMessage: 'Array-ul principal listaTaskuri este strict tipizat ca TaskItem[].',
        successMessage_en: 'Main array listaTaskuri is strictly typed as TaskItem[].',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Semnătură funcție proceseazaTaskNou',
        name_en: '[app.ts] Function signature proceseazaTaskNou',
        check: 'regex',
        pattern: 'proceseazaTaskNou\\s*=\\s*\\(?\\s*taskObj\\s*:\\s*TaskItem\\s*\\)?\\s*:\\s*boolean',
        message: 'Cerința QA eșuată: Funcția proceseazaTaskNou trebuie să primească parametrul (taskObj: TaskItem) și să aibă retur explicit : boolean.',
        message_en: 'QA requirement failed: Function proceseazaTaskNou must accept parameter (taskObj: TaskItem) and have explicit return type : boolean.',
        successMessage: 'Funcția proceseazaTaskNou primește taskObj: TaskItem și returnează boolean.',
        successMessage_en: 'Function proceseazaTaskNou accepts taskObj: TaskItem and returns boolean.',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Semnătură funcție afiseazaTask',
        name_en: '[app.ts] Function signature afiseazaTask',
        check: 'regex',
        pattern: 'afiseazaTask\\s*=\\s*\\(?\\s*id\\s*:\\s*number\\s*\\)?\\s*:\\s*void',
        message: 'Cerința QA eșuată: Funcția afiseazaTask trebuie să primească parametrul (id: number) și să aibă retur explicit : void.',
        message_en: 'QA requirement failed: Function afiseazaTask must accept parameter (id: number) and have explicit return type : void.',
        successMessage: 'Funcția afiseazaTask primește id: number și returnează void.',
        successMessage_en: 'Function afiseazaTask accepts id: number and returns void.',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Funcție asincronă incarcaTaskuriInitiale și asertare as TaskItem[]',
        name_en: '[app.ts] Async function incarcaTaskuriInitiale and assertion as TaskItem[]',
        check: 'regex',
        pattern: 'incarcaTaskuriInitiale\\s*=\\s*async\\s*\\(\\)\\s*:\\s*Promise<void>[\\s\\S]*?as\\s+TaskItem\\[\\]',
        message: 'Cerința QA eșuată: Funcția incarcaTaskuriInitiale trebuie să aibă retur : Promise<void> și să aserteze datele de la server cu as TaskItem[].',
        message_en: 'QA requirement failed: Function incarcaTaskuriInitiale must have return type : Promise<void> and assert server data with as TaskItem[].',
        successMessage: 'Funcția incarcaTaskuriInitiale returnează Promise<void> și asertează răspunsul ca TaskItem[].',
        successMessage_en: 'Function incarcaTaskuriInitiale returns Promise<void> and asserts response as TaskItem[].',
      },
      {
        file: 'app.ts',
        name: '[app.ts] Zero Any Policy (fără tipul any)',
        name_en: '[app.ts] Zero Any Policy (no any type)',
        check: 'regexInverted',
        pattern: '(:\\s*any\\b|as\\s+any\\b|<any>)',
        message: 'Cerința QA eșuată (Zero Any Policy): Utilizarea tipului any este strict interzisă! Înlocuiește any cu tipuri specifice sau unknown.',
        message_en: 'QA requirement failed (Zero Any Policy): Using the any type is strictly prohibited! Replace any with specific types or unknown.',
        successMessage: 'Politica Zero Any este respectată: nicio apariție a tipului any.',
        successMessage_en: 'Zero Any Policy respected: no occurrences of any type.',
      },
    ]),
  },
  {
    moduleNumber: 8,
    title: 'Sesiunea 8: Structuri Avansate în TS & OOP (Page Object Model)',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-11-12T00:00:00Z'),
    description:
      'Construiește arhitectura Page Object Model (POM) în TypeScript pentru aplicația QA-Commerce: interfața Produs, tipul utilitar Omit (ProdusTest), clasa abstractă BasePage cu constructor protejat și metodele HomePage / ProductPage respectând cei 4 Piloni OOP.',
    validationRules: JSON.stringify([
      {
        file: 'pom.ts',
        name: '[pom.ts] 1. Interfața de date Produs (id, nume, pret, inStoc)',
        name_en: '[pom.ts] 1. Data interface Produs (id, nume, pret, inStoc)',
        check: 'regex',
        pattern: String.raw`interface\s+Produs\s*\{(?=[^}]*\bid\s*:\s*number\b)(?=[^}]*\bnume\s*:\s*string\b)(?=[^}]*\bpret\s*:\s*number\b)(?=[^}]*\binStoc\s*:\s*boolean\b)[^}]*\}`,
        message: 'Cerința 1 eșuată: Definește interface Produs cu proprietățile id: number, nume: string, pret: number și inStoc: boolean.',
        message_en: 'Requirement 1 failed: Define interface Produs with id: number, nume: string, pret: number, and inStoc: boolean.',
        successMessage: 'Interfața Produs este definită corect cu toate cele 4 câmpuri tipizate.',
        successMessage_en: 'Interface Produs is properly defined with all 4 typed properties.',
        diagnostics: [
          {
            pattern: String.raw`interface\s+Produs\s*\{`,
            message: 'Interfața Produs există, dar îi lipsesc unul sau mai multe câmpuri tipizate obligatorii (id: number, nume: string, pret: number, inStoc: boolean).',
            message_en: 'Interface Produs exists, but is missing one or more required typed fields (id: number, nume: string, pret: number, inStoc: boolean).',
          },
        ],
      },
      {
        file: 'pom.ts',
        name: "[pom.ts] 2. Tipul Utilitar ProdusTest = Omit<Produs, 'id'>",
        name_en: "[pom.ts] 2. Utility Type ProdusTest = Omit<Produs, 'id'>",
        check: 'regex',
        pattern: String.raw`type\s+ProdusTest\s*=\s*Omit<\s*Produs\s*,\s*['"]id['"]\s*>`,
        message: "Cerința 2 eșuată: Creează tipul utilitar type ProdusTest = Omit<Produs, 'id'>;.",
        message_en: "Requirement 2 failed: Create utility type ProdusTest = Omit<Produs, 'id'>;.",
        successMessage: "Tipul utilitar ProdusTest = Omit<Produs, 'id'> este definit corect.",
        successMessage_en: "Utility type ProdusTest = Omit<Produs, 'id'> is properly defined.",
        diagnostics: [
          {
            pattern: String.raw`type\s+ProdusTest\s*=`,
            message: "Tipul ProdusTest este definit manual fără Omit — înlocuiește-l cu type ProdusTest = Omit<Produs, 'id'>;.",
            message_en: "Type ProdusTest is defined manually without Omit — replace it with type ProdusTest = Omit<Produs, 'id'>;.",
          },
        ],
      },
      {
        file: 'pom.ts',
        name: '[pom.ts] 3. Clasa abstractă BasePage (Abstractizare)',
        name_en: '[pom.ts] 3. Abstract class BasePage (Abstraction)',
        check: 'regex',
        pattern: String.raw`\babstract\s+class\s+BasePage\b`,
        message: 'Cerința 3 eșuată: Declară clasa părinte folosind abstract class BasePage.',
        message_en: 'Requirement 3 failed: Declare the parent class using abstract class BasePage.',
        successMessage: 'Clasa abstractă BasePage este declarată corect.',
        successMessage_en: 'Abstract class BasePage is properly declared.',
        diagnostics: [
          {
            pattern: String.raw`\bclass\s+BasePage\b`,
            message: 'Clasa BasePage există, dar lipsește cuvântul cheie abstract (folosește abstract class BasePage).',
            message_en: 'Class BasePage exists, but is missing the abstract keyword (use abstract class BasePage).',
          },
        ],
      },
      {
        file: 'pom.ts',
        name: '[pom.ts] 4. Constructor protejat în BasePage (protected page)',
        name_en: '[pom.ts] 4. Protected constructor in BasePage (protected page)',
        check: 'regex',
        pattern: String.raw`\babstract\s+class\s+BasePage\b[\s\S]*?(?:constructor\s*\([^)]*\bprotected\s+page\s*:\s*[A-Za-z0-9_<>| &]+|protected\s+page\s*:\s*[A-Za-z0-9_<>| &]+[\s\S]*?constructor\s*\()`,
        message: 'Cerința 4 eșuată: Adaugă în BasePage un constructor care primește și protejează obiectul page (ex: constructor(protected page: any) {}).',
        message_en: 'Requirement 4 failed: Add a constructor in BasePage that accepts and protects page (e.g. constructor(protected page: any) {}).',
        successMessage: 'Proprietatea protected page este încapsulată corect în constructorul BasePage.',
        successMessage_en: 'protected page property is properly encapsulated in BasePage constructor.',
        diagnostics: [
          {
            pattern: String.raw`\babstract\s+class\s+BasePage\b[\s\S]*?constructor\s*\([^)]*\b(?:public|private)\s+page\b`,
            message: 'Proprietatea page din BasePage nu folosește modificatorul protected — folosește constructor(protected page: any) {}.',
            message_en: 'Property page in BasePage does not use the protected modifier — use constructor(protected page: any) {}.',
          },
        ],
      },
      {
        file: 'pom.ts',
        name: '[pom.ts] 5. Metoda comună navigeazaLa(url: string): void',
        name_en: '[pom.ts] 5. Common method navigeazaLa(url: string): void',
        check: 'regex',
        pattern: String.raw`\bnavig(?:e|he)azaLa\s*\(\s*\w+\s*:\s*string\s*\)\s*:\s*(?:void|Promise<void>)`,
        message: 'Cerința 5 eșuată: Implementează în BasePage metoda comună public navigeazaLa(url: string): void.',
        message_en: 'Requirement 5 failed: Implement common method public navigeazaLa(url: string): void in BasePage.',
        successMessage: 'Metoda comună navigeazaLa(url: string): void este implementată corect.',
        successMessage_en: 'Common method navigeazaLa(url: string): void is properly implemented.',
      },
      {
        file: 'pom.ts',
        name: '[pom.ts] 6. Metoda abstractă obligatorie valideazaIncarcarea(): void',
        name_en: '[pom.ts] 6. Mandatory abstract method valideazaIncarcarea(): void',
        check: 'regex',
        pattern: String.raw`\babstract\s+valideazaIncarcarea\s*\(\s*\)\s*:\s*(?:void|Promise<void>)`,
        message: 'Cerința 6 eșuată: Declară contractul abstract valideazaIncarcarea(): void; în BasePage.',
        message_en: 'Requirement 6 failed: Declare abstract contract abstract valideazaIncarcarea(): void; in BasePage.',
        successMessage: 'Metoda abstractă valideazaIncarcarea(): void impune corect contractul în BasePage.',
        successMessage_en: 'Abstract method valideazaIncarcarea(): void properly enforces the contract in BasePage.',
        diagnostics: [
          {
            pattern: String.raw`\babstract\s+class\s+BasePage\b(?:(?!\bclass\s+)[\s\S])*?\bvalideazaIncarcarea\s*\(`,
            message: 'Metoda valideazaIncarcarea() din BasePage trebuie declarată ca abstract valideazaIncarcarea(): void;.',
            message_en: 'Method valideazaIncarcarea() in BasePage must be declared as abstract valideazaIncarcarea(): void;.',
          },
        ],
      },
      {
        file: 'pom.ts',
        name: '[pom.ts] 7. Clasa HomePage extends BasePage (#search-bar privat + valideazaIncarcarea)',
        name_en: '[pom.ts] 7. HomePage extends BasePage (private #search-bar + valideazaIncarcarea)',
        check: 'regex',
        pattern: String.raw`\bclass\s+HomePage\s+extends\s+BasePage\s*\{(?=(?:(?!\bclass\s+)[\s\S])*?\bprivate\s+(?:readonly\s+)?\w+(?:\s*:\s*string)?\s*=\s*['"\x60][^'"\x60]*#search-bar[^'"\x60]*['"\x60])(?=(?:(?!\bclass\s+)[\s\S])*?\bvalideazaIncarcarea\s*\(\s*\))`,
        message: 'Cerința 7 eșuată: Creează class HomePage extends BasePage cu un selector private pentru #search-bar și implementarea metodei valideazaIncarcarea().',
        message_en: 'Requirement 7 failed: Create class HomePage extends BasePage with a private selector for #search-bar and the valideazaIncarcarea() implementation.',
        successMessage: 'Clasa HomePage extinde BasePage, încapsulează #search-bar și implementează valideazaIncarcarea().',
        successMessage_en: 'HomePage extends BasePage, encapsulates #search-bar, and implements valideazaIncarcarea().',
        diagnostics: [
          {
            pattern: String.raw`\bclass\s+HomePage\s+extends\s+BasePage\s*\{(?:(?!\bclass\s+)[\s\S])*?\bpublic\s+(?:readonly\s+)?\w+(?:\s*:\s*string)?\s*=\s*['"\x60][^'"\x60]*#search-bar`,
            message: 'Selectorul #search-bar din HomePage este declarat public — trebuie declarat private (Încapsulare).',
            message_en: 'Selector #search-bar in HomePage is declared public — it must be declared private (Encapsulation).',
          },
          {
            pattern: String.raw`\bclass\s+HomePage\s+extends\s+BasePage\s*\{(?:(?!\bclass\s+)[\s\S])*?\bprivate\s+(?:readonly\s+)?\w+(?:\s*:\s*string)?\s*=\s*['"\x60][^'"\x60]*#search-bar`,
            message: 'Clasa HomePage are selectorul privat #search-bar, dar lipsește implementarea metodei valideazaIncarcarea().',
            message_en: 'HomePage has private selector #search-bar, but is missing the valideazaIncarcarea() implementation.',
          },
          {
            pattern: String.raw`\bclass\s+HomePage\s+extends\s+BasePage\s*\{(?:(?!\bclass\s+)[\s\S])*?#search-bar`,
            message: 'Selectorul #search-bar din HomePage trebuie declarat explicit cu modificatorul private.',
            message_en: 'Selector #search-bar in HomePage must be explicitly declared with the private modifier.',
          },
          {
            pattern: String.raw`\bclass\s+HomePage\b`,
            message: 'Clasa HomePage există, dar trebuie să moștenească BasePage (class HomePage extends BasePage) și să includă #search-bar privat.',
            message_en: 'Class HomePage exists, but must inherit from BasePage (class HomePage extends BasePage) and include private #search-bar.',
          },
        ],
      },
      {
        file: 'pom.ts',
        name: '[pom.ts] 8. Clasa ProductPage extends BasePage (.add-to-cart-btn privat + valideazaIncarcarea)',
        name_en: '[pom.ts] 8. ProductPage extends BasePage (private .add-to-cart-btn + valideazaIncarcarea)',
        check: 'regex',
        pattern: String.raw`\bclass\s+ProductPage\s+extends\s+BasePage\s*\{(?=(?:(?!\bclass\s+)[\s\S])*?\bprivate\s+(?:readonly\s+)?\w+(?:\s*:\s*string)?\s*=\s*['"\x60][^'"\x60]*\.add-to-cart-btn[^'"\x60]*['"\x60])(?=(?:(?!\bclass\s+)[\s\S])*?\bvalideazaIncarcarea\s*\(\s*\))`,
        message: 'Cerința 8 eșuată: Creează class ProductPage extends BasePage cu un selector private pentru .add-to-cart-btn și implementarea metodei valideazaIncarcarea().',
        message_en: 'Requirement 8 failed: Create class ProductPage extends BasePage with a private selector for .add-to-cart-btn and the valideazaIncarcarea() implementation.',
        successMessage: 'Clasa ProductPage extinde BasePage, încapsulează .add-to-cart-btn și implementează valideazaIncarcarea().',
        successMessage_en: 'ProductPage extends BasePage, encapsulates .add-to-cart-btn, and implements valideazaIncarcarea().',
        diagnostics: [
          {
            pattern: String.raw`\bclass\s+ProductPage\s+extends\s+BasePage\s*\{(?:(?!\bclass\s+)[\s\S])*?\bpublic\s+(?:readonly\s+)?\w+(?:\s*:\s*string)?\s*=\s*['"\x60][^'"\x60]*\.add-to-cart-btn`,
            message: 'Selectorul .add-to-cart-btn din ProductPage este declarat public — trebuie declarat private (Încapsulare).',
            message_en: 'Selector .add-to-cart-btn in ProductPage is declared public — it must be declared private (Encapsulation).',
          },
          {
            pattern: String.raw`\bclass\s+ProductPage\s+extends\s+BasePage\s*\{(?:(?!\bclass\s+)[\s\S])*?\bprivate\s+(?:readonly\s+)?\w+(?:\s*:\s*string)?\s*=\s*['"\x60][^'"\x60]*\.add-to-cart-btn`,
            message: 'Clasa ProductPage are selectorul privat .add-to-cart-btn, dar lipsește implementarea metodei valideazaIncarcarea().',
            message_en: 'ProductPage has private selector .add-to-cart-btn, but is missing the valideazaIncarcarea() implementation.',
          },
          {
            pattern: String.raw`\bclass\s+ProductPage\s+extends\s+BasePage\s*\{(?:(?!\bclass\s+)[\s\S])*?\.add-to-cart-btn`,
            message: 'Selectorul .add-to-cart-btn din ProductPage trebuie declarat explicit cu modificatorul private.',
            message_en: 'Selector .add-to-cart-btn in ProductPage must be explicitly declared with the private modifier.',
          },
          {
            pattern: String.raw`\bclass\s+ProductPage\b`,
            message: 'Clasa ProductPage există, dar trebuie să moștenească BasePage (class ProductPage extends BasePage) și să includă .add-to-cart-btn privat.',
            message_en: 'Class ProductPage exists, but must inherit from BasePage (class ProductPage extends BasePage) and include private .add-to-cart-btn.',
          },
        ],
      },
      {
        file: 'pom.ts',
        name: '[pom.ts] 9. Metoda E2E adaugaInCos(produs: ProdusTest) în ProductPage',
        name_en: '[pom.ts] 9. E2E method adaugaInCos(produs: ProdusTest) in ProductPage',
        check: 'regex',
        pattern: String.raw`\bclass\s+ProductPage\s+extends\s+BasePage\s*\{(?:(?!\bclass\s+)[\s\S])*?\badaugaInCos\s*\(\s*(\w+)\s*:\s*ProdusTest\s*\)(?:\s*:\s*(?:void|Promise<void>))?\s*\{[\s\S]*?console\.log\([\s\S]*?\1\.nume`,
        message: 'Cerința 9 eșuată: Adaugă în ProductPage metoda publică adaugaInCos(produs: ProdusTest) care afișează produs.nume în consolă cu console.log.',
        message_en: 'Requirement 9 failed: Add public method adaugaInCos(produs: ProdusTest) in ProductPage that logs produs.nume via console.log.',
        successMessage: 'Metoda adaugaInCos(produs: ProdusTest) folosește contractul ProdusTest și loghează numele produsului.',
        successMessage_en: 'Method adaugaInCos(produs: ProdusTest) enforces the ProdusTest contract and logs the product name.',
        diagnostics: [
          {
            pattern: String.raw`\bclass\s+ProductPage\s+extends\s+BasePage\s*\{(?:(?!\bclass\s+)[\s\S])*?\badaugaInCos\s*\(\s*\w+\s*:\s*Produs\b(?!Test)`,
            message: 'Metoda adaugaInCos primește tipul Produs în loc de tipul utilitar ProdusTest (Omit<Produs, \'id\'>).',
            message_en: 'Method adaugaInCos accepts Produs instead of utility type ProdusTest (Omit<Produs, \'id\'>).',
          },
          {
            pattern: String.raw`\bclass\s+ProductPage\s+extends\s+BasePage\s*\{(?:(?!\bclass\s+)[\s\S])*?\badaugaInCos\s*\(\s*\w+\s*:\s*ProdusTest\s*\)`,
            message: 'Metoda adaugaInCos(produs: ProdusTest) există, dar trebuie să afișeze produs.nume în consolă folosind console.log(...).',
            message_en: 'Method adaugaInCos(produs: ProdusTest) exists, but must log produs.nume using console.log(...).',
          },
        ],
      },
    ]),
  },
  {
    moduleNumber: 9,
    title: 'Sesiunea 9: Setup și Arhitectură Playwright (Codegen)',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-11-19T00:00:00Z'),
    description:
      'Inițializează framework-ul de automatizare Playwright pentru Task Tracker: configurează playwright.config.ts (testDir, timeout 30s, fullyParallel, baseURL, data-testid, trace, proiectul chromium) și curăță primul smoke test generat cu Codegen în task-tracker.spec.ts respectând Zero Hard-Wait Policy.',
    validationRules: JSON.stringify([
      // ---------- playwright.config.ts (Regulile 1–5) ----------
      {
        file: 'playwright.config.ts',
        name: '[playwright.config.ts] 1. Importă defineConfig și devices din @playwright/test',
        name_en: '[playwright.config.ts] 1. Import defineConfig and devices from @playwright/test',
        check: 'regex',
        pattern: String.raw`import\s*(type\s+)?\{(?=[^}]*\bdefineConfig\b)(?=[^}]*\bdevices\b)[^}]*\}\s*from\s*['"]@playwright\/test['"]`,
        message: 'Cerința 1 eșuată: Importă defineConfig și devices din @playwright/test.',
        message_en: 'Requirement 1 failed: Import both defineConfig and devices from @playwright/test.',
        successMessage: 'defineConfig și devices sunt importate corect din @playwright/test.',
        successMessage_en: 'defineConfig and devices are correctly imported from @playwright/test.',
        diagnostics: [
          {
            pattern: String.raw`import\s*(type\s+)?\{[^}]*\bdefineConfig\b[^}]*\}\s*from\s*['"]@playwright\/test['"]`,
            message: "Ai importat defineConfig, dar lipsește devices din '@playwright/test' (import { defineConfig, devices } from '@playwright/test').",
            message_en: "You imported defineConfig, but devices is missing from '@playwright/test' (import { defineConfig, devices } from '@playwright/test').",
          },
        ],
      },
      {
        file: 'playwright.config.ts',
        name: "[playwright.config.ts] 2. Exportă defineConfig și setează testDir: './tests'",
        name_en: "[playwright.config.ts] 2. Default export defineConfig with testDir: './tests'",
        check: 'regex',
        pattern: String.raw`export\s+default\s+defineConfig\(\s*\{[\s\S]*\btestDir\s*:\s*['"]\.\/tests\/?['"]`,
        message: "Cerința 2 eșuată: Exportă implicit defineConfig({...}) și setează testDir: './tests'.",
        message_en: "Requirement 2 failed: Default export defineConfig({...}) and set testDir: './tests'.",
        successMessage: "Exportul implicit defineConfig({...}) și testDir: './tests' sunt configurate corect.",
        successMessage_en: "Default export defineConfig({...}) and testDir: './tests' are properly configured.",
        diagnostics: [
          {
            pattern: String.raw`export\s+default\s+defineConfig\s*\(`,
            message: "Exportul implicit defineConfig({...}) există, dar lipsește proprietatea testDir: './tests'.",
            message_en: "Default export defineConfig({...}) exists, but testDir: './tests' is missing.",
          },
        ],
      },
      {
        file: 'playwright.config.ts',
        name: '[playwright.config.ts] 3. Timeout 30s și execuție paralelă (fullyParallel: true)',
        name_en: '[playwright.config.ts] 3. 30s test timeout and fullyParallel: true',
        check: 'regex',
        pattern: String.raw`^(?=[\s\S]*(?:^|[\s,{])timeout\s*:\s*(?:30_?000|30\s*\*\s*1_?000)\b)(?=[\s\S]*\bfullyParallel\s*:\s*true\b)`,
        message: 'Cerința 3 eșuată: Setează timeout-ul testului la 30 de secunde (30_000, 30000 sau 30 * 1000) și fullyParallel: true.',
        message_en: 'Requirement 3 failed: Set test timeout to 30 seconds (30_000, 30000, or 30 * 1000) and fullyParallel: true.',
        successMessage: 'Timeout-ul de 30s și execuția paralelă (fullyParallel: true) sunt configurate corect.',
        successMessage_en: '30s test timeout and fullyParallel: true are properly configured.',
        diagnostics: [
          {
            pattern: String.raw`\bfullyParallel\s*:\s*false\b`,
            message: 'Proprietatea fullyParallel este setată pe false — schimb-o în fullyParallel: true pentru execuție paralelă.',
            message_en: 'fullyParallel is set to false — change it to fullyParallel: true for parallel test execution.',
          },
          {
            pattern: String.raw`(?:^|[\s,{])timeout\s*:\s*(?:30_?000|30\s*\*\s*1_?000)\b`,
            message: 'Timeout-ul de 30s este configurat corect, dar lipsește fullyParallel: true.',
            message_en: '30s timeout is properly configured, but fullyParallel: true is missing.',
          },
          {
            pattern: String.raw`\bfullyParallel\s*:\s*true\b`,
            message: 'fullyParallel: true este configurat, dar lipsește timeout: 30_000 (30 de secunde) la nivel de test.',
            message_en: 'fullyParallel: true is configured, but test-level timeout: 30_000 (30 seconds) is missing.',
          },
        ],
      },
      {
        file: 'playwright.config.ts',
        name: '[playwright.config.ts] 4. Blocul use (baseURL, testIdAttribute, trace)',
        name_en: '[playwright.config.ts] 4. use block (baseURL, testIdAttribute, trace)',
        check: 'regex',
        pattern: String.raw`\buse\s*:\s*\{(?=[\s\S]*\bbaseURL\s*:\s*(?:process\.env\.\w+\s*(?:\?\?|\|\|)\s*)?['"](?:https:\/\/tasktracker\.qualiadept\.eu|http:\/\/localhost:3000)\/?['"])(?=[\s\S]*\btestIdAttribute\s*:\s*['"]data-testid['"])(?=[\s\S]*\btrace\s*:\s*['"]on-first-retry['"])`,
        message:
          "Cerința 4 eșuată: În blocul use, setează baseURL: 'https://tasktracker.qualiadept.eu' (sau 'http://localhost:3000'), testIdAttribute: 'data-testid' și trace: 'on-first-retry'.",
        message_en:
          "Requirement 4 failed: Inside the use block, set baseURL: 'https://tasktracker.qualiadept.eu' (or 'http://localhost:3000'), testIdAttribute: 'data-testid', and trace: 'on-first-retry'.",
        successMessage: "Blocul use conține baseURL, testIdAttribute: 'data-testid' și trace: 'on-first-retry'.",
        successMessage_en: "use block properly configures baseURL, testIdAttribute: 'data-testid', and trace: 'on-first-retry'.",
        diagnostics: [
          {
            pattern: String.raw`\buse\s*:\s*\{[\s\S]*\bbaseURL\s*:\s*['"](?!https:\/\/tasktracker\.qualiadept\.eu|http:\/\/localhost:3000)`,
            message: "baseURL din blocul use trebuie să fie 'https://tasktracker.qualiadept.eu' (sau 'http://localhost:3000').",
            message_en: "baseURL inside the use block must point to 'https://tasktracker.qualiadept.eu' (or 'http://localhost:3000').",
          },
          {
            pattern: String.raw`\buse\s*:\s*\{[\s\S]*\btestIdAttribute\s*:\s*['"](?!data-testid['"])`,
            message: "testIdAttribute din blocul use trebuie setat exact la 'data-testid'.",
            message_en: "testIdAttribute inside the use block must be set to 'data-testid'.",
          },
          {
            pattern: String.raw`\buse\s*:\s*\{`,
            message: "Blocul use există, dar îi lipsește una dintre proprietățile obligatorii: baseURL, testIdAttribute: 'data-testid' sau trace: 'on-first-retry'.",
            message_en: "The use block exists, but is missing one or more required fields: baseURL, testIdAttribute: 'data-testid', or trace: 'on-first-retry'.",
          },
        ],
      },
      {
        file: 'playwright.config.ts',
        name: "[playwright.config.ts] 5. Proiectul chromium cu devices['Desktop Chrome']",
        name_en: "[playwright.config.ts] 5. chromium project using devices['Desktop Chrome']",
        check: 'regex',
        pattern: String.raw`\bprojects\s*:\s*\[[\s\S]*name\s*:\s*['"]chromium['"][\s\S]*?devices\[\s*['"]Desktop Chrome['"]\s*\]`,
        message: "Cerința 5 eșuată: Configurează în projects cel puțin proiectul chromium folosind devices['Desktop Chrome'].",
        message_en: "Requirement 5 failed: Configure at least the chromium project inside projects using devices['Desktop Chrome'].",
        successMessage: "Proiectul chromium cu devices['Desktop Chrome'] este configurat corect.",
        successMessage_en: "chromium project with devices['Desktop Chrome'] is properly configured.",
        diagnostics: [
          {
            pattern: String.raw`\bprojects\s*:\s*\[[\s\S]*name\s*:\s*['"]chromium['"]`,
            message: "Proiectul chromium este definit în projects, dar lipsește profilul ...devices['Desktop Chrome'].",
            message_en: "Project chromium is defined in projects, but ...devices['Desktop Chrome'] is missing.",
          },
          {
            pattern: String.raw`\bprojects\s*:\s*\[`,
            message: "Blocul projects există, dar lipsește proiectul name: 'chromium' cu devices['Desktop Chrome'].",
            message_en: "The projects array exists, but name: 'chromium' with devices['Desktop Chrome'] is missing.",
          },
        ],
      },
      // ---------- task-tracker.spec.ts (Regulile 6–11) ----------
      {
        file: 'task-tracker.spec.ts',
        name: '[task-tracker.spec.ts] 6. Importă test și expect din @playwright/test',
        name_en: '[task-tracker.spec.ts] 6. Import test and expect from @playwright/test',
        check: 'regex',
        pattern: String.raw`import\s*\{(?=[^}]*\btest\b)(?=[^}]*\bexpect\b)[^}]*\}\s*from\s*['"]@playwright\/test['"]`,
        message: 'Cerința 6 eșuată: Importă test și expect din @playwright/test.',
        message_en: 'Requirement 6 failed: Import test and expect from @playwright/test.',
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
        file: 'task-tracker.spec.ts',
        name: '[task-tracker.spec.ts] 7. Test cu titlu descriptiv și fixture-ul { page }',
        name_en: '[task-tracker.spec.ts] 7. Descriptive test title and { page } fixture',
        check: 'regex',
        pattern: String.raw`\btest\(\s*(['"\x60])(?!test\1)[^'"\x60]{8,}\1\s*,\s*(?:\{[^}]*\}\s*,\s*)?async\s*\(\s*\{[^}]*\bpage\b[^}]*\}\s*\)\s*=>`,
        message: "Cerința 7 eșuată: Definește un test('...', async ({ page }) => { ... }) cu un titlu descriptiv (minim 8 caractere, nu 'test').",
        message_en: "Requirement 7 failed: Define test('...', async ({ page }) => { ... }) with a descriptive title (at least 8 chars, not 'test').",
        successMessage: 'Testul are titlu descriptiv și folosește fixture-ul { page }.',
        successMessage_en: 'Test has a descriptive title and uses the { page } fixture.',
        diagnostics: [
          {
            pattern: String.raw`\btest\(\s*['"\x60]test['"\x60]`,
            message: "Titlul generic 'test' generat de Codegen trebuie înlocuit cu un titlu descriptiv (minim 8 caractere).",
            message_en: "The generic 'test' title generated by Codegen must be replaced with a descriptive title (at least 8 characters).",
          },
          {
            pattern: String.raw`\btest\(\s*(['"\x60])[^'"\x60]{1,7}\1`,
            message: 'Titlul testului este prea scurt (sub 8 caractere) — descrie clar scenariul E2E testat.',
            message_en: 'Test title is too short (under 8 characters) — clearly describe the E2E scenario being tested.',
          },
        ],
      },
      {
        file: 'task-tracker.spec.ts',
        name: "[task-tracker.spec.ts] 8. Navigare relativă cu await page.goto('/')",
        name_en: "[task-tracker.spec.ts] 8. Relative navigation with await page.goto('/')",
        check: 'regex',
        pattern: String.raw`await\s+page\.goto\(\s*['"\x60]\/['"\x60]\s*\)`,
        message: "Cerința 8 eșuată: Navighează relativ folosind await page.goto('/') bazându-te pe baseURL din config.",
        message_en: "Requirement 8 failed: Navigate relatively using await page.goto('/') relying on baseURL from config.",
        successMessage: "Navigarea relativă await page.goto('/') este implementată corect.",
        successMessage_en: "Relative navigation await page.goto('/') is properly implemented.",
        diagnostics: [
          {
            pattern: String.raw`page\.goto\(\s*['"\x60]https?:\/\/`,
            message: "Ai folosit un URL absolut în page.goto(...) — înlocuiește-l cu navigare relativă await page.goto('/') care preia baseURL din playwright.config.ts.",
            message_en: "An absolute URL was used in page.goto(...) — replace it with relative navigation await page.goto('/') using baseURL from playwright.config.ts.",
          },
          {
            pattern: String.raw`page\.goto\(`,
            message: "Apelul page.goto(...) există, dar trebuie scris exact ca await page.goto('/').",
            message_en: "page.goto(...) call exists, but must be written as await page.goto('/').",
          },
        ],
      },
      {
        file: 'task-tracker.spec.ts',
        name: '[task-tracker.spec.ts] 9. Interacțiune input-task-name (.fill) și submit-task-btn (.click)',
        name_en: '[task-tracker.spec.ts] 9. Fill input-task-name and click submit-task-btn',
        check: 'regex',
        pattern: String.raw`getByTestId\(\s*['"]input-task-name['"]\s*\)[\s\S]*?\.fill\([\s\S]*getByTestId\(\s*['"]submit-task-btn['"]\s*\)[\s\S]*?\.click\(`,
        message: 'Cerința 9 eșuată: Completează câmpul getByTestId(\'input-task-name\') cu .fill(...) și apasă getByTestId(\'submit-task-btn\') cu .click().',
        message_en: 'Requirement 9 failed: Fill getByTestId(\'input-task-name\') with .fill(...) and click getByTestId(\'submit-task-btn\') with .click().',
        successMessage: 'Interacțiunile .fill() pe input-task-name și .click() pe submit-task-btn sunt implementate corect.',
        successMessage_en: 'Interactions .fill() on input-task-name and .click() on submit-task-btn are properly implemented.',
        diagnostics: [
          {
            pattern: String.raw`getByTestId\(\s*['"]input-task-name['"]\s*\)[\s\S]*?\.fill\(`,
            message: "Ai completat input-task-name cu .fill(...), dar lipsește click-ul pe getByTestId('submit-task-btn').click().",
            message_en: "input-task-name is filled with .fill(...), but getByTestId('submit-task-btn').click() is missing.",
          },
          {
            pattern: String.raw`getByTestId\(\s*['"]submit-task-btn['"]\s*\)[\s\S]*?\.click\(`,
            message: "Click-ul pe submit-task-btn există, dar lipsește completarea câmpului getByTestId('input-task-name').fill(...) înaintea lui.",
            message_en: "Click on submit-task-btn exists, but filling getByTestId('input-task-name').fill(...) before it is missing.",
          },
        ],
      },
      {
        file: 'task-tracker.spec.ts',
        name: "[task-tracker.spec.ts] 10. Asertare web-first pe task-list (.toContainText)",
        name_en: "[task-tracker.spec.ts] 10. Web-first assertion on task-list (.toContainText)",
        check: 'regex',
        pattern: String.raw`(?:expect\(\s*page\.getByTestId\(\s*['"]task-list['"]\s*\)\s*\)\s*\.toContainText\(|(?:const|let|var)\s+(\w+)\s*=\s*page\.getByTestId\(\s*['"]task-list['"]\s*\)[\s\S]*?expect\(\s*\1\s*\)\s*\.toContainText\()`,
        message: "Cerința 10 eșuată: Verifică cu o asertare web-first că lista conține noul task: await expect(page.getByTestId('task-list')).toContainText(...).",
        message_en: "Requirement 10 failed: Verify with a web-first assertion that the list contains the new task: await expect(page.getByTestId('task-list')).toContainText(...).",
        successMessage: "Asertarea web-first .toContainText(...) pe task-list este implementată corect.",
        successMessage_en: "Web-first assertion .toContainText(...) on task-list is properly implemented.",
        diagnostics: [
          {
            pattern: String.raw`getByTestId\(\s*['"]task-list['"]\s*\)`,
            message: "Localizatorul task-list este referit, dar lipsește asertarea web-first await expect(...).toContainText(...).",
            message_en: "Locator task-list is referenced, but the web-first assertion await expect(...).toContainText(...) is missing.",
          },
          {
            pattern: String.raw`\bexpect\(`,
            message: "Ai folosit expect(...), dar trebuie să verifici lista page.getByTestId('task-list') cu .toContainText(...).",
            message_en: "expect(...) is present, but it must assert on page.getByTestId('task-list') using .toContainText(...).",
          },
        ],
      },
      {
        file: 'task-tracker.spec.ts',
        name: '[task-tracker.spec.ts] 11. Zero Hard-Wait Policy (fără waitForTimeout, force: true, URL absolut)',
        name_en: '[task-tracker.spec.ts] 11. Zero Hard-Wait Policy (no waitForTimeout, force: true, absolute URL)',
        check: 'regexInverted',
        pattern: String.raw`\bwaitForTimeout\s*\(|\bforce\s*:\s*true\b|\.goto\(\s*['"\x60]https?:\/\/`,
        message: 'Cerința 11 eșuată (Zero Hard-Wait Policy): Elimină waitForTimeout(), opțiunea { force: true } și URL-urile absolute din page.goto().',
        message_en: 'Requirement 11 failed (Zero Hard-Wait Policy): Remove waitForTimeout(), { force: true }, and absolute URLs in page.goto().',
        successMessage: 'Politica Zero Hard-Wait este respectată: niciun waitForTimeout(), { force: true } sau URL absolut în goto().',
        successMessage_en: 'Zero Hard-Wait Policy respected: no waitForTimeout(), { force: true }, or absolute URLs in goto().',
        diagnostics: [
          {
            pattern: String.raw`(?=[\s\S]*\bwaitForTimeout\s*\()(?=[\s\S]*\bforce\s*:\s*true\b)`,
            message: 'Zero Hard-Wait Policy încălcată: elimină atât page.waitForTimeout() cât și { force: true } din test.',
            message_en: 'Zero Hard-Wait Policy violated: remove both page.waitForTimeout() and { force: true } from the test.',
          },
          {
            pattern: String.raw`(?=[\s\S]*\.goto\(\s*['"\x60]https?:\/\/)(?=[\s\S]*\bforce\s*:\s*true\b)`,
            message: "Zero Hard-Wait Policy încălcată: ai folosit URL absolut în page.goto() și { force: true } — folosește page.goto('/') și addLocatorHandler().",
            message_en: "Zero Hard-Wait Policy violated: absolute URL in page.goto() and { force: true } detected — use page.goto('/') and addLocatorHandler().",
          },
          {
            pattern: String.raw`\bwaitForTimeout\s*\(`,
            message: 'Ai folosit waitForTimeout() (hard-wait interzis) — șterge-l; Playwright folosește auto-waiting și web-first assertions.',
            message_en: 'waitForTimeout() detected (prohibited hard wait) — remove it; Playwright uses built-in auto-waiting and web-first assertions.',
          },
          {
            pattern: String.raw`\bforce\s*:\s*true\b`,
            message: 'Ai folosit { force: true } la click — elimină-l și tratează overlay-ul promoțional curat cu page.addLocatorHandler().',
            message_en: '{ force: true } detected on click — remove it and handle the promo overlay cleanly with page.addLocatorHandler().',
          },
          {
            pattern: String.raw`\.goto\(\s*['"\x60]https?:\/\/`,
            message: "Ai folosit un URL absolut în page.goto(...) — folosește navigare relativă await page.goto('/') bazată pe baseURL.",
            message_en: "Absolute URL detected in page.goto(...) — use relative navigation await page.goto('/') backed by baseURL.",
          },
        ],
      },
    ]),
  },
  {
    moduleNumber: 10,
    title: 'Sesiunea 10: Navigare și Acțiuni de Bază (Primul Test E2E Manual)',
    validationType: 'DYNAMIC',
    isPublished: true,
    unlockDate: new Date('2026-11-26T00:00:00Z'),
    description:
      'Scrie manual, fără Codegen, prima suită E2E completă pentru Task Tracker v1.1 în task-tracker-e2e.spec.ts: grupare cu test.describe, setup în test.beforeEach (addLocatorHandler + navigare relativă), acțiuni fill / selectOption / click / check / uncheck și respectarea politicii Clean Code & Inspector Hygiene.',
    validationRules: JSON.stringify([
      {
        file: 'task-tracker-e2e.spec.ts',
        name: '[task-tracker-e2e.spec.ts] 1. Importă test și expect din @playwright/test',
        name_en: '[task-tracker-e2e.spec.ts] 1. Import test and expect from @playwright/test',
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
        file: 'task-tracker-e2e.spec.ts',
        name: "[task-tracker-e2e.spec.ts] 2. Grupează testele într-un test.describe('<titlu descriptiv>', () => { ... })",
        name_en: "[task-tracker-e2e.spec.ts] 2. Group the tests in a test.describe('<descriptive title>', () => { ... })",
        check: 'regex',
        pattern: String.raw`\btest\.describe\(\s*(['"\x60])[^'"\x60]{3,}\1\s*,\s*(?:\{[^}]*\}\s*,\s*)?\(\s*\)\s*=>\s*\{`,
        message: "Cerința 2 eșuată: Grupează toate testele într-un test.describe('<titlu descriptiv>', () => { ... }) cu un titlu de minimum 3 caractere.",
        message_en: "Requirement 2 failed: Group all tests inside test.describe('<descriptive title>', () => { ... }) with a title of at least 3 characters.",
        successMessage: 'Suita este grupată corect într-un bloc test.describe cu titlu descriptiv.',
        successMessage_en: 'The suite is properly grouped inside a test.describe block with a descriptive title.',
        diagnostics: [
          {
            pattern: String.raw`\btest\.describe\(\s*(['"\x60])[^'"\x60]{0,2}\1`,
            message: 'Titlul din test.describe(...) este prea scurt — folosește un titlu descriptiv de minimum 3 caractere.',
            message_en: 'The test.describe(...) title is too short — use a descriptive title of at least 3 characters.',
          },
        ],
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        name: "[task-tracker-e2e.spec.ts] 3. test.beforeEach cu page.addLocatorHandler pentru close-promo-btn și await page.goto('/')",
        name_en: "[task-tracker-e2e.spec.ts] 3. test.beforeEach with page.addLocatorHandler for close-promo-btn and await page.goto('/')",
        check: 'regex',
        pattern: String.raw`test\.beforeEach\(\s*async\s*\(\s*\{[^}]*\bpage\b[^}]*\}\s*\)\s*=>\s*\{(?=(?:(?!\btest\()[\s\S])*?\baddLocatorHandler\s*\()(?=(?:(?!\btest\()[\s\S])*?getByTestId\(\s*['"]close-promo-btn['"]\s*\))(?=(?:(?!\btest\()[\s\S])*?await\s+page\.goto\(\s*['"\x60]\/['"\x60]\s*\))`,
        message: "Cerința 3 eșuată: Adaugă un test.beforeEach(async ({ page }) => { ... }) care înregistrează page.addLocatorHandler(...) pentru close-promo-btn și navighează relativ cu await page.goto('/').",
        message_en: "Requirement 3 failed: Add a test.beforeEach(async ({ page }) => { ... }) that registers page.addLocatorHandler(...) for close-promo-btn and navigates relatively with await page.goto('/').",
        successMessage: "Hook-ul test.beforeEach înregistrează addLocatorHandler pentru close-promo-btn și navighează relativ cu await page.goto('/').",
        successMessage_en: "The test.beforeEach hook registers addLocatorHandler for close-promo-btn and navigates relatively via await page.goto('/').",
        diagnostics: [
          {
            pattern: String.raw`test\.beforeEach\([\s\S]*?page\.goto\(\s*['"\x60]https?:\/\/`,
            message: "Ai folosit un URL absolut în test.beforeEach — înlocuiește-l cu navigare relativă await page.goto('/').",
            message_en: "An absolute URL was used inside test.beforeEach — replace it with relative navigation await page.goto('/').",
          },
          {
            pattern: String.raw`test\.beforeEach\(\s*async\s*\(\s*\{[^}]*\bpage\b[^}]*\}\s*\)\s*=>\s*\{(?=(?:(?!\btest\()[\s\S])*?await\s+page\.goto\(\s*['"\x60]\/['"\x60]\s*\))`,
            message: "Hook-ul test.beforeEach face await page.goto('/'), dar lipsește page.addLocatorHandler(...) pentru butonul close-promo-btn.",
            message_en: "test.beforeEach calls await page.goto('/'), but page.addLocatorHandler(...) for close-promo-btn is missing.",
          },
          {
            pattern: String.raw`test\.beforeEach\s*\(`,
            message: "Hook-ul test.beforeEach există, dar trebuie să conțină addLocatorHandler pentru close-promo-btn și await page.goto('/') înaintea primului test().",
            message_en: "test.beforeEach exists, but it must include addLocatorHandler for close-promo-btn and await page.goto('/') before the first test().",
          },
        ],
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        name: '[task-tracker-e2e.spec.ts] 4. Verifică submit-task-btn cu toBeDisabled() înainte și toBeEnabled() după completare',
        name_en: '[task-tracker-e2e.spec.ts] 4. Check submit-task-btn with toBeDisabled() before and toBeEnabled() after filling in',
        check: 'regex',
        pattern: String.raw`^(?=[\s\S]*getByTestId\(\s*['"]submit-task-btn['"]\s*\))(?=[\s\S]*\.toBeDisabled\(\s*\))(?=[\s\S]*\.toBeEnabled\(\s*\))`,
        message: 'Cerința 4 eșuată: Verifică butonul submit-task-btn cu asertări web-first .toBeDisabled() inițial și .toBeEnabled() după completare.',
        message_en: 'Requirement 4 failed: Assert submit-task-btn with web-first assertions .toBeDisabled() initially and .toBeEnabled() after filling in.',
        successMessage: 'Stările submit-task-btn (.toBeDisabled() și .toBeEnabled()) sunt verificate corect cu web-first assertions.',
        successMessage_en: 'submit-task-btn states (.toBeDisabled() and .toBeEnabled()) are properly verified with web-first assertions.',
        diagnostics: [
          {
            pattern: String.raw`expect\(\s*await\b[\s\S]*?(?:isDisabled|isEnabled)`,
            message: 'Ai folosit expect(await ...isDisabled()/isEnabled()) în loc de web-first assertions — folosește await expect(buton).toBeDisabled() și await expect(buton).toBeEnabled().',
            message_en: 'You used expect(await ...isDisabled()/isEnabled()) instead of web-first assertions — use await expect(button).toBeDisabled() and await expect(button).toBeEnabled().',
          },
          {
            pattern: String.raw`\.toBeDisabled\(\s*\)`,
            message: 'Ai verificat .toBeDisabled(), dar lipsește verificarea .toBeEnabled() după completarea câmpului.',
            message_en: '.toBeDisabled() is checked, but .toBeEnabled() after filling the field is missing.',
          },
          {
            pattern: String.raw`\.toBeEnabled\(\s*\)`,
            message: 'Ai verificat .toBeEnabled(), dar lipsește verificarea inițială .toBeDisabled() pe submit-task-btn.',
            message_en: '.toBeEnabled() is checked, but the initial .toBeDisabled() check on submit-task-btn is missing.',
          },
        ],
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        name: "[task-tracker-e2e.spec.ts] 5. fill() pe input-task-name, selectOption('high') pe select-task-priority, click() pe submit-task-btn",
        name_en: "[task-tracker-e2e.spec.ts] 5. fill() on input-task-name, selectOption('high') on select-task-priority, click() on submit-task-btn",
        check: 'regex',
        pattern: String.raw`^(?=[\s\S]*getByTestId\(\s*['"]input-task-name['"]\s*\)[\s\S]*?\.fill\()(?=[\s\S]*getByTestId\(\s*['"]select-task-priority['"]\s*\)[\s\S]*?\.selectOption\(\s*(?:['"\x60]high['"\x60]|\{\s*(?:value\s*:\s*['"]high['"]|label\s*:\s*['"]Ridicată['"])\s*\}|['"]Ridicată['"]))(?=[\s\S]*getByTestId\(\s*['"]submit-task-btn['"]\s*\)[\s\S]*?\.click\()`,
        message: "Cerința 5 eșuată: Completează input-task-name cu .fill(...), alege prioritatea 'high' (sau eticheta 'Ridicată') din select-task-priority cu .selectOption(...) și salvează cu .click() pe submit-task-btn.",
        message_en: "Requirement 5 failed: Fill input-task-name with .fill(...), select priority 'high' (or label 'Ridicată') on select-task-priority with .selectOption(...), and click submit-task-btn.",
        successMessage: "Acțiunile .fill(), .selectOption('high') și .click() pentru crearea task-ului sunt implementate corect.",
        successMessage_en: "Task creation actions .fill(), .selectOption('high'), and .click() are properly implemented.",
        diagnostics: [
          {
            pattern: String.raw`getByTestId\(\s*['"]select-task-priority['"]\s*\)[\s\S]{0,120}?\.fill\(`,
            message: "Ai folosit .fill() pe dropdown-ul select-task-priority — pentru <select> folosește .selectOption('high') (sau { label: 'Ridicată' }).",
            message_en: "You used .fill() on the select-task-priority dropdown — for <select> elements use .selectOption('high') (or { label: 'Ridicată' }).",
          },
          {
            pattern: String.raw`getByTestId\(\s*['"]select-task-priority['"]\s*\)`,
            message: "select-task-priority este referit, dar lipsește .selectOption('high') (sau { value: 'high' } / { label: 'Ridicată' }).",
            message_en: "select-task-priority is referenced, but .selectOption('high') (or { value: 'high' } / { label: 'Ridicată' }) is missing.",
          },
        ],
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        name: "[task-tracker-e2e.spec.ts] 6. Verifică lista cu toContainText(...) și câmpul golit cu toHaveValue('')",
        name_en: "[task-tracker-e2e.spec.ts] 6. Check the list with toContainText(...) and the cleared field with toHaveValue('')",
        check: 'regex',
        pattern: String.raw`^(?=[\s\S]*expect\(\s*(?:page\.getByTestId\(\s*['"]task-list['"]\s*\)|\w+)\s*\)\s*\.toContainText\()(?=[\s\S]*getByTestId\(\s*['"]task-list['"]\s*\))(?=[\s\S]*getByTestId\(\s*['"]input-task-name['"]\s*\)[\s\S]*\.(?:toHaveValue\(\s*(['"\x60])\1\s*\)|toBeEmpty\(\s*\)))`,
        message: "Cerința 6 eșuată: Confirmă apariția task-ului în task-list cu .toContainText(...) și golirea câmpului input-task-name cu .toHaveValue('') (sau .toBeEmpty()).",
        message_en: "Requirement 6 failed: Verify the new task appears in task-list using .toContainText(...) and that input-task-name is cleared with .toHaveValue('') (or .toBeEmpty()).",
        successMessage: "Lista task-list (.toContainText) și resetarea câmpului input-task-name (.toHaveValue('') / .toBeEmpty()) sunt verificate corect.",
        successMessage_en: "task-list (.toContainText) and input-task-name reset (.toHaveValue('') / .toBeEmpty()) are properly verified.",
        diagnostics: [
          {
            pattern: String.raw`expect\(\s*(?:page\.getByTestId\(\s*['"]task-list['"]\s*\)|\w+)\s*\)\s*\.toContainText\(`,
            message: "Ai verificat task-list cu .toContainText(...), dar lipsește verificarea resetării input-ului cu .toHaveValue('') sau .toBeEmpty().",
            message_en: "task-list is asserted with .toContainText(...), but checking that the input cleared via .toHaveValue('') or .toBeEmpty() is missing.",
          },
        ],
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        name: '[task-tracker-e2e.spec.ts] 7. checkbox-task-1: check() + toBeChecked(), apoi uncheck() + not.toBeChecked()',
        name_en: '[task-tracker-e2e.spec.ts] 7. checkbox-task-1: check() + toBeChecked(), then uncheck() + not.toBeChecked()',
        check: 'regex',
        pattern: String.raw`^(?=[\s\S]*getByTestId\(\s*['"\x60]checkbox-task-1['"\x60]\s*\))(?=[\s\S]*\.(?:check\(\s*\)|setChecked\(\s*true\s*\)))(?=[\s\S]*\.toBeChecked\(\s*\))(?=[\s\S]*\.(?:uncheck\(\s*\)|setChecked\(\s*false\s*\)))(?=[\s\S]*(?:\.not\.toBeChecked\(\s*\)|\.toBeChecked\(\s*\{\s*checked\s*:\s*false\s*\}\s*\)))`,
        message: 'Cerința 7 eșuată: Pe checkbox-task-1 folosește .check() + .toBeChecked(), apoi .uncheck() + .not.toBeChecked() (sau setChecked(true/false)).',
        message_en: 'Requirement 7 failed: On checkbox-task-1 use .check() + .toBeChecked(), then .uncheck() + .not.toBeChecked() (or setChecked(true/false)).',
        successMessage: 'Bifarea și debifarea checkbox-task-1 cu check()/uncheck() (sau setChecked) și asertările de stare sunt implementate corect.',
        successMessage_en: 'Checking and unchecking checkbox-task-1 via check()/uncheck() (or setChecked) with state assertions are properly implemented.',
        diagnostics: [
          {
            pattern: String.raw`getByTestId\(\s*['"\x60]checkbox-task-1['"\x60]\s*\)[\s\S]{0,160}?\.click\(`,
            message: 'Ai folosit .click() pe checkbox-task-1 — folosește metodele idempotente .check() / .uncheck() (sau .setChecked(true/false)).',
            message_en: 'You used .click() on checkbox-task-1 — use the idempotent .check() / .uncheck() (or .setChecked(true/false)) methods instead.',
          },
          {
            pattern: String.raw`getByTestId\(\s*['"\x60]checkbox-task-1['"\x60]\s*\)[\s\S]*?\.(?:check\(\s*\)|setChecked\(\s*true\s*\))`,
            message: 'Ai bifat checkbox-task-1, dar lipsește verificarea .toBeChecked() sau pasul de debifare .uncheck() + .not.toBeChecked().',
            message_en: 'checkbox-task-1 is checked, but .toBeChecked() or the uncheck step .uncheck() + .not.toBeChecked() is missing.',
          },
        ],
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        name: '[task-tracker-e2e.spec.ts] 8. Șterge task-ul 1 (delete-btn-1) și confirmă eliminarea',
        name_en: '[task-tracker-e2e.spec.ts] 8. Delete task 1 (delete-btn-1) and confirm its removal',
        check: 'regex',
        pattern: String.raw`^(?=[\s\S]*getByTestId\(\s*['"\x60]delete-btn-1['"\x60]\s*\)[\s\S]*?\.click\()(?=[\s\S]*(?:\.not\.toBeAttached\(|\.toBeHidden\(|\.toHaveCount\(\s*4\s*\)|\.not\.toContainText\(|\.not\.toBeVisible\())`,
        message: 'Cerința 8 eșuată: Dă click pe delete-btn-1 și confirmă eliminarea cu not.toBeAttached(), toBeHidden(), toHaveCount(4), not.toContainText(...) sau not.toBeVisible().',
        message_en: 'Requirement 8 failed: Click delete-btn-1 and verify removal with not.toBeAttached(), toBeHidden(), toHaveCount(4), not.toContainText(...), or not.toBeVisible().',
        successMessage: 'Ștergerea task-ului 1 (delete-btn-1) și asertarea eliminării sunt implementate corect.',
        successMessage_en: 'Deleting task 1 (delete-btn-1) and asserting its removal are properly implemented.',
        diagnostics: [
          {
            pattern: String.raw`getByTestId\(\s*['"\x60]delete-btn-1['"\x60]\s*\)[\s\S]*?\.click\(`,
            message: 'Ai dat click pe delete-btn-1, dar lipsește asertarea care confirmă dispariția (ex: .not.toBeAttached(), .toBeHidden(), .toHaveCount(4) sau .not.toContainText(...)).',
            message_en: 'You clicked delete-btn-1, but the assertion confirming removal is missing (e.g. .not.toBeAttached(), .toBeHidden(), .toHaveCount(4), or .not.toContainText(...)).',
          },
        ],
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        name: '[task-tracker-e2e.spec.ts] 9. Minimum 3 teste cu titluri descriptive și fixture-ul { page }',
        name_en: '[task-tracker-e2e.spec.ts] 9. At least 3 tests with descriptive titles and the { page } fixture',
        check: 'regex',
        pattern: String.raw`(?:[\s\S]*?\btest\(\s*(['"\x60])(?!test\1)[^'"\x60]{8,}\1\s*,\s*(?:\{[^}]*\}\s*,\s*)?async\s*\(\s*\{[^}]*\bpage\b[^}]*\}\s*\)\s*=>){3}`,
        message: "Cerința 9 eșuată: Suita trebuie să conțină cel puțin 3 teste test('...', async ({ page }) => { ... }) cu titluri descriptive de minim 8 caractere (nu 'test').",
        message_en: "Requirement 9 failed: The suite must contain at least 3 tests test('...', async ({ page }) => { ... }) with descriptive titles of at least 8 characters (not 'test').",
        successMessage: 'Suita are cel puțin 3 teste izolate cu titluri descriptive și fixture-ul { page }.',
        successMessage_en: 'The suite defines at least 3 isolated tests with descriptive titles and the { page } fixture.',
        diagnostics: [
          {
            pattern: String.raw`\btest\(\s*['"\x60]test['"\x60]`,
            message: "Titlul generic 'test' din starter trebuie înlocuit cu un titlu descriptiv (minim 8 caractere) și trebuie definite cel puțin 3 teste.",
            message_en: "The generic 'test' title from the starter must be replaced with a descriptive title (at least 8 characters) and at least 3 tests must be defined.",
          },
          {
            pattern: String.raw`(?:[\s\S]*?\btest\(\s*(['"\x60])(?!test\1)[^'"\x60]{8,}\1\s*,){2}`,
            message: 'Ai doar 2 teste cu titluri descriptive — separă scenariile în minimum 3 teste independente (creare, bifare/debifare, ștergere).',
            message_en: 'Only 2 descriptive tests found — split the scenarios into at least 3 independent tests (create, check/uncheck, delete).',
          },
        ],
      },
      {
        file: 'task-tracker-e2e.spec.ts',
        name: '[task-tracker-e2e.spec.ts] 10. Clean Code & Inspector Hygiene (fără page.pause, waitForTimeout, force: true, URL absolut, expect(await))',
        name_en: '[task-tracker-e2e.spec.ts] 10. Clean Code & Inspector Hygiene (no page.pause, waitForTimeout, force: true, absolute URL, expect(await))',
        check: 'regexInverted',
        includeComments: true,
        pattern: String.raw`\bpage\.pause\s*\(|\.pause\s*\(\s*\)|\bwaitForTimeout\s*\(|\bforce\s*:\s*true\b|\.goto\(\s*['"\x60]https?:\/\/|expect\(\s*await\b`,
        message: 'Cerința 10 eșuată (Clean Code & Inspector Hygiene): Elimină oriunde din fișier (inclusiv din comentarii) page.pause(), waitForTimeout(), { force: true }, URL-urile absolute în goto() și expect(await ...).',
        message_en: 'Requirement 10 failed (Clean Code & Inspector Hygiene): Remove everywhere in the file (including comments) page.pause(), waitForTimeout(), { force: true }, absolute URLs in goto(), and expect(await ...).',
        successMessage: 'Politica Clean Code & Inspector Hygiene este respectată integral: fără pauze de debug, așteptări fixe, click forțat, URL absolut sau expect(await).',
        successMessage_en: 'Clean Code & Inspector Hygiene Policy fully respected: no debug pauses, fixed waits, forced actions, absolute URLs, or expect(await).',
        diagnostics: [
          {
            pattern: String.raw`\bpage\.pause\s*\(|\.pause\s*\(\s*\)`,
            message: 'Inspector Hygiene încălcată: ai lăsat page.pause() / .pause() în fișier (sau într-un comentariu) — șterge-l complet înainte de Submit.',
            message_en: 'Inspector Hygiene violated: page.pause() / .pause() was left in the file (or inside a comment) — remove it completely before Submit.',
          },
          {
            pattern: String.raw`\bwaitForTimeout\s*\(`,
            message: 'Zero Hard-Wait Policy încălcată: elimină waitForTimeout() și bazează-te pe auto-waiting + web-first assertions.',
            message_en: 'Zero Hard-Wait Policy violated: remove waitForTimeout() and rely on built-in auto-waiting and web-first assertions.',
          },
          {
            pattern: String.raw`\bforce\s*:\s*true\b`,
            message: 'Zero Hard-Wait Policy încălcată: elimină { force: true } și gestionează overlay-ul promoțional cu page.addLocatorHandler().',
            message_en: 'Zero Hard-Wait Policy violated: remove { force: true } and handle the promo overlay cleanly with page.addLocatorHandler().',
          },
          {
            pattern: String.raw`\.goto\(\s*['"\x60]https?:\/\/`,
            message: "Clean Code încălcat: ai folosit un URL absolut în page.goto(...) — folosește navigare relativă await page.goto('/').",
            message_en: "Clean Code violated: absolute URL detected in page.goto(...) — use relative navigation await page.goto('/').",
          },
          {
            pattern: String.raw`expect\(\s*await\b`,
            message: 'Clean Code încălcat: evită asertările non-retrying de tip expect(await ...) — folosește web-first assertions (await expect(locator).to...).',
            message_en: 'Clean Code violated: avoid non-retrying expect(await ...) assertions — use web-first assertions (await expect(locator).to...).',
          },
        ],
      },
    ]),
  },
  {
    moduleNumber: 11,
    title: 'Sesiunea 11: Filosofia Localizatorilor',
    validationType: 'DYNAMIC',
    isPublished: true,
    unlockDate: new Date('2026-12-03T00:00:00Z'),
    description:
      'Refactorizează o suită E2E legacy în task-tracker-locators.spec.ts folosind locatori orientați spre utilizator (getByRole, getByPlaceholder, getByLabel, getByText), filtrare semantică (.filter({ hasText })), chaining pentru ID-uri dinamice și politica Zero Fragile Selectors & Clean Code.',
    validationRules: JSON.stringify([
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
        diagnostics: [
          {
            pattern: String.raw`\btest\.describe\(\s*(['"\x60])[^'"\x60]{0,2}\1`,
            message: 'Titlul din test.describe(...) este prea scurt — folosește un titlu descriptiv de minimum 3 caractere.',
            message_en: 'The test.describe(...) title is too short — use a descriptive title of at least 3 characters.',
          },
        ],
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
          {
            pattern: String.raw`test\.beforeEach\s*\(`,
            message: "Hook-ul test.beforeEach există, dar trebuie să conțină addLocatorHandler, await page.goto('/') și page.getByRole('listitem').",
            message_en: "test.beforeEach exists, but must include addLocatorHandler, await page.goto('/'), and page.getByRole('listitem').",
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
        successMessage: "Locatorii semantici pentru câmpul de text și select-ul de prioritate sunt implementați corect.",
        successMessage_en: "Semantic locators for the task input and priority dropdown are properly implemented.",
        diagnostics: [
          {
            pattern: String.raw`getByTestId\(\s*['"](?:input-task-name|select-task-priority|submit-task-btn)['"]\s*\)`,
            message: "Ai folosit getByTestId pentru formular — în Modulul 11 trebuie să folosești locatori semantici orientați spre utilizator: getByPlaceholder(...) și getByLabel('Prioritate', { exact: true }).",
            message_en: "You used getByTestId for the form — in Module 11 you must use user-facing semantic locators: getByPlaceholder(...) and getByLabel('Prioritate', { exact: true }).",
          },
          {
            pattern: String.raw`(?:getByPlaceholder\(|getByRole\(\s*['"]textbox['"])`,
            message: "Ai folosit locator semantic pentru câmpul de text, dar lipsește getByLabel('Prioritate') sau getByRole('combobox') pentru prioritate.",
            message_en: "Semantic locator for the text input is present, but getByLabel('Prioritate') or getByRole('combobox') for priority is missing.",
          },
          {
            pattern: String.raw`(?:getByLabel\(\s*['"\x60]Prioritate['"\x60]|getByRole\(\s*['"]combobox['"])`,
            message: "Ai folosit locator semantic pentru prioritate, dar lipsește getByPlaceholder(...) sau getByRole('textbox') pentru numele task-ului.",
            message_en: "Semantic locator for priority is present, but getByPlaceholder(...) or getByRole('textbox') for the task name is missing.",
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
        diagnostics: [
          {
            pattern: String.raw`getByRole\(\s*['"]button['"]\s*,\s*\{[^}]*name\s*:\s*(?:['"\x60]Salveaz[aă]['"\x60]|\/Salveaz[aă]\/i?)`,
            message: "Butonul Salvează folosește getByRole('button'), dar lipsește verificarea stării cu .toBeDisabled() și .toBeEnabled().",
            message_en: "Save button uses getByRole('button'), but .toBeDisabled() and .toBeEnabled() state assertions are missing.",
          },
          {
            pattern: String.raw`(?:\.toBeDisabled\(\s*\)|\.toBeEnabled\(\s*\))`,
            message: "Ai verificat starea butonului, dar trebuie să îl localizezi cu getByRole('button', { name: 'Salvează', exact: true }).",
            message_en: "Button state assertions are present, but it must be located via getByRole('button', { name: 'Salvează', exact: true }).",
          },
        ],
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
        diagnostics: [
          {
            pattern: String.raw`getByRole\(\s*['"]listitem['"]\s*\)[\s\S]*?\.filter\(\s*\{[^}]*\bhasText\b`,
            message: "Ai filtrat rândul cu .filter({ hasText }), dar lipsește verificarea etichetei de prioritate 'Ridicată' (getByText('Ridicată') sau toContainText('Ridicată')).",
            message_en: "Row filtering via .filter({ hasText }) is present, but checking the 'Ridicată' priority badge (getByText('Ridicată') or toContainText('Ridicată')) is missing.",
          },
        ],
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
          {
            pattern: String.raw`getByRole\(\s*['"]checkbox['"]`,
            message: "Ai folosit getByRole('checkbox'), dar lipsește ciclul complet: .check() + .toBeChecked(), apoi .uncheck() + .not.toBeChecked().",
            message_en: "getByRole('checkbox') is used, but the full cycle (.check() + .toBeChecked(), then .uncheck() + .not.toBeChecked()) is incomplete.",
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
        diagnostics: [
          {
            pattern: String.raw`\.getByRole\(\s*['"]button['"]\s*,\s*\{[^}]*name\s*:\s*(?:['"\x60][ȘŞ]terge['"\x60]|\/[ȘŞ]terge\/i?)`,
            message: "Ai dat click pe butonul 'Șterge', dar lipsește asertarea care confirmă dispariția rândului (ex: toHaveCount(0), not.toBeAttached(), toBeHidden() sau not.toBeVisible()).",
            message_en: "You clicked the 'Șterge' button, but the assertion confirming row removal is missing (e.g. toHaveCount(0), not.toBeAttached(), toBeHidden(), or not.toBeVisible()).",
          },
        ],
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
        diagnostics: [
          {
            pattern: String.raw`\btest\(\s*['"\x60]test['"\x60]`,
            message: "Titlul generic 'test' din starter trebuie înlocuit cu un titlu descriptiv (minim 8 caractere) și trebuie definite cel puțin 3 teste.",
            message_en: "The generic 'test' title from the starter must be replaced with a descriptive title (at least 8 characters) and at least 3 tests must be defined.",
          },
          {
            pattern: String.raw`(?:[\s\S]*?\btest\(\s*(['"\x60])(?!test\1)[^'"\x60]{8,}\1\s*,){2}`,
            message: 'Ai doar 2 teste cu titluri descriptive — separă scenariile în minimum 3 teste independente (creare, bifare/debifare, ștergere).',
            message_en: 'Only 2 descriptive tests found — split the scenarios into at least 3 independent tests (create, check/uncheck, delete).',
          },
        ],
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
          {
            pattern: String.raw`\bpage\.pause\s*\(|\.pause\s*\(\s*\)`,
            message: 'Inspector Hygiene încălcată: ai lăsat page.pause() / .pause() în fișier — șterge-l complet înainte de Submit.',
            message_en: 'Inspector Hygiene violated: page.pause() / .pause() was left in the file — remove it completely before Submit.',
          },
          {
            pattern: String.raw`\bforce\s*:\s*true\b`,
            message: 'Zero Hard-Wait Policy încălcată: elimină { force: true } și gestionează overlay-ul promoțional cu page.addLocatorHandler().',
            message_en: 'Zero Hard-Wait Policy violated: remove { force: true } and handle the promo overlay cleanly with page.addLocatorHandler().',
          },
          {
            pattern: String.raw`\.goto\(\s*['"\x60]https?:\/\/`,
            message: "Clean Code încălcat: ai folosit un URL absolut în page.goto(...) — folosește navigare relativă await page.goto('/').",
            message_en: "Clean Code violated: absolute URL detected in page.goto(...) — use relative navigation await page.goto('/').",
          },
          {
            pattern: String.raw`expect\(\s*await\b`,
            message: 'Clean Code încălcat: evită asertările non-retrying de tip expect(await ...) — folosește web-first assertions (await expect(locator).to...).',
            message_en: 'Clean Code violated: avoid non-retrying expect(await ...) assertions — use web-first assertions (await expect(locator).to...).',
          },
        ],
      },
    ]),
  },
  {
    moduleNumber: 12,
    title: 'Sesiunea 12: Web-First Assertions',
    validationType: 'DYNAMIC',
    isPublished: true,
    unlockDate: new Date('2026-12-10T00:00:00Z'),
    description:
      "Manipulează validările de stare cu funcția 'expect'. Asertări pentru vizibilitate și conținut.",
    validationRules: JSON.stringify([
      { type: 'regex', value: 'expect\\(.*\\)\\.to', message: 'Lipsesc asertările web-first' },
    ]),
  },
  {
    moduleNumber: 13,
    title: 'Sesiunea 13: Page Object Model (POM)',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2026-12-17T00:00:00Z'),
    description:
      'Structurarea framework-ului pentru scalabilitate. Creează clase de pagină în TypeScript.',
    validationRules: JSON.stringify([
      { type: 'regex', value: 'class.*Page', message: 'Trebuie să exporți o clasă pentru pagină' },
    ]),
  },
  {
    moduleNumber: 14,
    title: 'Sesiunea 14: Custom Fixtures & Data-Driven',
    validationType: 'DYNAMIC',
    isPublished: true,
    unlockDate: new Date('2027-01-07T00:00:00Z'),
    description: 'Construiește fixtures și rulează teste folosind parametri din JSON.',
    validationRules: JSON.stringify([
      { type: 'regex', value: 'test\\.extend', message: 'Extinde testele folosind fixtures' },
    ]),
  },
  {
    moduleNumber: 15,
    title: 'Sesiunea 15: Global Auth State',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2027-01-14T00:00:00Z'),
    description: 'Salvează sesiunea (storageState) pentru autentificare unică și rapidă.',
    validationRules: JSON.stringify([
      { type: 'regex', value: 'storageState', message: 'Lipseste definirea storageState' },
    ]),
  },
  {
    moduleNumber: 16,
    title: 'Sesiunea 16: API Mocking',
    validationType: 'DYNAMIC',
    isPublished: true,
    unlockDate: new Date('2027-01-21T00:00:00Z'),
    description: 'Interceptarea rețelei. Testează interfața simulând erori de backend 500.',
    validationRules: JSON.stringify([
      { type: 'regex', value: 'page\\.route', message: 'Trebuie să folosești page.route pentru mocking' },
    ]),
  },
  {
    moduleNumber: 17,
    title: 'Sesiunea 17: Reports & Debugging',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2027-01-28T00:00:00Z'),
    description: 'Configurarea Trace Viewer, video la eșec și retry-uri pentru flaky tests.',
    validationRules: JSON.stringify([
      { type: 'regex', value: 'trace:|retries:', message: 'Configurațiile pentru debug sunt incomplete' },
    ]),
  },
  {
    moduleNumber: 18,
    title: 'Sesiunea 18: Git & GitHub Actions (YAML)',
    validationType: 'STATIC',
    isPublished: true,
    unlockDate: new Date('2027-02-04T00:00:00Z'),
    description: 'Scrierea pipeline-ului CI/CD. Sintaxa YAML și declanșatori (on: push).',
    validationRules: JSON.stringify([
      { type: 'regex', value: 'on:\\s*push|jobs:', message: 'Sintaxa fișierului workflow este incorectă' },
    ]),
  },
  {
    moduleNumber: 19,
    title: 'Sesiunea 19: CI/CD Pipeline Execution',
    validationType: 'DYNAMIC',
    isPublished: true,
    unlockDate: new Date('2027-02-11T00:00:00Z'),
    description: 'Rulează containere Ubuntu headless și validează integrarea continuă.',
    validationRules: JSON.stringify([
      { type: 'regex', value: 'runs-on:|npx playwright', message: 'Lipsește comanda de execuție a testelor' },
    ]),
  },
  {
    moduleNumber: 20,
    title: 'Sesiunea 20: Final Demo Day & Review',
    validationType: 'DYNAMIC',
    isPublished: true,
    unlockDate: new Date('2027-02-18T00:00:00Z'),
    description: 'Rularea suitei finale și obținerea scorului maxim pentru certificare.',
    validationRules: JSON.stringify([]),
  },
];

async function main() {
  const modulesArg = process.argv.find((arg) => arg.startsWith('--modules='));
  const targetModules = modulesArg
    ? new Set(
        modulesArg
          .replace('--modules=', '')
          .split(',')
          .map((n) => parseInt(n.trim(), 10))
          .filter((n) => !Number.isNaN(n))
      )
    : null;

  const itemsToSync = targetModules
    ? curriculum.filter((item) => targetModules.has(item.moduleNumber))
    : curriculum;

  console.log('🌱 Starting database seed (Deterministic Stable IDs)...');
  console.log(
    targetModules
      ? `📚 Surgical upsert for modules: [${Array.from(targetModules).sort((a, b) => a - b).join(', ')}]...`
      : '📚 Upserting 20-week curriculum modules into database...'
  );

  for (const item of itemsToSync) {
    const existing = await prisma.assignment.findFirst({
      where: { module: item.moduleNumber },
    });

    const assignmentId = existing
      ? existing.id
      : `00000000-0000-0000-0000-${item.moduleNumber.toString().padStart(12, '0')}`;

    const upsertedAssignment = await prisma.assignment.upsert({
      where: { id: assignmentId },
      update: {
        module: item.moduleNumber,
        title: item.title,
        description: item.description,
        validationType: item.validationType,
        isPublished: item.isPublished,
        isActive: true,
        unlockDate: item.unlockDate,
        validationRules: item.validationRules,
      },
      create: {
        id: assignmentId,
        module: item.moduleNumber,
        title: item.title,
        description: item.description,
        validationType: item.validationType,
        isPublished: item.isPublished,
        isActive: true,
        unlockDate: item.unlockDate,
        validationRules: item.validationRules,
      },
    });

    console.log(
      `   [✓] Module ${upsertedAssignment.module.toString().padStart(2, ' ')}: "${upsertedAssignment.title}" (${upsertedAssignment.validationType}) - ID: ${upsertedAssignment.id}`
    );
  }

  console.log(`✨ Curriculum upserted successfully: ${itemsToSync.length} module(s) synchronized.`);
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
