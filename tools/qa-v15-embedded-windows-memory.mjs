import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';

// Keep a single helper per Chrome arm. Process startup during the long
// render calls can consume the entire sample deadline on Windows.
export function openWindowsMemorySampler() {
  const command = `
$ErrorActionPreference = 'Stop'
while ($null -ne ($line = [Console]::ReadLine())) {
  $row = ConvertFrom-Json -InputObject $line
  try {
    $data = @(Get-Process -Id ([int[]]$row.pids) -ErrorAction SilentlyContinue | Select-Object Id,WorkingSet64,PrivateMemorySize64)
    [Console]::WriteLine((ConvertTo-Json -InputObject @{id=$row.id; rows=$data} -Compress))
  } catch {
    [Console]::WriteLine((ConvertTo-Json -InputObject @{id=$row.id; error=$_.Exception.Message} -Compress))
  }
}`;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command],
    {windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']});
  const pending = new Map();
  let serial = 0, ended = false;
  function rejectPending(error) {
    for (const request of pending.values()) request.reject(error);
  }
  const output = createInterface({input: child.stdout});
  output.on('line', line => {
    try {
      const row = JSON.parse(line), request = pending.get(row.id);
      if (!request) return;
      if (row.error) request.reject(Error(row.error));
      else request.resolve(row.rows);
    } catch (error) {rejectPending(error);}
  });
  child.once('error', rejectPending);
  child.stdin.on('error', rejectPending);
  const closed = new Promise(resolve => child.once('close', code => {
    ended = true;
    rejectPending(Error(`Windows memory sampler exited (${code})`));
    output.close();
    resolve();
  }));
  return {
    async read(pids, timeout = 3500) {
      if (ended || !pids.length || pids.some(pid => !Number.isSafeInteger(pid) || pid <= 0)) throw Error('Invalid Windows memory sample');
      const id = ++serial, request = Promise.withResolvers();
      pending.set(id, request);
      const timer = setTimeout(() => request.reject(Error(`Windows memory sample exceeded ${timeout} ms`)), timeout);
      try {
        child.stdin.write(JSON.stringify({id, pids}) + '\n');
        return await request.promise;
      } finally {clearTimeout(timer); pending.delete(id);}
    },
    async close() {
      child.stdin.end();
      const timer = setTimeout(() => child.kill(), 3500);
      try {await closed;}
      finally {clearTimeout(timer);}
    },
  };
}
