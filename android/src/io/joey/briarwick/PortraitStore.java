package io.joey.briarwick;

import java.io.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** One atomic pair per locally owned play or explicit creator save.
 * No original image, player names, gallery handles or cloud preferences. */
final class PortraitStore {
    private final Path root;
    private final Map<String,byte[][]> editing=new HashMap<>();
    private String binding, seat, operation;
    private byte[] staged;

    PortraitStore(File parent) { root=parent.toPath().resolve("portraits-v1"); }
    static boolean play(String id) { return id!=null && id.matches("p[0-9a-f]{32}"); }
    private static boolean draft(String id) { return "d1".equals(id)||"d2".equals(id); }
    private static boolean fingerprint(String digest) { return digest!=null&&digest.matches("[0-9a-f]{64}"); }
    private static int index(String actor) { return "hero".equals(actor)?0:"ally".equals(actor)?1:-1; }
    private boolean owner(String id) { return play(id)||editing.containsKey(id); }
    private static byte[] checksum(byte[] data) throws IOException {
        try { return MessageDigest.getInstance("SHA-256").digest(data); }
        catch (java.security.NoSuchAlgorithmException e) { throw new IOException(); }
    }
    private byte[][] load(String id,String digest) throws IOException {
        if (editing.containsKey(id)) return editing.get(id).clone();
        if (!play(id)&&!draft(id)) throw new IOException();
        Path file=root.resolve(id);
        byte[][] pair=new byte[2][];
        if (Files.notExists(file)) return pair;
        if (Files.size(file)>2*PortraitRaster.MAX_JPEG+160) throw new IOException();
        try (DataInputStream in=new DataInputStream(new BufferedInputStream(Files.newInputStream(file)))) {
            if (!in.readUTF().equals(digest)) return pair;
            for (int i=0;i<2;i++) {
                int n=in.readInt();
                if (n==0) continue;
                if (n<0||n>PortraitRaster.MAX_JPEG) throw new IOException();
                byte[] expected=new byte[32],data=new byte[n];
                in.readFully(expected);
                in.readFully(data);
                if (MessageDigest.isEqual(checksum(data),expected)&&PortraitRaster.thumbnail(data)) pair[i]=data;
            }
            if (in.read()!=-1) throw new IOException();
        }
        return pair;
    }
    private void write(String id,String digest,byte[][] pair) throws IOException {
        if (editing.containsKey(id)) { editing.put(id,pair); return; }
        if (!play(id)&&!draft(id)) throw new IOException();
        Path file=root.resolve(id);
        if (pair[0]==null&&pair[1]==null) { Files.deleteIfExists(file); return; }
        Files.createDirectories(root);
        Path tmp=root.resolve(id+".part");
        try {
            try (FileOutputStream stream=new FileOutputStream(tmp.toFile());
                 DataOutputStream out=new DataOutputStream(new BufferedOutputStream(stream))) {
                out.writeUTF(digest);
                for (byte[] data:pair) {
                    out.writeInt(data==null?0:data.length);
                    if (data!=null) {out.write(checksum(data));out.write(data);}
                }
                out.flush();
                stream.getFD().sync();
            }
            Files.move(tmp,file,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        } finally { Files.deleteIfExists(tmp); }
    }
    synchronized void clean() {
        if (!Files.isDirectory(root)) return;
        try (DirectoryStream<Path> stream=Files.newDirectoryStream(root,"*.part")) {
            for (Path f:stream) Files.deleteIfExists(f);
        } catch (IOException|RuntimeException ignored) {}
    }
    synchronized String begin(String edition,String digest) {
        if (!draft(edition)||editing.size()>=4||(!"".equals(digest)&&!fingerprint(digest))) return "";
        String id="w"+UUID.randomUUID().toString().replace("-","");
        byte[][] pair=new byte[2][];
        if (fingerprint(digest)) try {pair=load(edition,digest);}catch (IOException|RuntimeException ignored) {}
        editing.put(id,pair);
        return id;
    }
    synchronized boolean save(String work,String destination,String digest) {
        if (!editing.containsKey(work)||!(draft(destination)&&fingerprint(digest)||
                play(destination)&&"".equals(digest))) return false;
        try {
            if (play(destination)&&!Files.notExists(root.resolve(destination))) return false;
            write(destination,digest,editing.get(work));
            return true;
        }catch (IOException|RuntimeException ignored) { return false; }
    }
    synchronized void discard(String id) {
        if (id!=null&&id.equals(binding)) reset();
        editing.remove(id);
    }
    synchronized boolean erase(String id) {
        if (!play(id)&&!draft(id)) return false;
        discard(id);
        try {Files.deleteIfExists(root.resolve(id));return true;}
        catch (IOException|RuntimeException ignored) {return false;}
    }
    synchronized byte[] read(String id,String actor) {
        if (!owner(id)||index(actor)<0) return null;
        try {return load(id,"")[index(actor)];}catch (IOException|RuntimeException ignored) {return null;}
    }
    synchronized boolean start(String id,String actor,String op) {
        if (binding!=null||!owner(id)||index(actor)<0||op==null||!op.matches("[a-f0-9]{32}")) return false;
        binding=id;seat=actor;operation=op;return true;
    }
    synchronized boolean matches(String id,String actor,String op) {
        return binding!=null&&binding.equals(id)&&seat.equals(actor)&&operation.equals(op);
    }
    synchronized boolean stage(String id,String actor,String op,byte[] jpg) {
        if (!matches(id,actor,op)||staged!=null||!PortraitRaster.thumbnail(jpg)) return false;
        staged=jpg.clone();return true;
    }
    synchronized byte[] preview(String id,String actor,String op) {
        return matches(id,actor,op)?staged:null;
    }
    synchronized boolean commit(String id,String actor,String op,boolean remove) {
        if (!matches(id,actor,op)||remove!=(staged==null)) return false;
        try {
            byte[][] pair=load(id,"");
            pair[index(actor)]=staged;
            write(id,"",pair);
            return true;
        }catch (IOException|RuntimeException ignored) {return false;}
        finally {reset();}
    }
    synchronized void reset() {binding=seat=operation=null;staged=null;}
    synchronized void clear() {reset();editing.clear();}
}
