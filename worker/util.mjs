import { spawn } from 'node:child_process';
// run a command, stream its output lines to onLine, resolve with the exit code (reject on failure with the tail of the log)
export function run(cmd, args, { onLine, cwd, env } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, ...(env || {}) } });
    let tail = '', buf = '';
    const feed = (d) => { const s = d.toString(); tail = (tail + s).slice(-4000); buf += s; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); onLine && onLine(line); } };
    p.stdout.on('data', feed); p.stderr.on('data', feed);
    p.on('close', (code) => (code === 0 ? resolve(tail) : reject(new Error(`${cmd} exited ${code}: ${tail.slice(-1200)}`))));
  });
}
export const probeDur = async (file) => parseFloat(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]));
