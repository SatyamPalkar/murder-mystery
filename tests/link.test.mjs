// The lines between the browsers, with a stand-in for PeerJS.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';

const peers = [];
class Peer extends EventEmitter { constructor() { super(); peers.push(this); setTimeout(() => this.emit('open')); } destroy() { this.destroyed = true; } }
globalThis.window = { Peer };
globalThis.document = { createElement: () => ({}), head: { append: script => setTimeout(() => script.onload()) } };
const { listen } = await import('../src/net/link.js');

describe('Playing online', () => {
  test('A friend whose line is announced twice is let in once, and not cut off', async () => {
    const lines = [], post = await listen('TABLE', line => lines.push(line)), connection = Object.assign(new EventEmitter(), { open: true, close() { this.cut = true; } });
    peers.at(-1).emit('connection', connection);
    connection.emit('open'); connection.emit('open');
    // The host hangs up an older line of somebody who says hello again, and here both would be the same one.
    for (const old of lines.slice(0, -1)) old.close();
    assert.equal(lines.length, 1); assert.ok(!connection.cut);
    post.close();
  });
});
