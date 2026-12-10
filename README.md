# DevDock

## Local development

Use Node.js 22 or newer.

```sh
npm ci
cp .env.example .env
npm start
```

Open http://localhost:3000. Fill in `.env` privately, then restart the server after changing it. The file is ignored by Git.

## Enquiry emails with Resend

The existing form posts to `/api/contact`. The backend validates the enquiry and sends one plain-text notification through Resend. Replying to that notification addresses the customer. Customer confirmation emails are not enabled.

Configure these server-side environment variables:

| Variable | Value |
| --- | --- |
| `RESEND_API_KEY` | A Resend API key with permission to send emails from your domain |
| `RESEND_FROM_EMAIL` | A sender on your verified domain, such as `DevDock <enquiries@your-domain.com>` |
| `CONTACT_TO_EMAIL` | The inbox that receives enquiries |

1. Create a Resend account and verify your sending domain using the DNS records Resend provides.
2. Create a sending API key. Keep it out of frontend code, Git, and chat messages.
3. Set the variables in `.env` locally and in the hosting project's environment settings for the relevant deployment environment.
4. Deploy the updated backend. For Vercel, `api/contact.js` is the serverless endpoint; `server.js` is only the local preview server. Other hosts must support a server-side Node.js endpoint.
5. Submit a clearly labelled test enquiry and verify receipt in the configured inbox. An API success means Resend accepted the email; check the Resend delivery status and inbox to confirm delivery.

Without configuration, real submissions return an error rather than claiming they were received. Existing Telegram support links are separate from form notifications.

The old Telegram bot token was previously committed to the public repository. Revoke it through BotFather: removing it from current code does not invalidate it or erase Git history.

References: [Resend setup](https://resend.com/docs/send-with-nodejs), [domain verification](https://resend.com/docs/dashboard/domains/introduction).

## Tests

```sh
npm test
```

Tests simulate Resend responses and never send real email. They cover routing, content, validation, missing configuration, and provider failures.
