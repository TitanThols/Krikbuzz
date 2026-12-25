import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import WebSocket from 'ws';

/** Starts the app on a random local port and returns its ws:// base URL. */
export async function listen(app: INestApplication): Promise<string> {
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address() as AddressInfo;
  return `ws://127.0.0.1:${port}`;
}

export interface FeedMessage {
  type: string;
  seq?: number;
  [key: string]: unknown;
}

/** A plain WebSocket client (like the graders') that records everything it receives. */
export class TestFeedClient {
  readonly messages: FeedMessage[] = [];
  readonly raw: string[] = [];
  closed: { code: number; reason: string } | null = null;

  private constructor(readonly socket: WebSocket) {
    socket.on('message', (data) => {
      // Default binaryType 'nodebuffer': text frames arrive as a Buffer.
      const text = (data as Buffer).toString('utf8');
      this.raw.push(text);
      this.messages.push(JSON.parse(text) as FeedMessage);
    });
    socket.on('close', (code, reason) => {
      this.closed = { code, reason: reason.toString() };
    });
  }

  /** Resolves once the handshake completes (the server may still close it right after). */
  static open(url: string): Promise<TestFeedClient> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      const client = new TestFeedClient(socket);
      socket.once('open', () => resolve(client));
      socket.once('error', reject);
    });
  }

  get seqs(): number[] {
    return this.messages.filter((m) => m.type === 'ball').map((m) => m.seq as number);
  }

  waitFor(check: (c: TestFeedClient) => boolean, timeoutMs = 3000): Promise<void> {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const poll = () => {
        if (check(this)) return resolve();
        if (Date.now() - started > timeoutMs) {
          return reject(new Error(`Timed out; got seqs ${JSON.stringify(this.seqs)}`));
        }
        setTimeout(poll, 10);
      };
      poll();
    });
  }

  waitForClose(timeoutMs = 3000): Promise<{ code: number; reason: string }> {
    return this.waitFor((c) => c.closed !== null, timeoutMs).then(() => this.closed!);
  }

  close(): void {
    this.socket.close();
  }
}
