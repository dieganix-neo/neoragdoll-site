// Spots commands that should ask first. This is a safety net for accidents and
// not a wall: a script file or another program can still do any of these things.
const RULES = [
  [/(^|[\s;&|({"'])(remove-\w+|del|erase|rd|rmdir|rm|ri|rimraf|sdelete|unlink|clear-(content|item|itemproperty|disk|recyclebin|eventlog))(\.exe)?(?=$|[\s;&|)}"'/])/i, 'deletes something'],
  [/\.delete\w*\s*\(|::delete\w*\s*\(|shutil\.rmtree|os\.(remove|unlink|rmdir)|(unlink|rm|rmdir)(sync)?\s*\(/i, 'deletes something'],
  [/\brobocopy\b.*\/(mir|purge|move)|\bgit\s+(clean|reset\s+--hard)|\bcipher\b.*\/w/i, 'deletes something'],
  [/\b(format(\.com)?\s+\w:|format-volume|diskpart|initialize-disk|set-partition|resize-partition|vssadmin|wbadmin|mountvol)\b/i, 'changes disks or backups'],
  [/\breg(\.exe)?\s+(add|delete|import|restore|load|unload|copy)\b|\bregedit\b|\bregini\b/i, 'changes the registry'],
  [/\b(set|new|remove|rename|clear|copy|move)-item(property)?\b.*(\bhk(lm|cu|cr|u|cc)\b|registry::|hkey_)|\b(sp|ni|si|cp|mv|new-item|set-location|cd|push-location)\b.*\bhk(lm|cu|cr|u|cc):|microsoft\.win32\.registry/i, 'changes the registry'],
  [/\b(set|stop|start|restart|suspend|resume|new|remove)-service\b|\bsc(\.exe)?\s+(\\\\\S+\s+)?(stop|start|config|create|delete|failure|sdset)\b|\bnet1?(\.exe)?\s+(stop|start|pause|continue)\b/i, 'changes a Windows service'],
  [/\b(stop-process|spps|taskkill|tskill)\b/i, 'closes programs'],
  [/\b(shutdown|logoff|restart-computer|stop-computer)\b/i, 'turns off, restarts or signs out of the PC'],
  [/\b(bcdedit|bootrec|takeown|icacls|cacls|set-acl)\b/i, 'changes system or file permissions'],
  [/\bnet1?(\.exe)?\s+(user|localgroup|accounts|share)\b|\b(new|set|remove|enable|disable|add)-(localuser|localgroup\w*|smbshare)\b/i, 'changes user accounts or sharing'],
  [/\bschtasks\b.*\/(create|delete|change)|\b(register|unregister|set|new)-scheduledtask\w*/i, 'changes scheduled tasks'],
  [/\b(set|add)-mppreference\b|\bnetsh\b|\b(new|set|remove|disable|enable)-netfirewall\w*|\bset-executionpolicy\b/i, 'changes security or network settings'],
  [/\b(winget|choco|scoop)\b.*\b(install|uninstall|remove|upgrade|import)\b|\bmsiexec\b|\b(add|remove)-appx\w*|\buninstall-package\b|\bdism\b/i, 'installs or removes apps'],
  [/\b(iex|invoke-expression)\b|-e(nc|ncodedcommand|c)?\s+[a-z0-9+/=]{20,}|frombase64string|\bmshta\b|\bcertutil\b.*-(urlcache|decode)/i, 'runs hidden or downloaded code'],
  [/-verb\s+['"]?runas|\brunas\b|\bsudo\b/i, 'asks for admin rights'],
  [/neo\s*pc\s*control|claude_desktop_config|claude extensions|extensions-installations|\\startup\b|currentversion\\run/i, 'touches Claude or what starts with Windows'],
  [/\\\.ssh\b|login data|\bcookies\b|cmdkey|vaultcmd/i, 'could read saved passwords or keys'],
];

function commandRisk(command) {
  // Carets and backticks inside a word are a way of hiding it.
  const plain = command.replace(/[\^`](?=\w)/g, '');
  const reasons = RULES.filter(([test]) => test.test(plain) || test.test(command)).map(([, why]) => why);
  return [...new Set(reasons)];
}

module.exports = { commandRisk };
