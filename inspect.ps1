$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$root=[Windows.Automation.AutomationElement]::FromHandle([IntPtr]([long]$args[0]))
if (!$root -or $root.Current.ProcessId -ne [int]$args[1]) { throw 'Window changed' }
$walker=[Windows.Automation.TreeWalker]::ControlViewWalker
$todo=New-Object System.Collections.Queue
$todo.Enqueue($root)
$left=450
while ($todo.Count -and $left -gt 0) {
 $el=$todo.Dequeue()
 $child=$walker.GetFirstChild($el)
 while ($child -and $left -gt 0) {
  $left--
  $info=$child.Current
  if (!$info.IsPassword -and !$info.IsOffscreen) {
   $todo.Enqueue($child)
   $role=$info.ControlType.ProgrammaticName.Split('.')[-1]
   if ($role -in 'Button','TabItem','MenuItem','CheckBox','Hyperlink','RadioButton','ComboBox','Edit') {
    if ($role -in 'Edit','ComboBox') {
     # Use an associated label, never an editable value or a provider's fallback name.
     $label=$info.LabeledBy
     if (!$label -or $label.Current.IsPassword) { $child=$walker.GetNextSibling($child); continue }
     $name=$label.Current.Name
    } else { $name=$info.Name }
    $r=$info.BoundingRectangle
    if ($r.IsEmpty) { $child=$walker.GetNextSibling($child); continue }
    [PSCustomObject]@{role=$role;name=$name;enabled=$info.IsEnabled;x=[int]$r.X;y=[int]$r.Y;width=[int]$r.Width;height=[int]$r.Height} | ConvertTo-Json -Compress
   }
  }
  $child=$walker.GetNextSibling($child)
 }
}
