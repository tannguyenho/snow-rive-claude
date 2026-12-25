# Cửa sổ thêm việc nhanh của mod Snow Rise: chạy ngầm, nghe một phím tắt toàn máy, bấm
# phím thì hiện bảng thêm việc trên mọi ứng dụng. Kèm biểu tượng ở khay hệ thống, thông báo
# bấm vào được, và báo khi màn hình khoá hay máy ngủ.
# Mod gửi xuống mỗi dòng một JSON: trạng thái {keys, tray, place, today, channelId, channels,
# goals} (keys rỗng là không nghe phím), {show:true} hiện bảng, {play:"..."} phát một file WAV,
# {notify:{title,text,target}} hiện thông báo, {quit:true} dọn rồi thoát. Cửa sổ trả lời mỗi
# dòng một lệnh: "on" / "taken" (phím nghe được / bị ứng dụng khác chiếm), "add <json>",
# "tray on" / "tray off", "open" (bấm biểu tượng), "notified <target>", "away <mốc ms>".
# stdin đóng (Claude Code tắt, mod nạp lại) thì tự thoát và nhả phím.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase, System.Windows.Forms, System.Drawing

# RegisterHotKey chỉ báo đúng tổ hợp đã đăng ký; không đọc phím nào khác.
Add-Type -ReferencedAssemblies PresentationCore, WindowsBase -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Windows.Interop;

public class SnowHotkey {
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint key);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id);
  public event EventHandler Pressed;
  public event EventHandler TimerPressed;

  public SnowHotkey() { ComponentDispatcher.ThreadFilterMessage += Filter; }

  void Filter(ref MSG message, ref bool handled) {
    if (message.message != 0x0312) return;
    handled = true;
    EventHandler on = message.wParam.ToInt32() == 2 ? TimerPressed : Pressed;
    if (on != null) on(this, EventArgs.Empty);
  }

  // Không gắn vào cửa sổ nào: Windows gửi phím tắt tới luồng đã đăng ký.
  // 1 là phím thêm việc, 2 là phím bật dừng timer.
  public bool Set(int id, uint mods, uint key) {
    Clear(id);
    return RegisterHotKey(IntPtr.Zero, id, mods | 0x4000, key);
  }

  public void Clear(int id) { UnregisterHotKey(IntPtr.Zero, id); }
}
'@

# Khoá màn hình và máy ngủ: Windows báo ở luồng khác, nên chỉ xếp mốc giờ vào hàng, nhịp
# dưới kia đọc ra. Tìm cửa sổ Claude để đưa lên trước cũng ở đây.
Add-Type -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
using Microsoft.Win32;

public static class SnowSystem {
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int how);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr h);
  public static readonly ConcurrentQueue<long> Away = new ConcurrentQueue<long>();

  static void Add() { Away.Enqueue(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()); }

  public static void Watch() {
    SystemEvents.SessionSwitch += (s, e) => {
      if (e.Reason == SessionSwitchReason.SessionLock) Add();
    };
    SystemEvents.PowerModeChanged += (s, e) => {
      if (e.Mode == PowerModes.Suspend) Add();
    };
  }

  public static void Raise(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    SetForegroundWindow(h);
  }
}
'@

[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Snow Rise: thêm việc" Width="640" SizeToContent="Height" WindowStyle="None" ResizeMode="NoResize"
        AllowsTransparency="True" Background="Transparent" Topmost="True" ShowInTaskbar="False"
        WindowStartupLocation="Manual" FontFamily="Segoe UI" UseLayoutRounding="True">
  <Window.Resources>
    <Style x:Key="Chip" TargetType="Button">
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Foreground" Value="#A0A0A0"/>
      <Setter Property="Background" Value="Transparent"/>
      <Setter Property="FontSize" Value="14"/>
      <Setter Property="Margin" Value="2,0,0,0"/>
      <Setter Property="FocusVisualStyle" Value="{x:Null}"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Box" CornerRadius="6" Padding="8,5" Background="{TemplateBinding Background}" BorderThickness="1" BorderBrush="Transparent">
              <ContentPresenter VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="Box" Property="Background" Value="#2C2C2E"/></Trigger>
              <Trigger Property="IsKeyboardFocused" Value="True"><Setter TargetName="Box" Property="BorderBrush" Value="#5A5A5A"/></Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="Item" TargetType="Button" BasedOn="{StaticResource Chip}">
      <Setter Property="Foreground" Value="#E6E6E6"/>
      <Setter Property="FontSize" Value="13"/>
      <Setter Property="Margin" Value="0"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Box" CornerRadius="4" Padding="10,3" Background="Transparent">
              <ContentPresenter VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="Box" Property="Background" Value="#38383A"/></Trigger>
              <Trigger Property="IsKeyboardFocused" Value="True"><Setter TargetName="Box" Property="Background" Value="#38383A"/></Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style TargetType="ScrollBar">
      <Setter Property="Width" Value="6"/>
      <Setter Property="MinWidth" Value="6"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="ScrollBar">
            <Track x:Name="PART_Track" IsDirectionReversed="True">
              <Track.Thumb>
                <Thumb>
                  <Thumb.Template>
                    <ControlTemplate TargetType="Thumb"><Border CornerRadius="3" Background="#4A4A4C"/></ControlTemplate>
                  </Thumb.Template>
                </Thumb>
              </Track.Thumb>
            </Track>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Window.Resources>
  <Grid Margin="14">
    <Border CornerRadius="10" Background="#212123">
      <Border.Effect><DropShadowEffect BlurRadius="22" ShadowDepth="4" Opacity="0.55"/></Border.Effect>
    </Border>
    <Border CornerRadius="10" Background="#212123" BorderBrush="#323232" BorderThickness="1" Padding="18,16,12,12">
      <StackPanel>
        <Grid>
          <TextBlock x:Name="Hint" Text="Tên việc..." FontSize="19" Foreground="#7C7C7C" Margin="3,0,0,0" IsHitTestVisible="False"/>
          <TextBox x:Name="Title" FontSize="19" Foreground="#E6E6E6" CaretBrush="#E6E6E6" SelectionBrush="#2CA7FF"
                   Background="Transparent" BorderThickness="0" Padding="0" MaxLength="220" AutomationProperties.Name="Tên việc"/>
        </Grid>
        <DockPanel Margin="0,16,0,0" LastChildFill="False">
          <StackPanel x:Name="Chips" DockPanel.Dock="Right" Orientation="Horizontal"/>
        </DockPanel>
      </StackPanel>
    </Border>
    <Popup x:Name="Menu" StaysOpen="False" AllowsTransparency="True" Placement="Bottom" VerticalOffset="4">
      <Border Margin="8" CornerRadius="8" Background="#212123" BorderBrush="#323232" BorderThickness="1" Padding="5" MinWidth="170">
        <Border.Effect><DropShadowEffect BlurRadius="14" ShadowDepth="2" Opacity="0.5"/></Border.Effect>
        <ScrollViewer MaxHeight="470" VerticalScrollBarVisibility="Auto"><StackPanel x:Name="Items"/></ScrollViewer>
      </Border>
    </Popup>
  </Grid>
</Window>
'@

$window = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))
$ui = @{}
foreach ($name in 'Hint', 'Title', 'Chips', 'Menu', 'Items') { $ui[$name] = $window.FindName($name) }

$utf8 = New-Object System.Text.UTF8Encoding $false
$script:reader = New-Object System.IO.StreamReader ([Console]::OpenStandardInput()), $utf8
$script:writer = New-Object System.IO.StreamWriter ([Console]::OpenStandardOutput()), $utf8
$script:writer.AutoFlush = $true
$script:pending = $script:reader.ReadLineAsync()
$script:state = $null
$script:pick = @{}

# Solar Icon Set của 480 Design, CC BY 4.0, giống hooks/icons.ts; dấu # do mod vẽ.
$icons = @{
  date    = 'M2 12C2 8.2 2 6.3 3.2 5.2C4.3 4 6.2 4 10 4H14C17.8 4 19.7 4 20.8 5.2C22 6.3 22 8.2 22 12V14C22 17.8 22 19.7 20.8 20.8C19.7 22 17.8 22 14 22H10C6.2 22 4.3 22 3.2 20.8C2 19.7 2 17.8 2 14V12ZM7 4V2.5M17 4V2.5M2.5 9H21.5M7 13h.01M7 17h.01M12 13h.01M12 17h.01M17 13h.01M17 17h.01'
  plan    = 'M12 8V12L14.5 14.5M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0'
  channel = 'M10 4L8 20M16 4L14 20M4.5 9H20M4 15H19.5'
  goal    = 'M22 12C22 17.5 17.5 22 12 22C6.5 22 2 17.5 2 12C2 6.5 6.5 2 12 2C17.5 2 22 6.5 22 12ZM2 12L5 12M19 12L22 12M12 22L12 19M12 5L12 2M10 12H12H14M12 14L12 12L12 10'
  flag    = 'M5 22V14M5 14V4M5 14L7.5 13.5C9.1 13.2 10.8 13.3 12.4 14C14.1 14.6 15.9 14.8 17.7 14.3L17.9 14.3C18.6 14.1 19 13.6 19 12.9V5.5C19 4.8 18.3 4.2 17.5 4.4C15.9 4.8 14.2 4.7 12.6 4L12.4 4C10.8 3.3 9.1 3.2 7.5 3.5L5 4M5 4V2'
  sort    = 'M16 18L16 6M16 6L20 10.1M16 6L12 10.1M8 6L8 18M8 18L12 13.9M8 18L4 13.9'
}
$soft = '#A0A0A0'
$ink = '#E6E6E6'
$levels = 5, 10, 15, 20, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480
$buckets = [ordered]@{ draft = 'Nháp'; soon = '1–2 tuần tới'; month = 'Tháng tới'; quarter = 'Quý tới'; year = 'Năm tới'; someday = 'Một ngày nào đó' }
$priorities = [ordered]@{ urgent = @('Gấp', '#EB8063'); high = @('Cao', '#A382FF'); medium = @('Trung bình', '#A0A0A0'); low = @('Thấp', '#A0A0A0') }
$weekdays = 'CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'

function Send-Line([string]$line) {
  try { $script:writer.WriteLine($line) } catch { $app.Shutdown() }
}

function Get-Length([int]$minutes) {
  if ($minutes -lt 60) { return "${minutes}p" }
  $rest = $minutes % 60
  if ($rest -eq 0) { "$($minutes / 60)g" } else { '{0}g{1:00}' -f [Math]::Floor($minutes / 60), $rest }
}

function Get-DayName([string]$key) {
  $day = [DateTime]::ParseExact($key, 'yyyy-MM-dd', $null)
  $today = [DateTime]::ParseExact($script:state.today, 'yyyy-MM-dd', $null)
  $gap = ($day - $today).Days
  if ($gap -eq 0) { return 'Hôm nay' }
  if ($gap -eq 1) { return 'Ngày mai' }
  '{0} {1:dd/MM}' -f $weekdays[[int]$day.DayOfWeek], $day
}

function New-Brush([string]$color) {
  (New-Object Windows.Media.BrushConverter).ConvertFromString($color)
}

# Nút có biểu tượng và chữ ở hàng dưới.
function Add-Chip([string]$name, [string]$icon, [string]$label, [string]$text, [string]$color, [scriptblock]$onClick) {
  $button = New-Object Windows.Controls.Button
  $button.Style = $window.FindResource('Chip')
  $button.Tag = $name
  [Windows.Automation.AutomationProperties]::SetName($button, $label)
  $button.ToolTip = $label
  $row = New-Object Windows.Controls.StackPanel
  $row.Orientation = 'Horizontal'
  $box = New-Object Windows.Controls.Viewbox
  $box.Width = 18
  $box.Height = 18
  $canvas = New-Object Windows.Controls.Canvas
  $canvas.Width = 24
  $canvas.Height = 24
  $path = New-Object Windows.Shapes.Path
  $path.Data = [Windows.Media.Geometry]::Parse($icons[$icon])
  $path.Stroke = New-Brush $color
  $path.StrokeThickness = 1.5
  $path.StrokeStartLineCap = 'Round'
  $path.StrokeEndLineCap = 'Round'
  $path.StrokeLineJoin = 'Round'
  [void]$canvas.Children.Add($path)
  $box.Child = $canvas
  [void]$row.Children.Add($box)
  if ($text -ne '') {
    $words = New-Object Windows.Controls.TextBlock
    $words.Text = $text
    $words.Margin = '7,0,0,0'
    $words.MaxWidth = 130
    $words.TextTrimming = 'CharacterEllipsis'
    $words.VerticalAlignment = 'Center'
    $words.Foreground = New-Brush $(if ($color -eq $soft) { $soft } else { $ink })
    [void]$row.Children.Add($words)
  }
  $button.Content = $row
  $button.Add_Click($onClick)
  [void]$ui.Chips.Children.Add($button)
}

# Mở danh sách chọn ngay dưới một nút, có dòng tên ở trên và dấu ở mục đang chọn. Mỗi mục:
# text, color (chấm màu), set (các ô nó đặt).
function Show-Menu($target, [string]$title, $items) {
  $ui.Items.Children.Clear()
  $head = New-Object Windows.Controls.TextBlock
  $head.Text = $title
  $head.FontSize = 12
  $head.Foreground = New-Brush $soft
  $head.Margin = '10,3,10,5'
  [void]$ui.Items.Children.Add($head)
  foreach ($item in $items) {
    $button = New-Object Windows.Controls.Button
    $button.Style = $window.FindResource('Item')
    $button.Tag = $item
    $row = New-Object Windows.Controls.DockPanel
    $isOn = $true
    foreach ($field in $item.set.Keys) {
      if ("$($script:pick[$field])" -ne "$($item.set[$field])" -and ($script:pick[$field] -or $item.set[$field])) { $isOn = $false }
    }
    if ($isOn) {
      $tick = New-Object Windows.Shapes.Path
      $tick.Data = [Windows.Media.Geometry]::Parse('M0 5L3.5 8.5L10 1')
      $tick.Stroke = New-Brush $ink
      $tick.StrokeThickness = 1.5
      $tick.VerticalAlignment = 'Center'
      $tick.Margin = '14,0,0,0'
      [Windows.Controls.DockPanel]::SetDock($tick, 'Right')
      [void]$row.Children.Add($tick)
    }
    if ($item.color) {
      $mark = New-Object Windows.Shapes.Ellipse
      $mark.Width = 9
      $mark.Height = 9
      $mark.Margin = '0,1,9,0'
      $mark.Fill = New-Brush $item.color
      [void]$row.Children.Add($mark)
    }
    $words = New-Object Windows.Controls.TextBlock
    $words.Text = $item.text
    $words.MaxWidth = 280
    $words.TextTrimming = 'CharacterEllipsis'
    [void]$row.Children.Add($words)
    $button.Content = $row
    [Windows.Automation.AutomationProperties]::SetName($button, $item.text)
    $button.Add_Click({
      $chosen = $this.Tag
      foreach ($field in $chosen.set.Keys) { $script:pick[$field] = $chosen.set[$field] }
      $ui.Menu.IsOpen = $false
      Update-Chips
      [void]$ui.Title.Focus()
    })
    [void]$ui.Items.Children.Add($button)
  }
  $ui.Menu.PlacementTarget = $target
  $ui.Menu.IsOpen = $true
}

function Update-Chips {
  $p = $script:pick
  $s = $script:state
  $ui.Chips.Children.Clear()
  $place = if ($p.bucket) { $buckets[$p.bucket] } else { Get-DayName $p.date }
  Add-Chip 'date' 'date' 'Ngày' $place $ink {
    $today = [DateTime]::ParseExact($script:state.today, 'yyyy-MM-dd', $null)
    $list = @(0..7 | ForEach-Object {
      $key = $today.AddDays($_).ToString('yyyy-MM-dd')
      @{ text = Get-DayName $key; set = @{ date = $key; bucket = $null } }
    })
    $list += @($buckets.Keys | ForEach-Object { @{ text = "Lưu trữ · $($buckets[$_])"; set = @{ bucket = $_ } } })
    Show-Menu $this 'Dời tới:' $list
  }
  $plan = if ($p.planMinutes) { Get-Length $p.planMinutes } else { '--:--' }
  Add-Chip 'plan' 'plan' 'Kế hoạch' $plan $(if ($p.planMinutes) { $ink } else { $soft }) {
    Show-Menu $this 'Kế hoạch:' @($levels | ForEach-Object { @{ text = Get-Length $_; set = @{ planMinutes = $_ } } })
  }
  $channel = $s.channels | Where-Object { $_.id -eq $p.channelId } | Select-Object -First 1
  Add-Chip 'channel' 'channel' 'Channel' $(if ($channel) { $channel.name } else { 'channel' }) $(if ($channel) { $channel.color } else { $soft }) {
    Show-Menu $this 'Chọn channel:' @($script:state.channels | ForEach-Object { @{ text = $_.name; color = $_.color; set = @{ channelId = $_.id } } })
  }
  $goal = $s.goals | Where-Object { $_.id -eq $p.goalId } | Select-Object -First 1
  Add-Chip 'goal' 'goal' 'Mục tiêu' $(if ($goal) { $goal.title } else { '' }) $(if ($goal) { '#A382FF' } else { $soft }) {
    $list = @($script:state.goals | Where-Object { $_ } | ForEach-Object { @{ text = $_.title; color = '#A382FF'; set = @{ goalId = $_.id } } })
    $list += @{ text = 'Bỏ chọn'; set = @{ goalId = $null } }
    Show-Menu $this 'Mục tiêu:' $list
  }
  $level = if ($p.priority) { $priorities[$p.priority] } else { $null }
  Add-Chip 'priority' 'flag' 'Ưu tiên' $(if ($level) { $level[0] } else { '' }) $(if ($level) { $level[1] } else { $soft }) {
    Show-Menu $this 'Ưu tiên:' @($priorities.Keys | ForEach-Object {
      @{ text = $priorities[$_][0]; color = $priorities[$_][1]; set = @{ priority = $(if ($_ -eq 'medium') { $null } else { $_ }) } }
    })
  }
  $isTop = if ($null -ne $p.isTop) { $p.isTop } else { [bool]$script:state.isTop }
  Add-Chip 'sort' 'sort' 'Vị trí' $(if ($isTop) { 'Đầu' } else { '' }) $(if ($isTop) { $ink } else { $soft }) {
    Show-Menu $this 'Vị trí:' @(@{ text = 'Đầu danh sách'; set = @{ isTop = $true } }, @{ text = 'Cuối danh sách'; set = @{ isTop = $false } })
  }
}

function Reset-Pick([bool]$isDateKept) {
  $old = $script:pick
  $script:pick = @{ date = $script:state.today; bucket = $(if ($script:state.place -eq 'drift') { 'draft' } else { $null }) }
  if ($isDateKept) {
    $script:pick.date = $old.date
    $script:pick.bucket = $old.bucket
  }
  Update-Chips
}

function Show-Panel {
  if ($null -eq $script:state) { return }
  if ($window.IsVisible) {
    Hide-Panel
    return
  }
  # Mở lại sau khi bấm ra ngoài thì chữ đang gõ còn nguyên; ngày thì về hôm nay.
  if ($ui.Title.Text -eq '') { Reset-Pick $false } else { Update-Chips }
  $area = [Windows.Forms.Screen]::FromPoint([Windows.Forms.Cursor]::Position).WorkingArea
  $window.Opacity = 0
  $window.Show()
  $scale = [Windows.PresentationSource]::FromVisual($window).CompositionTarget.TransformFromDevice.M11
  $window.UpdateLayout()
  $window.Left = $area.Left * $scale + ($area.Width * $scale - $window.ActualWidth) / 2
  $window.Top = $area.Top * $scale + $area.Height * $scale * 0.24
  $window.Opacity = 1
  [void]$window.Activate()
  [void]$ui.Title.Focus()
}

function Hide-Panel {
  $ui.Menu.IsOpen = $false
  $window.Hide()
}

function Submit-Task([bool]$isMore) {
  $title = $ui.Title.Text.Trim()
  if ($title -eq '') { return }
  $task = @{ title = $title }
  foreach ($field in 'date', 'bucket', 'planMinutes', 'channelId', 'goalId', 'priority', 'isTop') {
    if ($script:pick[$field]) { $task[$field] = $script:pick[$field] }
  }
  if ($null -ne $script:pick.isTop) { $task.isTop = [bool]$script:pick.isTop }
  Send-Line "add $($task | ConvertTo-Json -Compress)"
  $ui.Title.Text = ''
  Reset-Pick $isMore
  if (-not $isMore) { Hide-Panel }
}

$hotkey = New-Object SnowHotkey
$hotkey.add_Pressed({ Show-Panel })
$hotkey.add_TimerPressed({ Send-Line 'timer' })

$script:isSet = @{ 1 = $false; 2 = $false }
$script:ticks = 0

function Set-Hotkey([int]$id, [string]$keys, [bool]$isRetry = $false) {
  $prefix = if ($id -eq 2) { 'timer-' } else { '' }
  $parts = $keys.ToLowerInvariant().Split('+')
  $mods = 0
  if ($parts -contains 'alt') { $mods += 1 }
  if ($parts -contains 'ctrl') { $mods += 2 }
  if ($parts -contains 'shift') { $mods += 4 }
  if ($parts -contains 'win') { $mods += 8 }
  $name = $parts[-1]
  if ($name -match '^\d$') { $name = "D$name" }
  $script:isSet[$id] = $false
  if ($keys -eq '') { $hotkey.Clear($id); return }
  try {
    $code = [Windows.Input.KeyInterop]::VirtualKeyFromKey([Windows.Input.Key]$name)
    $script:isSet[$id] = $hotkey.Set($id, [uint32]$mods, [uint32]$code)
  } catch { }
  if ($script:isSet[$id]) { Send-Line "$($prefix)on" } elseif (-not $isRetry) { Send-Line "$($prefix)taken" }
}

# ---- Khay hệ thống ----

$script:tray = $null
$script:trayLock = $null
$script:target = ''

# Mặt trời mọc trên nền cam: vẽ lúc chạy, khỏi mang theo file .ico.
function New-TrayIcon {
  $bitmap = New-Object Drawing.Bitmap 32, 32
  $g = [Drawing.Graphics]::FromImage($bitmap)
  $g.SmoothingMode = 'AntiAlias'
  $back = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#E8833A'))
  $g.FillEllipse($back, 1, 1, 30, 30)
  $pen = New-Object Drawing.Pen ([Drawing.Color]::White), 2.6
  $pen.StartCap = 'Round'
  $pen.EndCap = 'Round'
  $g.DrawArc($pen, 10, 13, 12, 12, 180, 180)
  $g.DrawLine($pen, 7, 21, 25, 21)
  $g.DrawLine($pen, 16, 6.5, 16, 8.5)
  $g.Dispose()
  $handle = $bitmap.GetHicon()
  $icon = [Drawing.Icon]::FromHandle($handle).Clone()
  [void][SnowSystem]::DestroyIcon($handle)
  $bitmap.Dispose()
  $icon
}

# Cửa sổ Claude là của tiến trình cha gần nhất có cửa sổ.
function Show-Claude {
  $id = $PID
  for ($i = 0; $i -lt 8; $i++) {
    $row = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -Property ParentProcessId -ErrorAction SilentlyContinue
    if ($null -eq $row -or $row.ParentProcessId -eq 0) { return }
    $id = $row.ParentProcessId
    $process = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($null -eq $process) { return }
    if ($process.MainWindowHandle -ne [IntPtr]::Zero) {
      [SnowSystem]::Raise($process.MainWindowHandle)
      return
    }
  }
}

# Nhiều phiên Claude Code cùng chạy thì chỉ một phiên giữ biểu tượng.
function Show-Tray {
  if ($null -ne $script:tray) { return }
  if ($null -eq $script:trayLock) { $script:trayLock = New-Object Threading.Mutex $false, 'Local\SnowRiseTray' }
  try { $isMine = $script:trayLock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $isMine = $true }
  if (-not $isMine) { return }
  $menu = New-Object Windows.Forms.ContextMenuStrip
  $open = $menu.Items.Add('Mở Snow Rise')
  $open.Add_Click({ Send-Line 'open'; Show-Claude })
  $add = $menu.Items.Add('Thêm việc nhanh')
  $add.Add_Click({ if (-not $window.IsVisible) { Show-Panel } })
  $script:tray = New-Object Windows.Forms.NotifyIcon
  $script:tray.Icon = New-TrayIcon
  $script:tray.Text = 'Snow Rise'
  $script:tray.ContextMenuStrip = $menu
  $script:tray.Add_MouseClick({
    param($sender, $e)
    if ($e.Button -eq 'Left') { Send-Line 'open'; Show-Claude }
  })
  $script:tray.Add_BalloonTipClicked({ Send-Line "notified $($script:target)"; Show-Claude })
  $script:tray.Visible = $true
  Send-Line 'tray on'
}

function Hide-Tray {
  if ($null -eq $script:tray) { return }
  $script:tray.Visible = $false
  $script:tray.Dispose()
  $script:tray = $null
  $script:trayLock.ReleaseMutex()
  Send-Line 'tray off'
}

function Get-Short([string]$text, [int]$max) {
  if ($text.Length -gt $max) { $text.Substring(0, $max - 1) + '…' } elseif ($text -eq '') { ' ' } else { $text }
}

function Show-Notice($notice) {
  if ($null -eq $script:tray) { return }
  $script:target = $notice.target
  $script:tray.ShowBalloonTip(8000, (Get-Short $notice.title 60), (Get-Short $notice.text 250), 'None')
}

$ui.Title.Add_TextChanged({
  $ui.Hint.Visibility = if ($ui.Title.Text -eq '') { 'Visible' } else { 'Hidden' }
})
$window.Add_PreviewKeyDown({
  param($sender, $e)
  if ($e.Key -eq 'Escape') {
    if ($ui.Menu.IsOpen) { $ui.Menu.IsOpen = $false } else { $ui.Title.Text = ''; Hide-Panel }
    $e.Handled = $true
  } elseif ($e.Key -eq 'Return' -and $ui.Title.IsKeyboardFocused) {
    Submit-Task ([Windows.Input.Keyboard]::Modifiers -band [Windows.Input.ModifierKeys]::Control)
    $e.Handled = $true
  }
})
$window.Add_Deactivated({ if ($window.IsVisible -and -not $script:isPinned) { Hide-Panel } })

$app = New-Object Windows.Application
$app.ShutdownMode = 'OnExplicitShutdown'
$timer = New-Object Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(120)
$timer.Add_Tick({
  while ($null -ne $script:pending -and $script:pending.IsCompleted) {
    $line = if ($script:pending.IsFaulted) { $null } else { $script:pending.Result }
    if ($null -eq $line) { $timer.Stop(); $app.Shutdown(); return }
    $script:pending = $script:reader.ReadLineAsync()
    $next = $line | ConvertFrom-Json
    if ($next.play) {
      try { $script:player = New-Object System.Media.SoundPlayer $next.play; $script:player.Play() } catch { }
    } elseif ($next.show) {
      if (-not $window.IsVisible) { Show-Panel }
    } elseif ($next.notify) {
      try { Show-Notice $next.notify } catch { }
    } elseif ($next.quit) {
      $timer.Stop(); $app.Shutdown(); return
    } elseif ($next.today) {
      $old = $script:state
      $script:state = $next
      # Nhả cả hai phím trước khi đăng ký, để đổi chỗ hai phím cho nhau vẫn được.
      $isNew = $null -eq $old -or $next.keys -ne $old.keys -or $next.timerKeys -ne $old.timerKeys
      if ($isNew) {
        $hotkey.Clear(1); $hotkey.Clear(2)
        Set-Hotkey 1 $next.keys
        Set-Hotkey 2 "$($next.timerKeys)"
      }
      if ($next.tray) { Show-Tray } else { Hide-Tray }
      if ($window.IsVisible) { Update-Chips }
    }
  }
  $at = [long]0
  while ([SnowSystem]::Away.TryDequeue([ref]$at)) { Send-Line "away $at" }
  # Phím hay khay đang do phiên khác giữ (thường là tiến trình cũ chưa kịp thoát): cứ 5
  # giây thử lại.
  $script:ticks += 1
  if ($script:ticks % 40 -eq 0 -and $null -ne $script:state) {
    if (-not $script:isSet[1] -and $script:state.keys -ne '') { Set-Hotkey 1 $script:state.keys $true }
    if (-not $script:isSet[2] -and "$($script:state.timerKeys)" -ne '') { Set-Hotkey 2 $script:state.timerKeys $true }
    if ($script:state.tray) { Show-Tray }
  }
})
[SnowSystem]::Watch()
$timer.Start()
[void]$app.Run()
$hotkey.Clear(1)
$hotkey.Clear(2)
Hide-Tray
