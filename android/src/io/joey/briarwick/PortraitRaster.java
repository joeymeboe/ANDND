package io.joey.briarwick;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** Pure bounds and pixel operations. Never retain a URI or an original. */
final class PortraitRaster {
    static final int EDGE = 256, MAX_BYTES = 16 * 1024 * 1024, MAX_JPEG = 192 * 1024;
    static boolean supported(String mime) {
        return "image/jpeg".equals(mime) || "image/png".equals(mime) || "image/webp".equals(mime);
    }
    static byte[] read(InputStream stream) throws IOException {
        if (stream == null) throw new IOException();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] chunk = new byte[16384];
        for (int n; (n = stream.read(chunk)) != -1;) {
            if (n <= 0 || n > MAX_BYTES - out.size()) throw new IOException();
            out.write(chunk, 0, n);
        }
        if (out.size() == 0) throw new IOException();
        return out.toByteArray();
    }
    static int sample(int w, int h) throws IOException {
        if (w < 1 || h < 1 || w > 16384 || h > 16384 || (long)w * h > 100000000L)
            throw new IOException();
        int step = 1;
        while (Math.max(w,h) > step * 1024) step *= 2;
        return step;
    }
    // Map output pixel centers back through all eight EXIF orientations.
    // Centering a square before reflection or rotation keeps both axes aligned.
    static int[] crop(int[] source, int w, int h, int orientation) throws IOException {
        if (sample(w,h) != 1 || source.length != w*h || orientation < 1 || orientation > 8)
            throw new IOException();
        int side = Math.min(w,h), origin = (h-side)/2*w + (w-side)/2;
        int[] dest = new int[EDGE*EDGE];
        for (int y=0; y<EDGE; y++) for (int x=0; x<EDGE; x++) {
            int a = (2*x+1)*side/(2*EDGE), b = (2*y+1)*side/(2*EDGE);
            int u = orientation >= 5 ? b : a, v = orientation >= 5 ? a : b;
            if (orientation==2 || orientation==3 || orientation==7 || orientation==8) u=side-1-u;
            if (orientation==3 || orientation==4 || orientation==6 || orientation==7) v=side-1-v;
            dest[y*EDGE+x]=source[origin+v*w+u];
        }
        return dest;
    }
    // Operate solely on the new encoder output. Platform encoders vary in
    // whether they emit color profiles. Drop all optional application data.
    static byte[] strip(byte[] encoded) throws IOException {
        if (encoded.length < 32 || encoded.length > MAX_JPEG || word(encoded,0)!=0xffd8) throw new IOException();
        ByteArrayOutputStream clean=new ByteArrayOutputStream();
        clean.write(encoded,0,2);
        for (int i=2; i+4<=encoded.length;) {
            int marker=word(encoded,i), size=word(encoded,i+2);
            if (marker==0xffda) {
                clean.write(encoded,i,encoded.length-i);
                byte[] result=clean.toByteArray();
                if (thumbnail(result)) return result;
                break;
            }
            if (size<2 || i+2+size>encoded.length) break;
            if (marker!=0xfffe && (marker<0xffe0 || marker>0xffef))
                clean.write(encoded,i,size+2);
            i+=size+2;
        }
        throw new IOException();
    }
    // Accept only a fresh 256-square JPEG without application metadata or comments.
    // The output codec may emit an empty standard JFIF header (APP0).
    static boolean thumbnail(byte[] b) {
        if (b == null || b.length < 32 || b.length > MAX_JPEG || word(b,0)!=0xffd8 ||
                word(b,b.length-2)!=0xffd9) return false;
        boolean square=false;
        for (int i=2; i+4<=b.length;) {
            int marker=word(b,i), size=word(b,i+2);
            if (marker<0xff00 || size<2 || i+2+size>b.length || marker==0xfffe ||
                    (marker>=0xffe1 && marker<=0xffef)) return false;
            if (marker==0xffe0 && (size!=16 || word(b,i+16)!=0)) return false;
            if (marker==0xffc0 || marker==0xffc2) {
                if (size<8 || word(b,i+5)!=EDGE || word(b,i+7)!=EDGE) return false;
                square=true;
            }
            if (marker==0xffda) return square;
            i+=2+size;
        }
        return false;
    }
    private static int word(byte[] b,int i) { return ((b[i]&255)<<8)|(b[i+1]&255); }
}
