param([ValidateSet("serve","test")][string]$Task = "serve", [int]$Port = 8181)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$jar = 'lib/sqlite-jdbc-3.51.1.0.jar'
$hash = '29eda0d1e5ab235b0f1baad05c531106c59c4a72c92a51a4b9c1a4e4c84abffe'
[IO.Directory]::CreateDirectory('lib') | Out-Null
[IO.Directory]::CreateDirectory('build') | Out-Null
if (!(Test-Path -LiteralPath $jar)) {
    Invoke-WebRequest -UseBasicParsing -Uri "https://repo.maven.apache.org/maven2/org/xerial/sqlite-jdbc/3.51.1.0/sqlite-jdbc-3.51.1.0.jar" -OutFile $jar
}
if ((Get-FileHash -LiteralPath $jar -Algorithm SHA256).Hash -ne $hash) { throw 'Unexpected JDBC checksum' }
javac --release 21 -encoding UTF-8 -d build src/Studio.java tests/StudioTest.java
if ($LASTEXITCODE) { throw 'Compilation failed' }
$class = if ($Task -eq 'test') { 'StudioTest' } else { 'Studio' }
java -cp ("build" + [IO.Path]::PathSeparator + $jar) $class $Port
exit $LASTEXITCODE
