import { readFileSync } from 'fs';
import { WebSocket } from 'ws';
import { randomUUID } from 'crypto';

const [sessionKey, message] = [process.argv[2], process.argv[3]];
if (!sessionKey || !message) {
  process.stdout.write(JSON.stringify({ error: "sessionKey and message required" }));
  process.exit(1);
}

let token;
try {
  const config = JSON.parse(readFileSync('/root/.openclaw/openclaw.json', 'utf-8'));
  token = config.gateway?.auth?.token;
} catch (e) {
  process.stdout.write(JSON.stringify({ error: "Cannot read config: " + e.message }));
  process.exit(1);
}

const ws = new WebSocket('ws://127.0.0.1:18789', {
  headers: { origin: 'http://localhost:18789' }
});
let done = false;
let connected = false;
const chatReqId = randomUUID();

const timeout = setTimeout(() => {
  if (!done) { done = true; process.stdout.write(JSON.stringify({ error: "Timeout" })); ws.close(); process.exit(1); }
}, 15000);

ws.on('message', (data) => {
  try {
    const msg = JSON.parse(data.toString());

    if (msg.type === 'event' && msg.event === 'connect.challenge') {
      ws.send(JSON.stringify({
        type: 'req', id: randomUUID(), method: 'connect',
        params: {
          minProtocol: 3, maxProtocol: 3,
          client: { id: 'openclaw-control-ui', displayName: 'Dashboard', version: '1.0.0', platform: 'linux', mode: 'ui' },
          auth: { token },
          role: 'operator',
          scopes: ['operator.admin'],
          caps: []
        }
      }));
      return;
    }

    // Connect success
    if (msg.type === 'res' && msg.ok && !connected) {
      connected = true;
      ws.send(JSON.stringify({
        type: 'req', id: chatReqId, method: 'chat.send',
        params: { sessionKey, message, deliver: false, idempotencyKey: randomUUID() }
      }));
      return;
    }

    // Connect error
    if (msg.type === 'res' && !msg.ok && !connected) {
      done = true; clearTimeout(timeout);
      process.stdout.write(JSON.stringify({ error: msg.error?.message || 'connect failed' }));
      ws.close(); process.exit(1);
    }

    // chat.send response - done immediately
    if (msg.type === 'res' && msg.id === chatReqId) {
      done = true; clearTimeout(timeout);
      if (msg.ok) {
        process.stdout.write(JSON.stringify({ status: 'sent', runId: msg.payload?.runId }));
        ws.close(); process.exit(0);
      } else {
        process.stdout.write(JSON.stringify({ error: msg.error?.message || 'send failed' }));
        ws.close(); process.exit(1);
      }
    }
  } catch (e) { /* ignore */ }
});

ws.on('error', (e) => {
  if (!done) { done = true; clearTimeout(timeout); process.stdout.write(JSON.stringify({ error: e.message })); process.exit(1); }
});
