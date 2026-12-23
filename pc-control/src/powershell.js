// Runs PowerShell and Command Prompt. Every run is a job, so long ones can be
// left going and looked at again later.
//
// The Windows version of Claude is a packaged app. Windows quietly sends what
// packaged apps, and anything they start, write to AppData and the registry to
// a private copy that no other app can see. When that applies, jobs are started
// through WMI instead, which puts them outside the package. Those jobs and ones
// run as admin can't share pipes with us, so they write their output to a file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { StringDecoder } = require('string_decoder');
const { config } = require('./config');

const KEEP = 2 * 1024 * 1024;
const EXE = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
const FLAGS = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass';
const SETUP = "$ProgressPreference='SilentlyContinue'; $OutputEncoding=[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false;";
const quote = s => `'${String(s).replace(/['‘’‚‛]/g, '$&$&')}'`;
// Values go in as data, never as script text.
const withArgs = (args, script) => `$a = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(JSON.stringify(args)).toString('base64')}')) | ConvertFrom-Json\n${script}`;

const jobs = new Map();
let nextId = 1;

const tempName = () => path.join(config.jobs, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`);

// Command line arguments that run a script. Admin scripts travel inside the
// command line, because a file could be swapped before Windows' prompt is answered.
function launch(script, file) {
  if (!file) return `${FLAGS} -Command "& ([scriptblock]::Create([Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${Buffer.from(SETUP + script, 'utf16le').toString('base64')}'))))"`;
  fs.writeFileSync(file, `\uFEFF${SETUP}\n${script}`);
  return `${FLAGS} -File "${file}"`;
}

function start(script, options = {}) {
  const file = `${tempName()}.ps1`;
  const child = spawn(EXE, [launch(script, file)], { windowsHide: true, windowsVerbatimArguments: true, ...options });
  child.on('close', () => fs.rm(file, { force: true }, () => {}));
  return child;
}

const PACKAGE_CHECK = `
Add-Type -Namespace Neo -Name Package -MemberDefinition '[DllImport("kernel32.dll", CharSet=CharSet.Unicode)] public static extern int GetCurrentPackageFullName(ref int length, System.Text.StringBuilder name);'
$length = 0
[Neo.Package]::GetCurrentPackageFullName([ref]$length, $null)`;
let packaged;
function isPackaged() {
  packaged ??= new Promise(resolve => {
    let out = '';
    const p = start(PACKAGE_CHECK, { stdio: ['ignore', 'pipe', 'ignore'] });
    p.stdout.on('data', d => { out += d; });
    p.on('error', () => resolve(false));
    // 122 means there is a package name to read, 15700 that there is none.
    p.on('close', () => resolve(out.trim() === '122'));
  });
  return packaged;
}

// Keeps the script's own exit code, or 1 when its last command failed.
const body = script => `$global:LASTEXITCODE = $null\n& {\n${script}\n$global:NeoOk = $?\n}\n$code = if ($null -ne $LASTEXITCODE) { $LASTEXITCODE } elseif ($NeoOk) { 0 } else { 1 }\n`;

async function run(script, { cwd, admin = false, shell = 'powershell', label = script } = {}) {
  const job = { id: String(nextId++), label, output: '', dropped: 0, code: null, done: false, started: Date.now() };
  job.finished = new Promise(resolve => { job.finish = code => { if (job.done) return; job.done = true; job.code = code; clearInterval(job.timer); resolve(); }; });
  jobs.set(job.id, job);
  const add = text => {
    job.output += text;
    if (job.output.length > KEEP) { job.dropped += job.output.length - KEEP; job.output = job.output.slice(-KEEP); }
  };

  if (admin || await isPackaged()) detached(job, add, script, { cwd, admin, shell });
  else {
    const options = { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] };
    const child = shell === 'cmd'
      ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"chcp 65001>nul & ${script}"`], { ...options, windowsVerbatimArguments: true })
      : start(`${body(script)}exit $code`, options);
    job.pid = child.pid;
    for (const stream of [child.stdout, child.stderr]) { stream.setEncoding('utf8'); stream.on('data', add); }
    child.on('error', e => { add(e.message); job.finish(1); });
    child.on('close', code => job.finish(code));
    // A program left running in the background can hold the pipes open.
    child.on('exit', code => setTimeout(() => job.finish(code), 1500));
  }
  return job;
}

function detached(job, add, script, { cwd, admin, shell }) {
  const base = tempName();
  const codeFile = `${base}.code`;
  const [file, args] = shell === 'cmd'
    ? ['$env:ComSpec', quote(`/d /s /c "chcp 65001>nul & ${script}"`)]
    : [quote(EXE), quote(launch(`${body(script)}exit $code`, !admin && `${base}.ps1`))];
  const wrapped = `try {
$p = Start-Process ${file} -ArgumentList ${args} -NoNewWindow -PassThru -ErrorAction Stop -WorkingDirectory ([WildcardPattern]::Escape(${quote(cwd || process.env.USERPROFILE)})) -RedirectStandardOutput ${quote(`${base}.out`)} -RedirectStandardError ${quote(`${base}.err`)}
$null = $p.Handle
$p.WaitForExit(); $code = $p.ExitCode
} catch { $code = 1; Set-Content -LiteralPath ${quote(`${base}.err`)} $_.Exception.Message -Encoding utf8 }
Set-Content -LiteralPath ${quote(codeFile)} $code`;
  const line = `-WindowStyle Hidden ${launch(wrapped, !admin && `${base}-run.ps1`)}`;
  if (line.length > 30000) { add('This command is too long to run this way. Save it as a .ps1 file and run that file.'); job.finish(1); return; }
  const starter = start(admin
    ? `try { (Start-Process ${quote(EXE)} -ArgumentList ${quote(line)} -Verb RunAs -WindowStyle Hidden -PassThru -ErrorAction Stop).Id } catch { 'FAILED ' + $_.Exception.Message }`
    : `$look = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
$r = Invoke-CimMethod Win32_Process -MethodName Create -Arguments @{ CommandLine = ${quote(`"${EXE}" ${line}`)}; ProcessStartupInformation = $look }
if ($r.ReturnValue) { "FAILED Windows error $($r.ReturnValue)" } else { $r.ProcessId }`, { stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  for (const s of [starter.stdout, starter.stderr]) { s.setEncoding('utf8'); s.on('data', d => { said += d; }); }
  starter.on('error', e => { add(e.message); job.finish(1); });
  starter.on('close', () => {
    const pid = Number(said.trim());
    if (!pid) { add(said.replace('FAILED ', '').trim() || 'Could not start.'); job.finish(1); return; }
    job.pid = pid;
  });

  const readers = [`${base}.out`, `${base}.err`].map(file => {
    let seen = 0;
    const decoder = new StringDecoder('utf8');
    return () => {
      let fd;
      try { fd = fs.openSync(file, 'r'); } catch { return; }
      try {
        const chunk = Buffer.alloc(Math.max(0, fs.fstatSync(fd).size - seen));
        const got = fs.readSync(fd, chunk, 0, chunk.length, seen);
        add(decoder.write(chunk.subarray(0, got)).replace(/^\uFEFF/, ''));
        seen += got;
      } catch {} finally { fs.closeSync(fd); }
    };
  });
  const read = () => readers.forEach(r => r());
  const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  let gone = 0;
  job.timer = setInterval(() => {
    read();
    let code = '';
    try { code = fs.readFileSync(codeFile, 'utf8').replace(/^\uFEFF/, '').trim(); } catch {}
    // Closed without leaving a code: it was stopped, or the script would not parse.
    if (!code && job.pid && !alive(job.pid) && ++gone > 3) code = '1';
    if (!code) return;
    read();
    job.finish(Number(code));
    for (const f of [`${base}.out`, `${base}.err`, codeFile, `${base}.ps1`, `${base}-run.ps1`]) fs.rm(f, { force: true }, () => {});
  }, 150);
}

function wait(job, ms) {
  let timer;
  return Promise.race([job.finished, new Promise(r => { timer = setTimeout(r, ms); })]).finally(() => clearTimeout(timer));
}

async function stop(job) {
  if (job.done) return true;
  if (job.pid) await new Promise(r => spawn('taskkill.exe', ['/PID', String(job.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('close', r).on('error', r));
  await wait(job, 3000);
  return job.done;
}

// For the built-in tools: runs a fixed script with some values, and throws if it fails.
async function call(script, args = {}, options = {}) {
  const job = await run(`$ErrorActionPreference='Stop'\ntry {\n${withArgs(args, script)}\nexit 0\n} catch { Write-Output $_.Exception.Message; exit 1 }`, options);
  await wait(job, options.timeout || 40000);
  if (!job.done) throw new Error(options.admin
    ? `Still waiting. Windows may be asking for admin permission on the PC. Check with command_output, id ${job.id}.`
    : `Still working. Check with command_output, id ${job.id}.`);
  jobs.delete(job.id);
  const text = job.output.trim();
  if (job.code) throw new Error(text || 'That did not work.');
  return text;
}

module.exports = { run, call, wait, stop, jobs, start, withArgs, isPackaged };
