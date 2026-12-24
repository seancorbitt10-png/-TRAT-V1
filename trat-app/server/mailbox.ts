// Talks to one dedicated cold-email inbox: sends over SMTP and reads replies over IMAP. The two libraries load only
// when used, so the other functions stay small. Everything above this file works against the Transport interface,
// which the tests fake. Erasable TypeScript only.

export interface Login { email: string; smtpHost: string; smtpPort: number; imapHost: string; imapPort: number; username: string; password: string }
export interface OutMail { fromName: string; to: string; subject: string; text: string; messageId: string; inReplyTo?: string; unsub?: string }
export interface InMail { uid: number; from: string; subject: string; text: string; messageId: string; refs: string[]; auto: boolean; bounce: boolean }
export type SendResult = 'sent' | 'rejected' | 'login_failed' | 'failed';
export interface Transport {
  send(box: Login, m: OutMail): Promise<SendResult>;
  /** New mail since the last look, oldest first. Null when the inbox could not be read. */
  read(box: Login, since: { uid: number; validity: string }): Promise<{ mails: InMail[]; uid: number; validity: string } | null>;
  /** Signs in without sending anything. */
  check(box: Login): Promise<'ok' | 'login_failed' | 'failed'>;
}

const stripHtml = (h: string) => h.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+/g, ' ');
const smtp = async (box: Login) => {
  const { createTransport } = await import('nodemailer');
  return createTransport({ host: box.smtpHost, port: box.smtpPort, secure: box.smtpPort === 465, requireTLS: box.smtpPort !== 465, auth: { user: box.username, pass: box.password }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 });
};
const why = (e: unknown): SendResult => {
  const x = e as { code?: string; responseCode?: number };
  if (x?.code === 'EAUTH') return 'login_failed';
  return x?.code === 'EENVELOPE' && Number(x.responseCode) >= 550 && Number(x.responseCode) <= 553 ? 'rejected' : 'failed';
};
interface Part { type?: string; part?: string; childNodes?: Part[] }
const findPart = (n: Part | undefined, type: string): string | null => {
  if (!n) return null;
  if (n.type === type) return n.part ?? '1';
  for (const c of n.childNodes ?? []) {
    const r = findPart(c, type);
    if (r) return r;
  }
  return null;
};

export const realTransport: Transport = {
  async send(box, m) {
    let t: Awaited<ReturnType<typeof smtp>> | null = null;
    try {
      t = await smtp(box);
      await t.sendMail({
        from: { name: m.fromName, address: box.email }, to: m.to, subject: m.subject, text: m.text, messageId: m.messageId,
        ...(m.inReplyTo ? { inReplyTo: m.inReplyTo, references: m.inReplyTo } : {}),
        ...(m.unsub ? { headers: { 'List-Unsubscribe': `<${m.unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}),
      });
      return 'sent';
    } catch (e) {
      return why(e);
    } finally {
      t?.close();
    }
  },
  async check(box) {
    let t: Awaited<ReturnType<typeof smtp>> | null = null;
    try {
      t = await smtp(box);
      await t.verify();
      return 'ok';
    } catch (e) {
      return why(e) === 'login_failed' ? 'login_failed' : 'failed';
    } finally {
      t?.close();
    }
  },
  async read(box, since) {
    if (!box.imapHost) return null;
    const { ImapFlow } = await import('imapflow');
    const c = new ImapFlow({ host: box.imapHost, port: box.imapPort, secure: box.imapPort === 993, doSTARTTLS: box.imapPort === 993 ? undefined : true, auth: { user: box.username, pass: box.password }, logger: false, greetingTimeout: 8_000, socketTimeout: 15_000 });
    c.on('error', () => undefined);
    try {
      await c.connect();
      const lock = await c.getMailboxLock('INBOX');
      try {
        const box2 = c.mailbox as { uidValidity?: bigint; uidNext?: number };
        const validity = String(box2.uidValidity ?? '');
        const fresh = since.uid > 0 && since.validity === validity;
        const found = await c.search(fresh ? { uid: `${since.uid + 1}:*` } : { since: new Date(Date.now() - 3 * 86_400_000) }, { uid: true });
        const uids = (Array.isArray(found) ? found : []).filter((u) => !fresh || u > since.uid).sort((a, b) => a - b).slice(0, 25);
        const mails: InMail[] = [];
        if (uids.length) {
          for await (const m of c.fetch(uids, { uid: true, envelope: true, bodyStructure: true, headers: ['references', 'in-reply-to', 'auto-submitted', 'x-autoreply', 'precedence', 'content-type'] }, { uid: true })) {
            const head = (m.headers ? m.headers.toString('utf8') : '').replace(/\r?\n[ \t]+/g, ' ');
            const from = (m.envelope?.from?.[0]?.address ?? '').toLowerCase();
            const bounce = /^(mailer-daemon|postmaster)@/.test(from) || /multipart\/report/i.test(head);
            mails.push({ uid: m.uid, from, subject: (m.envelope?.subject ?? '').slice(0, 200), text: '', messageId: (m.envelope?.messageId ?? '').slice(0, 300), refs: (head.match(/<[^<>\s]{5,250}>/g) ?? []).slice(0, 20), auto: /auto-submitted:\s*auto-(replied|generated)|x-autoreply:\s*yes/i.test(head), bounce });
            (mails[mails.length - 1] as InMail & { bs?: unknown }).bs = m.bodyStructure;
          }
          for (const m of mails as (InMail & { bs?: Part })[]) {
            const plain = findPart(m.bs, 'text/plain');
            const part = plain ?? findPart(m.bs, 'text/html');
            const parts = m.bounce ? [part, findPart(m.bs, 'message/delivery-status'), findPart(m.bs, 'message/rfc822'), findPart(m.bs, 'text/rfc822-headers')] : [part];
            for (const p of parts.filter(Boolean) as string[]) {
              const d = await c.download(String(m.uid), p, { uid: true, maxBytes: 40_000 });
              const chunks: Buffer[] = [];
              if (d?.content) for await (const ch of d.content) chunks.push(ch as Buffer);
              m.text += Buffer.concat(chunks).toString('utf8') + '\n';
            }
            if (!plain && part) m.text = stripHtml(m.text);
            m.text = m.text.slice(0, 20_000);
            delete m.bs;
          }
        }
        return { mails, uid: uids.length ? uids[uids.length - 1] : fresh ? since.uid : Math.max(0, (box2.uidNext ?? 1) - 1), validity };
      } finally {
        lock.release();
      }
    } catch {
      return null;
    } finally {
      await c.logout().catch(() => c.close());
    }
  },
};
