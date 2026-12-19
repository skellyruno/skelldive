// Read-only Windows port of the control walker. No Invoke, Value, or input APIs.
using System;
using System.Collections.Generic;
using System.Text;
using System.Windows.Automation;
using System.Web.Script.Serialization;

internal static class InspectControls {
    [MTAThread]
    static int Main(string[] args) {
        try {
            Console.OutputEncoding = new UTF8Encoding(false);
            var root = AutomationElement.FromHandle(new IntPtr(long.Parse(args[0])));
            int pid = int.Parse(args[1]);
            if (root == null || root.Current.ProcessId != pid || root.Current.IsPassword) return 2;
            var walker = TreeWalker.ControlViewWalker;
            var todo = new Queue<AutomationElement>();
            var json = new JavaScriptSerializer();
            var cache = new CacheRequest();
            foreach (var property in new[] {
                AutomationElement.ProcessIdProperty, AutomationElement.IsPasswordProperty,
                AutomationElement.IsOffscreenProperty, AutomationElement.ControlTypeProperty,
                AutomationElement.IsEnabledProperty, AutomationElement.BoundingRectangleProperty
            }) cache.Add(property);
            todo.Enqueue(root);
            int left = 450;
            while (todo.Count != 0 && left > 0) {
                var child = walker.GetFirstChild(todo.Dequeue(), cache);
                while (child != null && left-- > 0) {
                    var info = child.Cached;
                    if (info.ProcessId == pid && !info.IsPassword && !info.IsOffscreen) {
                        todo.Enqueue(child);
                        string role = info.ControlType.ProgrammaticName.Substring("ControlType.".Length);
                        string name = null;
                        switch (role) {
                            case "Button": case "TabItem": case "MenuItem": case "CheckBox":
                            case "Hyperlink": case "RadioButton":
                                name = child.Current.Name;
                                break;
                            case "Edit": case "ComboBox":
                                var label = child.Current.LabeledBy;
                                if (label != null && label.Current.ProcessId == pid &&
                                    !label.Current.IsPassword && label.Current.ControlType == ControlType.Text)
                                    name = label.Current.Name;
                                break;
                        }
                        var r = info.BoundingRectangle;
                        if (!string.IsNullOrWhiteSpace(name) && name.Length <= 96 && !r.IsEmpty) {
                            Console.WriteLine(json.Serialize(new {
                                role, name, enabled = info.IsEnabled, x = Convert.ToInt32(r.X),
                                y = Convert.ToInt32(r.Y), width = Convert.ToInt32(r.Width),
                                height = Convert.ToInt32(r.Height)
                            }));
                        }
                    }
                    if (left > 0) child = walker.GetNextSibling(child, cache);
                }
            }
            return 0;
        } catch (Exception) { return 1; }
    }
}
