import numpy as np, soundfile as sf, subprocess, os
np.random.seed(14)
for index,name in enumerate(['tokyo','sea','alps','market','gate']):
    voice,s=sf.read('.cache/voice/'+name+'.mp3')
    n=len(voice)+int(1.65*s)
    a=np.zeros(n)
    pi=np.pi
    def tone(start,dur,note,amp,decay=3,wobble=0):
        i=int(start*s)
        if i>=n:return
        t=np.arange(min(n-i,int(s*dur)))/s
        phase=2*pi*440*2**((note-69)/12)*t+wobble*np.sin(t*5)
        a[i:i+len(t)] += amp*(np.sin(phase)+0.22*np.sin(phase*2)+.085*np.sin(phase*3))*np.exp(-t*decay/dur)*np.minimum(t*80,1)*np.minimum((dur-t)*18,1)
    key=[0,-5,2,5,-2][index]
    beat=60/[88,66,98,108,72][index]
    for k,v in enumerate([72,79,86]):tone(k*.18,.69,v+key,.075,4)
    for bar,(base,ch) in enumerate([(41,[57,60,64,67]),(40,[55,59,62,67]),(38,[53,57,60,64]),(43,[55,59,62,65])]*3):
        pos=bar*beat*4+.4
        if pos*s>=n: break
        tone(pos,3.8*beat,base+key,.038,3)
        for i,x in enumerate(ch):
            tone(pos+i*beat*[.085,.5,.25,.125,.5][index],beat*3,x+key,.019,4,.12)
        for i in range(4):
            st=pos+i*beat
            if index in (0,2,3):
                if i%2==0: tone(st,.19,36,.06,7)
                j=int((st+.5*beat)*s)
                if j<n:
                    q=np.random.randn(min(n-j,int(.08*s)))
                    a[j:j+len(q)] += .006*np.diff(q,prepend=0)*np.exp(-np.arange(len(q))*65/s)
            if index==1 and i==0: tone(st+.3,2.4,72,.016,2,6)
    a[-int(.6*s):]*=np.linspace(1,0,int(.6*s))
    a[int(.85*s):int(.85*s)+len(voice)] += voice*.86/max(abs(voice))
    temp='.cache/voice/mix.wav'
    sf.write(temp,a,s)
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',temp,'-af','loudnorm=I=-17:TP=-1.5:LRA=9','-ar','44100','-b:a','112k','public/audio/'+name+'.mp3'],check=True)
