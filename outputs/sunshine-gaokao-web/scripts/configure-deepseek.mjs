import {spawnSync} from 'node:child_process';
import path from 'node:path';
const ps=path.join(process.env.SystemRoot||'C:/Windows','System32/WindowsPowerShell/v1.0/powershell.exe');
const command="$k=Read-Host 'DeepSeek API Key (hidden input)' -AsSecureString;if($k.Length -lt 10){throw 'Key is empty or too short'};$p='C:\\dev\\gaokao-local\\private';if(!(Test-Path -LiteralPath $p)){New-Item -ItemType Directory -Path $p|Out-Null};$k|Export-Clixml -LiteralPath ($p+'\\deepseek.xml');Write-Host 'Saved with Windows DPAPI encryption. Restart Web to activate.'";
const result=spawnSync(ps,['-NoProfile','-Command',command],{stdio:'inherit',windowsHide:false});process.exitCode=result.status||0;
