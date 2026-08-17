param($infile, $outfile)
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Open($infile, $false, $true)
$doc.SaveAs([ref]$outfile, [ref]17)
$doc.Close($false)
$word.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($doc) | Out-Null
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($word) | Out-Null
