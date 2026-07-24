$ErrorActionPreference = "Stop"
$url = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
$destination = "models/mediapipe/hand_landmarker.task"
$expectedSha256 = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"

New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
Invoke-WebRequest -Uri $url -OutFile $destination
$actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $destination).Hash.ToLowerInvariant()
if ($actual -ne $expectedSha256) {
    throw "Empreinte MediaPipe invalide: $actual"
}
Write-Host "Modele MediaPipe verifie: $destination"

