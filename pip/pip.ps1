# Cửa sổ PiP của mod Snow Rise: nhỏ, luôn nổi trên mọi ứng dụng.
# Hình dáng theo mods/DESIGN.md 7.27, hành vi theo docs/product/features/tap-trung.md 3.13.
# Mod gửi trạng thái qua stdin, mỗi dòng một JSON; cửa sổ trả lời qua stdout, mỗi dòng một
# lệnh: "start <dòng>", "stop", "done <dòng>", "open <dòng>", "settings", "move <x> <y>",
# "close". <dòng> là id của việc, hay "<việc>:<subtask>".
# stdin đóng (Claude Code tắt, mod nạp lại) thì cửa sổ tự đóng.
# Biểu tượng: Solar Icon Set của 480 Design, CC BY 4.0, đã gộp nét và làm tròn toạ độ.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
Add-Type -Namespace SnowRise -Name Front -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int how);
[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
'@

[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Snow Rise" SizeToContent="WidthAndHeight" WindowStyle="None" ResizeMode="NoResize"
        AllowsTransparency="True" Background="Transparent" Topmost="True" ShowInTaskbar="False"
        ShowActivated="False" WindowStartupLocation="Manual" FontFamily="Segoe UI" UseLayoutRounding="True"
        SnapsToDevicePixels="True">
  <Window.Resources>
    <Style TargetType="ToolTip">
      <Setter Property="Background" Value="#1E1E1E"/>
      <Setter Property="Foreground" Value="#DCDCDC"/>
      <Setter Property="BorderBrush" Value="#7C7C7C"/>
      <Setter Property="FontSize" Value="12"/>
      <Setter Property="Padding" Value="6,3"/>
    </Style>
    <Style x:Key="Line" TargetType="Path">
      <Setter Property="Stroke" Value="{Binding Foreground, RelativeSource={RelativeSource AncestorType=Button}}"/>
      <Setter Property="StrokeThickness" Value="1.6"/>
      <Setter Property="StrokeStartLineCap" Value="Round"/>
      <Setter Property="StrokeEndLineCap" Value="Round"/>
      <Setter Property="StrokeLineJoin" Value="Round"/>
    </Style>
    <Style x:Key="Cell" TargetType="Button">
      <Setter Property="Width" Value="36"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Focusable" Value="False"/>
      <Setter Property="Foreground" Value="#A0A0A0"/>
      <Setter Property="ToolTipService.InitialShowDelay" Value="300"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Face" Background="#212123" BorderBrush="#2C2C2E" BorderThickness="1,0,0,0">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Face" Property="Background" Value="#515153"/>
                <Setter Property="Foreground" Value="#FFFFFF"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Window.Resources>
  <Grid Margin="10" Width="222" Height="52">
    <Border CornerRadius="8" Background="#212123">
      <Border.Effect><DropShadowEffect BlurRadius="14" ShadowDepth="2" Opacity="0.5"/></Border.Effect>
    </Border>
    <Grid x:Name="Card" Margin="1" Background="#212123" Cursor="Hand">
      <Grid.Clip><RectangleGeometry Rect="0,0,220,50" RadiusX="7" RadiusY="7"/></Grid.Clip>
      <StackPanel x:Name="Words" VerticalAlignment="Center" Margin="12,0,44,1">
        <TextBlock x:Name="Title" Height="20" FontSize="14" FontWeight="SemiBold" Foreground="#E6E6E6" TextTrimming="CharacterEllipsis"/>
        <TextBlock x:Name="Time" Height="19" FontSize="13" Foreground="#A0A0A0"><Run x:Name="Spent"/><Run x:Name="Slash" Foreground="#7C7C7C" Text=" / "/><Run x:Name="Plan"/></TextBlock>
      </StackPanel>
      <Rectangle x:Name="Fill" Height="4" Width="0" HorizontalAlignment="Left" VerticalAlignment="Bottom" Fill="#4DCD7D"/>
      <StackPanel Orientation="Horizontal" HorizontalAlignment="Right">
        <StackPanel x:Name="More" Orientation="Horizontal" Visibility="Collapsed">
          <Rectangle Width="14" IsHitTestVisible="False">
            <Rectangle.Fill><LinearGradientBrush StartPoint="0,0" EndPoint="1,0"><GradientStop Color="#00212123" Offset="0"/><GradientStop Color="#FF212123" Offset="1"/></LinearGradientBrush></Rectangle.Fill>
          </Rectangle>
          <Button x:Name="Settings" Style="{StaticResource Cell}" ToolTip="Cài đặt" AutomationProperties.Name="Cài đặt">
            <Viewbox Width="17" Height="17"><Canvas Width="24" Height="24">
              <Path Style="{StaticResource Line}" Data="M13.8 2.1C13.4 2 12.9 2 12 2C11.1 2 10.6 2 10.2 2.1C9.7 2.4 9.4 2.7 9.2 3.2C9.1 3.5 9 3.7 9 4.1C9 4.7 8.7 5.2 8.2 5.5C7.7 5.7 7.2 5.7 6.7 5.5C6.3 5.3 6.1 5.2 5.8 5.2C5.3 5.1 4.8 5.2 4.3 5.5C4 5.8 3.8 6.2 3.3 7C2.9 7.8 2.6 8.2 2.6 8.6C2.5 9.1 2.7 9.7 3 10.1C3.1 10.3 3.3 10.4 3.7 10.6C4.1 10.9 4.4 11.4 4.4 12C4.4 12.6 4.1 13.1 3.7 13.4C3.3 13.6 3.1 13.7 3 13.9C2.7 14.3 2.5 14.9 2.6 15.4C2.6 15.8 2.9 16.2 3.3 17C3.8 17.8 4 18.2 4.3 18.4C4.8 18.8 5.3 18.9 5.8 18.9C6.1 18.8 6.3 18.7 6.7 18.5C7.2 18.3 7.7 18.3 8.2 18.6C8.7 18.8 9 19.3 9 19.9C9 20.3 9.1 20.5 9.2 20.8C9.4 21.3 9.7 21.6 10.2 21.9C10.6 22 11.1 22 12 22C12.9 22 13.4 22 13.8 21.9C14.3 21.6 14.6 21.3 14.8 20.8C14.9 20.5 15 20.3 15 19.9C15 19.3 15.3 18.8 15.8 18.6C16.3 18.3 16.9 18.3 17.4 18.5C17.7 18.7 17.9 18.8 18.2 18.9C18.7 18.9 19.2 18.8 19.6 18.4C20 18.2 20.2 17.8 20.7 17C21.1 16.2 21.4 15.8 21.4 15.4C21.5 14.9 21.3 14.3 21 13.9C20.9 13.7 20.7 13.6 20.3 13.4C19.9 13.1 19.6 12.6 19.6 12C19.6 11.4 19.9 10.9 20.3 10.6C20.7 10.4 20.9 10.3 21 10.1C21.3 9.7 21.5 9.1 21.4 8.6C21.4 8.2 21.1 7.8 20.7 7C20.2 6.2 20 5.8 19.6 5.5C19.2 5.2 18.7 5.1 18.2 5.2C17.9 5.2 17.7 5.3 17.4 5.5C16.9 5.7 16.3 5.7 15.8 5.5C15.3 5.2 15 4.7 15 4.1C15 3.7 14.9 3.5 14.8 3.2C14.6 2.7 14.3 2.4 13.8 2.1Z M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12Z"/>
            </Canvas></Viewbox>
          </Button>
          <Button x:Name="Hide" Style="{StaticResource Cell}" ToolTip="Ẩn" AutomationProperties.Name="Ẩn">
            <Viewbox Width="17" Height="17"><Canvas Width="24" Height="24">
              <Path Style="{StaticResource Line}" Data="M3.3 15.3C2.4 14.2 2 13.6 2 12C2 10.4 2.4 9.8 3.3 8.7C5 6.5 7.8 4 12 4C16.2 4 19 6.5 20.7 8.7C21.6 9.8 22 10.4 22 12C22 13.6 21.6 14.2 20.7 15.3C19 17.5 16.2 20 12 20C7.8 20 5 17.5 3.3 15.3ZM15 12C15 13.7 13.7 15 12 15C10.3 15 9 13.7 9 12C9 10.3 10.3 9 12 9C13.7 9 15 10.3 15 12Z M3.5 3.5L20.5 20.5"/>
            </Canvas></Viewbox>
          </Button>
          <Button x:Name="Done" Style="{StaticResource Cell}" ToolTip="Xong" AutomationProperties.Name="Xong">
            <Viewbox Width="22" Height="22"><Canvas Width="24" Height="24">
              <Path Style="{StaticResource Line}" Data="M6 12.4L10 16.4L18 8"/>
            </Canvas></Viewbox>
          </Button>
        </StackPanel>
          <Button x:Name="Main" Style="{StaticResource Cell}" ToolTip="Bắt đầu" AutomationProperties.Name="Bắt đầu">
            <Viewbox Width="14" Height="14"><Canvas Width="24" Height="24">
              <Path x:Name="Shape" StrokeThickness="2" Style="{StaticResource Line}" Data="M20.4 9.3C22.5 10.5 22.5 13.5 20.4 14.7L7.6 21.6C5.5 22.7 3 21.3 3 19L3 5C3 2.7 5.5 1.3 7.6 2.4L20.4 9.3Z"/>
            </Canvas></Viewbox>
          </Button>
      </StackPanel>
    </Grid>
    <Border CornerRadius="8" BorderBrush="#3C3C3C" BorderThickness="1" IsHitTestVisible="False"/>
  </Grid>
</Window>
'@

$window = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))
$ui = @{}
foreach ($name in 'Card', 'Words', 'Title', 'Time', 'Spent', 'Slash', 'Plan', 'Fill', 'More', 'Settings', 'Hide', 'Done', 'Main', 'Shape') {
  $ui[$name] = $window.FindName($name)
}
$play = $ui.Shape.Data
$pause = [Windows.Media.Geometry]::Parse('M2 6C2 4.1 2 3.2 2.6 2.6C3.2 2 4.1 2 6 2C7.9 2 8.8 2 9.4 2.6C10 3.2 10 4.1 10 6V18C10 19.9 10 20.8 9.4 21.4C8.8 22 7.9 22 6 22C4.1 22 3.2 22 2.6 21.4C2 20.8 2 19.9 2 18V6ZM14 6C14 4.1 14 3.2 14.6 2.6C15.2 2 16.1 2 18 2C19.9 2 20.8 2 21.4 2.6C22 3.2 22 4.1 22 6V18C22 19.9 22 20.8 21.4 21.4C20.8 22 19.9 22 18 22C16.1 22 15.2 22 14.6 21.4C14 20.8 14 19.9 14 18V6Z')
$green = [Windows.Media.BrushConverter]::new().ConvertFrom('#4DCD7D')
$soft = [Windows.Media.BrushConverter]::new().ConvertFrom('#A0A0A0')
$still = [Windows.Media.BrushConverter]::new().ConvertFrom('#515153')

$utf8 = New-Object System.Text.UTF8Encoding $false
$script:reader = New-Object System.IO.StreamReader ([Console]::OpenStandardInput()), $utf8
$script:writer = New-Object System.IO.StreamWriter ([Console]::OpenStandardOutput()), $utf8
$script:writer.AutoFlush = $true
$script:view = $null
$script:pending = $script:reader.ReadLineAsync()

function Send-Line([string]$line) {
  try { $script:writer.WriteLine($line) } catch { $window.Close() }
}

function Show-If($element, [bool]$isShown) {
  $element.Visibility = if ($isShown) { 'Visible' } else { 'Collapsed' }
}

# "0:01:44" khi đang chạy, "0:01" khi dừng.
function Format-Clock([double]$seconds, [bool]$hasSeconds) {
  $whole = [Math]::Floor([Math]::Max(0, $seconds))
  $clock = '{0}:{1:00}' -f [Math]::Floor($whole / 3600), ([Math]::Floor($whole / 60) % 60)
  if ($hasSeconds) { '{0}:{1:00}' -f $clock, ($whole % 60) } else { $clock }
}

function Update-Time {
  $v = $script:view
  if ($null -eq $v -or $v.state -eq 'empty') { return }
  $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  if ($v.state -eq 'rest') {
    $left = [Math]::Max(0, [Math]::Ceiling(($v.until - $now) / 1000))
    $ui.Spent.Text = '{0}:{1:00}' -f [Math]::Floor($left / 60), ($left % 60)
    return
  }
  $isRunning = $v.state -eq 'focus'
  $seconds = $v.loggedMs / 1000
  if ($isRunning) { $seconds += ($now - $v.startedAt) / 1000 }
  $ui.Spent.Text = Format-Clock $seconds $isRunning
  $share = if ($v.planMinutes) { [Math]::Min(1.0, [Math]::Max(0, $seconds) / 60 / $v.planMinutes) } else { 0 }
  # Mới chạy thì vẫn thấy một đoạn ngắn ở góc.
  $least = if ($isRunning -and $v.planMinutes) { 12 } else { 0 }
  $ui.Fill.Width = [Math]::Max($least, [Math]::Round(220 * $share))
}

function Show-View($v) {
  $script:view = $v
  $isRunning = $v.state -eq 'focus'
  $hasTask = $isRunning -or $v.state -eq 'next'
  $ui.Title.Text = $v.title
  $ui.Plan.Text = if ($hasTask) { $v.plan } else { '' }
  $ui.Slash.Text = if ($hasTask) { ' / ' } else { '' }
  $ui.Spent.Foreground = if ($isRunning) { $green } else { $soft }
  $ui.Fill.Fill = if ($isRunning) { $green } else { $still }
  $ui.Shape.Data = if ($isRunning) { $pause } else { $play }
  $name = if ($isRunning) { 'Dừng' } elseif ($v.state -eq 'rest') { 'Tiếp tục công việc' } else { 'Bắt đầu' }
  $ui.Main.ToolTip = $name
  [Windows.Automation.AutomationProperties]::SetName($ui.Main, $name)
  $ui.Words.Margin = if ($v.state -eq 'empty') { '12,0,8,1' } else { '12,0,44,1' }
  Show-If $ui.Time ($v.state -ne 'empty')
  Show-If $ui.Fill $hasTask
  Show-If $ui.Done $hasTask
  Show-If $ui.Main ($v.state -ne 'empty')
  Update-Time
}

# Vị trí lần trước, nếu còn nằm trong màn hình; không thì góc dưới bên phải.
function Set-Place($v) {
  $left = [Windows.SystemParameters]::VirtualScreenLeft
  $top = [Windows.SystemParameters]::VirtualScreenTop
  $right = $left + [Windows.SystemParameters]::VirtualScreenWidth
  $bottom = $top + [Windows.SystemParameters]::VirtualScreenHeight
  $isKept = $null -ne $v.x -and $v.x -ge $left -and $v.y -ge $top -and
    $v.x + $window.ActualWidth -le $right -and $v.y + $window.ActualHeight -le $bottom
  if ($isKept) {
    $window.Left = $v.x
    $window.Top = $v.y
  } else {
    $area = [Windows.SystemParameters]::WorkArea
    $window.Left = $area.Right - $window.ActualWidth - 8
    $window.Top = $area.Bottom - $window.ActualHeight - 8
  }
}

# Đưa cửa sổ Claude lên trước: đi ngược từ tiến trình này tới tiến trình cha có cửa sổ.
function Show-App {
  try {
    $id = $PID
    foreach ($step in 1..8) {
      $id = (Get-CimInstance Win32_Process -Filter "ProcessId=$id" -Property ParentProcessId).ParentProcessId
      if (-not $id) { return }
      $handle = (Get-Process -Id $id -ErrorAction Stop).MainWindowHandle
      if ($handle -ne [IntPtr]::Zero) {
        if ([SnowRise.Front]::IsIconic($handle)) { [void][SnowRise.Front]::ShowWindow($handle, 9) }
        [void][SnowRise.Front]::SetForegroundWindow($handle)
        return
      }
    }
  } catch { }
}

$ui.Main.Add_Click({
  if ($script:view.state -eq 'focus') { Send-Line 'stop' } else { Send-Line "start $($script:view.row)" }
})
$ui.Done.Add_Click({ Send-Line "done $($script:view.row)" })
$ui.Hide.Add_Click({ Send-Line 'close'; $window.Close() })
$ui.Settings.Add_Click({ Send-Line 'settings'; Show-App })
$ui.Card.Add_MouseEnter({ $ui.More.Visibility = 'Visible' })
$ui.Card.Add_MouseLeave({ $ui.More.Visibility = 'Collapsed' })
$ui.Card.Add_MouseLeftButtonDown({
  $x = $window.Left
  $y = $window.Top
  $window.DragMove()
  if ($window.Left -ne $x -or $window.Top -ne $y) {
    Send-Line ('move {0} {1}' -f [Math]::Round($window.Left), [Math]::Round($window.Top))
  } else {
    Send-Line "open $($script:view.row)"
    Show-App
  }
})

$timer = New-Object Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(200)
$timer.Add_Tick({
  while ($null -ne $script:pending -and $script:pending.IsCompleted) {
    $line = if ($script:pending.IsFaulted) { $null } else { $script:pending.Result }
    if ($null -eq $line) { $timer.Stop(); $window.Close(); return }
    $script:pending = $script:reader.ReadLineAsync()
    $isFirst = $null -eq $script:view
    $next = $line | ConvertFrom-Json
    Show-View $next
    if ($isFirst) { Set-Place $next; $window.Opacity = 1 }
  }
  Update-Time
})

# Ẩn tới khi có trạng thái đầu tiên để không nháy một khung trống.
$window.Opacity = 0
$window.Add_Loaded({ $timer.Start() })
[void]$window.ShowDialog()
