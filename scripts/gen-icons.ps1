# Generate minimalist ink-on-beige PWA icons
Add-Type -AssemblyName System.Drawing

function New-Icon {
  param([int]$Size, [string]$OutPath)

  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g   = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode     = 'AntiAlias'
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.PixelOffsetMode   = 'HighQuality'

  # Fond blanc pur (full-bleed, maskable safe)
  $bg = [System.Drawing.Color]::FromArgb(255, 255, 255)  # #FFFFFF
  $g.Clear($bg)

  # Disque beige chaud centré (ancre chaude, safe-area maskable ~80%)
  $discColor = [System.Drawing.Color]::FromArgb(247, 240, 225)  # #F7F0E1
  $discBrush = New-Object System.Drawing.SolidBrush($discColor)
  $discInset = [int]($Size * 0.11)
  $g.FillEllipse($discBrush, $discInset, $discInset, $Size - 2*$discInset, $Size - 2*$discInset)
  $discBrush.Dispose()

  # Anneau vanille légèrement plus foncé
  $ring = [System.Drawing.Color]::FromArgb(221, 208, 180)  # #DDD0B4
  $ringPen = New-Object System.Drawing.Pen($ring, [single]($Size * 0.006))
  $g.DrawEllipse($ringPen, $discInset, $discInset, $Size - 2*$discInset, $Size - 2*$discInset)
  $ringPen.Dispose()

  # Warm ink glyph — signature "S." légèrement chaude
  $ink = [System.Drawing.Color]::FromArgb(26, 20, 17)   # #1A1411
  $inkBrush = New-Object System.Drawing.SolidBrush($ink)
  $inkPen   = New-Object System.Drawing.Pen($ink, [single]($Size * 0.058))
  $inkPen.StartCap = 'Round'
  $inkPen.EndCap   = 'Round'
  $inkPen.LineJoin = 'Round'

  # Draw a stylized "S" using an S-curve with Bezier (centered)
  $cx = $Size / 2.0
  $cy = $Size / 2.0
  $r  = $Size * 0.22  # half-height

  # Points: top-right → top-left control, middle, bottom-right control, bottom-left
  $p1 = New-Object System.Drawing.PointF ([single]($cx + $r * 0.85), [single]($cy - $r))
  $p2 = New-Object System.Drawing.PointF ([single]($cx - $r * 0.95), [single]($cy - $r * 1.05))
  $p3 = New-Object System.Drawing.PointF ([single]($cx - $r * 1.05), [single]($cy + $r * 0.15))
  $p4 = New-Object System.Drawing.PointF ([single]($cx + $r * 0.25), [single]($cy + $r * 0.05))

  $p5 = New-Object System.Drawing.PointF ([single]($cx + $r * 1.05), [single]($cy + $r * 0.15))
  $p6 = New-Object System.Drawing.PointF ([single]($cx + $r * 0.95), [single]($cy + $r * 1.05))
  $p7 = New-Object System.Drawing.PointF ([single]($cx - $r * 0.85), [single]($cy + $r))

  $g.DrawBezier($inkPen, $p1, $p2, $p3, $p4)
  $g.DrawBezier($inkPen, $p4, $p5, $p6, $p7)

  # Small dot beneath (signature period) — reinforces sobriety
  $dotR = [int]($Size * 0.028)
  $dotX = [int]($cx + $r * 1.1 - $dotR)
  $dotY = [int]($cy + $r * 1.08)
  $g.FillEllipse($inkBrush, $dotX, $dotY, $dotR * 2, $dotR * 2)

  $inkBrush.Dispose()
  $inkPen.Dispose()

  $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
  Write-Host "Wrote $OutPath ($Size x $Size)"
}

$root = "C:\Users\Steevi\Documents\GitHub\Form_Creator\assets"
New-Icon -Size 192 -OutPath "$root\icon-192.png"
New-Icon -Size 512 -OutPath "$root\icon-512.png"
