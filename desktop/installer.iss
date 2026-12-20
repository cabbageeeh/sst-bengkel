#ifndef AppVersion
  #define AppVersion "1.2.0"
#endif
#ifndef PayloadDir
  #define PayloadDir "..\tmp\installer-build\payload"
#endif
#ifndef ReleaseDir
  #define ReleaseDir "..\release"
#endif
[Setup]
AppId={{E12DB1E6-C42C-4F10-8C5A-68DD8E346AAC}
AppName=SST Bengkel
AppVersion={#AppVersion}
AppPublisher=SST Bengkel
DefaultDirName={localappdata}\Programs\SSTBengkel
DefaultGroupName=SST Bengkel
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#ReleaseDir}
OutputBaseFilename=SST-Bengkel-Setup-{#AppVersion}-x64
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
DisableProgramGroupPage=yes
SetupIconFile={#PayloadDir}\public\images\sst-bengkel.ico
UninstallDisplayIcon={app}\public\images\sst-bengkel.ico
CloseApplications=no
RestartApplications=no
SetupLogging=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Buat shortcut di Desktop"; GroupDescription: "Shortcut:"
Name: "autostart"; Description: "Siapkan server otomatis saat Windows menyala (buka aplikasi instan)"; GroupDescription: "Performa:"

[Files]
Source: "{#PayloadDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "SSTBengkelPrewarm"; ValueData: """{app}\SST Bengkel.exe"" --prewarm"; Flags: uninsdeletevalue; Tasks: autostart

[Icons]
Name: "{group}\SST Bengkel"; Filename: "{app}\SST Bengkel.exe"; WorkingDir: "{app}"; IconFilename: "{app}\public\images\sst-bengkel.ico"
Name: "{autodesktop}\SST Bengkel"; Filename: "{app}\SST Bengkel.exe"; WorkingDir: "{app}"; IconFilename: "{app}\public\images\sst-bengkel.ico"; Tasks: desktopicon
Name: "{group}\Folder data dan backup"; Filename: "{localappdata}\SSTBengkel"
Name: "{group}\Hentikan server SST Bengkel"; Filename: "{app}\SST Bengkel.exe"; Parameters: "--stop"; WorkingDir: "{app}"; IconFilename: "{app}\public\images\sst-bengkel.ico"

[Run]
Filename: "{app}\SST Bengkel.exe"; Description: "Buka SST Bengkel"; Flags: nowait postinstall skipifsilent

[Code]
procedure StopInstalledServer();
var
  ResultCode: Integer;
  ExePath: String;
  LegacyScript: String;
begin
  ExePath := ExpandConstant('{app}\SST Bengkel.exe');
  if FileExists(ExePath) then
    Exec(ExePath, '--stop', ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, ResultCode);

  LegacyScript := ExpandConstant('{app}\Stop-Installed.ps1');
  if FileExists(LegacyScript) then
    Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
      '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + LegacyScript + '"',
      ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  StopInstalledServer();
  Result := '';
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then StopInstalledServer();
end;
