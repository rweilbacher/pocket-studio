import sys,json,time,torch,soundfile as sf,librosa,os
from fractions import Fraction
from demucs.htdemucs import HTDemucs
from demucs.apply import apply_model
from safetensors.torch import load_file
r=os.path.expanduser('~/lab/')
c=json.load(open(r+'w/config.json')); c['segment']=Fraction(39,5)
m=HTDemucs(**c); print(m.load_state_dict(load_file(r+'w/m.safetensors'),strict=False)); m.eval()
y,_=librosa.load(sys.argv[1],sr=44100,mono=False)
x=torch.tensor(y); x=x if x.ndim==2 else x.repeat(2,1)
t=time.time(); mu,s=x.mean(),x.std()
with torch.no_grad(): o=apply_model(m,((x-mu)/s)[None],shifts=1,overlap=.25)[0]*s+mu
os.makedirs(sys.argv[2],exist_ok=True)
for n,w in zip(m.sources,o): sf.write(f'{sys.argv[2]}/{n}.wav',w.T.numpy(),44100); print(n,round(float(w.pow(2).mean().sqrt()),4))
print('resid',float((x-o.sum(0)).pow(2).mean().sqrt()),'mix',float(x.pow(2).mean().sqrt()),'sec',time.time()-t,'len',x.shape[1]/44100)
