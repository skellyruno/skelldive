"""Fail closed if an approved keyboard action loses its exact Windows target."""
import ctypes

class Front:
    # Brain treats the returned id as an opaque integer. Keep the HWND and
    # process together so two documents in the same process stay distinct.
    def __init__(self,user,console):
        self.user=user
        self.console=console

    def identity(self,h):
        if not h:
            return None
        pid=ctypes.c_uint32()
        if not self.user.GetWindowThreadProcessId(ctypes.c_void_p(h),ctypes.byref(pid)) or not pid.value:
            return None
        return (pid.value<<64)|h

    def front_pid(self):
        return self.identity(self.user.GetForegroundWindow())

    def activate(self,key):
        h=key&((1<<64)-1)
        return bool(h!=self.console and self.identity(h)==key and self.user.SetForegroundWindow(ctypes.c_void_p(h)))

    def open_app(self,key):
        return False

    def bundle_id(self,key):
        return None

    def app_name(self,key):
        return None

def make():
    user=ctypes.WinDLL('user32')
    user.GetForegroundWindow.restype=ctypes.c_void_p
    return Front(user,user.GetForegroundWindow())
