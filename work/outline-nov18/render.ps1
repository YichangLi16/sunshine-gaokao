$ErrorActionPreference='Stop'
$word=New-Object -ComObject Word.Application
$word.Visible=$false
$word.DisplayAlerts=0
try {
  $doc=$word.Documents.Open((Join-Path $PSScriptRoot 'outline.docx'))
  $doc.Repaginate()
  $null=$doc.Fields.Update()
  foreach ($toc in $doc.TablesOfContents) {$toc.Update()}
  $doc.Repaginate()
  $pages=$doc.ComputeStatistics(2)
  $first=$doc.Paragraphs | Where-Object {$_.Range.Style.NameLocal -match '^标题 1$|^Heading 1$' -and $_.Range.Text.Trim() -eq '文档概述'} | Select-Object -First 1
  if($null -eq $first){throw 'Missing first chapter'}
  $front=$first.Range.Information(3)-1
  $doc.Tables.Item(1).Cell(1,2).Range.Text=[string]$pages
  $doc.Tables.Item(1).Cell(1,4).Range.Text=[string]($pages-$front)
  foreach ($toc in $doc.TablesOfContents) {$toc.UpdatePageNumbers()}
  $doc.Save()
  $doc.ExportAsFixedFormat((Join-Path $PSScriptRoot 'outline.pdf'),17)
  Write-Output "Pages=$pages Body=$($pages-$front) TOC=$($doc.TablesOfContents.Count)"
} finally {
  if ($null -ne $doc) {$doc.Close(0)}
  $word.Quit()
}
