# Read the same in-game War Council film used for the ARC-G01 visual comparison.
# Usage: pwsh -File tools/qa-protoss-dragoon-reference.ps1 -SourceProject D:\星际 -OutFile <temporary.ogv>
param([Parameter(Mandatory)][string]$SourceProject,[Parameter(Mandatory)][string]$OutFile)
$ErrorActionPreference='Stop'
$lock=Get-Content -Raw -LiteralPath (Join-Path $SourceProject 'tools/sc2-casc-lock.json') | ConvertFrom-Json
$libDir=Join-Path $SourceProject ('.cache/casclib-'+$lock.cascRevision)
$dll=Get-ChildItem -LiteralPath $libDir -Filter 'CascLib-*.dll' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
Add-Type -LiteralPath $dll.FullName
[CASCLib.CDNCache]::CachePath=Join-Path $SourceProject '.cache/casc-data'
[CASCLib.CDNCache]::CacheData=$false
[CASCLib.CASCConfig]::LoadFlags=[CASCLib.LoadFlags]::None
[CASCLib.CASCConfig]::BuildConfigKeyOverride=$lock.buildConfig
[CASCLib.CASCConfig]::CDNConfigKeyOverride=$lock.cdnConfig
[CASCLib.CASCConfig]::SelectionPattern='(?i)warcouncil_stalker_aiur[.]ogv$'
$config=[CASCLib.CASCConfig]::LoadOnlineStorageConfig('s2','us',$false,$null)
$config.ActiveBuild=$config.Builds.Count-1
$store=[CASCLib.CASCHandler]::OpenStorage($config,$null)
$store.Root.LoadListFile('',$null)
$null=$store.Root.SetFlags([CASCLib.LocaleFlags]::All,$false,$false,$true)
$asset='campaigns/void.sc2campaign/base.sc2assets/Assets/Textures/warcouncil_stalker_aiur.ogv'
$stream=$store.OpenFile($asset)
if(!$stream){throw "Missing original film $asset"}
try{
 $file=[IO.File]::Open($OutFile,[IO.FileMode]::CreateNew)
 try{$stream.CopyTo($file)}finally{$file.Dispose()}
}finally{$stream.Dispose()}
$hash=(Get-FileHash -LiteralPath $OutFile).Hash
if($hash -ne '0BB6476560F641E39827FEF3812455F510120022DA2AEFB030451C36595ADCCD'){throw "Unexpected source film $hash"}
Write-Output "$($lock.buildName) $asset $hash"
