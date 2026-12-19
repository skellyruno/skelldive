#include <windows.h>
#include <wchar.h>
int WINAPI WinMain(HINSTANCE a,HINSTANCE b,LPSTR c,int d){
 wchar_t dir[MAX_PATH],exe[MAX_PATH],cmd[]=L"pythonw.exe -I app.py";
 DWORD n=GetModuleFileNameW(NULL,dir,MAX_PATH);
 if(!n||n>MAX_PATH-32)return 1;
 *wcsrchr(dir,L'\\')=0;
 wcscat(dir,L"\\runtime");
 wcscpy(exe,dir);wcscat(exe,L"\\pythonw.exe");
 STARTUPINFOW s={sizeof(s)}; PROCESS_INFORMATION p={0};
 if(!CreateProcessW(exe,cmd,NULL,NULL,FALSE,0,NULL,dir,&s,&p)){
 MessageBoxW(NULL,L"Extract the entire ZIP to a short local path.",L"SkellDive",MB_ICONERROR);return 1;}
 CloseHandle(p.hThread);CloseHandle(p.hProcess);return 0;
}
