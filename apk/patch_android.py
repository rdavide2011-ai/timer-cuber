import sys,os,re,glob,shutil
from PIL import Image
W,ROOT,RUN=sys.argv[1],sys.argv[2],sys.argv[3]
A=os.path.join(W,'android'); APP=os.path.join(A,'app'); RES=os.path.join(APP,'src/main/res')
def rd(p):return open(p,encoding='utf8').read()
def wr(p,s):
    os.makedirs(os.path.dirname(p),exist_ok=True);open(p,'w',encoding='utf8').write(s)
# --- manifest
mp=os.path.join(APP,'src/main/AndroidManifest.xml');m=rd(mp)
if 'android.permission.VIBRATE' not in m:
    m=m.replace('</manifest>','    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>')
m=re.sub(r'(<activity\b)',r'\1 android:screenOrientation="portrait"',m,count=1)
wr(mp,m)
# --- MainActivity
pk=os.path.join(APP,'src/main/java/com/timercuber/app/MainActivity.java')
shutil.copy(os.path.join(ROOT,'apk/MainActivity.java'),pk)
# --- versione
bp=os.path.join(APP,'build.gradle');b=rd(bp)
b=re.sub(r'versionCode \d+','versionCode %s'%RUN,b);b=re.sub(r'versionName "[^"]*"','versionName "1.%s"'%RUN,b)
wr(bp,b)
# --- colori / splash
wr(os.path.join(RES,'values/ic_launcher_background.xml'),'<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">#06070B</color></resources>\n')
for f in glob.glob(os.path.join(RES,'drawable*/splash.png')):os.remove(f)
wr(os.path.join(RES,'drawable/splash.xml'),'<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle"><solid android:color="#06070B"/></shape>\n')
sp=os.path.join(RES,'values/styles.xml');s=rd(sp)
if 'Theme.SplashScreen' in s:
    s=s.replace('<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">','<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">\n        <item name="windowSplashScreenBackground">#06070B</item>\n        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>')
s=s.replace('</style>','    <item name="android:windowBackground">#06070B</item>\n    </style>',1) if 'AppTheme.NoActionBar"' not in s else s
wr(sp,s)
# --- icone
src=Image.open(os.path.join(ROOT,'icon-512.png')).convert('RGBA')
for d,leg,fg in [('mdpi',48,108),('hdpi',72,162),('xhdpi',96,216),('xxhdpi',144,324),('xxxhdpi',192,432)]:
    base=os.path.join(RES,'mipmap-'+d)
    for n in ('ic_launcher.png','ic_launcher_round.png'):
        img=src.resize((leg,leg),Image.LANCZOS)
        if n.endswith('round.png'):
            mask=Image.new('L',(leg,leg),0)
            from PIL import ImageDraw;ImageDraw.Draw(mask).ellipse((0,0,leg-1,leg-1),fill=255)
            out=Image.new('RGBA',(leg,leg),(0,0,0,0));out.paste(img,(0,0),mask);img=out
        img.save(os.path.join(base,n))
    inner=int(fg*0.60);f=Image.new('RGBA',(fg,fg),(0,0,0,0))
    f.paste(src.resize((inner,inner),Image.LANCZOS),((fg-inner)//2,(fg-inner)//2))
    f.save(os.path.join(base,'ic_launcher_foreground.png'))
print('patch ok')
