'use strict';

// Checks contiguous, committed Receipt bodies from a pinned stream. The session
// still owns commands, outcomes, authority and the current head.
function verifyReceipts(buffer) {
    const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
    const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(value);
    try {
        const data = new Uint8Array(buffer);
        let text = '';
        for (let at = 0; at < data.length; at += 4096)
            text += String.fromCharCode(...data.subarray(at, at + 4096));
        const lines = text.split('\n');
        const header = JSON.parse(lines.shift());
        if (!Array.isArray(header) || header.length !== 2 || lines.pop() !== '' || !lines.length) return 'invalid';
        let [revision, head] = header;
        if (!Number.isSafeInteger(revision) || revision < 0 || !hash(head)) return 'invalid';
        for (const line of lines) {
            const row = JSON.parse(line);
            if (!row || row.outcome !== 'committed' || row.writer !== 'session' ||
                !id(row.actor) || !id(row.command) || !id(row.transaction) ||
                !hash(row.payload) || !hash(row.after) || row.before !== head ||
                !Number.isSafeInteger(row.revision) || row.revision !== revision + 1) return 'invalid';
            const {actor, after, before, command, outcome, payload, reason, transaction, writer} = row;
            if (reason !== undefined && !id(reason)) return 'invalid';
            revision = row.revision;
            // A canonical byte comparison rejects duplicate, extra and reordered fields.
            if (line !== JSON.stringify({actor, after, before, command, outcome, payload, reason, revision, transaction, writer}))
                return 'invalid';
            head = after;
        }
        return head;
    } catch {
        return 'invalid';
    }
}
'ready'
