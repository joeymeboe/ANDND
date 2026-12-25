'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const limit = 8 * 1024 * 1024;

// The operator chooses a trusted, offline adapter. No shell, inherited credentials,
// source-controlled arguments or copied checkout. This is not OS isolation.
function executable(program, dir) {
  if (!path.isAbsolute(program)) throw Error('expected absolute worker path');
  fs.accessSync(program, fs.constants.X_OK);
  return (packet, signal) => new Promise((resolve, reject) => {
    const child = spawn(program, [], {
      cwd:dir, env:{PATH:'/usr/bin:/bin'}, stdio:['pipe','pipe','ignore'],
      detached:true
    });
    function stop() {
      if (child.pid) {
        try { process.kill(-child.pid,'SIGKILL'); } catch {}
      }
      reject(Error('worker interrupted'));
    }
    signal.addEventListener('abort',stop,{once:true});
    const chunks = [];
    let size = 0;
    child.on('error',reject);
    child.stdin.on('error',stop);
    child.stdout.on('data',chunk => {
      size += chunk.length;
      if (size > limit) stop();
      else chunks.push(chunk);
    });
    child.on('close',code => {
      signal.removeEventListener('abort',stop);
      if (code !== 0) return reject(Error('worker failed'));
      try { resolve(JSON.parse(Buffer.concat(chunks))); }
      catch { reject(Error('invalid JSON')); }
    });
    child.stdin.end(JSON.stringify(packet));
  });
}

async function invoke(worker, packet, timeoutMs) {
  const controller = new AbortController();
  let timer;
  try {
    const timeout = new Promise((_,reject) => {
      timer = setTimeout(() => {
        reject(Error('timeout'));
        controller.abort();
      },timeoutMs);
    });
    return {reply:await Promise.race([worker(packet,controller.signal),timeout])};
  } catch {
    return {error:controller.signal.aborted ? 'timeout' : 'worker-failure'};
  } finally {
    clearTimeout(timer);
  }
}
module.exports = {executable,invoke,limit};
