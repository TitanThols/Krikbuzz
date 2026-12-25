import { EventEmitter } from 'node:events';
import type { WebSocket } from 'ws';

/** Just enough of a `ws` WebSocket for hub unit tests. */
export class FakeSocket extends EventEmitter {
  readyState = 1; // OPEN
  bufferedAmount = 0;
  readonly sent: string[] = [];
  pings = 0;
  terminated = false;

  send(data: string): void {
    this.sent.push(data);
  }

  ping(): void {
    this.pings += 1;
  }

  terminate(): void {
    this.terminated = true;
    this.readyState = 3; // CLOSED
    this.emit('close', 1006, Buffer.alloc(0));
  }

  close(code = 1000): void {
    this.readyState = 3;
    this.emit('close', code, Buffer.alloc(0));
  }

  get seqs(): number[] {
    return this.sent.map((s) => (JSON.parse(s) as { seq: number }).seq);
  }

  asWebSocket(): WebSocket {
    return this as unknown as WebSocket;
  }
}

export const ballMessage = (seq: number, matchId = 'demo') => ({
  matchId,
  seq,
  message: JSON.stringify({ type: 'ball', matchId, seq }),
});
