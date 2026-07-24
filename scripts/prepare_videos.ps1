param(
    [string]$InputDir = "Data/raw/session_001",
    [string]$OutputDir = "Data/processed/session_001",
    [string]$ManifestPath = "Data/manifests/session_001.csv",
    [string]$SessionId = "session_001",
    [string]$DatasetId = "real_session_001",
    [string]$SubjectId = "subject_001",
    [string]$CollectionEnvironment = "indoor",
    [string]$CollectionDate = "",
    [string]$Device = "",
    [switch]$AssumeSortedAlphabet
)

$ErrorActionPreference = "Stop"

foreach ($command in @("ffmpeg", "ffprobe")) {
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
        throw "La commande '$command' est introuvable."
    }
}

$expectedLetters = [char[]](65..90)
$sources = @(
    Get-ChildItem -File -LiteralPath $InputDir -Filter "*.MOV" |
        Sort-Object Name
)

if ($sources.Count -ne $expectedLetters.Count) {
    throw "26 fichiers MOV attendus dans '$InputDir', $($sources.Count) trouves."
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $ManifestPath) | Out-Null

$filter = "zscale=t=linear:npl=100,format=gbrpf32le," +
    "zscale=p=bt709,tonemap=tonemap=hable:desat=0," +
    "zscale=t=bt709:m=bt709:r=tv," +
    "scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2," +
    "pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=black," +
    "fps=30,format=yuv420p"

$records = @()

for ($index = 0; $index -lt $sources.Count; $index++) {
    $source = $sources[$index]
    $expectedLabel = [string]$expectedLetters[$index]

    if ($AssumeSortedAlphabet) {
        $label = $expectedLabel
    } else {
        if ($source.BaseName -notmatch "^(?<label>[A-Z])__") {
            throw "Nom brut invalide '$($source.Name)'. Format attendu: A__IMG_7009.MOV."
        }
        $label = $Matches.label
    }
    if ($label -ne $expectedLabel) {
        throw "Ordre invalide: '$($source.Name)' devrait porter le label '$expectedLabel'."
    }

    $output = Join-Path $OutputDir "$label.mp4"
    Write-Host "[$($index + 1)/26] $label : $($source.Name)"

    & ffmpeg -hide_banner -loglevel error -stats -y `
        -i $source.FullName `
        -map 0:v:0 -map_metadata -1 -an `
        -vf $filter `
        -c:v libx264 -preset medium -crf 20 `
        -color_primaries bt709 -color_trc bt709 -colorspace bt709 `
        -metadata:s:v:0 rotate=0 -movflags +faststart `
        $output

    if ($LASTEXITCODE -ne 0) {
        throw "Echec ffmpeg pour '$($source.Name)'."
    }

    $probeJson = & ffprobe -v error -show_entries `
        "stream=codec_type,codec_name,width,height,avg_frame_rate,pix_fmt,color_space,color_transfer,color_primaries:format=duration" `
        -of json -- $output

    if ($LASTEXITCODE -ne 0) {
        throw "Echec ffprobe pour '$output'."
    }

    $probe = $probeJson | ConvertFrom-Json
    $video = @($probe.streams | Where-Object codec_type -eq "video")[0]
    $audioCount = @($probe.streams | Where-Object codec_type -eq "audio").Count

    $valid = $video.codec_name -eq "h264" -and
        $video.width -eq 720 -and
        $video.height -eq 1280 -and
        $video.avg_frame_rate -eq "30/1" -and
        $video.pix_fmt -eq "yuv420p" -and
        $audioCount -eq 0

    if (-not $valid) {
        throw "Le fichier normalise '$output' ne respecte pas le contrat video."
    }

    $duration = [double]$probe.format.duration
    $sourceOriginalName = $source.Name -replace "^[A-Z]__", ""

    $records += [pscustomobject]@{
        dataset_id = $DatasetId
        session_id = $SessionId
        subject_id = $SubjectId
        collection_environment = $CollectionEnvironment
        collection_date = $CollectionDate
        device = $Device
        label_assignment = $(if ($AssumeSortedAlphabet) { "sorted_alphabet_order" } else { "filename_prefix" })
        label = $label
        source_file = $source.Name
        source_original_name = $sourceOriginalName
        processed_file = "$label.mp4"
        duration_seconds = [math]::Round($duration, 3)
        estimated_frames = [math]::Round($duration * 30)
        width = $video.width
        height = $video.height
        fps = 30
        codec = $video.codec_name
        pixel_format = $video.pix_fmt
        color_primaries = $video.color_primaries
        color_transfer = $video.color_transfer
        color_space = $video.color_space
        audio_streams = $audioCount
        metadata_stripped = $true
        source_sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $source.FullName).Hash.ToLowerInvariant()
        processed_sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $output).Hash.ToLowerInvariant()
    }
}

$records | Export-Csv -NoTypeInformation -Encoding utf8 -LiteralPath $ManifestPath
Write-Host "Preparation terminee: $($records.Count) videos et manifeste '$ManifestPath'."
