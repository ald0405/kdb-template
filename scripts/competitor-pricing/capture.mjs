#!/usr/bin/env node
/**
 * Competitor Pricing Capture Script
 * Captures per-category treatment pages (weight-loss, ED, hair-loss, testosterone)
 * across configured competitors. Uses Playwright for screenshots + text extraction.
 *
 * Output: ~/competitor-pricing/runs/YYYY-MM-DD/{slug}/{category}/
 */

import { chromium } from 'playwright';
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { homedir } from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = dirname(dirname(__dirname)); // repo root
const CONFIG_PATH = join(__dirname, 'competitors.json');
const OUTPUT_BASE = join(PROJECT_ROOT, 'reports/competitor/runs');

const today = new Date().toISOString().split('T')[0];
const RUN_DIR = join(OUTPUT_BASE, today);

// Keywords used to discover category pages when no URL is configured
const CATEGORY_KEYWORDS = {
  'weight-loss':          ['weight loss', 'weight-loss', 'slimming', 'mounjaro', 'wegovy', 'ozempic', 'semaglutide', 'tirzepatide', 'orlistat', 'glp-1'],
  'erectile-dysfunction': ['erectile dysfunction', 'erectile-dysfunction', 'ed treatment', 'sildenafil', 'viagra', 'tadalafil', 'cialis', 'sexual health'],
  'hair-loss':            ['hair loss', 'hair-loss', 'finasteride', 'minoxidil', 'hair thinning', 'alopecia', 'baldness'],
  'testosterone':         ['testosterone', 'trt', 'testosterone replacement', 'low t', 'testosterone deficiency', 'hypogonadism', 'hormone therapy']
};

const CATEGORY_SLUGS = {
  'weight-loss':          ['/weight-loss', '/weight-loss-medication', '/weight-management', '/slimming', '/obesity'],
  'erectile-dysfunction': ['/erectile-dysfunction', '/ed', '/ed-treatment', '/sildenafil', '/sexual-health'],
  'hair-loss':            ['/hair-loss', '/hair-loss-treatment', '/finasteride', '/minoxidil', '/hair'],
  'testosterone':         ['/testosterone', '/trt', '/testosterone-replacement', '/testosterone-deficiency', '/low-t', '/hormone-therapy']
};

async function discoverCategoryUrl(page, baseUrl, category) {
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(1500);
  } catch {
    return null;
  }

  const keywords = CATEGORY_KEYWORDS[category] || [];

  // Search nav/footer links for category keywords
  const discovered = await page.evaluate((kws) => {
    const links = Array.from(document.querySelectorAll('a[href]'));
    for (const link of links) {
      const text = (link.textContent || '').toLowerCase().trim();
      const href = (link.getAttribute('href') || '').toLowerCase();
      if (kws.some(k => text.includes(k) || href.includes(k.replace(/\s+/g, '-')))) {
        return link.href;
      }
    }
    return null;
  }, keywords);

  if (discovered) return discovered;

  // Try common URL slugs
  const origin = new URL(baseUrl).origin;
  for (const slug of (CATEGORY_SLUGS[category] || [])) {
    const candidate = origin + slug;
    try {
      const resp = await page.goto(candidate, { waitUntil: 'domcontentloaded', timeout: 15000 });
      if (resp && resp.status() < 400) {
        return page.url();
      }
    } catch {
      // try next
    }
  }

  return null;
}

async function extractText(page) {
  return await page.evaluate(() => {
    const ignoreTags = new Set(['script', 'style', 'noscript', 'svg', 'iframe', 'img', 'video', 'audio']);
    function getVisibleText(node) {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      if (ignoreTags.has(node.tagName.toLowerCase())) return '';
      const style = window.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return '';
      return Array.from(node.childNodes).map(getVisibleText).join(' ');
    }
    const raw = document.body ? getVisibleText(document.body) : '';
    return raw.replace(/\s+/g, ' ').trim().slice(0, 60000);
  });
}

async function dismissCookieBanner(page) {
  const acceptTexts = [
    'Accept all cookies', 'Accept all', 'Accept cookies', 'Accept All Cookies',
    'I accept', 'I agree', 'Agree and continue', 'Got it', 'Allow all'
  ];
  try {
    const selectors = [
      '[id*="cookie"] button[class*="accept" i]',
      '[class*="cookie-banner"] button',
      '[class*="cookie-consent"] button',
      '[id*="consent"] button[class*="accept" i]',
      'button[data-testid*="accept" i]',
    ];
    for (const sel of selectors) {
      const el = page.locator(sel).first();
      if (await el.isVisible({ timeout: 300 }).catch(() => false)) {
        await el.click();
        await page.waitForTimeout(400);
        return;
      }
    }
    for (const text of acceptTexts) {
      const btn = page.getByRole('button', { name: text, exact: false }).first();
      if (await btn.isVisible({ timeout: 300 }).catch(() => false)) {
        await btn.click();
        await page.waitForTimeout(400);
        return;
      }
    }
  } catch {
    // Best-effort — never block the capture
  }
}

async function captureCategory(page, competitor, category, url) {
  const catDir = join(RUN_DIR, competitor.slug, category);
  mkdirSync(catDir, { recursive: true });

  const result = {
    competitor: competitor.name,
    slug: competitor.slug,
    category,
    url,
    screenshotPath: null,
    textPath: null,
    capturedAt: new Date().toISOString(),
    error: null
  };

  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 40000 });
    await page.waitForTimeout(2500);
    await dismissCookieBanner(page);

    // Scroll to trigger lazy-loaded content
    await page.evaluate(async () => {
      await new Promise(resolve => {
        let totalHeight = 0;
        const timer = setInterval(() => {
          window.scrollBy(0, 400);
          totalHeight += 400;
          if (totalHeight >= document.body.scrollHeight) {
            clearInterval(timer);
            window.scrollTo(0, 0);
            resolve();
          }
        }, 120);
      });
    });
    await page.waitForTimeout(800);

    const screenshotPath = join(catDir, 'screenshot.png');
    await page.screenshot({ path: screenshotPath, fullPage: true });
    result.screenshotPath = screenshotPath;

    const text = await extractText(page);
    const textPath = join(catDir, 'content.txt');
    writeFileSync(textPath, text);
    result.textPath = textPath;

  } catch (err) {
    result.error = err.message;
  }

  writeFileSync(join(catDir, 'result.json'), JSON.stringify(result, null, 2));
  return result;
}

async function captureCompetitor(browser, competitor) {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('console', () => {});
  page.on('pageerror', () => {});

  const compResults = [];
  const categories = Object.entries(competitor.categories || {});

  for (const [category, configuredUrl] of categories) {
    process.stdout.write(`    ${category}... `);

    if (configuredUrl === null) {
      // Not offered — try to discover, but don't force it
      const discovered = await discoverCategoryUrl(page, competitor.url, category);
      if (discovered) {
        process.stdout.write(`discovered → `);
        const result = await captureCategory(page, competitor, category, discovered);
        result.discovered = true;
        compResults.push(result);
        console.log(result.error ? `✗ ${result.error}` : `✓ ${discovered}`);
      } else {
        console.log(`— not offered`);
        compResults.push({
          competitor: competitor.name, slug: competitor.slug, category,
          url: null, notOffered: true, capturedAt: new Date().toISOString()
        });
      }
    } else {
      const result = await captureCategory(page, competitor, category, configuredUrl);
      console.log(result.error ? `✗ ${result.error}` : `✓ ${configuredUrl}`);
      compResults.push(result);
    }
  }

  await page.close();
  return compResults;
}

async function main() {
  if (!existsSync(CONFIG_PATH)) {
    console.error(`Config not found: ${CONFIG_PATH}`);
    process.exit(1);
  }

  const competitors = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  mkdirSync(RUN_DIR, { recursive: true });

  console.log(`Competitor pricing capture — ${today}`);
  console.log(`Output: ${RUN_DIR}\n`);

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  const allResults = [];

  for (const competitor of competitors) {
    console.log(`→ ${competitor.name}`);
    const results = await captureCompetitor(browser, competitor);
    allResults.push(...results);
  }

  await browser.close();

  const successCount = allResults.filter(r => r.screenshotPath && !r.error).length;
  const totalAttempted = allResults.filter(r => !r.notOffered).length;

  const manifest = {
    date: today,
    capturedAt: new Date().toISOString(),
    runDir: RUN_DIR,
    successCount,
    totalAttempted,
    categories: ['weight-loss', 'erectile-dysfunction', 'hair-loss', 'testosterone'],
    results: allResults
  };

  writeFileSync(join(RUN_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

  console.log(`\n─────────────────────────────────────`);
  console.log(`Captured: ${successCount}/${totalAttempted} category pages`);
  console.log(`Run dir:  ${RUN_DIR}`);
}

main().catch(err => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
