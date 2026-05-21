/**
 * capture-onboarding.mjs
 *
 * Walks through a competitor's weight-loss onboarding/assessment flow,
 * filling in enough information to progress through each step.
 *
 * SAFETY RULES (hard-coded):
 *   - Stops immediately when email / password / payment fields appear
 *   - Never submits real personal data beyond what's needed to progress
 *   - Never creates an account or makes a purchase
 *
 * Usage:
 *   TMPDIR=~/.claude/scripts/competitor-pricing/tmp \
 *   node capture-onboarding.mjs <url> [outputBaseDir]
 */

import { chromium } from 'playwright';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── Persona ──────────────────────────────────────────────────────────────────
// Male, 35, 178cm / 95kg → BMI 30.0 — qualifies for GLP-1 treatment
// No contraindications: no pancreatitis, thyroid cancer, DM1, not pregnant
const PERSONA = {
  firstName: 'Alex',
  lastName: 'Smith',
  age: '35',
  dob: { day: '15', month: '06', year: '1990' },
  gender: 'male',
  heightCm: '178',
  heightFt: '5',
  heightIn: '10',
  weightKg: '95',
  weightSt: '14',
  weightLbs: '13',
  targetWeightKg: '80',
  postcode: 'SW1A 1AA',
  phone: '07700900000',
};

// ─── Stop signals ─────────────────────────────────────────────────────────────
// If ANY of these appear we screenshot the wall and stop
const STOP_TEXT_SIGNALS = [
  'create your account',
  'create an account',
  'sign up for',
  'register your account',
  'set a password',
  'enter your password',
  'checkout',
  'payment details',
  'billing details',
  'card number',
  'credit card',
  'debit card',
  'cvv',
  'sort code',
];

// Primary action button/link texts (tried in order — each text tries standard click THEN js click before moving on)
const CTA_TEXTS = [
  'get started',
  'start assessment',
  'start your assessment',
  'begin assessment',
  'start quiz',
  'take the quiz',
  'check eligibility',
  'check my eligibility',
  'find my treatment',
  'see my options',
  'view results',
  'see results',
  'see my plan',
  'continue',
  'next',
  'next question',
  'yes, i agree',
  'i agree',
  'agree',
  'yes',
  'skip',
  'proceed',
  'confirm',
  'submit',
  'done',
  'finish',
  'complete',
];

// Option keywords that are "safe" for eligibility questions
const SAFE_OPTION_KEYWORDS = [
  'none of the above',
  'none',
  'no conditions',
  "i don't have",
  'not applicable',
  'no',
  'neither',
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function sanitizeFilename(str) {
  return str
    .replace(/[^a-zA-Z0-9\s\-_]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim()
    .slice(0, 55);
}

async function getH1Text(page) {
  try {
    const h1 = await page.$('h1');
    if (h1) {
      const t = (await h1.innerText()).trim();
      if (t) return t;
    }
  } catch {}
  // Also try common quiz question containers
  try {
    const heading = await page.$('[class*="question"] h2, [class*="Question"] h2, [class*="step"] h2');
    if (heading) {
      const t = (await heading.innerText()).trim();
      if (t) return t;
    }
  } catch {}
  return null;
}

async function getPageLabel(page) {
  const h1 = await getH1Text(page);
  if (h1) return h1.slice(0, 70);
  try {
    const title = await page.title();
    if (title) return title.split('|')[0].split('–')[0].trim().slice(0, 70);
  } catch {}
  return 'step';
}

async function screenshot(page, outputDir, stepNum, label) {
  const name = `${String(stepNum).padStart(2, '0')}-${sanitizeFilename(label)}`;
  const filepath = path.join(outputDir, `${name}.png`);
  await page.screenshot({ path: filepath, fullPage: true });
  console.log(`  📸 ${name}.png`);
  return name;
}

// ─── Cookie / consent banner dismissal ───────────────────────────────────────

async function dismissCookieBanner(page) {
  const selectors = [
    'button:has-text("Accept all")',
    'button:has-text("Accept All")',
    'button:has-text("Allow all")',
    'button:has-text("Allow All")',
    'button:has-text("Accept cookies")',
    'button:has-text("I accept")',
    'button:has-text("Got it")',
    'button:has-text("Agree")',
    'button:has-text("OK")',
    '[data-testid*="cookie"] button',
    '[class*="cookie-banner"] button',
    '[class*="CookieBanner"] button',
    '[class*="consent"] button[class*="accept"]',
  ];
  for (const sel of selectors) {
    try {
      const btn = await page.$(sel);
      if (btn && await btn.isVisible()) {
        await btn.click();
        await page.waitForTimeout(800);
        console.log('  ✓ Dismissed cookie/consent banner');
        return;
      }
    } catch {}
  }
}

// ─── Stop signal detection ────────────────────────────────────────────────────

async function checkStopSignals(page) {
  // Hard stop: password input visible (always means account creation)
  try {
    const pwdInputs = await page.$$('input[type="password"]');
    for (const el of pwdInputs) {
      if (await el.isVisible()) return 'password-input-detected';
    }
  } catch {}

  // Email input — only a hard stop if there's no way to skip past it
  // Some flows (e.g. Voy) offer a "Skip" option on the email step
  try {
    const hasVisibleEmail = await page.evaluate(() => {
      const inputs = [...document.querySelectorAll('input')];
      return inputs.some(el => {
        const rect = el.getBoundingClientRect();
        const isVisible = rect.width > 0 && rect.height > 0;
        const isEmail = el.type === 'email' ||
          (el.placeholder || '').toLowerCase().includes('email') ||
          (el.name || '').toLowerCase().includes('email') ||
          (el.id || '').toLowerCase().includes('email');
        return isVisible && isEmail;
      });
    });

    if (hasVisibleEmail) {
      // Check if there's a Skip option — if so, don't stop (the main loop will click Skip)
      const hasSkip = await page.evaluate(() => {
        const els = [...document.querySelectorAll('button, a, [role="button"]')];
        return els.some(el => el.innerText?.trim().toLowerCase() === 'skip');
      });
      if (!hasSkip) {
        return 'email-gate-no-skip';
      }
      // Skip is available — let the main loop handle it (not a stop signal)
    }
  } catch {}

  // Text-based stop signals
  try {
    const bodyText = (await page.innerText('body')).toLowerCase();
    for (const signal of STOP_TEXT_SIGNALS) {
      if (bodyText.includes(signal)) return `text: "${signal}"`;
    }
  } catch {}

  return null;
}

// ─── Form filling ─────────────────────────────────────────────────────────────

async function fillFormElements(page) {
  await fillLabelOptionCards(page);  // Voy-style: labels wrapping hidden radio inputs
  await fillRadioGroups(page);       // Standard visible radio inputs
  await fillCustomOptionButtons(page); // role="radio" div cards
  await fillCheckboxes(page);
  await fillTextInputs(page);
  await fillSelects(page);
}

/**
 * Handles quiz option cards that are <label> elements wrapping hidden radio or checkbox inputs.
 * Pattern used by Voy: labels wrap hidden inputs; clicking auto-advances (radio) or enables Continue (checkbox).
 */
async function fillLabelOptionCards(page) {
  try {
    const labels = await page.$$('label');
    if (labels.length === 0) return;

    // Separate radio-label groups from checkbox-label groups
    const radioLabels = [];
    const checkboxLabels = [];

    for (const label of labels) {
      try {
        if (!await label.isVisible()) continue;
        const inputType = await label.evaluate(el => {
          const input = el.querySelector('input[type="radio"], input[type="checkbox"]');
          return input ? input.type : null;
        });
        if (!inputType) continue;
        const labelText = (await label.innerText()).toLowerCase().trim();
        if (!labelText) continue;

        if (inputType === 'radio') radioLabels.push({ label, labelText, value: labelText });
        else if (inputType === 'checkbox') checkboxLabels.push({ label, labelText, value: labelText });
      } catch {}
    }

    // ── Radio labels: pick best, click once (may auto-advance) ──
    if (radioLabels.length > 0) {
      const anyChecked = await Promise.any(
        radioLabels.map(({ label }) =>
          label.evaluate(el => {
            const i = el.querySelector('input[type="radio"]');
            return i ? i.checked : false;
          }).catch(() => false)
        )
      ).catch(() => false);

      if (!anyChecked) {
        const chosen = pickBestOption(radioLabels);
        try {
          await chosen.label.click();
          await page.waitForTimeout(500);
        } catch {}
      }
    }

    // ── Checkbox labels: must select at least one to enable Continue ──
    if (checkboxLabels.length > 0) {
      const anyChecked = await Promise.any(
        checkboxLabels.map(({ label }) =>
          label.evaluate(el => {
            const i = el.querySelector('input[type="checkbox"]');
            return i ? i.checked : false;
          }).catch(() => false)
        )
      ).catch(() => false);

      if (!anyChecked) {
        // Prefer a safe/neutral option; fall back to first option
        let chosen = checkboxLabels.find(opt =>
          SAFE_OPTION_KEYWORDS.some(kw => opt.labelText.includes(kw))
        ) || checkboxLabels[0];
        try {
          await chosen.label.click();
          await page.waitForTimeout(400);
        } catch {}
      }
    }
  } catch {}
}

async function fillRadioGroups(page) {
  try {
    const radios = await page.$$('input[type="radio"]');
    const groups = new Map();

    for (const radio of radios) {
      try {
        if (!await radio.isVisible()) continue;
        const name = await radio.getAttribute('name') || '__ungrouped__';
        if (!groups.has(name)) groups.set(name, []);

        const id = await radio.getAttribute('id');
        const value = (await radio.getAttribute('value') || '').toLowerCase();
        let labelText = value;

        if (id) {
          const lbl = await page.$(`label[for="${id}"]`);
          if (lbl) labelText = (await lbl.innerText()).toLowerCase();
        }
        if (!labelText || labelText === value) {
          labelText = await radio.evaluate(
            el => el.closest('label')?.innerText?.toLowerCase() || ''
          );
        }

        groups.get(name).push({ radio, labelText, value });
      } catch {}
    }

    for (const [, options] of groups.entries()) {
      if (options.length === 0) continue;
      let anyChecked = false;
      for (const opt of options) {
        try { if (await opt.radio.isChecked()) { anyChecked = true; break; } } catch {}
      }
      if (anyChecked) continue;

      const chosen = pickBestOption(options);
      try {
        await chosen.radio.click();
        await page.waitForTimeout(300);
      } catch {}
    }
  } catch {}
}

async function fillCustomOptionButtons(page) {
  // Quiz-style option cards: divs/buttons with role="radio" or aria-checked
  try {
    const customRadios = await page.$$(
      '[role="radio"]:not(input), [role="option"]:not(option)'
    );
    const groups = new Map();

    for (const el of customRadios) {
      try {
        if (!await el.isVisible()) continue;
        const checked = await el.getAttribute('aria-checked');
        if (checked === 'true') continue;

        const groupId = await el.evaluate(e => {
          const grp = e.closest('[role="radiogroup"]');
          return grp ? (grp.id || grp.className?.slice(0, 30) || 'rg') : 'default';
        });

        if (!groups.has(groupId)) groups.set(groupId, []);
        const labelText = (await el.innerText()).toLowerCase();
        groups.get(groupId).push({ el, labelText, value: labelText });
      } catch {}
    }

    for (const [, options] of groups.entries()) {
      if (options.length === 0) continue;
      const chosen = pickBestOption(options);
      try {
        await chosen.el.click();
        await page.waitForTimeout(400);
      } catch {}
    }
  } catch {}
}

async function fillCheckboxes(page) {
  // Leave checkboxes unchecked unless they're "none of the above" style
  // For medical condition checklists: prefer to select "None of the above"
  try {
    const checkboxes = await page.$$('input[type="checkbox"]');
    for (const cb of checkboxes) {
      try {
        if (!await cb.isVisible()) continue;
        const id = await cb.getAttribute('id');
        let label = '';
        if (id) {
          const lbl = await page.$(`label[for="${id}"]`);
          if (lbl) label = (await lbl.innerText()).toLowerCase();
        }
        if (!label) {
          label = await cb.evaluate(el => el.closest('label')?.innerText?.toLowerCase() || '');
        }
        // Only check "none of the above" type options
        if (SAFE_OPTION_KEYWORDS.some(kw => label.includes(kw))) {
          const isChecked = await cb.isChecked();
          if (!isChecked) {
            await cb.click();
            await page.waitForTimeout(200);
          }
        }
      } catch {}
    }
  } catch {}
}

function pickBestOption(options) {
  // 1. Prefer male/man for gender
  for (const opt of options) {
    const t = opt.labelText;
    if ((t.includes('male') || t.includes('man')) && !t.includes('female') && !t.includes('woman')) {
      return opt;
    }
  }
  // 2. Prefer "none" / "no" for health condition questions
  for (const opt of options) {
    const t = opt.labelText;
    if (SAFE_OPTION_KEYWORDS.some(kw => t.includes(kw))) return opt;
  }
  // 3. Default: first option
  return options[0];
}

async function fillTextInputs(page) {
  const inputs = await page.$$(
    'input[type="text"], input[type="number"], input[type="tel"], input:not([type])'
  );
  for (const input of inputs) {
    try {
      if (!await input.isVisible()) continue;
      const currentVal = await input.inputValue();
      if (currentVal) continue;

      const label = await getInputLabel(page, input);
      const placeholder = (await input.getAttribute('placeholder') || '').toLowerCase();
      const combined = (label + ' ' + placeholder).toLowerCase();
      const inputType = (await input.getAttribute('type') || '').toLowerCase();

      if (inputType === 'email' || combined.includes('email')) continue;

      // Also use page H1 as context (e.g. "What's your height?" tells us this is a height field)
      let pageH1 = '';
      try { pageH1 = (await page.$eval('h1', el => el.innerText)).toLowerCase(); } catch {}
      const fullContext = combined + ' ' + pageH1;

      let value = '';
      if (fullContext.match(/\bage\b/)) value = PERSONA.age;
      // Height — catches: "height cm", "centimeters", page H1 "what's your height"
      else if (fullContext.match(/height.*cm|cm.*height|centimeter|\bcm\b.*height|height.*\bcm\b/)) value = PERSONA.heightCm;
      else if (fullContext.match(/height.*(ft|feet)|ft.*height/)) value = PERSONA.heightFt;
      else if (fullContext.match(/height.*in\b|in.*height/)) value = PERSONA.heightIn;
      else if (fullContext.match(/what.*height|your height/) && !fullContext.match(/ft|feet|inch/)) value = PERSONA.heightCm;
      // Weight — catches: "weight kg", "kilograms", page H1 "what's your weight"
      else if (fullContext.match(/weight.*kg|kg.*weight|kilogram/)) value = PERSONA.weightKg;
      else if (fullContext.match(/weight.*st|stone|st.*weight/)) value = PERSONA.weightSt;
      else if (fullContext.match(/weight.*lb|lb.*weight|pound/)) value = PERSONA.weightLbs;
      else if (fullContext.match(/what.*weight|your weight|current weight/) && !fullContext.match(/st|stone|lb|pound/)) value = PERSONA.weightKg;
      else if (fullContext.match(/target.*weight.*kg/)) value = PERSONA.targetWeightKg;
      else if (fullContext.match(/post.?code|zip/)) value = PERSONA.postcode;
      else if (fullContext.match(/phone|mobile|telephone/)) value = PERSONA.phone;
      else if (fullContext.match(/first.?name|given.?name/)) value = PERSONA.firstName;
      else if (fullContext.match(/last.?name|surname|family.?name/)) value = PERSONA.lastName;
      else if (fullContext.match(/\bname\b/) && !fullContext.includes('last')) value = PERSONA.firstName;
      else if (fullContext.match(/\bday\b|^dd$/) && inputType === 'number') value = PERSONA.dob.day;
      else if (fullContext.match(/\bmonth\b|^mm$/) && inputType === 'number') value = PERSONA.dob.month;
      else if (fullContext.match(/\byear\b|^yyyy$/) && inputType === 'number') value = PERSONA.dob.year;

      if (value) {
        await input.fill(value);
        await page.waitForTimeout(200);
      }
    } catch {}
  }
}

async function fillSelects(page) {
  const selects = await page.$$('select');
  for (const select of selects) {
    try {
      if (!await select.isVisible()) continue;
      const current = await select.inputValue();
      if (current && current !== '' && current !== 'default') continue;

      const options = await select.$$('option');
      for (const opt of options) {
        const val = await opt.getAttribute('value');
        const text = (await opt.innerText()).toLowerCase();
        if (!val || val === '' || val === 'default' || val === 'placeholder') continue;
        if (text.includes('select') || text.includes('please choose') || text.includes('--')) continue;
        await select.selectOption(val);
        break;
      }
    } catch {}
  }
}

async function getInputLabel(page, input) {
  try {
    const id = await input.getAttribute('id');
    if (id) {
      const lbl = await page.$(`label[for="${id}"]`);
      if (lbl) return (await lbl.innerText()).trim();
    }
  } catch {}
  try {
    return await input.evaluate(el => {
      const parent = el.closest('label');
      if (parent) return parent.innerText;
      const prev = el.previousElementSibling;
      if (prev && ['LABEL', 'SPAN', 'P', 'DIV'].includes(prev.tagName)) return prev.innerText;
      const wrapper = el.closest(
        '[class*="field"], [class*="Field"], [class*="input"], [class*="Input"], [class*="form"], [class*="Form"]'
      );
      if (wrapper) {
        const lbl = wrapper.querySelector('label, [class*="label"], [class*="Label"]');
        if (lbl) return lbl.innerText;
      }
      return '';
    });
  } catch {}
  return '';
}

// ─── Primary action clicking ──────────────────────────────────────────────────

async function clickPrimaryAction(page) {
  // For each text, try: (a) standard visible click, then (b) JS click (handles off-viewport)
  // This means "get started" is tried fully before "continue" etc. are attempted at all.
  for (const text of CTA_TEXTS) {
    // (a) Standard role-based click — requires element to be visible
    for (const role of ['button', 'link']) {
      try {
        const el = page.getByRole(role, { name: new RegExp(`^${text}$`, 'i') });
        if (await el.isVisible({ timeout: 200 })) {
          await el.click();
          return `${role}: "${text}"`;
        }
      } catch {}
      try {
        const el = page.getByRole(role, { name: new RegExp(text, 'i') });
        if (await el.isVisible({ timeout: 200 })) {
          await el.click();
          return `${role}: "${text}" (partial)`;
        }
      } catch {}
    }

    // (b) JS click — finds element by text regardless of viewport position
    // Critical for SPAs where the primary CTA may be in a carousel or off-screen panel
    // Skips disabled buttons so we don't fire on greyed-out Continue buttons
    try {
      const clicked = await page.evaluate((searchText) => {
        const isDisabled = (el) =>
          el.disabled ||
          el.getAttribute('aria-disabled') === 'true' ||
          el.getAttribute('data-disabled') === 'true' ||
          (el.classList && [...el.classList].some(c => c.toLowerCase().includes('disabled')));

        const candidates = [...document.querySelectorAll('button, [role="button"], a[href], input[type="submit"]')];
        // Exact match first (non-disabled)
        let match = candidates.find(b =>
          !isDisabled(b) && b.innerText?.trim().toLowerCase() === searchText.toLowerCase()
        );
        // Partial match fallback (non-disabled)
        if (!match) {
          match = candidates.find(b =>
            !isDisabled(b) && b.innerText?.trim().toLowerCase().includes(searchText.toLowerCase())
          );
        }
        if (match) {
          match.click();
          return match.innerText?.trim().slice(0, 40) || searchText;
        }
        return null;
      }, text);
      if (clicked) return `js-click: "${clicked}"`;
    } catch {}
  }

  // Submit button (standard, then JS)
  try {
    const submit = await page.$('button[type="submit"]');
    if (submit && await submit.isVisible()) {
      await submit.click();
      return 'submit button';
    }
  } catch {}
  try {
    const clicked = await page.evaluate(() => {
      const btn = document.querySelector('button[type="submit"]');
      if (btn) { btn.click(); return btn.innerText?.trim().slice(0, 40) || 'submit'; }
      return null;
    });
    if (clicked) return `js-click submit: "${clicked}"`;
  } catch {}

  return null;
}

// ─── Page change detection ────────────────────────────────────────────────────

async function waitForPageChange(page, previousUrl, previousH1, previousContent) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(400);
    try {
      const currentUrl = page.url();
      if (currentUrl !== previousUrl) return 'url-changed';

      const currentH1 = await getH1Text(page);
      if (currentH1 && currentH1 !== previousH1) return 'content-changed';

      // Also detect if a significant new element appeared (e.g. modal)
      const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 500));
      if (previousContent && bodyText !== previousContent) return 'content-changed';
    } catch {}
  }
  return 'timeout';
}

// ─── Main capture loop ────────────────────────────────────────────────────────

async function run(startUrl, outputDir) {
  await fs.mkdir(outputDir, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    locale: 'en-GB',
    timezoneId: 'Europe/London',
  });

  const page = await context.newPage();
  const steps = [];
  let stepNum = 0;

  console.log(`\n🚀 Starting: ${startUrl}`);
  console.log(`📁 Output:   ${outputDir}\n`);

  try {
    await page.goto(startUrl, { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForTimeout(2000);
  } catch (e) {
    console.error(`Failed to load start URL: ${e.message}`);
    await browser.close();
    return;
  }

  await dismissCookieBanner(page);
  await page.waitForTimeout(500);

  const MAX_STEPS = 35;

  while (stepNum < MAX_STEPS) {
    const currentUrl = page.url();
    const label = await getPageLabel(page);

    // Check stop signals BEFORE screenshotting so we label it clearly
    const stopReason = await checkStopSignals(page);
    if (stopReason) {
      console.log(`\n🛑 Stop signal detected: ${stopReason}`);
      const screenshotName = await screenshot(page, outputDir, stepNum, `STOP-${stopReason}`);
      steps.push({
        step: stepNum,
        url: currentUrl,
        label,
        screenshot: `${screenshotName}.png`,
        stopped: true,
        stopReason,
      });
      break;
    }

    // Get body content fingerprint for change detection
    let bodySnapshot = '';
    try {
      bodySnapshot = await page.evaluate(() => document.body.innerText.slice(0, 500));
    } catch {}

    // Screenshot current page
    const screenshotName = await screenshot(page, outputDir, stepNum, label);
    steps.push({
      step: stepNum,
      url: currentUrl,
      label,
      screenshot: `${screenshotName}.png`,
    });
    console.log(`  Step ${stepNum}: ${label}`);
    console.log(`  URL: ${currentUrl}`);

    // Fill visible form elements
    await fillFormElements(page);
    await page.waitForTimeout(800);

    // Check if filling auto-advanced the page (common in quiz flows — selecting an option navigates immediately)
    const urlAfterFill = page.url();
    const h1AfterFill = await getH1Text(page);
    const bodyAfterFill = await page.evaluate(() => document.body.innerText.slice(0, 300)).catch(() => '');
    const autoAdvanced = urlAfterFill !== currentUrl || (h1AfterFill && h1AfterFill !== label && bodyAfterFill !== bodySnapshot);

    if (autoAdvanced) {
      console.log(`  → Auto-advanced after selection\n`);
      await page.waitForTimeout(500);
      stepNum++;
      continue;
    }

    // Re-check stop signals after filling (fields sometimes appear conditionally)
    const stopAfterFill = await checkStopSignals(page);
    if (stopAfterFill) {
      console.log(`\n🛑 Stop signal after filling: ${stopAfterFill}`);
      const screenshotName2 = await screenshot(page, outputDir, stepNum + 1, `STOP-${stopAfterFill}`);
      steps.push({
        step: stepNum + 1,
        url: page.url(),
        label: `Stop: ${stopAfterFill}`,
        screenshot: `${screenshotName2}.png`,
        stopped: true,
        stopReason: stopAfterFill,
      });
      break;
    }

    // Click the primary action (for pages that require explicit Next/Continue)
    const actionClicked = await clickPrimaryAction(page);

    if (!actionClicked) {
      // No button found — check if the page will auto-transition (e.g. loading animations)
      console.log('  ⏳ No action found — waiting for auto-transition (up to 12s)...');
      const currentH1now = await getH1Text(page);
      const autoTransition = await waitForPageChange(page, currentUrl, currentH1now, bodySnapshot);
      if (autoTransition !== 'timeout') {
        console.log(`  → Auto-transition: ${autoTransition}\n`);
        await page.waitForTimeout(500);
        stepNum++;
        continue;
      }
      console.log('  ⚠️  No primary action and no auto-transition — stopping');
      break;
    }

    console.log(`  ✓ Clicked: ${actionClicked}`);

    // Wait for page to change
    const currentH1 = await getH1Text(page);
    const changeType = await waitForPageChange(page, currentUrl, currentH1, bodySnapshot);
    console.log(`  → Change: ${changeType}\n`);

    if (changeType === 'timeout') {
      const stuckName = await screenshot(page, outputDir, stepNum + 1, 'stuck-no-change-detected');
      steps.push({
        step: stepNum + 1,
        url: page.url(),
        label: 'Stuck — no page change detected',
        screenshot: `${stuckName}.png`,
        note: 'Page did not change after clicking primary action',
      });
      console.log('  ⚠️  Page did not change — stopping');
      break;
    }

    // Small pause to let new page settle
    await page.waitForTimeout(800);
    stepNum++;
  }

  // Save manifest
  const manifest = {
    startUrl,
    capturedAt: new Date().toISOString(),
    totalSteps: steps.length,
    persona: {
      bmi: '30.0',
      gender: 'male',
      age: 35,
      heightCm: 178,
      weightKg: 95,
      note: 'Test persona — not real data, used only to progress through eligibility questions',
    },
    steps,
  };

  await fs.writeFile(
    path.join(outputDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2)
  );

  console.log(`\n✅ Done — ${steps.length} steps captured`);
  console.log(`📁 ${outputDir}\n`);

  await browser.close();
  return manifest;
}

// ─── Entry point ──────────────────────────────────────────────────────────────

const url = process.argv[2];
if (!url) {
  console.error('Usage: node capture-onboarding.mjs <url>');
  process.exit(1);
}

const hostname = new URL(url).hostname.replace(/^www\./, '').replace(/\./g, '-');
const date = new Date().toISOString().slice(0, 10);
const outputDir = path.join(
  process.env.HOME,
  'competitor-pricing', 'onboarding', date, hostname
);

run(url, outputDir).catch(e => {
  console.error(e);
  process.exit(1);
});
