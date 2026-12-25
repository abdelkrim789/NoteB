"""Turns u2netp.onnx (U-2-Net small, Apache-2.0, github.com/xuebinqin/U-2-Net) into the two small files
the shop uses to cut the subject out of a photo: cutout.json (the steps) and cutout.bin (half-precision weights).
Usage: python tools/convert-cutout.py u2netp.onnx     needs: onnx numpy onnxruntime"""
import json, sys
import numpy as np, onnx, onnxruntime as ort
from onnx import numpy_helper as nh

N = 320
m = onnx.load(sys.argv[1]); g = m.graph
w = {i.name: nh.to_array(i) for i in g.initializer}
keep = {'Conv', 'Relu', 'MaxPool', 'Concat', 'Resize', 'Add', 'Sigmoid'}
want = g.output[0].name
# sizes of the resized layers, measured once at 320 x 320
probe = [n.output[0] for n in g.node if n.op_type == 'Resize']
m2 = onnx.ModelProto(); m2.CopyFrom(m)
m2.graph.output.extend([onnx.helper.make_empty_tensor_value_info(p) for p in probe])
s = ort.InferenceSession(m2.SerializeToString(), providers=['CPUExecutionProvider'])
sizes = {p: a.shape[2:] for p, a in zip(probe, s.run(probe, {g.input[0].name: np.zeros((1, 3, N, N), np.float32)}))}
by = {n.output[0]: n for n in g.node}
order, seen = [], set()
def visit(t):
    if t in seen or t not in by: return
    seen.add(t); n = by[t]
    if n.op_type not in keep: raise SystemExit('unexpected ' + n.op_type)
    for i in (n.input[:1] if n.op_type in ('Resize', 'Conv') else n.input): visit(i)
    order.append(n)
sys.setrecursionlimit(9999); visit(want)
ids = {g.input[0].name: 0}; ops, blob, at = [], [], 0
def put(a):
    global at
    a = a.astype('<f2'); blob.append(a.tobytes()); r = [at, list(a.shape)]; at += a.size; return r
for n in order:
    a = {x.name: onnx.helper.get_attribute_value(x) for x in n.attribute}; ids[n.output[0]] = len(ids)
    i = [ids[x] for x in n.input if x in ids]
    if n.op_type == 'Conv': ops.append(['c', i[0], put(w[n.input[1]].transpose(2, 3, 1, 0)), put(w[n.input[2]]), a['dilations'][0], a['strides'][0]])
    elif n.op_type == 'Resize': ops.append(['u', i[0], [int(v) for v in sizes[n.output[0]]]])
    else: ops.append([{'Relu': 'r', 'MaxPool': 'p', 'Concat': 'j', 'Add': 'a', 'Sigmoid': 's'}[n.op_type], i])
open('public/models/cutout.bin', 'wb').write(b''.join(blob)); json.dump({'n': N, 'ops': ops}, open('public/models/cutout.json', 'w'), separators=(',', ':'))
print(len(ops), 'steps', at, 'weights')
