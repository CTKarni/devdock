import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/contact.js';

const enquiry = {
  name: 'Rahul Sharma', email: 'rahul@example.com', phone: '9876543210',
  college: 'IIT Bombay', branch: 'Computer Science', year: '4th Year',
  title: 'Student Attendance Management System', description: 'A student portal.',
  projectType: 'Web App', plan: 'Builder', contactTime: 'Evening'
};

function setup(t) {
  const keys = ['RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'CONTACT_TO_EMAIL'];
  const previous = keys.map(key => process.env[key]);
  process.env.RESEND_API_KEY = 'test-key-not-real';
  process.env.RESEND_FROM_EMAIL = 'DevDock <enquiries@example.com>';
  process.env.CONTACT_TO_EMAIL = 'owner@example.com';
  t.after(() => keys.forEach((key, i) => {
    if (previous[i] === undefined) delete process.env[key];
    else process.env[key] = previous[i];
  }));
  t.mock.method(console, 'error', () => {});
  return t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, status: 200, json: async () => ({ id: 'email-test-id' })
  }));
}

async function submit(body = enquiry, method = 'POST') {
  const res = {
    code: 200,
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; return this; }
  };
  await handler({ method, body }, res);
  return res;
}

test('sends all enquiry details to the configured inbox with customer reply-to', async t => {
  const fetchMock = setup(t);
  const res = await submit({ ...enquiry, to: 'attacker@example.com', from: 'attacker@example.com' });
  assert.equal(res.code, 200);
  assert.deepEqual(res.data, { success: true });
  assert.equal(fetchMock.mock.callCount(), 1);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(options.headers.Authorization, 'Bearer test-key-not-real');
  assert.equal(options.method, 'POST');
  const email = JSON.parse(options.body);
  assert.equal(email.from, 'DevDock <enquiries@example.com>');
  assert.deepEqual(email.to, ['owner@example.com']);
  assert.equal(email.reply_to, enquiry.email);
  assert.match(email.subject, /Student Attendance/);
  for (const value of Object.values(enquiry)) assert.ok(email.text.includes(value));
  assert.ok(options.signal instanceof AbortSignal);
});

test('preserves customer input as plain text and removes newlines from subject', async t => {
  const fetchMock = setup(t);
  await submit({ ...enquiry, title: 'Student\r\nPortal', description: '<script>alert(1)</script>' });
  const email = JSON.parse(fetchMock.mock.calls[0].arguments[1].body);
  assert.ok(email.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!email.html.includes('<script>'));
  assert.ok(email.text.includes('<script>alert(1)</script>'));
  assert.equal(email.subject, 'New DevDock enquiry: Student Portal');
});

test('rejects unsupported methods without sending email', async t => {
  const fetchMock = setup(t);
  assert.equal((await submit(enquiry, 'GET')).code, 405);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('honeypot returns silent success without sending email', async t => {
  const fetchMock = setup(t);
  assert.deepEqual((await submit({ honeypot: 'bot' })).data, { success: true });
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('invalid input never reaches the email provider', async t => {
  const fetchMock = setup(t);
  for (const body of [undefined, null, [], {},
    { ...enquiry, name: ['Rahul'] }, { ...enquiry, title: '  ' },
    { ...enquiry, email: 'person@mailinator.com' },
    { ...enquiry, email: 'rahul@example.com\r\nBcc: other@example.com' },
    { ...enquiry, phone: '123' }, { ...enquiry, description: 'a'.repeat(10001) }]) {
    // Explicitly pass undefined via a request, rather than submit's default argument.
    const res = { code: 200, status(code) { this.code = code; return this; }, json(data) { this.data = data; return this; } };
    await handler({ method: 'POST', body }, res);
    assert.equal(res.code, 400);
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('each missing configuration value fails safely without sending', async t => {
  const fetchMock = setup(t);
  for (const key of ['RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'CONTACT_TO_EMAIL']) {
    const value = process.env[key];
    delete process.env[key];
    assert.equal((await submit()).code, 503);
    process.env[key] = value;
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('provider rejection never reports success or exposes provider details', async t => {
  const fetchMock = setup(t);
  fetchMock.mock.mockImplementation(async () => ({ ok: false, status: 429 }));
  const res = await submit();
  assert.equal(res.code, 502);
  assert.equal(res.data.success, undefined);
  assert.equal(JSON.stringify(res.data).includes('test-key'), false);
});

test('network failure and timeout return a retryable error', async t => {
  const fetchMock = setup(t);
  for (const error of [new Error('Network failed'), new DOMException('Timeout', 'TimeoutError')]) {
    fetchMock.mock.mockImplementation(async () => { throw error; });
    assert.equal((await submit()).code, 502);
  }
});

test('malformed provider responses never report success', async t => {
  const fetchMock = setup(t);
  for (const json of [async () => ({}), async () => { throw new Error('Invalid JSON'); }]) {
    fetchMock.mock.mockImplementation(async () => ({ ok: true, json }));
    assert.equal((await submit()).code, 502);
  }
});

test('short enquiry supports either contact method and includes the deadline', async t => {
  const provider = setup(t);
  const brief = { name: enquiry.name, brief: 'A campus dashboard', deadline: '2027-03-15' };
  assert.equal((await submit(brief)).code, 400);
  for (const contact of [{ phone: enquiry.phone }, { email: enquiry.email }]) {
    assert.equal((await submit({ ...brief, ...contact })).code, 200);
    const options = provider.mock.calls.at(-1).arguments[1];
    const message = JSON.parse(options.body);
    assert.equal(message.reply_to, contact.email);
    assert.equal(message.html.includes('href="tel:+919876543210"'), Boolean(contact.phone));
    assert.equal(message.html.includes('href="mailto:rahul@example.com"'), Boolean(contact.email));
    assert.ok(message.html.includes(brief.deadline));
    assert.ok(message.text.includes(brief.deadline));
    assert.ok(message.text.includes(brief.brief));
    assert.ok(message.text.includes(contact.phone || contact.email));
  }
});
