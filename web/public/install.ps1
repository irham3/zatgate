# Installs the Zatgate watcher for Windows. It checks the file's SHA-256 and puts it in your user's program folder.
# Files and checksums: https://github.com/irham3/zatgate/releases/latest
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$base = if ($env:ZATGATE_BASE) { $env:ZATGATE_BASE } else { 'https://github.com/irham3/zatgate/releases/latest/download' }
$dir = if ($env:ZATGATE_DIR) { $env:ZATGATE_DIR } else { Join-Path $env:LOCALAPPDATA 'Programs\zatgate' }
$file = 'zatgate-windows-x64.zip'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid())
New-Item -ItemType Directory -Path $tmp | Out-Null

try {
  Write-Host "Downloading $file"
  Invoke-WebRequest "$base/$file" -OutFile "$tmp\$file" -UseBasicParsing
  Invoke-WebRequest "$base/SHA256SUMS" -OutFile "$tmp\SHA256SUMS" -UseBasicParsing
  $line = Get-Content "$tmp\SHA256SUMS" | Where-Object { $_ -match "\s$([regex]::Escape($file))$" }
  $have = (Get-FileHash "$tmp\$file" -Algorithm SHA256).Hash
  if (-not $line -or ($line -split '\s+')[0] -ne $have) { throw 'The checksum does not match, so nothing was installed.' }
  Expand-Archive "$tmp\$file" -DestinationPath $tmp
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  Move-Item -Force "$tmp\zatgate.exe" "$dir\zatgate.exe"
} finally {
  Remove-Item -Recurse -Force $tmp
}

# Read unexpanded, so entries such as %JAVA_HOME%\bin stay as they are.
$key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
$path = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
if (($path -split ';') -notcontains $dir) {
  $key.SetValue('Path', (@($path.TrimEnd(';'), $dir) -ne '' -join ';'), 'ExpandString')
  # Writing any variable this way tells running programs that the settings changed.
  [Environment]::SetEnvironmentVariable('ZATGATE_INSTALL', $null, 'User')
}
$key.Close()
if (($env:Path -split ';') -notcontains $dir) { $env:Path += ";$dir" }
Write-Host "Installed $dir\zatgate.exe"
Write-Host 'Try it: zatgate check'
