param(
    [int]$Port = 8080,
    [string]$Root = "e:\01_Projects\virtual tour UGM"
)

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Output "Serving $Root on http://localhost:$Port/viewer/"

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".ply"  = "application/octet-stream"
    ".splat"= "application/octet-stream"
    ".ksplat"= "application/octet-stream"
    ".sog"  = "application/octet-stream"
}

try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        $req = $ctx.Request
        $res = $ctx.Response

        $relPath = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')
        if ([string]::IsNullOrWhiteSpace($relPath)) { $relPath = "viewer/index.html" }
        elseif ($relPath.EndsWith("/")) { $relPath += "index.html" }

        $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $relPath))
        if (-not $fullPath.StartsWith([System.IO.Path]::GetFullPath($Root), [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
            $res.StatusCode = 404
            $res.Close()
            continue
        }

        $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
        $res.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
        $res.Headers.Add("Access-Control-Allow-Origin", "*")

        $fs = [System.IO.File]::OpenRead($fullPath)
        $res.ContentLength64 = $fs.Length
        if ($req.HttpMethod -ne "HEAD") {
            $fs.CopyTo($res.OutputStream)
        }
        $fs.Close()
        $res.Close()
    }
} finally {
    $listener.Stop()
}
