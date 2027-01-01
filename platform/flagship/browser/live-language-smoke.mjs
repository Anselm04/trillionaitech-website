// Run with the existing flagship Playwright/Chrome dependencies.
// Read-only production check; never submit forms or initiate checkout.
import { launchBrowser, enableSemantics, waitForText, clickName,
  assertFitsViewport } from './support.mjs';
const origin = 'https://trillionaitech.com';
const browser = await launchBrowser();
try {
  for (const viewport of [{width:1440,height:900},{width:390,height:844}]) {
    const context = await browser.newContext({viewport, serviceWorkers:'block'});
    try {
      await context.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        return url.origin === origin && ['GET','HEAD'].includes(req.method())
          ? route.continue() : route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      await page.goto(origin, {waitUntil:'domcontentloaded'});
      await enableSemantics(page);
      await waitForText(page, 'One intelligent ecosystem.');
      for (const [name, label, code, headline] of [
        ['Te reo Māori','Reo: Te reo Māori','mi','Kotahi te pūnaha atamai.'],
        ['العربية','اللغة: العربية','ar','منظومة ذكية واحدة.'],
      ]) {
        await clickName(page,'Language: English');
        await clickName(page,name);
        await waitForText(page,headline);
        await assertFitsViewport(page,code);
        await page.reload({waitUntil:'domcontentloaded'});
        await enableSemantics(page);
        await waitForText(page,headline);
        if (await page.locator('html').getAttribute('lang') !== code)
          throw new Error('Language persistence failed: '+code);
        await clickName(page,label);
        await clickName(page,'English');
        await waitForText(page,'One intelligent ecosystem.');
      }
      console.log('PASS production smoke', viewport);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
