import sys,os,json,numpy as np,librosa
from collections import Counter
d=sys.argv[1]; L=lambda n:librosa.load(f'{d}/{n}.wav',sr=22050)[0]
dr,ba=L('drums'),L('bass'); sr=22050; H=256
env=librosa.onset.onset_strength(y=dr,sr=sr,hop_length=H)
t0,b=librosa.beat.beat_track(onset_envelope=env,sr=sr,hop_length=H,units='time')
print('tracker bpm',t0,'beats',np.round(b[:8],2))
S=np.abs(librosa.stft(dr,n_fft=1024,hop_length=H)); f=librosa.fft_frequencies(sr=sr,n_fft=1024)
band=lambda a,z:S[(f>=a)&(f<z)].sum(0)
def ons(e,delta):
    o=np.maximum(0,np.diff(np.log1p(e*20/np.percentile(e,99)),prepend=0))
    i=librosa.util.peak_pick(o,pre_max=6,post_max=6,pre_avg=20,post_avg=20,delta=delta,wait=8); return librosa.frames_to_time(i,sr=sr,hop_length=H),o[i]
hits={'kick':ons(band(35,110),.5),'snare':ons(band(180,2500),.5),'hat':ons(band(6500,11000),.4)}
allt=np.sort(np.concatenate([h[0] for h in hits.values()]))
# fit steady 16th grid
best=max(((abs(np.exp(2j*np.pi*allt*4*bpm/60).mean()),bpm) for bpm in np.arange(65,180,.05)))
print('grid fit top',sorted([(round(float(abs(np.exp(2j*np.pi*allt*4*q/60).mean())),3),round(float(q),2)) for q in np.arange(65,180,.05)],reverse=True)[:12])
bpm=float(sys.argv[2]) if len(sys.argv)>2 else best[1]; st=15/bpm
ph=np.angle(np.exp(2j*np.pi*allt/st).mean())/(2*np.pi)*st
print('bpm',bpm,'phase',ph)
for k,(t,s) in hits.items():
    q=(t-ph)/st; n=np.round(q).astype(int); print(k,len(t),'offgrid ms',round(float(np.abs(q-n).mean()*st*1000),1)); N=int(len(dr)/sr/st)+1
    r=['.']*(N+1)
    for i in n: 
        if 0<=i<=N:r[i]='x'
    print('\n'.join('  '+''.join(r[i:i+16]) for i in range(0,N,16)))
f0,v,p=librosa.pyin(ba,fmin=30,fmax=350,sr=sr,frame_length=4096,hop_length=H)
tt=librosa.times_like(f0,sr=sr,hop_length=H); rms=librosa.feature.rms(y=ba,frame_length=2048,hop_length=H)[0]
out=[]
for i in range(int(tt[-1]/st)):
    m=(tt>=ph+i*st+.2*st)&(tt<ph+(i+.9)*st); q=f0[m]; q=q[~np.isnan(q)]
    out.append(librosa.midi_to_note(int(round(np.median(librosa.hz_to_midi(q)))),unicode=False) if len(q)>m.sum()*.5 and rms[m].mean()>.15*np.percentile(rms,90) else '-')
print('bass'); print('\n'.join(' '.join(f'{x:4}' for x in out[i:i+16]) for i in range(0,len(out),16)))
print(Counter(out).most_common(12))
