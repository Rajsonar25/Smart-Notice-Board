Add-Type -AssemblyName System.Drawing

$width = 3000
$height = 2000
$outFile = "docs/smart_notice_board_wiring.png"

$bmp = New-Object System.Drawing.Bitmap $width, $height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.Clear([System.Drawing.Color]::White)

# Colors
$red = [System.Drawing.Color]::FromArgb(220, 32, 32)
$black = [System.Drawing.Color]::FromArgb(30, 30, 30)
$yellow = [System.Drawing.Color]::FromArgb(226, 176, 0)
$green = [System.Drawing.Color]::FromArgb(23, 148, 65)
$blue = [System.Drawing.Color]::FromArgb(40, 106, 200)
$gray = [System.Drawing.Color]::FromArgb(110, 110, 110)

# Fonts
$titleFont = New-Object System.Drawing.Font("Segoe UI", 38, [System.Drawing.FontStyle]::Bold)
$subtitleFont = New-Object System.Drawing.Font("Segoe UI", 19, [System.Drawing.FontStyle]::Regular)
$headFont = New-Object System.Drawing.Font("Segoe UI", 20, [System.Drawing.FontStyle]::Bold)
$textFont = New-Object System.Drawing.Font("Segoe UI", 16, [System.Drawing.FontStyle]::Regular)
$smallFont = New-Object System.Drawing.Font("Segoe UI", 13, [System.Drawing.FontStyle]::Regular)

$brushBlack = New-Object System.Drawing.SolidBrush($black)
$brushGray = New-Object System.Drawing.SolidBrush($gray)
$penBorder = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(70,70,70), 3)

function Draw-Box {
    param(
        [int]$x,[int]$y,[int]$w,[int]$h,
        [string]$label
    )
    $rect = New-Object System.Drawing.Rectangle($x, $y, $w, $h)
    $g.FillRectangle([System.Drawing.Brushes]::WhiteSmoke, $rect)
    $g.DrawRectangle($penBorder, $rect)
    $g.DrawString($label, $headFont, $brushBlack, $x + 16, $y + 12)
}

function Draw-Wire {
    param(
        [int]$x1,[int]$y1,[int]$x2,[int]$y2,
        [System.Drawing.Color]$color,
        [string]$label,
        [int]$lx,[int]$ly
    )
    $pen = New-Object System.Drawing.Pen($color, 6)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLine($pen, $x1, $y1, $x2, $y2)
    if ($label) {
        $b = New-Object System.Drawing.SolidBrush($color)
        $g.DrawString($label, $smallFont, $b, $lx, $ly)
        $b.Dispose()
    }
    $pen.Dispose()
}

# Title
$g.DrawString("Smart Notice Board Hardware Wiring Diagram", $titleFont, $brushBlack, 60, 28)
$g.DrawString("Raspberry Pi + DHT11 + Smoke Sensor + 2-Pin Buzzer Driver", $subtitleFont, $brushGray, 64, 92)

# Blocks
Draw-Box -x 70 -y 190 -w 920 -h 1280 -label "Raspberry Pi (40-Pin Header - key pins)"
Draw-Box -x 1080 -y 230 -w 560 -h 310 -label "DHT11 Sensor"
Draw-Box -x 1080 -y 600 -w 560 -h 350 -label "Smoke Sensor Module"
Draw-Box -x 1080 -y 1010 -w 560 -h 380 -label "2-Pin Buzzer + NPN Driver"
Draw-Box -x 1740 -y 230 -w 1180 -h 1160 -label "Connection Table"
Draw-Box -x 1740 -y 1430 -w 1180 -h 420 -label "Safety Notes"

# Pi pins list
$piLines = @(
    "Pin 1   : 3.3V",
    "Pin 2   : 5V",
    "Pin 6   : GND",
    "Pin 7   : GPIO4  (BCM4)  - DHT DATA",
    "Pin 11  : GPIO17 (BCM17) - Smoke DO",
    "Pin 16  : GPIO23 (BCM23) - Buzzer CTRL"
)
$py = 260
foreach ($line in $piLines) {
    $g.DrawString($line, $textFont, $brushBlack, 110, $py)
    $py += 56
}

# DHT pins
$g.DrawString("VCC -> Pi Pin 1 (3.3V)", $textFont, $brushBlack, 1110, 310)
$g.DrawString("DATA -> Pi Pin 7 (GPIO4)", $textFont, $brushBlack, 1110, 370)
$g.DrawString("GND -> Pi Pin 6", $textFont, $brushBlack, 1110, 430)
$g.DrawString("If bare DHT11: 10k pull-up DATA to VCC", $smallFont, $brushGray, 1110, 490)

# Smoke pins
$g.DrawString("VCC -> Pi Pin 2 (5V)", $textFont, $brushBlack, 1110, 680)
$g.DrawString("DO -> Pi Pin 11 (GPIO17)", $textFont, $brushBlack, 1110, 740)
$g.DrawString("GND -> Pi Pin 6", $textFont, $brushBlack, 1110, 800)
$g.DrawString("If DO=5V, add level shifter/divider before GPIO17", $smallFont, $brushGray, 1110, 870)

# Buzzer transistor details
$bz = @(
    "Buzzer + -> Pi Pin 2 (5V)",
    "Buzzer - -> 2N2222 Collector",
    "2N2222 Emitter -> Pi GND (Pin 6)",
    "Pi GPIO23 (Pin 16) -> 1k resistor -> 2N2222 Base",
    "10k resistor from Base -> GND"
)
$by = 1090
foreach ($line in $bz) {
    $g.DrawString($line, $textFont, $brushBlack, 1110, $by)
    $by += 58
}

# Connection table text
$table = @(
    "1) DHT11 VCC     | Pin 1  (3.3V)        | Red",
    "2) DHT11 DATA    | Pin 7  (GPIO4/BCM4)  | Yellow",
    "3) DHT11 GND     | Pin 6  (GND)         | Black",
    "4) Smoke VCC     | Pin 2  (5V)          | Red",
    "5) Smoke DO      | Pin 11 (GPIO17/BCM17)| Blue",
    "6) Smoke GND     | Pin 6  (GND)         | Black",
    "7) Buzzer +      | Pin 2  (5V)          | Red",
    "8) Buzzer -      | 2N2222 Collector     | Black",
    "9) GPIO23 CTRL   | Pin 16 via 1k to Base| Green",
    "10) Base Pulldown| 10k to GND           | Black"
)
$ty = 300
foreach ($row in $table) {
    $g.DrawString($row, $textFont, $brushBlack, 1770, $ty)
    $ty += 78
}

# Safety notes
$notes = @(
    "- Raspberry Pi GPIO is 3.3V logic only.",
    "- Verify smoke DO voltage with multimeter.",
    "- If smoke DO outputs 5V, use level shifting to protect GPIO17.",
    "- Keep all grounds common.",
    "- Do not power buzzer directly from GPIO if current is unknown."
)
$ny = 1510
foreach ($n in $notes) {
    $g.DrawString($n, $textFont, $brushBlack, 1770, $ny)
    $ny += 62
}

# Wire routing anchor points
$piPin1X = 830;  $piPin1Y = 262
$piPin2X = 830;  $piPin2Y = 318
$piPin6X = 830;  $piPin6Y = 374
$piPin7X = 830;  $piPin7Y = 430
$piPin11X = 830; $piPin11Y = 486
$piPin16X = 830; $piPin16Y = 542

# DHT anchors
$dhtVx = 1080; $dhtVy = 320
$dhtDx = 1080; $dhtDy = 380
$dhtGx = 1080; $dhtGy = 440

# Smoke anchors
$smkVx = 1080; $smkVy = 690
$smkDx = 1080; $smkDy = 750
$smkGx = 1080; $smkGy = 810

# Buzzer anchors
$bzVx = 1080; $bzVy = 1100
$bzCx = 1080; $bzCy = 1160
$bzEx = 1080; $bzEy = 1220
$bzBx = 1080; $bzBy = 1280

# Draw wires
Draw-Wire -x1 $piPin1X -y1 $piPin1Y -x2 $dhtVx -y2 $dhtVy -color $red -label "3.3V" -lx 920 -ly 270
Draw-Wire -x1 $piPin7X -y1 $piPin7Y -x2 $dhtDx -y2 $dhtDy -color $yellow -label "DHT DATA" -lx 920 -ly 405
Draw-Wire -x1 $piPin6X -y1 $piPin6Y -x2 $dhtGx -y2 $dhtGy -color $black -label "GND" -lx 930 -ly 350

Draw-Wire -x1 $piPin2X -y1 $piPin2Y -x2 $smkVx -y2 $smkVy -color $red -label "5V" -lx 930 -ly 520
Draw-Wire -x1 $piPin11X -y1 $piPin11Y -x2 $smkDx -y2 $smkDy -color $blue -label "Smoke DO" -lx 920 -ly 630
Draw-Wire -x1 $piPin6X -y1 $piPin6Y -x2 $smkGx -y2 $smkGy -color $black -label "GND" -lx 920 -ly 735

Draw-Wire -x1 $piPin2X -y1 $piPin2Y -x2 $bzVx -y2 $bzVy -color $red -label "5V to Buzzer +" -lx 890 -ly 900
Draw-Wire -x1 $piPin6X -y1 $piPin6Y -x2 $bzEx -y2 $bzEy -color $black -label "GND" -lx 920 -ly 1040
Draw-Wire -x1 $piPin16X -y1 $piPin16Y -x2 $bzBx -y2 $bzBy -color $green -label "GPIO23 via 1k" -lx 900 -ly 1130

# Draw a tiny transistor symbol block
$g.DrawRectangle($penBorder, 1400, 1160, 120, 150)
$g.DrawString("2N2222", $smallFont, $brushBlack, 1412, 1172)
$g.DrawString("C", $smallFont, $brushBlack, 1450, 1210)
$g.DrawString("B", $smallFont, $brushBlack, 1420, 1286)
$g.DrawString("E", $smallFont, $brushBlack, 1480, 1286)

# Footer
$g.DrawString("Prepared for project report (PNG). Wiring reflects code pins: DHT=BCM4, Smoke=BCM17, Buzzer=BCM23.", $smallFont, $brushGray, 62, 1935)

$bmp.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)

# Cleanup
$titleFont.Dispose(); $subtitleFont.Dispose(); $headFont.Dispose(); $textFont.Dispose(); $smallFont.Dispose()
$brushBlack.Dispose(); $brushGray.Dispose(); $penBorder.Dispose()
$g.Dispose(); $bmp.Dispose()

Write-Host "Saved: $outFile"