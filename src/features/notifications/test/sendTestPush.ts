export const testChannel = 'admin-push-tests';

type Ticket = { status: 'ok' | 'error'; id?: string; message?: string };

export async function sendTestPush(to: string, testId: string) {
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify([{
      to,
      title: 'Waste Collection',
      body: 'Your test push notification arrived.',
      channelId: testChannel,
      sound: 'default',
      priority: 'high',
      ttl: 120,
      data: { testId },
    }]),
  });
  if (!response.ok) throw new Error('Expo rejected the request (HTTP ' + response.status + ').');
  const result: { data?: Ticket[]; errors?: { message: string }[] } = await response.json();
  const ticket = result.data?.[0];
  if (ticket?.status !== 'ok' || !ticket.id) {
    throw new Error(ticket?.message ?? result.errors?.[0]?.message ?? 'Expo did not accept the notification.');
  }
  return ticket.id;
}
