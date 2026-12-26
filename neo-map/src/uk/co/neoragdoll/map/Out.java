package uk.co.neoragdoll.map;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

/** Little-endian numbers and texts, as the map in the browser reads them. */
final class Out extends ByteArrayOutputStream {
    Out u8(int n) {
        write(n);
        return this;
    }

    Out i16(int n) {
        write(n);
        write(n >> 8);
        return this;
    }

    Out i32(int n) {
        return i16(n).i16(n >> 16);
    }

    Out varint(int n) {
        while ((n & ~127) != 0) {
            write(n & 127 | 128);
            n >>>= 7;
        }
        write(n);
        return this;
    }

    Out texts(List<String> list) {
        varint(list.size());
        for (String s : list) {
            byte[] b = s.getBytes(StandardCharsets.UTF_8);
            varint(b.length);
            writeBytes(b);
        }
        return this;
    }
}
