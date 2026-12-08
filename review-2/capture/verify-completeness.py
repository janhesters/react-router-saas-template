import json,sys,glob,subprocess,os
root=sys.argv[1]; bad=0; total=0; lines=[]
for meta in sorted(glob.glob(f"{root}/**/*.boxes.json", recursive=True)):
  png=meta.replace('.boxes.json','.png'); data=json.load(open(meta))
  w=int(subprocess.run(['magick','identify','-format','%w',png],capture_output=True,text=True).stdout)
  scale=3 if w==1170 else 1
  fails=[]
  for b in data['boxes']:
    g=f"{int(b['width']*scale)}x{int(b['height']*scale)}+{int(b['x']*scale)}+{int(b['y']*scale)}"
    sd=float(subprocess.run(['magick',png,'-crop',g,'+repage','-colorspace','gray','-format','%[fx:standard_deviation]','info:'],capture_output=True,text=True).stdout or 0)
    if sd < 0.002: fails.append(f"{b['selector']}@{g} sd={sd:.4f}")
  total+=1; bad+=bool(fails)
  lines.append(f"| {os.path.relpath(png,root)} | {data['attempts']} | {len(data['boxes'])} | {'complete' if not fails else 'BLANK: '+'; '.join(fails)} |")
print("| Screenshot | Shots until two matched | Content boxes checked | Result |\n|---|---|---|---|")
print("\n".join(lines))
print(f"\n{total-bad} of {total} screenshots complete.")
