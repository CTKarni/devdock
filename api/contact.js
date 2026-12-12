const BLOCKED_DOMAINS = [
  'mailinator.com','tempmail.com','guerrillamail.com','10minutemail.com',
  'throwaway.email','yopmail.com','fakeinbox.com','trashmail.com',
  'dispostable.com','sharklasers.com','spamgourmet.com','maildrop.cc',
  'getairmail.com','spamfree24.org','mailnull.com','spamhere.com',
  'filzmail.com','spam4.me','binkmail.com','bob.email'
];

const FAKE_EMAILS = [
  'test@test.com','hello@gmail.com','test@gmail.com','admin@admin.com',
  'fake@fake.com','user@user.com','abc@abc.com','example@example.com',
  'test@yahoo.com','hello@yahoo.com','dummy@gmail.com','noone@gmail.com'
];

const FAKE_NAMES = [
  'test','hello','asdf','qwerty','admin','user',
  'abc','xyz','fake','dummy','null','none','na','n/a'
];

function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const lower = email.toLowerCase().trim();
  const emailRegex = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
  if (!emailRegex.test(lower)) return false;
  if (FAKE_EMAILS.includes(lower)) return false;
  const domain = lower.split('@')[1];
  if (BLOCKED_DOMAINS.includes(domain)) return false;
  const local = lower.split('@')[0];
  if (local.length < 3) return false;
  return true;
}

function isValidPhone(phone) {
  if (!phone) return false;
  const digits = phone.toString().replace(/[\s\-\+]/g, '');
  if (!/^\d+$/.test(digits)) return false;
  if (digits.length === 10) return true;
  if (digits.length === 12 && digits.startsWith('91')) return true;
  return false;
}

function isValidName(name) {
  if (!name || name.length < 3) return false;
  if (FAKE_NAMES.includes(name.toLowerCase().trim())) return false;
  if (/^[^a-zA-Z]+$/.test(name)) return false;
  return true;
}

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, character => entities[character]);
}

function enquiryHtml(fields) {
  const { name, email, phone, title, brief, description, plan, deadline } = fields;
  const details = [
    ['Preferred plan', plan || 'Still deciding'], ['Target deadline', deadline || 'Not specified'],
    ['Email', email], ['Mobile', phone], ['College', fields.college], ['Branch', fields.branch],
    ['Academic year', fields.year], ['Project type', fields.projectType], ['Contact time', fields.contactTime]
  ];
  const rows = details.filter(([, value]) => value).map(([label, value]) =>
    `<tr><th align="left" scope="row" style="padding:8px 12px 8px 0;color:#475569;font-weight:normal">${label}</th>
     <td style="padding:8px 0">${escapeHtml(value)}</td></tr>`
  ).join('');
  const actions = [];
  if (email) {
    const address = encodeURIComponent(email).replace('%40', '@');
    actions.push(['Reply by email', `mailto:${address}`]);
  }
  if (phone) {
    const digits = phone.replace(/\D/g, '');
    actions.push(['Call enquirer', `tel:+${digits.length === 10 ? '91' : ''}${digits}`]);
  }
  const buttons = actions.map(([label, href]) =>
    `<a href="${href}" style="display:inline-block;margin:4px 8px 4px 0;padding:11px 18px;background:#165bd6;color:#ffffff;border-radius:7px;text-decoration:none;font-weight:bold">${label}</a>`
  ).join('');
  const project = [title, brief, description].filter(Boolean).map(value =>
    `<p style="margin:8px 0 14px">${escapeHtml(value).replace(/\r\n|\r|\n/g, '<br>')}</p>`
  ).join('');
  return `<!doctype html><html lang="en"><body style="margin:0;padding:16px;background:#f1f5f9;color:#172237;font:16px/1.5 Arial,sans-serif">
    <div style="max-width:580px;margin:auto;border:1px solid #dbe3ee;border-radius:12px;background:#ffffff;overflow-wrap:anywhere">
      <div style="padding:18px 24px;background:#163466;color:#ffffff;font-size:20px;font-weight:bold">DevDock</div>
      <div style="padding:24px">
        <h1 style="margin:0;font-size:24px">New project enquiry</h1>
        <p style="margin:4px 0 22px">From ${escapeHtml(name)}</p>
        <h2 style="font-size:16px;margin:0">Project brief</h2>${project}
        <table cellspacing="0" cellpadding="0" style="width:100%;font-size:15px;border-top:1px solid #dbe3ee">${rows}</table>
        <div style="margin-top:18px">${buttons}</div>
      </div>
    </div></body></html>`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Invalid request.' });
    }

    // Silently accept bot submissions without sending an email.
    if (body.honeypot) {
      return res.status(200).json({ success: true });
    }

    const fields = ['name', 'email', 'phone', 'college', 'branch', 'year',
      'title', 'description', 'projectType', 'plan', 'contactTime', 'brief', 'deadline'];
    const values = {};
    for (const field of fields) {
      const value = body[field] ?? '';
      const maxLength = ['description', 'brief'].includes(field) ? 10000 : 500;
      if (typeof value !== 'string' || value.length > maxLength) {
        return res.status(400).json({ error: 'Invalid or overly long form field.' });
      }
      values[field] = value.trim();
    }

    const { name, email, phone, college, branch, year, title, description,
      projectType, plan, contactTime, brief, deadline } = values;
    if (!name || (!email && !phone) || (!title && !brief)) {
      return res.status(400).json({ error: 'Missing required fields.' });
    }
    if (!isValidName(name)) return res.status(400).json({ error: 'Invalid name provided.' });
    if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Invalid or disposable email address.' });
    if (phone && !isValidPhone(phone)) return res.status(400).json({ error: 'Invalid phone number.' });
    if (brief && brief.length < 5) return res.status(400).json({ error: 'Please add a few words about your project.' });
    if (title && title.length < 5) return res.status(400).json({ error: 'Project title too short.' });

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.RESEND_FROM_EMAIL?.trim();
    const to = process.env.CONTACT_TO_EMAIL?.trim();
    if (!apiKey || !from || !to) {
      console.error('Contact email configuration is incomplete.');
      return res.status(503).json({ error: 'We cannot accept requests right now. Please try again later.' });
    }

    // Plain text keeps all customer input literal, including HTML-like text.
    const text = `New Project Request — DevDock

Name: ${name}
Email: ${email || 'Not provided'}
Phone: ${phone || 'Not provided'}
${brief ? `Project brief: ${brief}\nTarget deadline: ${deadline || 'Not decided'}\nPreferred plan: ${plan || 'Not decided'}` : `College / University: ${college || 'Not provided'}
Branch: ${branch || 'Not provided'}
Academic year: ${year || 'Not provided'}

Project title: ${title}
Project type: ${projectType || 'Not specified'}
Preferred plan: ${plan || 'Not decided'}
Preferred contact time: ${contactTime || 'Not specified'}

Project description:
${description || 'No description provided'}`}`;

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [to],
        ...(email && { reply_to: email.toLowerCase() }),
        subject: `New DevDock enquiry: ${(title || brief).replace(/[\r\n]+/g, ' ').slice(0, 150)}`,
        html: enquiryHtml(values),
        text
      }),
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      console.error('Resend rejected the enquiry email; status:', response.status);
      return res.status(502).json({ error: 'Your request could not be sent. Please try again.' });
    }
    const result = await response.json();
    if (!result.id) {
      return res.status(502).json({ error: 'Your request could not be sent. Please try again.' });
    }
    return res.status(200).json({ success: true });
  } catch {
    console.error('Contact email delivery failed.');
    return res.status(502).json({ error: 'Your request could not be sent. Please try again.' });
  }
}
