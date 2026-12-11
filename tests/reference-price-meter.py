# Independent, direct equation translation for regression fixtures (not TradingView exports).
import math,json
c=[100+i*.035+math.sin(i*.19)*12+math.sin(i*.047)*8 for i in range(400)]
def average(a,n):
 out=[];q=[]
 for v in a:
  if math.isfinite(v):q.append(v)
  q=q[-n:];out.append(sum(q)/n if len(q)==n else math.nan)
 return out
def ew(a,n,seed_sma=False):
 out=[];prev=math.nan;seed=[];k=1/n if seed_sma else 2/(n+1)
 for v in a:
  if math.isfinite(v):
   if math.isfinite(prev):prev=k*v+(1-k)*prev
   else:
    seed.append(v)
    if len(seed)==n:prev=sum(seed)/n
  out.append(prev)
 return out
def sd(a,n):
 out=[]
 for i in range(len(a)):
  w=[v for v in a[:i+1] if math.isfinite(v)][-n:];m=sum(w)/n
  out.append(math.sqrt(sum((v-m)**2 for v in w)/n) if len(w)==n and all(map(math.isfinite,w)) else math.nan)
 return out
g=[math.nan]+[max(c[i]-c[i-1],0) for i in range(1,len(c))];l=[math.nan]+[max(c[i-1]-c[i],0) for i in range(1,len(c))];rg,rl=ew(g,14,True),ew(l,14,True)
r=[math.nan if not math.isfinite(u) else 100 if d==0 else 100-100/(1+u/d) for u,d in zip(rg,rl)]
st=[]
for i,v in enumerate(r):
 w=[x for x in r[max(0,i-13):i+1] if math.isfinite(x)]
 st.append(math.nan if not w or not math.isfinite(v) else math.nan if max(w)==min(w) else (v-min(w))/(max(w)-min(w))*100)
st=average(st,3);f,s=ew(c,12),ew(c,26);ml=[x-y for x,y in zip(f,s)];sig=ew(ml,9);hist=[x-y for x,y in zip(ml,sig)];hs=sd(hist,100);basis=average(c,20);dev=sd(c,20)
cl=lambda v:max(-1,min(1,v)) if math.isfinite(v) else math.nan
votes=[]
for i in range(len(c)):
 p=(c[i]-(basis[i]-2*dev[i]))/(4*dev[i]) if dev[i]>0 else .5
 votes.append([cl((r[i]-50)/20),cl((st[i]-50)/30),cl((p-.5)/.4),cl(hist[i]/(2*hs[i])) if hs[i]>0 else 0])
raw=[sum(v) for v in votes];meter=ew(raw,3)
print(json.dumps([[i,meter[i]*1.25,*votes[i]] for i in [110,150,200,300,399]]))
