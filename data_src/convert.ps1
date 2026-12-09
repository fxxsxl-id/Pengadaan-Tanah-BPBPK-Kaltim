$ErrorActionPreference='Stop'
$inv=[Globalization.CultureInfo]::InvariantCulture
$src="C:\Users\AULIA WIL 2\Downloads\WEBGIS\data_src"
$out="C:\Users\AULIA WIL 2\Downloads\WEBGIS\js\bidang.js"

$a=6378137.0; $f=1/298.257223563; $e2=2*$f-$f*$f; $ep2=$e2/(1-$e2); $k0=0.9999; $lon0=115.5
$e1=(1-[math]::Sqrt(1-$e2))/(1+[math]::Sqrt(1-$e2))
function ToLL($E,$N,$crs='tm3'){
  if($crs -eq 'utm50s'){ $fe=500000.0; $fn=10000000.0; $ck0=0.9996; $clon0=117.0 }
  else { $fe=200000.0; $fn=1500000.0; $ck0=0.9999; $clon0=115.5 }
  $x=$E-$fe; $y=$N-$fn; $M=$y/$ck0
  $mu=$M/($a*(1-$e2/4-3*$e2*$e2/64-5*[math]::Pow($e2,3)/256))
  $p1=$mu+(3*$e1/2-27*[math]::Pow($e1,3)/32)*[math]::Sin(2*$mu)+(21*$e1*$e1/16-55*[math]::Pow($e1,4)/32)*[math]::Sin(4*$mu)+(151*[math]::Pow($e1,3)/96)*[math]::Sin(6*$mu)+(1097*[math]::Pow($e1,4)/512)*[math]::Sin(8*$mu)
  $s=[math]::Sin($p1); $c=[math]::Cos($p1); $t=[math]::Tan($p1)
  $N1=$a/[math]::Sqrt(1-$e2*$s*$s); $T1=$t*$t; $C1=$ep2*$c*$c
  $R1=$a*(1-$e2)/[math]::Pow(1-$e2*$s*$s,1.5); $D=$x/($N1*$ck0)
  $lat=$p1-($N1*$t/$R1)*($D*$D/2-(5+3*$T1+10*$C1-4*$C1*$C1-9*$ep2)*[math]::Pow($D,4)/24+(61+90*$T1+298*$C1+45*$T1*$T1-252*$ep2-3*$C1*$C1)*[math]::Pow($D,6)/720)
  $lon=($clon0*[math]::PI/180)+($D-(1+2*$T1+$C1)*[math]::Pow($D,3)/6+(5-2*$C1+28*$T1-3*$C1*$C1+8*$ep2+24*$T1*$T1)*[math]::Pow($D,5)/120)/$c
  return @(($lon*180/[math]::PI),($lat*180/[math]::PI))
}
function Fmt($v){ return ([math]::Round($v,8)).ToString('0.00000000',$inv) }

function ReadDbf($path){
  $b=[IO.File]::ReadAllBytes($path); $n=[BitConverter]::ToInt32($b,4); $hl=[BitConverter]::ToInt16($b,8); $rl=[BitConverter]::ToInt16($b,10)
  $fields=@(); $i=32
  while($b[$i] -ne 13){ $fields+=,@(([Text.Encoding]::ASCII.GetString($b,$i,11)).Trim([char]0),[int]$b[$i+16],[char]$b[$i+11]); $i+=32 }
  $rows=@()
  for($r=0;$r -lt $n;$r++){
    $o=$hl+$r*$rl+1; $h=[ordered]@{}
    foreach($fd in $fields){
      $val=([Text.Encoding]::UTF8.GetString($b,$o,$fd[1])).Trim()
      if(($fd[2] -eq 'F' -or $fd[2] -eq 'N') -and $val -match '^[+-]?\d+(\.\d+)?[eE][+-]?\d+$'){
        try{ $num=[double]::Parse($val,$inv); $val=if([math]::Abs($num-[math]::Round($num)) -lt 1e-6){ ([long][math]::Round($num)).ToString($inv) } else { $num.ToString('0.##',$inv) } }catch{}
      }
      $h[$fd[0]]=$val; $o+=$fd[1]
    }
    $rows+=,$h
  }
  return ,@($fields,$rows)
}

function ReadShp($path,$crs='tm3'){
  $b=[IO.File]::ReadAllBytes($path); $pos=100; $recs=@()
  while($pos -lt $b.Length){
    $len=([int]$b[$pos+4] -shl 24) + ([int]$b[$pos+5] -shl 16) + ([int]$b[$pos+6] -shl 8) + [int]$b[$pos+7]
    $c=$pos+8; $st=[BitConverter]::ToInt32($b,$c)
    if($st -eq 0){ $recs+=,$null }
    elseif($st -eq 1 -or $st -eq 11){
      $pt=ToLL ([BitConverter]::ToDouble($b,$c+4)) ([BitConverter]::ToDouble($b,$c+12)) $crs
      $recs+=,@('Point',$pt)
    }
    else{
      $np=[BitConverter]::ToInt32($b,$c+36); $npt=[BitConverter]::ToInt32($b,$c+40)
      $parts=@(); for($i=0;$i -lt $np;$i++){ $parts+=[BitConverter]::ToInt32($b,$c+44+4*$i) }
      $pb=$c+44+4*$np; $rings=@()
      for($i=0;$i -lt $np;$i++){
        $s=$parts[$i]; $e=if($i+1 -lt $np){$parts[$i+1]}else{$npt}; $ring=New-Object System.Collections.Generic.List[object]
        for($j=$s;$j -lt $e;$j++){ $ring.Add((ToLL ([BitConverter]::ToDouble($b,$pb+16*$j)) ([BitConverter]::ToDouble($b,$pb+16*$j+8)) $crs)) }
        $rings+=,$ring
      }
      $recs+=,@('Poly',$rings)
    }
    $pos+=8+2*$len
  }
  return ,$recs
}

function RingArea($r){ $s=0.0; for($i=0;$i -lt $r.Count-1;$i++){ $s+=($r[$i+1][0]-$r[$i][0])*($r[$i+1][1]+$r[$i][1]) }; return $s }  # >0 = clockwise

function RingJson($r){ '[' + (($r | ForEach-Object { '[' + (Fmt $_[0]) + ',' + (Fmt $_[1]) + ']' }) -join ',') + ']' }

$sets=@(
 @{id='kipp';name='KIPP 1A';file='KIPP_1A\KIPP_1A_';desc='Kawasan Inti Pusat Pemerintahan (KIPP) 1A';gtype='Polygon'},
 @{id='subwp';name='SubWP 1B';file='SubWP_1B\SubWP_1B';desc='Sub Wilayah Perencanaan (SubWP) 1B';gtype='Polygon'},
 @{id='ipa';name='IPA';file='IPA\IPA';desc='Instalasi Pengolahan Air (IPA)';gtype='Polygon'},
 @{id='transmisi';name='Transmisi 1';file='Transmisi_1\Transmisi_1';desc='Jaringan transmisi 1';gtype='Polygon'},
 @{id='patok_kipp';name='Patok KIPP 1A';file='Patok_KIPP_1A\Patok_KIPP 1A';desc='Titik Patok Batas Bidang KIPP 1A';gtype='Point';crs='tm3'},
 @{id='patok_subwp';name='Patok SubWP 1B';file='Patok_SubWP_1B\Patok_SubWP 1B';desc='Titik Patok Batas Bidang SubWP 1B';gtype='Point';crs='tm3'},
 @{id='plang_bmn';name='Plang BMN';file='Plang_BMN\Plang BMN';desc='Titik Pemasangan Plang Barang Milik Negara (BMN)';gtype='Point';crs='utm50s'}
)
$sb=New-Object Text.StringBuilder
[void]$sb.Append("window.BIDANG=[")
$first=$true
foreach($s in $sets){
  $crs=if($s.Contains('crs')){$s.crs}else{'tm3'}
  $dbf=ReadDbf "$src\$($s.file).dbf"; $shp=ReadShp "$src\$($s.file).shp" $crs
  $feats=New-Object System.Collections.Generic.List[string]
  for($k=0;$k -lt $shp.Count;$k++){
    if($null -eq $shp[$k]){ continue }
    $props=$dbf[1][$k] | ConvertTo-Json -Compress
    if($shp[$k][0] -eq 'Point'){
      $pt=$shp[$k][1]
      if($s.id -eq 'patok_kipp' -or $s.id -eq 'patok_subwp'){
        $p2=[ordered]@{
          Nomor=($k+1).ToString()
          Tahun_Terpasang=$(if($s.id -eq 'patok_subwp'){'2026'}else{'2025'})
        }
        if($dbf[1][$k].Contains('Keterangan') -and $dbf[1][$k]['Keterangan'] -ne ''){ $p2['Keterangan']=$dbf[1][$k]['Keterangan'] }
        $props=$p2 | ConvertTo-Json -Compress
      } elseif($s.id -eq 'plang_bmn'){
        $p2=[ordered]@{
          Nomor=($k+1).ToString()
          Keterangan=$dbf[1][$k]['Keterangan']
          Tahun_Terpasang='2025 dan 2026'
        }
        $props=$p2 | ConvertTo-Json -Compress
      }
      $feats.Add('{"type":"Feature","properties":' + $props + ',"geometry":{"type":"Point","coordinates":[' + (Fmt $pt[0]) + ',' + (Fmt $pt[1]) + ']}}')
    } else {
      $polys=@(); foreach($r in $shp[$k][1]){ if((RingArea $r) -ge 0 -or $polys.Count -eq 0){ $polys+=,@(,$r) } else { $polys[$polys.Count-1]+=,$r } }
      $coords=($polys | ForEach-Object { '[' + (($_ | ForEach-Object { RingJson $_ }) -join ',') + ']' }) -join ','
      $feats.Add('{"type":"Feature","properties":' + $props + ',"geometry":{"type":"MultiPolygon","coordinates":[' + $coords + ']}}')
    }
  }
  $fields=($dbf[0] | ForEach-Object { '"' + $_[0] + '"' }) -join ','
  if(-not $first){[void]$sb.Append(',')}; $first=$false
  [void]$sb.Append('{"id":"' + $s.id + '","name":"' + $s.name + '","desc":"' + $s.desc + '","gtype":"' + $s.gtype + '","fields":[' + $fields + '],"geojson":{"type":"FeatureCollection","features":[' + ($feats -join ',') + ']}}')
  Write-Host "$($s.name): $($feats.Count) fitur; fields: $fields"
}
[void]$sb.Append("];")
[IO.File]::WriteAllText($out,$sb.ToString(),(New-Object Text.UTF8Encoding($false)))
Write-Host ("OK " + (Get-Item $out).Length + " bytes")
