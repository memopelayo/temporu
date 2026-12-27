// Browser regression: typing the 6th OTP digit must keep the code and submit verify with the token.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.png': 'image/png', '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://alta.test');
    let path = decodeURIComponent(url.pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(root, '.' + path);
    if (!file.startsWith(root + '/')) throw new Error('bad path');
    const bytes = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = 'http://alta.test:' + server.address().port;

const fakeSdk = `
export function createClient() {
  const session = { user: { id: 'master-1', email: 'master@ejemplo.com' }, access_token: 'tok' };
  window.__otpCalls = [];
  return {
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      signInWithPassword: async () => ({ data: { session }, error: null }),
      signOut: async () => ({ error: null }),
    },
    rpc: async (name) => {
      if (name === 'is_platform_master') return { data: true, error: null };
      if (name === 'installer_businesses') return { data: [], error: null };
      return { data: null, error: { message: 'unexpected rpc ' + name } };
    },
    functions: {
      invoke: async (name, args) => {
        const body = (args && args.body) || {};
        window.__otpCalls.push({ name, body });
        if (name !== 'alta-cliente') return { data: { sent: false }, error: null };
        if (body.action === 'start' || body.action === 'resend') {
          return { data: { ok: true, pending: true, userId: 'client-1', email: body.email }, error: null };
        }
        if (body.action === 'status') {
          return { data: { ok: true, confirmed: false, userId: 'client-1', email: body.email }, error: null };
        }
        if (body.action === 'verify') {
          await new Promise((r) => setTimeout(r, window.__verifyDelay || 350));
          if (window.__verifyFail) {
            const message = window.__verifyFail;
            return {
              data: { ok: false, message },
              error: { message: 'Edge Function returned a non-2xx status code', context: { status: 400, json: async () => ({ ok: false, message }) } },
            };
          }
          return { data: { ok: true, confirmed: true, passwordPending: true, userId: 'client-1', email: body.email }, error: null };
        }
        return { data: { ok: false, message: 'No se pudo completar.' }, error: null };
      },
    },
    from: () => { throw new Error('unexpected table'); },
  };
}
`;

async function openAlta(page) {
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js')) {
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: fakeSdk });
    }
    if (url.startsWith(origin + '/')) return route.continue();
    return route.abort();
  });
  await page.goto(origin + '/alta/', { waitUntil: 'networkidle' });
  await page.getByTestId('new-business').click();
  await page.getByTestId('client-email').fill('cliente@ejemplo.com');
  await page.getByTestId('send-link').click();
  await page.getByTestId('otp-code').waitFor();
}

let browser;
try {
  browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    headless: true,
    args: ['--host-resolver-rules=MAP alta.test 127.0.0.1'],
  });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1',
    isMobile: true,
    hasTouch: true,
  });

  await openAlta(page);
  const input = page.getByTestId('otp-code');
  await input.click();
  let typed = '';
  for (const digit of ['5', '6', '4', '4', '6']) {
    await input.press(digit);
    typed += digit;
    assert.equal(await input.inputValue(), typed);
    assert.equal(await page.locator('#err').evaluate((el) => el.hidden), true);
  }

  await input.press('7');
  await page.getByRole('button', { name: 'Confirmando código…' }).waitFor();
  assert.equal(await input.inputValue(), '564467');
  assert.equal(await page.locator('#err').evaluate((el) => el.hidden), true);
  assert.notEqual(await page.locator('#err').textContent(), 'Escribe los 6 dígitos del correo.');
  const verifyCalls = await page.evaluate(() => (window.__otpCalls || []).filter((row) => row.body && row.body.action === 'verify'));
  assert.equal(verifyCalls.length, 1);
  assert.deepEqual(verifyCalls[0].body, { action: 'verify', email: 'cliente@ejemplo.com', token: '564467' });
  await page.getByText('¿Qué tipo de negocio es?').waitFor();

  const failPage = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await openAlta(failPage);
  await failPage.evaluate(() => { window.__verifyFail = 'Ese código no coincide. Revisa los 6 dígitos e intenta de nuevo.'; });
  const failInput = failPage.getByTestId('otp-code');
  await failInput.click();
  for (const digit of ['5', '6', '4', '4', '6', '7']) await failInput.press(digit);
  await failPage.getByText('Ese código no coincide. Revisa los 6 dígitos e intenta de nuevo.').waitFor();
  assert.equal(await failInput.inputValue(), '564467');
  assert.equal(await failPage.locator('#err').textContent(), 'Ese código no coincide. Revisa los 6 dígitos e intenta de nuevo.');
  const failVerify = await failPage.evaluate(() => (window.__otpCalls || []).filter((row) => row.body && row.body.action === 'verify'));
  assert.deepEqual(failVerify[0].body, { action: 'verify', email: 'cliente@ejemplo.com', token: '564467' });

  const pastePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await openAlta(pastePage);
  await pastePage.evaluate(() => { window.__verifyDelay = 200; });
  await pastePage.getByTestId('otp-code').evaluate((el) => {
    el.focus();
    const data = new DataTransfer();
    data.setData('text', '564467');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
  });
  await pastePage.getByRole('button', { name: 'Confirmando código…' }).waitFor();
  assert.equal(await pastePage.getByTestId('otp-code').inputValue(), '564467');
  const pasteVerify = await pastePage.evaluate(() => (window.__otpCalls || []).filter((row) => row.body && row.body.action === 'verify'));
  assert.deepEqual(pasteVerify[0].body.token, '564467');
  await pastePage.getByText('¿Qué tipo de negocio es?').waitFor();

  console.log('PASS browser: OTP sixth digit keeps 564467, shows loading, and verifies with the token');
} finally {
  if (browser) await browser.close();
  await new Promise((r) => server.close(r));
}
