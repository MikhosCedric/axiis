# Installs the Store package on a throwaway machine, opens it, and checks what only an installed package can show.
# It trusts a certificate made on the spot, so it runs in CI only: never on a computer someone uses.
param([Parameter(Mandatory)] [string] $Package, [Parameter(Mandatory)] [string] $TestExe, [Parameter(Mandatory)] [string] $Shots)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'This changes what the machine trusts. It runs in CI only.' }
function Assert-That([bool] $Ok, [string] $What) { if (-not $Ok) { throw "Failed: $What" }; Write-Host "ok  $What" }
function Save-Screen([string] $Name) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $image = New-Object System.Drawing.Bitmap $area.Width, $area.Height
  [System.Drawing.Graphics]::FromImage($image).CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
  $image.Save((Join-Path $Shots "$Name.png"))
}

New-Item -ItemType Directory -Force $Shots | Out-Null
$publisher = 'CN=29F224A7-0694-417A-8899-8E7CDFCB439C'
$cert = New-SelfSignedCertificate -Type Custom -Subject $publisher -KeyUsage DigitalSignature -CertStoreLocation Cert:\CurrentUser\My `
  -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
$cer = Join-Path $env:RUNNER_TEMP 'store-test.cer'
Export-Certificate -Cert $cert -FilePath $cer | Out-Null
Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null

# A signed copy, so the file that goes to the Store stays as it was packed.
$signed = Join-Path $env:RUNNER_TEMP 'signed.msix'
Copy-Item $Package $signed -Force
$signtool = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\10.*\x64\signtool.exe' | Sort-Object FullName | Select-Object -Last 1
& $signtool.FullName sign /fd SHA256 /sha1 $cert.Thumbprint $signed
Assert-That ($LASTEXITCODE -eq 0) 'the copy is signed'

Add-AppxPackage $signed
$app = Get-AppxPackage MikhosCedric.Axiis
Assert-That ($null -ne $app) "installed as $($app.PackageFullName)"

Start-Process "shell:AppsFolder\$($app.PackageFamilyName)!Axiis"
Start-Sleep 15
$running = @(Get-Process axiis-desktop -ErrorAction SilentlyContinue)
Assert-That ($running.Count -eq 1) 'it opens, once'
Assert-That ($running[0].Path -like "$($app.InstallLocation)*") 'it runs from the package'
Assert-That ($running[0].MainWindowTitle -eq 'Axiis') 'its window is on screen'
Save-Screen 'opened'

# The link a sign-in comes back by, here a failed one, which shows the sign-in page's own words.
Start-Process 'axiis://auth/callback?error=access_denied'
Start-Sleep 10
Assert-That (@(Get-Process axiis-desktop).Count -eq 1) 'the sign-in link goes to the app already open'
Save-Screen 'link'

# A reminder, sent from inside the package by the test that is ignored everywhere else.
$log = Join-Path $env:RUNNER_TEMP 'toast.log'
$code = Join-Path $env:RUNNER_TEMP 'toast.code'
$line = "/c `"set AXIIS_IN_PACKAGE=1&& `"$TestExe`" --ignored --nocapture in_the_package > `"$log`" 2>&1 & call echo %^errorlevel% > `"$code`"`""
Invoke-CommandInDesktopPackage -PackageFamilyName $app.PackageFamilyName -AppId Axiis -Command 'cmd.exe' -Args $line -PreventBreakaway
for ($i = 0; $i -lt 30 -and -not (Test-Path $code); $i++) { Start-Sleep 1 }
if (Test-Path $log) { Get-Content $log }
Assert-That ((Test-Path $log) -and ((Get-Content $log -Raw) -match 'test result: ok\. 1 passed')) 'Windows takes a reminder from the app'
Save-Screen 'reminder'

Get-Process axiis-desktop | Stop-Process -Force
Remove-AppxPackage $app.PackageFullName
Assert-That ($null -eq (Get-AppxPackage MikhosCedric.Axiis)) 'it uninstalls'
