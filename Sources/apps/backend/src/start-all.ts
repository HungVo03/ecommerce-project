import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

const apiScript = path.join(__dirname, 'api.js');
const workerScript = path.join(__dirname, 'worker.js');

let shuttingDown = false;
let apiProc: ChildProcess | null = null;
let workerProc: ChildProcess | null = null;
let workerRestartTimer: NodeJS.Timeout | null = null;

function startApi(): void {
  apiProc = spawn(process.execPath, [apiScript], { stdio: 'inherit' });
  apiProc.on('exit', (code, signal) => {
    apiProc = null;
    if (!shuttingDown) {
      console.error(`API process exited (code=${code}, signal=${signal}). Stopping worker...`);
      shutdown(code ?? 1);
    }
  });
}

function startWorker(): void {
  if (shuttingDown) return;
  workerProc = spawn(process.execPath, [workerScript], { stdio: 'inherit' });
  workerProc.on('exit', (code, signal) => {
    workerProc = null;
    if (!shuttingDown) {
      console.error(`Worker process exited (code=${code}, signal=${signal}). Restarting in 5s...`);
      workerRestartTimer = setTimeout(startWorker, 5000);
    }
  });
}

function shutdown(exitCode = 0): void {
  if (shuttingDown) return;
  shuttingDown = true;
  if (workerRestartTimer) clearTimeout(workerRestartTimer);

  const procs = [apiProc, workerProc].filter((p): p is ChildProcess => p !== null);
  for (const proc of procs) {
    try {
      proc.kill('SIGTERM');
    } catch {}
  }

  setTimeout(() => process.exit(exitCode), 3000).unref();
}

process.on('SIGTERM', () => shutdown(0));
process.on('SIGINT', () => shutdown(0));

startApi();
startWorker();
