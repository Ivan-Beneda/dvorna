#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p lib build
jar=lib/sqlite-jdbc-3.51.1.0.jar
if [ ! -f "$jar" ]; then
  curl -fsSL "https://repo.maven.apache.org/maven2/org/xerial/sqlite-jdbc/3.51.1.0/sqlite-jdbc-3.51.1.0.jar" -o "$jar"
fi
echo "29eda0d1e5ab235b0f1baad05c531106c59c4a72c92a51a4b9c1a4e4c84abffe  $jar" | sha256sum -c -
javac --release 21 -encoding UTF-8 -d build src/Studio.java tests/StudioTest.java
if [ "${1:-}" = test ]; then
  java -cp "build:$jar" StudioTest
else
  java -cp "build:$jar" Studio "${PORT:-8181}"
fi
