"""Re-encode VoxCPM2's BF16 linear layers as Q8_0. Same weights, 8 bits; norms, biases and the AudioVAE stay F32."""
import sys, gguf, numpy as np
from gguf import GGUFReader, GGUFWriter, GGMLQuantizationType as T, GGUFValueType as V
src,dst=sys.argv[1:3]; keepf=set(sys.argv[3].split(',')) if len(sys.argv)>3 else set()
r=GGUFReader(src); arch=r.fields['general.architecture'].contents()
w=GGUFWriter(dst,arch,endianess=r.endianess)
for f in r.fields.values():
    if f.name=='general.architecture' or f.name.startswith('GGUF.'): continue
    sub=f.types[-1] if f.types[0]==V.ARRAY else None
    w.add_key_value(f.name,f.contents(),f.types[0],sub_type=sub)
n=0; plan=[]
for t in r.tensors:
    q=t.tensor_type==T.BF16 and len([d for d in t.shape if d>1])==2 and t.shape[0]%32==0 and not any(k and k in t.name for k in keepf)
    plan.append((t,q)); n+=q
for t,q in plan:
    if q:
        f=gguf.quants.dequantize(t.data,T.BF16); d=gguf.quants.quantize(f,T.Q8_0); w.add_tensor(t.name,d,raw_dtype=T.Q8_0)
    else: w.add_tensor(t.name,t.data,raw_shape=t.data.shape,raw_dtype=t.tensor_type)
w.write_header_to_file(); w.write_kv_data_to_file(); w.write_tensors_to_file(); w.close(); print('q8 tensors',n,'of',len(plan))
