package io.github.bigboss00snake.ffbecompanion;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.zip.InflaterInputStream;

/**
 * The site's files, packed into a few large ones by the packSite step of android/app/build.gradle. An Android app is a
 * zip of at most 65,535 files and the site has about that many; packed, it can grow without a limit on their number.
 * The index has one line per file: path, pack, offset, stored size, and 1 when the bytes are deflated (text is,
 * pictures are not). No Android classes here, so the reader can be tested on a computer.
 */
final class SitePack {
    /** Reads bytes of one pack at a position, without moving anything another thread relies on. -1 at the end. */
    interface Source { int read(byte[] buf, int off, int len, long pos) throws IOException; }

    private final Map<String, Integer> row = new HashMap<>(1 << 17);
    private int[] pack = new int[1 << 16], size = new int[1 << 16];
    private long[] at = new long[1 << 16];
    private boolean[] deflated = new boolean[1 << 16];
    private final Source[] packs;

    SitePack(BufferedReader index, Source[] packs) throws IOException {
        this.packs = packs;
        int n = 0;
        for (String line; (line = index.readLine()) != null; n++) {
            String[] f = line.split("\t");
            if (f.length != 5) throw new IOException("bad line in the site index: " + line);
            if (n == pack.length) grow(n * 2);
            pack[n] = Integer.parseInt(f[1]); at[n] = Long.parseLong(f[2]); size[n] = Integer.parseInt(f[3]); deflated[n] = "1".equals(f[4]);
            if (pack[n] < 0 || pack[n] >= packs.length) throw new IOException("the site index names a pack that is not there");
            row.put(f[0], n);
        }
    }

    private void grow(int n) {
        pack = java.util.Arrays.copyOf(pack, n); size = java.util.Arrays.copyOf(size, n);
        at = java.util.Arrays.copyOf(at, n); deflated = java.util.Arrays.copyOf(deflated, n);
    }

    int count() { return row.size(); }

    /** The file's bytes as the site has them, or null when there is no such file. */
    InputStream open(String path) {
        Integer i = row.get(path);
        if (i == null) return null;
        InputStream raw = new Part(packs[pack[i]], at[i], size[i]);
        return deflated[i] ? new InflaterInputStream(raw) : raw;
    }

    static String mime(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "svg": return "image/svg+xml";
            case "webp": return "image/webp";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "gif": return "image/gif";
            case "woff2": return "font/woff2";
            case "txt": case "md": return "text/plain";
            default: return "application/octet-stream";
        }
    }

    static boolean isText(String mime) { return mime.startsWith("text/") || mime.endsWith("json") || mime.endsWith("xml"); }

    private static final class Part extends InputStream {
        private final Source src;
        private long pos;
        private int left;
        Part(Source src, long pos, int left) { this.src = src; this.pos = pos; this.left = left; }
        @Override public int available() { return left; }
        @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 0xff; }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (len == 0) return 0;
            if (left <= 0) return -1;
            int n = src.read(b, off, Math.min(len, left), pos);
            if (n <= 0) throw new IOException("the site pack ends too early");
            pos += n; left -= n;
            return n;
        }
    }
}
