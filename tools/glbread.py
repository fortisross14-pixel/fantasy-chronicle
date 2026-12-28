"""Small reader for the .glb files of the 3d-assets repository: positions, normals, colours, triangles."""
import json, struct
import numpy as np

T = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def read(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = T[a['componentType']]; k = N[a['type']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride')
        if st and st != k * np.dtype(t).itemsize:
            r = np.frombuffer(bin_, np.uint8, count=st * a['count'] - (st - k * np.dtype(t).itemsize), offset=off)
            r = np.lib.stride_tricks.as_strided(r, (a['count'], k * np.dtype(t).itemsize), (st, 1)).copy().view(t)
        else: r = np.frombuffer(bin_, t, count=a['count'] * k, offset=off).reshape(a['count'], k)
        if a.get('normalized'): r = r.astype(np.float32) / np.iinfo(t).max
        return np.array(r)
    out = []
    def node(i, M):
        nd = j['nodes'][i]; L = np.eye(4)
        if 'matrix' in nd: L = np.array(nd['matrix']).reshape(4, 4).T
        else:
            x, y, z, w = nd.get('rotation', [0, 0, 0, 1]); s = nd.get('scale', [1, 1, 1])
            R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            L[:3, :3] = R * np.array(s); L[:3, 3] = nd.get('translation', [0, 0, 0])
        M = M @ L
        if 'mesh' in nd:
            for p in j['meshes'][nd['mesh']]['primitives']:
                at = p['attributes']; P = acc(at['POSITION']).astype(float); P = P @ M[:3, :3].T + M[:3, 3]
                nr = acc(at['NORMAL']).astype(float) @ np.linalg.inv(M[:3, :3]) if 'NORMAL' in at else None
                c = acc(at['COLOR_0']).astype(float) if 'COLOR_0' in at else None
                if c is not None and c.max() > 1.5: c = c / (65535 if c.max() > 255 else 255)
                m = j['materials'][p['material']] if 'material' in p else {}
                base = m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])
                F = acc(p['indices']).reshape(-1, 3).astype(int) if 'indices' in p else np.arange(len(P)).reshape(-1, 3)
                out.append(dict(name=m.get('name', ''), P=P, N=nr, C=c, base=np.array(base), F=F))
        for c in nd.get('children', []): node(c, M)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: node(r, np.eye(4))
    return out

def parts(P, F, C=None, eps=1e-5):
    """Pieces of a mesh that hang together (vertices closer than eps count as one). Returns a label per triangle."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, inv = np.unique(np.round(P / eps).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel()
    f = inv[F]; n = inv.max() + 1
    e = np.concatenate([f[:, :2], f[:, 1:]]);
    _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
    return lab[f[:, 0]]
