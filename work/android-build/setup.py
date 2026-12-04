from pathlib import Path
import urllib.request,zipfile,xml.etree.ElementTree as E,hashlib
base=Path('C:/dev'); sdk=Path('C:/Users/ROG/AppData/Local/Android/Sdk')
def fetch(url,p):
    if not p.exists():
        print('Downloading '+p.name,flush=True)
        with urllib.request.urlopen(url,timeout=60) as r,p.open('wb') as f:
            while b:=r.read(1024*1024):f.write(b)
    return p
if not (base/'gradle-8.11.1/bin/gradle.bat').exists():
    f=fetch('https://downloads.gradle.org/distributions/gradle-8.11.1-bin.zip',base/'gradle-8.11.1-bin.zip')
    expected=urllib.request.urlopen('https://downloads.gradle.org/distributions/gradle-8.11.1-bin.zip.sha256').read().decode().strip()
    assert hashlib.sha256(f.read_bytes()).hexdigest()==expected
    with zipfile.ZipFile(f) as z:z.extractall(base)
root=E.fromstring(urllib.request.urlopen('https://dl.google.com/android/repository/repository2-3.xml',timeout=60).read())
for pack,target in [('platforms;android-35',sdk/'platforms/android-35'),('build-tools;35.0.0',sdk/'build-tools/35.0.0')]:
    if target.exists():continue
    item=next(x for x in root.iter() if x.tag.endswith('remotePackage') and x.get('path')==pack)
    archives=item.find('archives').findall('archive');a=next(x for x in archives if x.findtext('host-os') in (None,'windows'))
    c=a.find('complete');f=fetch('https://dl.google.com/android/repository/'+c.findtext('url'),base/Path(c.findtext('url')).name)
    assert hashlib.sha1(f.read_bytes()).hexdigest()==c.findtext('checksum')
    target.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(f) as z:
        for member in z.infolist():
            rel=Path(*Path(member.filename).parts[1:])
            if not rel.parts:continue
            out=target/rel
            if member.is_dir():out.mkdir(parents=True,exist_ok=True)
            else:out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(z.read(member))
print('Android build tools ready',flush=True)
