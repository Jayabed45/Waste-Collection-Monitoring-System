const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeBase64(value: string) {
  return btoa(String.fromCharCode(...encoder.encode(value)));
}

function smtpReplyText(bytes: Uint8Array) {
  return decoder.decode(bytes).replace(/\r?\n/g, ' ').trim();
}

async function readReply(reader: ReadableStreamDefaultReader<Uint8Array>) {
  let response = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) throw new Error('SMTP server closed the connection unexpectedly.');
    response += decoder.decode(value, { stream: true });
    const lines = response.split('\r\n').filter(Boolean);
    const lastLine = lines.at(-1);
    if (lastLine && /^\d{3} /.test(lastLine)) {
      const code = Number(lastLine.slice(0, 3));
      if (code >= 400) throw new Error(`Gmail SMTP rejected the request: ${smtpReplyText(encoder.encode(response))}`);
      return response;
    }
  }
}

async function command(
  writer: WritableStreamDefaultWriter<Uint8Array>,
  reader: ReadableStreamDefaultReader<Uint8Array>,
  line: string,
) {
  await writer.write(encoder.encode(`${line}\r\n`));
  return await readReply(reader);
}

function cleanHeader(value: string) {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export async function sendSmtpEmail({
  to,
  subject,
  body,
}: {
  to: string;
  subject: string;
  body: string;
}) {
  const username = Deno.env.get('GMAIL_USER')?.trim();
  const password = Deno.env.get('GMAIL_APP_PASSWORD')?.replace(/\s/g, '');
  const fromName = cleanHeader(Deno.env.get('MAIL_FROM_NAME') || 'Waste Collection');
  if (!username || !password) {
    throw new Error('Email is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in Supabase Edge Function Secrets.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new Error('A valid sender and recipient email address are required.');
  }

  const connection = await Deno.connectTls({ hostname: 'smtp.gmail.com', port: 465 });
  const reader = connection.readable.getReader();
  const writer = connection.writable.getWriter();
  try {
    await readReply(reader);
    await command(writer, reader, 'EHLO waste-collection.local');
    await command(writer, reader, 'AUTH LOGIN');
    await command(writer, reader, encodeBase64(username));
    await command(writer, reader, encodeBase64(password));
    await command(writer, reader, `MAIL FROM:<${username}>`);
    await command(writer, reader, `RCPT TO:<${to}>`);
    await command(writer, reader, 'DATA');

    const safeSubject = cleanHeader(subject);
    const encodedSubject = `=?UTF-8?B?${encodeBase64(safeSubject)}?=`;
    const message = [
      `From: ${fromName} <${username}>`,
      `To: <${to}>`,
      `Subject: ${encodedSubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      encodeBase64(body).match(/.{1,76}/g)?.join('\r\n') ?? '',
      '.',
      '',
    ].join('\r\n');
    await writer.write(encoder.encode(message));
    await readReply(reader);
    // The final DATA reply confirms delivery. QUIT is best-effort: a socket
    // close here must not make the caller report a successful send as failed.
    try { await writer.write(encoder.encode('QUIT\r\n')); } catch { /* Gmail may close after accepting the message. */ }
  } finally {
    try { await writer.close(); } catch { /* The SMTP response may already have closed the stream. */ }
    try { await reader.cancel(); } catch { /* The SMTP response may already have closed the stream. */ }
    try { connection.close(); } catch { /* The writable or readable stream may have closed the socket already. */ }
  }
}
