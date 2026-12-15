# Only operate on the wizard belonging to this test's random application identity.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
# The native installer can present all its buttons as generic panes to automation.
# Operate on the verified fixture's own child controls, without moving the mouse.
Add-Type -Namespace InstallerTest -Name FixtureButton -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll", EntryPoint="SendMessageW")]
public static extern IntPtr ReadState(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
[System.Runtime.InteropServices.DllImport("user32.dll", EntryPoint="PostMessageW")]
public static extern bool Click(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
'@

$instance = $env:WEIBO98_TEST_SUFFIX
if ($instance -cnotmatch '^[a-f0-9]{12}$') { throw 'Invalid fixture suffix' }
$name = "weibo98-check-$instance"
$path = Join-Path (Get-Location) "test-results\install-$instance\$name\Uninstall $name.exe"
if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw 'Missing test uninstaller' }

function Find-FixtureControl($parent, $property, $value) {
  $condition = [System.Windows.Automation.PropertyCondition]::new($property, $value)
  return $parent.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
}
function Get-FixtureNextButton {
  return Find-FixtureControl $wizard ([System.Windows.Automation.AutomationElement]::AutomationIdProperty) '1'
}
function Get-FixtureHandle($button) {
  if ($button.Current.ProcessId -ne $process.Id -or $button.Current.ClassName -ne 'Button' -or -not $button.Current.IsEnabled -or $button.Current.IsOffscreen) {
    throw 'Unexpected button in test wizard'
  }
  return [IntPtr]$button.Current.NativeWindowHandle
}
function Get-FixtureCheckState {
  return [InstallerTest.FixtureButton]::ReadState((Get-FixtureHandle $check), 0xF0, [IntPtr]::Zero, [IntPtr]::Zero).ToInt32()
}
function Invoke-FixtureButton($button) {
  if (-not [InstallerTest.FixtureButton]::Click((Get-FixtureHandle $button), 0xF5, [IntPtr]::Zero, [IntPtr]::Zero)) {
    throw 'Cannot click test button'
  }
}
$limit = [DateTime]::UtcNow.AddSeconds(35)
do {
  Start-Sleep -Milliseconds 200
  $process = Get-Process | Where-Object { $_.MainWindowTitle.Contains($name) } | Select-Object -First 1
  if ($process) {
    $wizard = [System.Windows.Automation.AutomationElement]::FromHandle($process.MainWindowHandle)
    $check = Find-FixtureControl $wizard ([System.Windows.Automation.AutomationElement]::NameProperty) '同时删除本机所有账号的收藏分组（无法恢复）'
  }
} until ($check -or [DateTime]::UtcNow -gt $limit)
if (-not $wizard) { throw "No test window for $name" }
if (-not $check) { throw "Missing checkbox in $($wizard.Current.Name)" }
if ($check.Current.IsOffscreen -or -not $check.Current.Name.Contains('收藏分组')) {
  throw "Unexpected checkbox: $($check.Current.Name)"
}
Write-Output "Confirmed visible group removal option for $name"
if ((Get-FixtureCheckState) -ne 0) { throw 'Default must preserve groups' }
if ($env:WEIBO98_TEST_PURGE -eq '1') {
  Invoke-FixtureButton $check
  Start-Sleep -Milliseconds 250
  if ((Get-FixtureCheckState) -ne 1) { throw 'Unable to select full removal' }
}
$button = Get-FixtureNextButton
if ($button.Current.Name -ne '卸载') { throw "Unclear confirmation button: $($button.Current.Name)" }
Invoke-FixtureButton $button
if ($env:WEIBO98_TEST_PURGE -eq '1') {
  do {
    Start-Sleep -Milliseconds 150
    $windows = [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children,[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ProcessIdProperty,$process.Id))
    foreach ($window in $windows) {
      $label = Find-FixtureControl $window ([System.Windows.Automation.AutomationElement]::NameProperty) '确认永久删除这台电脑上所有账号的本地收藏分组？此操作无法恢复。'
      if ($label) {
        $yes = Find-FixtureControl $window ([System.Windows.Automation.AutomationElement]::AutomationIdProperty) '6'
        break
      }
    }
  } until ($yes -or [DateTime]::UtcNow -gt $limit)
  if (-not $yes) { throw 'Missing second confirmation' }
  Invoke-FixtureButton $yes
}
do {
  Start-Sleep -Milliseconds 200
  if ($process.HasExited) { return }
  $next = Get-FixtureNextButton
} until (($next -and $next.Current.IsEnabled -and -not (Test-Path -LiteralPath $path)) -or [DateTime]::UtcNow -gt $limit)
if (Test-Path -LiteralPath $path) { throw 'Wizard did not uninstall the fixture' }
Invoke-FixtureButton $next
if (-not $process.WaitForExit(7000)) { throw 'Uninstall wizard did not close' }
