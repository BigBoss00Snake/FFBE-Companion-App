"""Minimal CRI CPK reader for the FFBE content-server packs: @UTF tables (with the standard XOR table
encryption), TOC listing, the per-member FFBE transform, and CRILAYLA decompression.
Usage: cpk.py list <file.cpk> | cpk.py extract <file.cpk> <outdir> [name-regex]"""
import sys, os, re, struct


def decrypt(b):
    m, t = 0x655f, 0x4115
    out = bytearray(len(b))
    for i, x in enumerate(b):
        out[i] = x ^ (m & 0xff)
        m = (m * t) & 0xffffffff
    return bytes(out)


def utf(packet):
    if packet[:4] != b'@UTF':
        packet = decrypt(packet)
    assert packet[:4] == b'@UTF', 'not a @UTF table'
    be = lambda fmt, o: struct.unpack_from('>' + fmt, packet, o)[0]
    rows_off = be('H', 10) + 8
    str_off = be('I', 12) + 8
    data_off = be('I', 16) + 8
    ncols, rowlen, nrows = be('H', 24), be('H', 26), be('I', 28)

    def string(o):
        s = str_off + o
        return packet[s:packet.index(b'\0', s)].decode('utf-8', 'replace')
    SIZES = {0: 'B', 1: 'b', 2: 'H', 3: 'h', 4: 'I', 5: 'i', 6: 'Q', 7: 'q', 8: 'f', 9: 'd'}

    def value(typ, o):
        if typ in SIZES:
            f = SIZES[typ]
            return be(f, o), o + struct.calcsize(f)
        if typ == 0xa:
            return string(be('I', o)), o + 4
        if typ == 0xb:
            a, n = be('I', o), be('I', o + 4)
            return packet[data_off + a:data_off + a + n], o + 8
        raise ValueError(f'type {typ}')
    cols, o = [], 32
    for _ in range(ncols):
        flags = packet[o]; name = string(be('I', o + 1)); o += 5
        storage, typ = flags & 0xf0, flags & 0x0f
        const = None
        if storage in (0x30, 0x70):
            const, o = value(typ, o)
        cols.append((name, storage, typ, const))
    rows = []
    for r in range(nrows):
        o = rows_off + r * rowlen
        row = {}
        for name, storage, typ, const in cols:
            if storage == 0x50:
                row[name], o = value(typ, o)
            elif storage in (0x30, 0x70):
                row[name] = const
            else:
                row[name] = None
        rows.append(row)
    return rows


def chunk(f, off):
    f.seek(off)
    head = f.read(16)
    size = struct.unpack_from('<Q', head, 8)[0]
    return utf(f.read(size))


def crilayla(data):
    usize, hoff = struct.unpack_from('<II', data, 8)
    out = bytearray(usize + 0x100)
    out[:0x100] = data[0x10 + hoff:0x10 + hoff + 0x100]
    pos = 0x10 + hoff - 1
    pool = left = 0
    def bits(n):
        nonlocal pos, pool, left
        v = got = 0
        while got < n:
            if left == 0:
                pool, left, pos = data[pos], 8, pos - 1
            take = min(left, n - got)
            v = (v << take) | ((pool >> (left - take)) & ((1 << take) - 1))
            left -= take; got += take
        return v
    end = 0x100 + usize - 1
    done = 0
    lens = (2, 3, 5, 8)
    while done < usize:
        if bits(1):
            ref = end - done + bits(13) + 3
            n = 3
            for L in lens:
                x = bits(L); n += x
                if x != (1 << L) - 1:
                    break
            else:
                while True:
                    x = bits(8); n += x
                    if x != 255:
                        break
            for _ in range(n):
                out[end - done] = out[ref]; ref -= 1; done += 1
        else:
            out[end - done] = bits(8); done += 1
    return bytes(out)


def toc(path):
    with open(path, 'rb') as f:
        hdr = chunk(f, 0)[0]
        tocoff, content = hdr.get('TocOffset'), hdr.get('ContentOffset')
        files = chunk(f, tocoff)
        base = min(tocoff, content) if content else tocoff
        return [dict(r, _abs=base + r['FileOffset']) for r in files]


def member_decode(raw, filename):
    # FFBE's per-member transform (documented in Elvlin/exvius-offline, decode_gl9_member.py):
    # a 31-hash of the file name keys an XOR that also swaps the two halves of the file.
    h = 0
    for c in filename.encode('utf-8'):
        h = (31 * h + c) & 0xffffffff
    out = bytearray(raw)
    half = len(raw) // 2
    off = half + len(raw) % 2
    for i in range(half):
        k = (((h >> (8 * (i % 4))) & 255) + i + i // 255) & 255
        out[i] = raw[i + off] ^ k
        out[i + off] = raw[i] ^ k ^ 255
    return bytes(out)


def read(path, e):
    with open(path, 'rb') as f:
        f.seek(e['_abs'])
        d = f.read(e['FileSize'])
    if str(e.get('UserString') or '').endswith('-1'):
        d = member_decode(d, os.path.basename(e['FileName']))
    if d[:8] == b'CRILAYLA':
        d = crilayla(d)
    return d


if __name__ == '__main__':
    cmd, path = sys.argv[1], sys.argv[2]
    entries = toc(path)
    if cmd == 'list':
        for e in entries:
            print(f"{e.get('DirName') or ''}/{e['FileName']}\t{e['FileSize']}\t{e.get('ExtractSize')}")
    else:
        outdir = sys.argv[3]
        pat = re.compile(sys.argv[4]) if len(sys.argv) > 4 else None
        os.makedirs(outdir, exist_ok=True)
        n = 0
        for e in entries:
            name = e['FileName']
            if pat and not pat.search(name):
                continue
            with open(os.path.join(outdir, os.path.basename(name)), 'wb') as o:
                o.write(read(path, e))
            n += 1
        print('extracted', n)
