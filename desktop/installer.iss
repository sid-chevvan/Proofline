; Builds the Proofline setup program. Run from the release workflow:
;   ISCC /DAppVersion=0.0.1 /DSourceDir=<folder with Proofline.exe, DLLs and editor\> desktop\installer.iss
#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\Proofline"
#endif

[Setup]
AppId={{72AEF134-DC36-448A-BCFE-B1E5335448DF}
AppName=Proofline
AppVersion={#AppVersion}
AppPublisher=IEXDevs
AppPublisherURL=https://iexdevs.com
DefaultDirName={localappdata}\Programs\Proofline
DefaultGroupName=Proofline
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
LicenseFile=..\LICENSE
OutputBaseFilename=Proofline-Setup-v{#AppVersion}
SetupIconFile=Proofline.ico
UninstallDisplayIcon={app}\Proofline.exe
Compression=lzma2/max
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Shortcuts:"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Proofline"; Filename: "{app}\Proofline.exe"
Name: "{autodesktop}\Proofline"; Filename: "{app}\Proofline.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Proofline.exe"; Description: "Open Proofline"; Flags: nowait postinstall skipifsilent
