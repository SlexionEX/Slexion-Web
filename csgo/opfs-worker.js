/*!
 * opfs-worker.js -- OPFS streaming backend for the CS:GO webport.
 *
 * Reconstructed from the protocol implemented by csgo.js (DataLoader.attachOpfsBridge)
 * and by the OpfsBridge_* exports of csgo.wasm.
 *
 * Protocol
 * --------
 * main -> worker : {cmd:"open",   dirName, fileName}
 * worker -> main : {cmd:"opened"} | {cmd:"error", error}
 * main -> worker : {cmd:"attach", memory (SharedArrayBuffer of wasm memory), ctrlPtr}
 *
 * Control block (32 bytes per pack, base = OpfsBridge_GetCtrl(packId)):
 *   +0   i32  state     0 = idle, 1 = request posted, 2 = request completed
 *   +4   i32  dest      destination address in wasm linear memory
 *   +8   i32  offset    low  32 bits of the byte offset inside the pack file
 *   +12  i32  offset    high 32 bits of the byte offset inside the pack file
 *   +16  i32  length    number of bytes requested
 *   +20  i32  result    bytes actually delivered (-1 on failure)
 *   +24  i32  serving   1 once this worker is ready to serve requests
 *
 * OpfsBridge_Read(packId, offset:i64, len, dest) is called from the game threads.
 * It publishes a request into the control block, wakes this worker, and then waits
 * until (state & ~1) == 2 before reading the result at +20.
 */

'use strict';

var root = self;

var packFile = null;      // FileSystemFileHandle
var syncHandle = null;    // FileSystemSyncAccessHandle (preferred, synchronous)
var asyncFile = null;     // File, used only when a sync handle is unavailable
var fileName = null;
var dirName = null;

var sab = null;           // SharedArrayBuffer backing the wasm memory
var ctrlPtr = 0;          // byte address of this pack's control block
var ctrlIdx = 0;          // ctrlPtr >> 2

function fail(msg) {
    root.postMessage({ cmd: 'error', error: String(msg) });
}

function ok() {
    root.postMessage({ cmd: 'opened' });
}

function isShared(buf) {
    return typeof SharedArrayBuffer !== 'undefined' && buf instanceof SharedArrayBuffer;
}

/* ------------------------------------------------------------------ open --- */

async function handleOpen(msg) {
    dirName = msg.dirName;
    fileName = msg.fileName;
    try {
        if (!navigator.storage || !navigator.storage.getDirectory) {
            throw new Error('OPFS unavailable (navigator.storage.getDirectory missing)');
        }
        var rootDir = await navigator.storage.getDirectory();
        var dir = dirName
            ? await rootDir.getDirectoryHandle(dirName, { create: false })
            : rootDir;
        var fh = await dir.getFileHandle(fileName, { create: false });
        packFile = fh;

        try {
            syncHandle = await fh.createSyncAccessHandle();
        } catch (e) {
            // Firefox / older builds: fall back to asynchronous reads.
            syncHandle = null;
            asyncFile = await fh.getFile();
        }
        ok();
    } catch (e) {
        var name = e && e.name ? e.name + ': ' : '';
        var text = e && e.message ? e.message : String(e);
        fail(name + text);
    }
}

/* ---------------------------------------------------------------- attach --- */

function handleAttach(msg) {
    sab = msg.memory;
    ctrlPtr = msg.ctrlPtr | 0;
    ctrlIdx = ctrlPtr >> 2;

    if (!sab || !isShared(sab)) {
        // Cannot use Atomics on a non-shared buffer; nothing can be served.
        console.error('[opfs-worker] wasm memory is not shared -- cannot serve requests');
        return;
    }

    // Publish "serving" so OpfsBridge_Read stops waiting on this pack.
    Atomics.store(views().i32, ctrlIdx + 6, 1);
    Atomics.notify(views().i32, ctrlIdx + 6);

    if (syncHandle) {
        serveSync();
    } else {
        serveAsync();
    }
}

/* ----------------------------------------------------------------- serve --- */

// Re-created on every turn: wasm memory may grow, which changes byteLength.
function views() {
    return { i32: new Int32Array(sab), u8: new Uint8Array(sab) };
}

function readInto(dest, len, offset) {
    // Returns the number of bytes delivered, or -1 on failure.
    try {
        if (dest < 0 || len < 0 || dest + len > sab.byteLength) {
            console.error('[opfs-worker] bad request dest=' + dest + ' len=' + len);
            return -1;
        }
        var view = new Uint8Array(sab, dest, len);
        if (syncHandle) {
            try {
                return syncHandle.read(view, { at: offset });
            } catch (e) {
                // Some engines refuse to fill a SharedArrayBuffer-backed view.
                var tmp = new Uint8Array(len);
                var n = syncHandle.read(tmp, { at: offset });
                if (n > 0) view.set(tmp.subarray(0, n));
                return n;
            }
        }
        return -1; // async path is handled separately
    } catch (e) {
        console.error('[opfs-worker] readInto failed: ' + (e && e.message || e));
        return -1;
    }
}

function serveSync() {
    for (;;) {
        var i32 = views().i32;
        var state = Atomics.load(i32, ctrlIdx + 0);

        if (state === 1) {
            var dest = Atomics.load(i32, ctrlIdx + 1);
            var lo = Atomics.load(i32, ctrlIdx + 2);
            var hi = Atomics.load(i32, ctrlIdx + 3);
            var len = Atomics.load(i32, ctrlIdx + 4);
            var offset = (lo >>> 0) + (hi >>> 0) * 4294967296;

            var n = len === 0 ? 0 : readInto(dest, len, offset);

            // Result must be visible before the completion flag is published.
            Atomics.store(views().i32, ctrlIdx + 5, n);
            Atomics.store(views().i32, ctrlIdx + 0, 2);
            Atomics.notify(views().i32, ctrlIdx + 0);
            continue;
        }

        // Idle (0) or a completion flag we have not seen reset yet: park until
        // the value changes. The timeout keeps the loop responsive to growth.
        Atomics.wait(i32, ctrlIdx + 0, state, 1000);
    }
}

async function serveAsync() {
    // Fallback for engines without createSyncAccessHandle.
    for (;;) {
        var i32 = views().i32;
        var state = Atomics.load(i32, ctrlIdx + 0);

        if (state === 1) {
            var dest = Atomics.load(i32, ctrlIdx + 1);
            var lo = Atomics.load(i32, ctrlIdx + 2);
            var hi = Atomics.load(i32, ctrlIdx + 3);
            var len = Atomics.load(i32, ctrlIdx + 4);
            var offset = (lo >>> 0) + (hi >>> 0) * 4294967296;
            var n = -1;
            try {
                if (len === 0) {
                    n = 0;
                } else {
                    var buf = await asyncFile.slice(offset, offset + len).arrayBuffer();
                    n = Math.min(len, buf.byteLength);
                    new Uint8Array(sab, dest, n).set(new Uint8Array(buf, 0, n));
                }
            } catch (e) {
                n = -1;
            }
            Atomics.store(views().i32, ctrlIdx + 5, n);
            Atomics.store(views().i32, ctrlIdx + 0, 2);
            Atomics.notify(views().i32, ctrlIdx + 0);
            continue;
        }

        await waitForState(i32, state);
    }
}

function waitForState(i32, state) {
    if (typeof Atomics.waitAsync === 'function') {
        var r = Atomics.waitAsync(i32, ctrlIdx + 0, state, 1000);
        if (r && r.value) return r.value;
    }
    return new Promise(function (resolve) { setTimeout(resolve, 2); });
}

/* ------------------------------------------------------------------ main --- */

root.onmessage = function (e) {
    var msg = e.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.cmd === 'open') {
        handleOpen(msg);
    } else if (msg.cmd === 'attach') {
        handleAttach(msg);
    }
};

root.onerror = function (e) {
    console.error('[opfs-worker] error: ' + (e && e.message ? e.message : e));
};
