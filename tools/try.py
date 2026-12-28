import subprocess,re,time,os
os.makedirs('shots',exist_ok=True);N=0
def a(*x):return subprocess.run(['adb',*x],capture_output=True,text=True).stdout
def shot():
    global N;N+=1;open(f'shots/{N}.png','wb').write(subprocess.run(['adb','exec-out','screencap','-p'],capture_output=True).stdout)
def tap(t,wait=40):
    end=time.time()+wait;x=''
    while time.time()<end:
        a('shell','uiautomator','dump','/sdcard/u.xml');x=a('shell','cat','/sdcard/u.xml')
        for n in re.findall(r'<node [^>]*>',x):
            if re.search(r'(text|content-desc)="(%s)"'%t,n,re.I):
                p=list(map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups()))
                if p[3]>p[1]:
                    a('shell','input','tap',str((p[0]+p[2])//2),str((p[1]+p[3])//2));print('tapped',t,flush=True);time.sleep(1.5);shot();return True
        time.sleep(1)
    shot();print('NOT FOUND',t,re.findall(r'text="([^"]+)"',x),flush=True);return False
def start():a('shell','am','start','-n','ca.jaybeehan.nursery/.MainActivity');time.sleep(8);shot()
def check():
    tap('More')
    for _ in range(4):a('shell','input','swipe','160','500','160','120','200')
    time.sleep(1);tap('Check for an update');tap('OK')
ver=lambda:re.findall(r'versionCode=(\d+)',a('shell','dumpsys','package','ca.jaybeehan.nursery'))[:1]
print(a('shell','wm','size'),a('install','app/build/outputs/apk/release/app-release.apk'),'before',ver())
start();check()
tap('Allow from this source');time.sleep(2)
a('shell','input','keyevent','4');time.sleep(3);shot()
if not tap('Update|Install',30):
    print('second try');start();check();tap('Update|Install')
time.sleep(12);shot();v=ver();print('after',v)
print('apk files:',repr(a('shell','find /sdcard/ -name "*.apk"')),'app cache:',a('shell','dumpsys','package','installs')[:600])
if v==['1']:print(a('logcat','-d','-t','400','*:W')[-5000:])
assert v and int(v[0])>1
